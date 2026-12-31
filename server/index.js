require('dotenv').config()

const express = require('express')
const cors = require('cors')
const { Pool } = require('pg')
const { clerkMiddleware, getAuth } = require('@clerk/express')

const app = express()

const allowedOrigins = [
  'http://localhost:5173',
  process.env.FRONTEND_URL
].filter(Boolean)

app.use(cors({
  origin: allowedOrigins
}))

app.use(express.json({ limit: '32kb' }))

app.use(clerkMiddleware({
  authorizedParties: allowedOrigins
}))

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 30000
})

const isUUID = value =>
  typeof value === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)

const activeLaunches = new Set()

// Backend status
app.get('/', (req, res) => {
  res.send('ProspectIQ AI Backend is Running')
})

// Database health
app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1')

    res.json({
      success: true,
      message: 'Neon Database Connected Successfully'
    })

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Database connection failed'
    })
  }
})

// Current authenticated user
app.get('/api/me', (req, res) => {
  const { userId, orgId, orgRole } = getAuth(req)

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: 'Unauthorized'
    })
  }

  if (!orgId) {
    return res.status(403).json({
      success: false,
      message: 'Organization required'
    })
  }

  res.json({
    success: true,
    userId,
    organizationId: orgId,
    role: orgRole
  })
})

// Create Campaign
app.post('/api/campaigns', async (req, res) => {
  const { userId, orgId, orgRole } = getAuth(req)

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: 'Unauthorized'
    })
  }

  if (!orgId || orgRole !== 'org:admin') {
    return res.status(403).json({
      success: false,
      message: 'Organization admin required'
    })
  }

  const {
    name,
    industry,
    country,
    icp,
    service,
    exclusions = '',
    volume
  } = req.body || {}

  const fields = [name, industry, country, icp, service]

  if (
    fields.some(v => typeof v !== 'string' || !v.trim()) ||
    typeof exclusions !== 'string' ||
    !Number.isSafeInteger(Number(volume)) ||
    Number(volume) < 1 ||
    Number(volume) > 100
  ) {
    return res.status(400).json({
      success: false,
      message: 'Invalid campaign fields or volume'
    })
  }

  try {
    await pool.query(
      `INSERT INTO organizations (id, name)
       VALUES ($1, $2)
       ON CONFLICT (id) DO NOTHING`,
      [orgId, 'Workspace ' + orgId]
    )

    const result = await pool.query(
      `INSERT INTO campaigns (
        organization_id,
        created_by,
        name,
        industry,
        country,
        icp,
        service,
        exclusions,
        volume
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
      RETURNING *`,
      [
        orgId,
        userId,
        name.trim(),
        industry.trim(),
        country.trim(),
        icp.trim(),
        service.trim(),
        exclusions.trim(),
        Number(volume)
      ]
    )

    res.status(201).json({
      success: true,
      campaign: {
        ...result.rows[0],
        saved_prospects: 0
      }
    })

  } catch (error) {
    console.error('Campaign creation error:', error.code)

    res.status(500).json({
      success: false,
      message: 'Failed to create campaign'
    })
  }
})

// Get Campaigns
app.get('/api/campaigns', async (req, res) => {
  const { userId, orgId } = getAuth(req)

  if (!userId || !orgId) {
    return res.status(403).json({
      success: false,
      message: 'Organization authentication required'
    })
  }

  try {
    const result = await pool.query(
      `SELECT c.*,
        COUNT(p.id)::integer AS saved_prospects
       FROM campaigns c
       LEFT JOIN prospects p
         ON p.campaign_id = c.id
         AND p.organization_id = c.organization_id
       WHERE c.organization_id = $1
       GROUP BY c.id
       ORDER BY c.created_at DESC`,
      [orgId]
    )

    res.json({
      success: true,
      campaigns: result.rows
    })

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to fetch campaigns'
    })
  }
})

// Run Campaign using n8n
app.post('/api/campaigns/:id/run', async (req, res) => {
  const { userId, orgId, orgRole } = getAuth(req)
  const campaignId = req.params.id

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: 'Unauthorized'
    })
  }

  if (!orgId || orgRole !== 'org:admin') {
    return res.status(403).json({
      success: false,
      message: 'Admin required'
    })
  }

  if (!isUUID(campaignId)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid campaign ID'
    })
  }

  const launchKey = orgId + ':' + campaignId

  if (activeLaunches.has(launchKey)) {
    return res.status(409).json({
      success: false,
      message: 'Campaign launch already requested'
    })
  }

  activeLaunches.add(launchKey)

  try {
    const result = await pool.query(
      `SELECT * FROM campaigns
       WHERE id = $1::uuid
       AND organization_id = $2`,
      [campaignId, orgId]
    )

    if (!result.rows.length) {
      return res.status(404).json({
        success: false,
        message: 'Campaign not found'
      })
    }

    const campaign = result.rows[0]

    if (!['Draft', 'Failed'].includes(campaign.status)) {
      return res.status(409).json({
        success: false,
        message: 'Campaign cannot be started'
      })
    }

    const webhook = new URL(process.env.N8N_WEBHOOK_URL)

    if (
      webhook.protocol !== 'https:' ||
      !webhook.pathname.includes('/webhook/') ||
      !process.env.N8N_WEBHOOK_SECRET
    ) {
      return res.status(503).json({
        success: false,
        message: 'Invalid webhook configuration'
      })
    }

    const response = await fetch(webhook, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        [process.env.N8N_WEBHOOK_HEADER || 'x-api-key']:
          process.env.N8N_WEBHOOK_SECRET
      },
      body: JSON.stringify({
        campaign_id: campaignId,
        organization_id: orgId
      }),
      signal: AbortSignal.timeout(15000),
      redirect: 'error'
    })

    if (!response.ok) {
      return res.status(502).json({
        success: false,
        message: `n8n rejected the campaign request: HTTP ${response.status}`
      })
    }

    res.status(202).json({
      success: true,
      message: 'Campaign discovery started'
    })

  } catch (error) {
    console.error('Launch error:', error.name)

    res.status(500).json({
      success: false,
      message: 'Could not confirm campaign launch. Refresh status before retrying.'
    })
  } finally {
    activeLaunches.delete(launchKey)
  }
})

