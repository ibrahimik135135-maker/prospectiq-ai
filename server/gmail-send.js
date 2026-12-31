// ProspectIQ AI: authorized, single-workspace Gmail sending.
// This module does not change the existing Resend test route.
const { getAuth } = require('@clerk/express')
const { randomBytes, createHash } = require('node:crypto')

const isUUID = value =>
  typeof value === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)

const isEmail = value =>
  typeof value === 'string' &&
  value.length <= 254 &&
  /^[A-Za-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(value)

function config() {
  const orgId = process.env.GMAIL_ALLOWED_ORG_ID || ''
  const recipients = new Set(
    (process.env.GMAIL_ALLOWED_RECIPIENTS || '')
      .split(',')
      .map(v => v.trim().toLowerCase())
      .filter(isEmail)
  )

  const secret = process.env.N8N_GMAIL_WEBHOOK_SECRET || ''
  const webhook = process.env.N8N_GMAIL_WEBHOOK_URL || ''
  const enabled =
    process.env.GMAIL_SEND_ENABLED === 'true' &&
    /^org_[A-Za-z0-9]+$/.test(orgId) &&
    recipients.size > 0 &&
    secret.length >= 32 &&
    webhook === 'https://n8n.thinkcode.it/webhook/prospectiq-send-gmail'

  return { enabled, orgId, recipients, secret, webhook }
}

const reply = (res, status, message, extras = {}) =>
  res.status(status).json({
    success: status >= 200 && status < 300,
    message,
    ...extras
  })

module.exports = function registerGmailSend(app, pool) {

  app.get('/api/gmail-send/config', (req, res) => {
    const { userId, orgId, orgRole } = getAuth(req)
    const cfg = config()

    res.set('Cache-Control', 'no-store')

    if (!userId || !orgId) {
      return reply(res, 403, 'Organization required')
    }

    return res.json({
      success: true,
      enabled:
        cfg.enabled &&
        orgId === cfg.orgId &&
        orgRole === 'org:admin'
    })
  })

  app.post('/api/drafts/:id/gmail-send', async (req, res) => {
    const { userId, orgId, orgRole } = getAuth(req)
    const cfg = config()
    const draftId = req.params.id

    const recipient =
      typeof req.body?.recipient_email === 'string'
        ? req.body.recipient_email.trim().toLowerCase()
        : ''

    res.set('Cache-Control', 'no-store')

    if (
      !userId ||
      !orgId ||
      orgRole !== 'org:admin' ||
      orgId !== cfg.orgId
    ) {
      return reply(
        res,
        403,
        'Authorized workspace admin required'
      )
    }

    if (!cfg.enabled) {
      return reply(
        res,
        503,
        'Gmail sending is disabled or not configured'
      )
    }

    if (!isUUID(draftId) || !isEmail(recipient)) {
      return reply(
        res,
        400,
        'Valid draft and recipient email required'
      )
    }

    if (
      req.body?.recipient_permission_confirmed !== true ||
      !cfg.recipients.has(recipient)
    ) {
      return reply(
        res,
        403,
        'Authorized and allowlisted recipient required'
      )
    }

    let client
    let sendId

    const unsubscribeToken =
      randomBytes(32).toString('hex')

    const tokenHash = createHash('sha256')
      .update(unsubscribeToken)
      .digest('hex')

    try {
      client = await pool.connect()

      await client.query('BEGIN')

      await client.query(
        'SELECT pg_advisory_xact_lock(hashtextextended($1::text, 0))',
        [orgId]
      )

      const approved = await client.query(
        `SELECT
           d.id,
           d.subject,
           d.body,
           p.website,
           a.id AS approval_id
         FROM email_drafts d
         JOIN draft_approvals a
           ON a.draft_id = d.id
          AND a.organization_id = d.organization_id
          AND a.draft_version = d.version
         JOIN prospects p
           ON p.id = d.prospect_id
          AND p.organization_id = d.organization_id
         WHERE d.id = $1::uuid
           AND d.organization_id = $2
           AND d.status = 'Approved'
           AND a.decision = 'Approved'
           AND a.evidence_verified = TRUE
         LIMIT 1
         FOR UPDATE OF d`,
        [draftId, orgId]
      )

      if (!approved.rows.length) {
        await client.query('ROLLBACK')

        return reply(
          res,
          403,
          'Approved, evidence-verified draft required'
        )
      }

      const draft = approved.rows[0]
      const subject = String(draft.subject || '').trim()
      const body = String(draft.body || '').trim()

      if (
        !subject ||
        subject.length > 200 ||
        /[\r\n]/.test(subject) ||
        !body ||
        body.length > 20000 ||
        /\[Sender name\]/i.test(body)
      ) {
        await client.query('ROLLBACK')

        return reply(
          res,
          400,
          'Review the approved subject, body, and sender name'
        )
      }

      let companyDomain

      try {
        const website = new URL(draft.website)

        if (
          !['https:', 'http:'].includes(website.protocol) ||
          website.username ||
          website.password ||
          website.port ||
          !/^[a-z0-9.-]+\.[a-z]{2,63}$/i.test(website.hostname)
        ) {
          throw new Error('Invalid public domain')
        }

        companyDomain = website.hostname
          .toLowerCase()
          .replace(/\.$/, '')

      } catch {
        await client.query('ROLLBACK')

        return reply(
          res,
          400,
          'Company domain could not be verified'
        )
      }

      const recipientDomain = recipient.split('@')[1]

      const blocked = await client.query(
        `SELECT id
         FROM suppression_entries
         WHERE organization_id = $1
           AND (
             (kind = 'email' AND LOWER(value) = $2)
             OR
             (kind = 'domain' AND (
               LOWER(value) = $3
               OR LOWER(value) = $4
               OR RIGHT($3, LENGTH(value) + 1)
                    = '.' || LOWER(value)
               OR RIGHT($4, LENGTH(value) + 1)
                    = '.' || LOWER(value)
             ))
           )
         LIMIT 1`,
        [orgId, recipient, companyDomain, recipientDomain]
      )

      if (blocked.rows.length) {
        await client.query('ROLLBACK')

        return reply(
          res,
          403,
          'Sending blocked by suppression list'
        )
      }

      const limits = await client.query(
        `SELECT
           COUNT(*) FILTER (
             WHERE created_at > NOW() - INTERVAL '1 minute'
           )::integer AS minute_count,

           COUNT(*) FILTER (
             WHERE created_at > NOW() - INTERVAL '24 hours'
           )::integer AS day_count

         FROM email_sends
         WHERE organization_id = $1`,
        [orgId]
      )

      if (
        limits.rows[0].minute_count >= 3 ||
        limits.rows[0].day_count >= 10
      ) {
        await client.query('ROLLBACK')

        return reply(res, 429, 'Email rate limit reached')
      }

      const inserted = await client.query(
        `INSERT INTO email_sends (
           organization_id,
           draft_id,
           approval_id,
           recipient_email,
           mode,
           status,
           created_by
         )
         VALUES ($1,$2::uuid,$3,$4,'Live','Sending',$5)

         ON CONFLICT (draft_id, recipient_email, mode)
         DO NOTHING

         RETURNING id`,
        [
          orgId,
          draftId,
          draft.approval_id,
          recipient,
          userId
        ]
      )

      if (!inserted.rows.length) {
        await client.query('ROLLBACK')

        return reply(
          res,
          409,
          'A real send is already recorded for this draft and recipient; check Run History'
        )
      }

      sendId = inserted.rows[0].id

      await client.query(
        `INSERT INTO unsubscribe_tokens (
           organization_id,
           recipient_email,
           token_hash,
           mode
         )
         VALUES ($1,$2,$3,'Live')`,
        [orgId, recipient, tokenHash]
      )

      await client.query('COMMIT')

    } catch (err) {
      if (client) {
        await client.query('ROLLBACK').catch(() => {})
      }

      console.error(
        'Gmail send preparation error:',
        err.code || err.name
      )

      return reply(
        res,
        500,
        'Could not prepare authorized Gmail send'
      )

    } finally {
      client?.release()
    }

    try {
      const response = await fetch(cfg.webhook, {
        method: 'POST',

        headers: {
          'Content-Type': 'application/json',
          'x-api-key': cfg.secret
        },

        body: JSON.stringify({
          send_id: sendId,
          organization_id: orgId,
          recipient_email: recipient,
          recipient_permission_confirmed: true,
          unsubscribe_token: unsubscribeToken
        }),

        signal: AbortSignal.timeout(30000),
        redirect: 'error'
      })

      await response.text()

    } catch (err) {
      console.warn(
        'Gmail webhook result uncertain:',
        err.name
      )
    }

    try {
      await pool.query(
        `UPDATE email_sends
         SET status = 'Unknown',
             error_message =
               'Gmail webhook did not confirm dispatch; do not retry automatically'
         WHERE id = $1::uuid
           AND organization_id = $2
           AND mode = 'Live'
           AND status = 'Sending'`,
        [sendId, orgId]
      )

      const saved = await pool.query(
        `SELECT id, status, provider_message_id
         FROM email_sends
         WHERE id = $1::uuid
           AND organization_id = $2
           AND mode = 'Live'`,
        [sendId, orgId]
      )

      const send = saved.rows[0]

      if (
        send?.status === 'Sent' &&
        send.provider_message_id
      ) {
        return reply(
          res,
          200,
          'Gmail accepted the email',
          {
            send_id: send.id,
            provider_message_id:
              send.provider_message_id,
            status: 'Sent'
          }
        )
      }

      return reply(
        res,
        502,
        'Gmail delivery could not be confirmed. Check Run History and Gmail Sent; do not retry automatically.',
        {
          send_id: sendId,
          status: send?.status || 'Unknown'
        }
      )

    } catch (err) {
      console.error(
        'Gmail result lookup error:',
        err.code || err.name
      )

      return reply(
        res,
        500,
        'Could not verify sending result. Check Gmail Sent before any further action.',
        {
          send_id: sendId,
          status: 'Unknown'
        }
      )
    }
  })
}