// Get Campaign Prospects
app.get('/api/campaigns/:id/prospects', async (req, res) => {
  const { userId, orgId } = getAuth(req)
  const campaignId = req.params.id

  if (!userId || !orgId) {
    return res.status(403).json({
      success: false,
      message: 'Organization required'
    })
  }

  if (!isUUID(campaignId)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid campaign ID'
    })
  }

  try {
    const campaign = await pool.query(
      `SELECT id FROM campaigns
       WHERE id = $1::uuid
       AND organization_id = $2`,
      [campaignId, orgId]
    )

    if (!campaign.rows.length) {
      return res.status(404).json({
        success: false,
        message: 'Campaign not found'
      })
    }

    const result = await pool.query(
      `SELECT * FROM prospects
       WHERE campaign_id = $1::uuid
       AND organization_id = $2
       ORDER BY score DESC NULLS LAST, name`,
      [campaignId, orgId]
    )

    res.json({
      success: true,
      prospects: result.rows
    })

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to fetch prospects'
    })
  }
})
// Start Prospect Research
app.post('/api/prospects/:id/research', async (req, res) => {

  const { userId, orgId, orgRole } = getAuth(req)
  const prospectId = req.params.id

  if (!userId || !orgId || orgRole !== 'org:admin') {
    return res.status(403).json({
      success: false,
      message: 'Organization admin required'
    })
  }

  if (!isUUID(prospectId)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid prospect ID'
    })
  }

  const launchKey = 'research:' + orgId + ':' + prospectId

  if (activeLaunches.has(launchKey)) {
    return res.status(409).json({
      success: false,
      message: 'Research already requested'
    })
  }

  activeLaunches.add(launchKey)

  try {

    const result = await pool.query(
      `SELECT p.id, p.website, r.status AS research_status
       FROM prospects p
       LEFT JOIN prospect_research r
         ON r.prospect_id = p.id
         AND r.organization_id = p.organization_id
       WHERE p.id = $1::uuid
       AND p.organization_id = $2`,
      [prospectId, orgId]
    )

    if (!result.rows.length) {
      return res.status(404).json({
        success: false,
        message: 'Prospect not found'
      })
    }

    const prospect = result.rows[0]

    if (!prospect.website?.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Company website unavailable'
      })
    }

    if (['Processing', 'Completed'].includes(prospect.research_status)) {
      return res.status(409).json({
        success: false,
        message: 'Research already started or completed'
      })
    }

    const webhook = new URL(process.env.N8N_RESEARCH_WEBHOOK_URL)

    if (
      webhook.protocol !== 'https:' ||
      !webhook.pathname.includes('/webhook/') ||
      !process.env.N8N_RESEARCH_WEBHOOK_SECRET
    ) {
      return res.status(503).json({
        success: false,
        message: 'Invalid research webhook configuration'
      })
    }

    const response = await fetch(webhook, {
      method: 'POST',

      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.N8N_RESEARCH_WEBHOOK_SECRET
      },

      body: JSON.stringify({
        prospect_id: prospectId,
        organization_id: orgId
      }),

      signal: AbortSignal.timeout(15000),
      redirect: 'error'
    })

    if (!response.ok) {
      return res.status(502).json({
        success: false,
        message: `Research workflow rejected: HTTP ${response.status}`
      })
    }

    res.status(202).json({
      success: true,
      message: 'Research started successfully'
    })

  } catch (error) {

    console.error('Research error:', error.name)

    res.status(500).json({
      success: false,
      message: 'Could not confirm research launch'
    })

  } finally {
    activeLaunches.delete(launchKey)
  }
})


// Get Prospect Research
app.get('/api/prospects/:id/research', async (req, res) => {

  const { userId, orgId } = getAuth(req)
  const prospectId = req.params.id

  if (!userId || !orgId) {
    return res.status(403).json({
      success: false,
      message: 'Organization required'
    })
  }

  if (!isUUID(prospectId)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid prospect ID'
    })
  }

  try {

    const result = await pool.query(
      `SELECT
          p.id AS prospect_id,
          p.name,
          p.website,
          COALESCE(r.status, 'Pending') AS status,
          r.summary,
          r.business_context,
          r.opportunity,
          r.rationale,
          r.fit_score,
          r.researched_at
       FROM prospects p
       LEFT JOIN prospect_research r
         ON r.prospect_id = p.id
         AND r.organization_id = p.organization_id
       WHERE p.id = $1::uuid
       AND p.organization_id = $2`,
      [prospectId, orgId]
    )

    if (!result.rows.length) {
      return res.status(404).json({
        success: false,
        message: 'Prospect not found'
      })
    }

    const evidence = await pool.query(
      `SELECT e.id, e.source_url, e.excerpt, e.retrieved_at
       FROM prospect_research r
       CROSS JOIN LATERAL
         jsonb_array_elements_text(r.evidence_ids)
         WITH ORDINALITY AS ref(evidence_id, position)
       JOIN prospect_evidence e
         ON e.id::text = ref.evidence_id
         AND e.prospect_id = r.prospect_id
         AND e.organization_id = r.organization_id
       WHERE r.prospect_id = $1::uuid
       AND r.organization_id = $2
       AND r.status = 'Completed'
       ORDER BY ref.position`,
      [prospectId, orgId]
    )

    res.set('Cache-Control', 'no-store')

    res.json({
      success: true,
      research: result.rows[0],
      evidence: evidence.rows
    })

  } catch (error) {

    console.error('Research fetch error:', error.code)

    res.status(500).json({
      success: false,
      message: 'Failed to fetch research'
    })
  }
})
// Generate Email Draft
app.post('/api/prospects/:id/draft', async (req, res) => {
  const { userId, orgId, orgRole } = getAuth(req)
  const prospectId = req.params.id

  if (!userId || !orgId || orgRole !== 'org:admin') {
    return res.status(403).json({
      success: false,
      message: 'Organization admin required'
    })
  }

  if (!isUUID(prospectId)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid prospect ID'
    })
  }

  const key = 'draft:' + orgId + ':' + prospectId

  if (activeLaunches.has(key)) {
    return res.status(409).json({
      success: false,
      message: 'Draft generation already requested'
    })
  }

  activeLaunches.add(key)

  try {
    const result = await pool.query(
      `SELECT p.id, r.status
       FROM prospects p
       JOIN prospect_research r
         ON r.prospect_id = p.id
         AND r.organization_id = p.organization_id
       WHERE p.id = $1::uuid
         AND p.organization_id = $2
         AND r.status = 'Completed'`,
      [prospectId, orgId]
    )

    if (!result.rows.length) {
      return res.status(400).json({
        success: false,
        message: 'Completed research required'
      })
    }

    const existing = await pool.query(
      `SELECT id FROM email_drafts
       WHERE prospect_id = $1::uuid
       AND organization_id = $2`,
      [prospectId, orgId]
    )

    if (existing.rows.length) {
      return res.status(409).json({
        success: false,
        message: 'A draft already exists'
      })
    }

    const url = new URL(process.env.N8N_DRAFT_WEBHOOK_URL)

    if (
      url.protocol !== 'https:' ||
      !url.pathname.includes('/webhook/') ||
      !process.env.N8N_RESEARCH_WEBHOOK_SECRET
    ) {
      return res.status(503).json({
        success: false,
        message: 'Invalid draft webhook configuration'
      })
    }

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.N8N_RESEARCH_WEBHOOK_SECRET
      },
      body: JSON.stringify({
        prospect_id: prospectId,
        organization_id: orgId
      }),
      signal: AbortSignal.timeout(15000),
      redirect: 'error'
    })

    if (!response.ok) {
      return res.status(502).json({
        success: false,
        message: `Draft workflow rejected: HTTP ${response.status}`
      })
    }

    res.status(202).json({
      success: true,
      message: 'Draft generation started'
    })

  } catch (error) {
    console.error('Draft generation error:', error.name)

    res.status(500).json({
      success: false,
      message: 'Could not confirm draft generation'
    })
  } finally {
    activeLaunches.delete(key)
  }
})


// Get Email Drafts
app.get('/api/drafts', async (req, res) => {
  const { userId, orgId } = getAuth(req)

  if (!userId || !orgId) {
    return res.status(403).json({
      success: false,
      message: 'Organization required'
    })
  }

  try {
    const result = await pool.query(
      `SELECT d.*, p.name AS prospect_name, p.website
       FROM email_drafts d
       JOIN prospects p
         ON p.id = d.prospect_id
         AND p.organization_id = d.organization_id
       WHERE d.organization_id = $1
       ORDER BY d.created_at DESC`,
      [orgId]
    )

    res.set('Cache-Control', 'no-store')

    res.json({
      success: true,
      drafts: result.rows
    })

  } catch (error) {
    console.error('Draft fetch error:', error.code)

    res.status(500).json({
      success: false,
      message: 'Failed to fetch email drafts'
    })
  }
})
// Edit Email Draft
app.patch('/api/drafts/:id', async (req, res) => {
  const { userId, orgId, orgRole } = getAuth(req)
  const draftId = req.params.id

  if (!userId || !orgId || orgRole !== 'org:admin') {
    return res.status(403).json({
      success: false,
      message: 'Organization admin required'
    })
  }

  const { subject, body, version } = req.body || {}

  if (
    !isUUID(draftId) ||
    !Number.isSafeInteger(version) ||
    version < 1 ||
    typeof subject !== 'string' ||
    !subject.trim() ||
    subject.length > 200 ||
    /[\r\n]/.test(subject) ||
    typeof body !== 'string' ||
    !body.trim() ||
    body.length > 8000
  ) {
    return res.status(400).json({
      success: false,
      message: 'Invalid draft fields'
    })
  }

  try {
    const result = await pool.query(
      `WITH previous AS (
        UPDATE email_drafts d
        SET status = 'Superseded',
            updated_at = NOW()
        WHERE d.id = $1::uuid
          AND d.organization_id = $2
          AND d.version = $3
          AND d.status = 'Draft'
          AND jsonb_array_length(d.claim_evidence) > 0
          AND NOT EXISTS (
            SELECT 1
            FROM jsonb_array_elements(d.claim_evidence) AS e
            WHERE COALESCE(e->>'claim', '') = ''
               OR strpos($5::text, e->>'claim') = 0
          )
        RETURNING *
      )
      INSERT INTO email_drafts (
        prospect_id,
        organization_id,
        subject,
        body,
        evidence_ids,
        claim_evidence,
        status,
        version,
        edited_by
      )
      SELECT
        prospect_id,
        organization_id,
        $4,
        $5,
        evidence_ids,
        claim_evidence,
        'Draft',
        version + 1,
        $6
      FROM previous
      RETURNING *`,
      [
        draftId,
        orgId,
        version,
        subject.trim(),
        body.trim(),
        userId
      ]
    )

    if (!result.rows.length) {
      return res.status(409).json({
        success: false,
        message: 'Draft changed, is locked, or source quote was removed'
      })
    }

    res.json({
      success: true,
      message: 'New draft version saved',
      draft: result.rows[0]
    })

  } catch (error) {
    console.error('Draft edit error:', error.code)

    res.status(500).json({
      success: false,
      message: 'Failed to save draft'
    })
  }
})


// Approve or Reject Email Draft
app.post('/api/drafts/:id/review', async (req, res) => {
  const { userId, orgId, orgRole } = getAuth(req)
  const draftId = req.params.id

  if (!userId || !orgId || orgRole !== 'org:admin') {
    return res.status(403).json({
      success: false,
      message: 'Organization admin required'
    })
  }

  const {
    decision,
    version,
    review_note = '',
    evidence_verified = false
  } = req.body || {}

  if (
    !isUUID(draftId) ||
    !Number.isSafeInteger(version) ||
    version < 1 ||
    !['Approved', 'Rejected'].includes(decision) ||
    typeof review_note !== 'string' ||
    review_note.length > 2000 ||
    typeof evidence_verified !== 'boolean'
  ) {
    return res.status(400).json({
      success: false,
      message: 'Invalid review request'
    })
  }

  if (decision === 'Approved' && !evidence_verified) {
    return res.status(400).json({
      success: false,
      message: 'Verify all claims and source evidence first'
    })
  }

  try {
    const result = await pool.query(
      `WITH reviewed AS (
        UPDATE email_drafts d
        SET status = $4,
            updated_at = NOW()
        WHERE d.id = $1::uuid
          AND d.organization_id = $2
          AND d.version = $3
          AND d.status = 'Draft'
          AND (
            $4 = 'Rejected'
            OR (
              jsonb_array_length(d.claim_evidence) > 0
              AND d.body NOT ILIKE '%[Sender name]%'
              AND NOT EXISTS (
                SELECT 1
                FROM jsonb_array_elements(d.claim_evidence) AS e
                WHERE COALESCE(e->>'claim', '') = ''
                   OR strpos(d.body, e->>'claim') = 0
                   OR NOT EXISTS (
                     SELECT 1
                     FROM prospect_evidence pe
                     WHERE pe.id::text = e->>'evidence_id'
                       AND pe.prospect_id = d.prospect_id
                       AND pe.organization_id = d.organization_id
                       AND strpos(pe.excerpt, e->>'claim') > 0
                   )
              )
            )
          )
        RETURNING id, organization_id, version, status
      )
      INSERT INTO draft_approvals (
        draft_id,
        organization_id,
        draft_version,
        decision,
        reviewed_by,
        review_note,
        evidence_verified
      )
      SELECT
        id,
        organization_id,
        version,
        status,
        $5,
        $6,
        $7
      FROM reviewed
      RETURNING *`,
      [
        draftId,
        orgId,
        version,
        decision,
        userId,
        review_note.trim(),
        evidence_verified
      ]
    )

    if (!result.rows.length) {
      return res.status(409).json({
        success: false,
        message: 'Draft already reviewed, changed, or evidence/sender needs correction'
      })
    }

    res.json({
      success: true,
      message: `Draft ${decision.toLowerCase()} successfully`,
      approval: result.rows[0]
    })

  } catch (error) {
    console.error('Draft review error:', error.code)

    res.status(500).json({
      success: false,
      message: 'Failed to review draft'
    })
  }
})


// Get Approval History
app.get('/api/approvals', async (req, res) => {
  const { userId, orgId } = getAuth(req)

  if (!userId || !orgId) {
    return res.status(403).json({
      success: false,
      message: 'Organization required'
    })
  }

  try {
    const result = await pool.query(
      `SELECT
         a.*,
         d.subject,
         p.name AS prospect_name
       FROM draft_approvals a
       JOIN email_drafts d
         ON d.id = a.draft_id
         AND d.organization_id = a.organization_id
       JOIN prospects p
         ON p.id = d.prospect_id
         AND p.organization_id = d.organization_id
       WHERE a.organization_id = $1
       ORDER BY a.reviewed_at DESC`,
      [orgId]
    )

    res.set('Cache-Control', 'no-store')

    res.json({
      success: true,
      approvals: result.rows
    })

  } catch (error) {
    console.error('Approvals error:', error.code)

    res.status(500).json({
      success: false,
      message: 'Failed to fetch approvals'
    })
  }
})
// Get Suppression List
app.get('/api/suppressions', async (req, res) => {
  const { userId, orgId } = getAuth(req)

  if (!userId || !orgId) {
    return res.status(403).json({
      success: false,
      message: 'Organization required'
    })
  }

  try {
    const result = await pool.query(
      `SELECT *
       FROM suppression_entries
       WHERE organization_id = $1
       ORDER BY created_at DESC`,
      [orgId]
    )

    res.json({
      success: true,
      suppressions: result.rows
    })

  } catch (error) {
    console.error('Suppression fetch error:', error.code)

    res.status(500).json({
      success: false,
      message: 'Failed to fetch suppression list'
    })
  }
})


// Add Suppression Entry
app.post('/api/suppressions', async (req, res) => {
  const { userId, orgId, orgRole } = getAuth(req)

  if (!userId || !orgId || orgRole !== 'org:admin') {
    return res.status(403).json({
      success: false,
      message: 'Organization admin required'
    })
  }

  const {
    kind,
    value,
    reason = 'Do not contact'
  } = req.body || {}

  if (
    !['email', 'domain'].includes(kind) ||
    typeof value !== 'string' ||
    typeof reason !== 'string' ||
    reason.length > 500
  ) {
    return res.status(400).json({
      success: false,
      message: 'Invalid suppression entry'
    })
  }

  const normalized = value.trim().toLowerCase()

  const validDomain =
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/

  const validEmail =
    /^[^\s@]+@[^\s@]+$/

  const domain = kind === 'email'
    ? normalized.split('@')[1]
    : normalized

  if (
    !normalized ||
    normalized.length > 254 ||
    !validDomain.test(domain || '') ||
    (kind === 'email' && !validEmail.test(normalized))
  ) {
    return res.status(400).json({
      success: false,
      message: 'Enter a valid email or domain'
    })
  }

  try {
    await pool.query(
      `INSERT INTO organizations (id, name)
       VALUES ($1, $2)
       ON CONFLICT (id) DO NOTHING`,
      [orgId, 'Workspace ' + orgId]
    )

    const result = await pool.query(
      `INSERT INTO suppression_entries (
         organization_id,
         kind,
         value,
         reason,
         source,
         created_by
       )
       VALUES ($1, $2, $3, $4, 'Manual', $5)
       ON CONFLICT (organization_id, kind, value)
       DO NOTHING
       RETURNING *`,
      [
        orgId,
        kind,
        normalized,
        reason.trim() || 'Do not contact',
        userId
      ]
    )

    if (!result.rows.length) {
      return res.status(409).json({
        success: false,
        message: 'Entry already suppressed'
      })
    }

    res.status(201).json({
      success: true,
      message: 'Suppression entry added',
      suppression: result.rows[0]
    })

  } catch (error) {
    console.error('Suppression insert error:', error.code)

    res.status(500).json({
      success: false,
      message: 'Failed to add suppression entry'
    })
  }
})


// Remove Manual Suppression Entry
app.delete('/api/suppressions/:id', async (req, res) => {
  const { userId, orgId, orgRole } = getAuth(req)

  if (!userId || !orgId || orgRole !== 'org:admin') {
    return res.status(403).json({
      success: false,
      message: 'Organization admin required'
    })
  }

  if (!isUUID(req.params.id)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid suppression ID'
    })
  }

  try {
    const result = await pool.query(
      `DELETE FROM suppression_entries
       WHERE id = $1::uuid
         AND organization_id = $2
         AND source = 'Manual'
       RETURNING id`,
      [req.params.id, orgId]
    )

    if (!result.rows.length) {
      return res.status(404).json({
        success: false,
        message: 'Entry not found or protected from removal'
      })
    }

    res.json({
      success: true,
      message: 'Manual suppression removed'
    })

  } catch (error) {
    console.error('Suppression delete error:', error.code)

    res.status(500).json({
      success: false,
      message: 'Failed to remove suppression entry'
    })
  }
})
// Test Email Sending
app.post('/api/drafts/:id/test-send', async (req, res) => {
  const { userId, orgId, orgRole } = getAuth(req)
  const draftId = req.params.id

  if (!userId || !orgId || orgRole !== 'org:admin') {
    return res.status(403).json({
      success: false,
      message: 'Organization admin required'
    })
  }

  if (!isUUID(draftId)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid draft ID'
    })
  }

  const recipient = 'delivered@resend.dev'

  if (
    process.env.EMAIL_MODE !== 'Test' ||
    process.env.EMAIL_TEST_TO !== recipient ||
    !process.env.RESEND_API_KEY ||
    !process.env.EMAIL_FROM
  ) {
    return res.status(503).json({
      success: false,
      message: 'Test email provider is not configured'
    })
  }

  let client
  let draft
  let send

  try {
    client = await pool.connect()

    await client.query('BEGIN')

    await client.query(
      `SELECT pg_advisory_xact_lock(
        hashtextextended($1::text, 0)
      )`,
      [orgId]
    )

    const result = await client.query(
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
         AND a.evidence_verified = TRUE`,
      [draftId, orgId]
    )

    if (!result.rows.length) {
      await client.query('ROLLBACK')

      return res.status(403).json({
        success: false,
        message: 'Approved draft required'
      })
    }

    draft = result.rows[0]

    let companyDomain

    try {
      const website = new URL(draft.website)

      if (!['http:', 'https:'].includes(website.protocol)) {
        throw new Error('Invalid website')
      }

      companyDomain = website.hostname
        .toLowerCase()
        .replace(/\.$/, '')

    } catch {
      await client.query('ROLLBACK')

      return res.status(400).json({
        success: false,
        message: 'Company domain could not be verified'
      })
    }

    const suppressed = await client.query(
      `SELECT id
       FROM suppression_entries
       WHERE organization_id = $1
         AND (
           (kind = 'email' AND value = $2)
           OR
           (
             kind = 'domain'
             AND (
               value = 'resend.dev'
               OR value = $3
               OR RIGHT($3, LENGTH(value) + 1)
                    = '.' || value
             )
           )
         )
       LIMIT 1`,
      [orgId, recipient, companyDomain]
    )

    if (suppressed.rows.length) {
      await client.query('ROLLBACK')

      return res.status(403).json({
        success: false,
        message: 'Sending blocked by suppression list'
      })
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

    const counts = limits.rows[0]

    if (counts.minute_count >= 3 || counts.day_count >= 10) {
      await client.query('ROLLBACK')

      return res.status(429).json({
        success: false,
        message: 'Email rate limit reached'
      })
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
       VALUES ($1,$2,$3,$4,'Test','Sending',$5)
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

      return res.status(409).json({
        success: false,
        message: 'Test send already recorded for this draft'
      })
    }

    send = inserted.rows[0]

    await client.query('COMMIT')

  } catch (error) {
    if (client) {
      await client.query('ROLLBACK').catch(() => {})
    }

    console.error('Send preparation error:', error.code)

    return res.status(500).json({
      success: false,
      message: 'Failed to prepare test email'
    })

  } finally {
    client?.release()
  }

  let status = 'Unknown'
  let providerId = null
  let errorMessage = null

  try {
    const response = await fetch(
      'https://api.resend.com/emails',
      {
        method: 'POST',

        headers: {
          Authorization:
            `Bearer ${process.env.RESEND_API_KEY}`,

          'Content-Type': 'application/json',

          'Idempotency-Key': `prospectiq-test-${send.id}`
        },

        body: JSON.stringify({
          from: process.env.EMAIL_FROM,
          to: [recipient],
          subject: `[TEST] ${draft.subject}`,
          text: `TEST EMAIL - ProspectIQ AI\n\n${draft.body}`
        }),

        signal: AbortSignal.timeout(15000),
        redirect: 'error'
      }
    )

    const data = await response.json()

    if (response.ok && data.id) {
      status = 'Sent'
      providerId = data.id
    } else {
      status =
        response.status >= 500 ||
        response.status === 408 ||
        response.status === 409
          ? 'Unknown'
          : 'Failed'

      errorMessage = `Provider HTTP ${response.status}`
    }

  } catch (error) {
    errorMessage = 'Could not confirm provider response'
  }

  try {
    await pool.query(
      `UPDATE email_sends
       SET status = $1,
           provider_message_id = $2,
           error_message = $3,
           sent_at = CASE
             WHEN $1 = 'Sent' THEN NOW()
             ELSE NULL
           END
       WHERE id = $4::uuid
         AND organization_id = $5`,
      [
        status,
        providerId,
        errorMessage,
        send.id,
        orgId
      ]
    )

  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Provider result could not be recorded. Do not retry blindly.'
    })
  }

  if (status !== 'Sent') {
    return res.status(502).json({
      success: false,
      message: errorMessage || 'Test delivery not confirmed'
    })
  }

  res.json({
    success: true,
    message: 'Test email accepted by Resend',
    send_id: send.id,
    provider_message_id: providerId
  })
})


// Email Send History
app.get('/api/sends', async (req, res) => {
  const { userId, orgId } = getAuth(req)

  if (!userId || !orgId) {
    return res.status(403).json({
      success: false,
      message: 'Organization required'
    })
  }

  try {
    const result = await pool.query(
      `SELECT
         s.id,
         s.recipient_email,
         s.mode,
         s.status,
         s.provider_message_id,
         s.error_message,
         s.created_at,
         s.sent_at,
         d.subject,
         p.name AS prospect_name
       FROM email_sends s
       JOIN email_drafts d
         ON d.id = s.draft_id
         AND d.organization_id = s.organization_id
       JOIN prospects p
         ON p.id = d.prospect_id
         AND p.organization_id = d.organization_id
       WHERE s.organization_id = $1
       ORDER BY s.created_at DESC`,
      [orgId]
    )

    res.json({
      success: true,
      sends: result.rows
    })

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to fetch send history'
    })
  }
})

// Get Run History
app.get('/api/run-history', async (req, res) => {
  const { userId, orgId } = getAuth(req)

  if (!userId || !orgId) {
    return res.status(403).json({
      success: false,
      message: 'Organization required'
    })
  }

  try {
    const result = await pool.query(
      `SELECT *
       FROM run_events
       WHERE organization_id = $1
       ORDER BY occurred_at DESC, id DESC
       LIMIT 200`,
      [orgId]
    )

    res.json({
      success: true,
      events: result.rows
    })

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to fetch run history'
    })
  }
})
// Dashboard Analytics
app.get('/api/analytics', async (req, res) => {
  const { userId, orgId } = getAuth(req)

  if (!userId || !orgId) {
    return res.status(403).json({
      success: false,
      message: 'Organization required'
    })
  }

  try {
    const result = await pool.query(
      `SELECT

        (SELECT COUNT(*)::integer
         FROM campaigns
         WHERE organization_id = $1
        ) AS total_campaigns,

        (SELECT COUNT(*)::integer
         FROM campaigns
         WHERE organization_id = $1
         AND status = 'Completed'
        ) AS completed_campaigns,

        (SELECT COUNT(*)::integer
         FROM prospects
         WHERE organization_id = $1
        ) AS total_prospects,

        (SELECT COUNT(*)::integer
         FROM prospects
         WHERE organization_id = $1
         AND NULLIF(TRIM(name), '') IS NOT NULL
         AND website ~* '^https?://'
        ) AS prospects_with_website,

        (SELECT COUNT(*)::integer
         FROM prospect_research
         WHERE organization_id = $1
         AND status = 'Completed'
        ) AS researched_prospects,

        (SELECT COUNT(*)::integer
         FROM prospect_research
         WHERE organization_id = $1
         AND status = 'Completed'
         AND fit_score >= 75
        ) AS qualified_prospects,

        (SELECT COUNT(*)::integer
         FROM email_drafts
         WHERE organization_id = $1
         AND status = 'Draft'
        ) AS pending_approvals,

        (SELECT COUNT(*)::integer
         FROM email_drafts
         WHERE organization_id = $1
         AND status = 'Approved'
        ) AS approved_drafts,

        (SELECT COUNT(*)::integer
         FROM email_drafts
         WHERE organization_id = $1
         AND status = 'Rejected'
        ) AS rejected_drafts,

        (SELECT COUNT(*)::integer
         FROM email_sends
         WHERE organization_id = $1
         AND status = 'Sent'
         AND mode = 'Test'
        ) AS test_emails,

        (SELECT COUNT(*)::integer
         FROM email_sends
         WHERE organization_id = $1
         AND status = 'Sent'
         AND mode = 'Live'
        ) AS live_emails,

        (SELECT COUNT(DISTINCT s.draft_id)::integer
         FROM email_sends s
         JOIN email_drafts d
           ON d.id = s.draft_id
           AND d.organization_id = s.organization_id
         WHERE s.organization_id = $1
         AND s.status = 'Sent'
         AND s.mode = 'Live'
         AND d.status = 'Approved'
        ) AS live_sent_drafts,

        (SELECT COUNT(*)::integer
         FROM suppression_entries
         WHERE organization_id = $1
        ) AS suppressed_entries`,
      [orgId]
    )

    const m = result.rows[0]
    const outcomeResult = await pool.query(
  `SELECT
     COUNT(*) FILTER (
       WHERE s.mode = 'Live'
       AND o.replied_at IS NOT NULL
     )::integer AS live_replies,

     COUNT(*) FILTER (
       WHERE s.mode = 'Live'
       AND o.meeting_booked_at IS NOT NULL
     )::integer AS live_meetings,

     COUNT(*) FILTER (
       WHERE s.mode = 'Test'
       AND o.replied_at IS NOT NULL
     )::integer AS test_replies,

     COUNT(*) FILTER (
       WHERE s.mode = 'Test'
       AND o.meeting_booked_at IS NOT NULL
     )::integer AS test_meetings

   FROM email_outcomes o
   JOIN email_sends s
     ON s.id = o.send_id
     AND s.organization_id = o.organization_id
   WHERE o.organization_id = $1
   AND s.status = 'Sent'`,
  [orgId]
)

const outcomes = outcomeResult.rows[0]

    const percentage = (value, total) =>
      total > 0
        ? Number(((value / total) * 100).toFixed(1))
        : null

    res.json({
      success: true,
      analytics: {
        ...m,

        enrichment_coverage: percentage(
          m.researched_prospects,
          m.total_prospects
        ),

        icp_match_rate: percentage(
          m.qualified_prospects,
          m.researched_prospects
        ),

        approved_to_sent_ratio: percentage(
          m.live_sent_drafts,
          m.approved_drafts
        ),

       reply_rate: percentage(
  outcomes.live_replies,
  m.live_emails
),

meetings_booked: outcomes.live_meetings,
test_replies: outcomes.test_replies,
test_meetings: outcomes.test_meetings
      }
    })

  } catch (error) {
    console.error('Analytics error:', error.code)

    res.status(500).json({
      success: false,
      message: 'Failed to fetch analytics'
    })
  }
})
const { randomBytes, createHash } = require('node:crypto')


// Generate Test Unsubscribe Link
app.post('/api/unsubscribe/test-link', async (req, res) => {
  const { userId, orgId, orgRole } = getAuth(req)

  if (!userId || !orgId || orgRole !== 'org:admin') {
    return res.status(403).json({
      success: false,
      message: 'Organization admin required'
    })
  }

  if (process.env.EMAIL_MODE !== 'Test') {
    return res.status(403).json({
      success: false,
      message: 'Test mode required'
    })
  }

  try {
    const token = randomBytes(32).toString('hex')

    const hash = createHash('sha256')
      .update(token)
      .digest('hex')

    await pool.query(
      `INSERT INTO unsubscribe_tokens (
         organization_id,
         recipient_email,
         token_hash,
         mode
       )
       VALUES ($1, $2, $3, 'Test')`,
      [
        orgId,
        'unsubscribe-test@example.com',
        hash
      ]
    )

    res.set('Cache-Control', 'no-store')

    res.json({
      success: true,
      url: `${(process.env.BACKEND_URL || `http://127.0.0.1:${process.env.PORT || 5000}`).replace(/\/+$/, '')}/unsubscribe/${token}`
    })

  } catch (error) {
    console.error('Unsubscribe token error:', error.code)

    res.status(500).json({
      success: false,
      message: 'Failed to generate unsubscribe link'
    })
  }
})


// Public Unsubscribe Confirmation Page
app.get('/unsubscribe/:token', (req, res) => {
  const token = req.params.token

  if (!/^[a-f0-9]{64}$/.test(token)) {
    return res.status(400).send('Invalid unsubscribe link')
  }

  res.set({
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy':
      "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'"
  })

  res.send(`
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="UTF-8">
        <title>Unsubscribe - ProspectIQ AI</title>
      </head>

      <body style="
        background:#eef2f7;
        font-family:Arial,sans-serif;
        padding:50px;
      ">

        <div style="
          max-width:500px;
          margin:auto;
          padding:35px;
          background:white;
          border-radius:14px;
          text-align:center;
        ">

          <h1>ProspectIQ AI</h1>

          <h2>Unsubscribe</h2>

          <p>
            Confirm that you no longer wish
            to receive outreach emails.
          </p>

          <form method="POST"
                action="/unsubscribe/${token}">

            <button style="
              background:#dc2626;
              color:white;
              padding:14px 25px;
              border:0;
              border-radius:8px;
              cursor:pointer;
            ">
              Confirm Unsubscribe
            </button>

          </form>

        </div>

      </body>
    </html>
  `)
})


// Process Unsubscribe
app.post('/unsubscribe/:token', async (req, res) => {
  const token = req.params.token

  res.set({
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer'
  })

  if (!/^[a-f0-9]{64}$/.test(token)) {
    return res.status(400).send('Invalid unsubscribe link')
  }

  try {
    const hash = createHash('sha256')
      .update(token)
      .digest('hex')

    const result = await pool.query(
      `WITH target AS (
         UPDATE unsubscribe_tokens
         SET used_at = COALESCE(used_at, NOW())
         WHERE token_hash = $1
         AND mode IN ('Test', 'Live')
         
         RETURNING organization_id, recipient_email
       )
       INSERT INTO suppression_entries (
         organization_id,
         kind,
         value,
         reason,
         source
       )
       SELECT
         organization_id,
         'email',
         recipient_email,
         'Recipient opted out',
         'Unsubscribe'
       FROM target
       ON CONFLICT (organization_id, kind, value)
       DO UPDATE SET
         source = CASE
           WHEN suppression_entries.source = 'Manual'
           THEN 'Unsubscribe'
           ELSE suppression_entries.source
         END,
         reason = CASE
           WHEN suppression_entries.source = 'Manual'
           THEN 'Recipient opted out'
           ELSE suppression_entries.reason
         END
       RETURNING id`,
      [hash]
    )

    if (!result.rows.length) {
      return res.status(404).send('Invalid unsubscribe link')
    }

    res.send(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Unsubscribed</title>
        </head>

        <body style="
          background:#eef2f7;
          font-family:Arial,sans-serif;
          padding:50px;
          text-align:center;
        ">

          <h1 style="color:#16a34a;">
            Successfully Unsubscribed
          </h1>

          <p>
            Your email has been added
            to the suppression list.
          </p>

        </body>
      </html>
    `)

  } catch (error) {
    console.error('Unsubscribe error:', error.code)

    res.status(500).send(
      'Unable to process unsubscribe request'
    )
  }
})
// Get Email Outcomes
app.get('/api/email-outcomes', async (req, res) => {
  const { userId, orgId } = getAuth(req)

  if (!userId || !orgId) {
    return res.status(403).json({
      success: false,
      message: 'Organization required'
    })
  }

  try {
    const result = await pool.query(
      `SELECT
         s.id AS send_id,
         s.recipient_email,
         s.mode,
         s.status,
         s.sent_at,
         p.name AS prospect_name,
         d.subject,
         o.replied_at,
         o.meeting_booked_at,
         o.notes
       FROM email_sends s
       JOIN email_drafts d
         ON d.id = s.draft_id
         AND d.organization_id = s.organization_id
       JOIN prospects p
         ON p.id = d.prospect_id
         AND p.organization_id = d.organization_id
       LEFT JOIN email_outcomes o
         ON o.send_id = s.id
         AND o.organization_id = s.organization_id
       WHERE s.organization_id = $1
       ORDER BY s.created_at DESC`,
      [orgId]
    )

    res.json({
      success: true,
      outcomes: result.rows
    })

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to fetch email outcomes'
    })
  }
})


// Record Reply or Meeting
app.post('/api/sends/:id/outcome', async (req, res) => {
  const { userId, orgId, orgRole } = getAuth(req)

  if (!userId || !orgId || orgRole !== 'org:admin') {
    return res.status(403).json({
      success: false,
      message: 'Organization admin required'
    })
  }

  const { action, notes = '' } = req.body || {}

  if (
    !isUUID(req.params.id) ||
    !['Replied', 'MeetingBooked'].includes(action) ||
    typeof notes !== 'string' ||
    notes.length > 2000
  ) {
    return res.status(400).json({
      success: false,
      message: 'Invalid outcome request'
    })
  }

  try {
    const result = await pool.query(
      `INSERT INTO email_outcomes (
         organization_id,
         send_id,
         replied_at,
         meeting_booked_at,
         notes,
         recorded_by
       )
       SELECT
         organization_id,
         id,
         CASE WHEN $3 = 'Replied' THEN NOW() END,
         CASE WHEN $3 = 'MeetingBooked' THEN NOW() END,
         $4,
         $5
       FROM email_sends
       WHERE id = $1::uuid
         AND organization_id = $2
         AND status = 'Sent'
       ON CONFLICT (send_id)
       DO UPDATE SET
         replied_at = COALESCE(
           email_outcomes.replied_at,
           EXCLUDED.replied_at
         ),
         meeting_booked_at = COALESCE(
           email_outcomes.meeting_booked_at,
           EXCLUDED.meeting_booked_at
         ),
         notes = EXCLUDED.notes,
         recorded_by = EXCLUDED.recorded_by,
         updated_at = NOW()
       WHERE email_outcomes.organization_id =
             EXCLUDED.organization_id
       RETURNING *`,
      [
        req.params.id,
        orgId,
        action,
        notes.trim(),
        userId
      ]
    )

    if (!result.rows.length) {
      return res.status(404).json({
        success: false,
        message: 'Completed send record required'
      })
    }

    res.json({
      success: true,
      message: 'Outcome recorded successfully',
      outcome: result.rows[0]
    })

  } catch (error) {
    console.error('Outcome error:', error.code)

    res.status(500).json({
      success: false,
      message: 'Failed to record outcome'
    })
  }
})

// Start Server
const PORT = process.env.PORT || 5000

if (!process.env.VERCEL) {
  app.listen(PORT, '127.0.0.1', () => {
    console.log(`Server running on http://localhost:${PORT}`)
  })
}

module.exports = app