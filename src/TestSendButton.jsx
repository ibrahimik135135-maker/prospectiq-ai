import { useEffect, useRef, useState } from 'react'

const panelStyle = {
  padding: '20px',
  border: '1px solid #e2e8f0',
  borderRadius: '10px',
  marginTop: '24px'
}

export default function TestSendButton({ api, draft, isAdmin }) {
  const approved = isAdmin && draft.status === 'Approved'
  const [testLoading, setTestLoading] = useState(false)
  const [testMessage, setTestMessage] = useState('')
  const [testError, setTestError] = useState('')

  const [enabled, setEnabled] = useState(false)
  const [checking, setChecking] = useState(true)
  const [recipient, setRecipient] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [gmailLoading, setGmailLoading] = useState(false)
  const [gmailMessage, setGmailMessage] = useState('')
  const [gmailError, setGmailError] = useState('')
  const [attempted, setAttempted] = useState(false)
  const sendLock = useRef(false)

  useEffect(() => {
    if (!approved) return
    let current = true
    setChecking(true)
    api('/api/gmail-send/config')
      .then(data => {
        if (current) setEnabled(data.enabled === true)
      })
      .catch(() => {
        if (current) setEnabled(false)
      })
      .finally(() => {
        if (current) setChecking(false)
      })
    return () => { current = false }
  }, [api, approved])

  if (!approved) return null

  async function sendTest() {
    if (!window.confirm('Send a simulated test email through Resend?')) return
    setTestLoading(true)
    setTestError('')
    setTestMessage('')
    try {
      const data = await api(`/api/drafts/${draft.id}/test-send`, { method: 'POST' })
      setTestMessage(data.message)
    } catch (err) {
      setTestError(err.message || 'Test send failed')
    } finally {
      setTestLoading(false)
    }
  }

  async function sendGmail(event) {
    event.preventDefault()
    const email = recipient.trim().toLowerCase()
    if (!enabled || !confirmed || !email || attempted || sendLock.current) return
    if (!window.confirm(`Send a REAL email to ${email}? Only send to an authorized recipient.`)) return

    sendLock.current = true
    setAttempted(true)
    setGmailLoading(true)
    setGmailError('')
    setGmailMessage('')
    try {
      const data = await api(`/api/drafts/${draft.id}/gmail-send`, {
        method: 'POST',
        body: JSON.stringify({
          recipient_email: email,
          recipient_permission_confirmed: true
        })
      })
      setGmailMessage(data.message || 'Gmail accepted the email')
    } catch (err) {
      setGmailError(err.message || 'Sending status could not be confirmed. Check Run History and Gmail Sent before trying again.')
    } finally {
      setGmailLoading(false)
    }
  }

  return (
    <>
      <div style={panelStyle}>
        <h3>Email Sending — Test Mode</h3>
        <p>Recipient: delivered@resend.dev</p>
        <p>No email will be sent to the actual prospect.</p>
        <button type="button" className="primary" style={{ background: '#16a34a' }}
          onClick={sendTest} disabled={testLoading || gmailLoading || Boolean(testMessage)}>
          {testLoading ? 'Sending Test Email...' : testMessage ? 'Test Email Accepted' : 'Send Test Email'}
        </button>
        {testMessage && <p className="success-notice">{testMessage}</p>}
        {testError && <p className="error-notice">{testError}</p>}
      </div>

      <div style={panelStyle}>
        <h3>Email Sending — Gmail</h3>
        {checking ? (
          <p>Checking Gmail configuration...</p>
        ) : !enabled ? (
          <p>Gmail sending is not enabled for this workspace.</p>
        ) : (
          <form onSubmit={sendGmail}>
            <p>This sends a real email through the authorized Gmail account.</p>
            <label htmlFor="gmail-recipient">Authorized recipient email</label>
            <input
              id="gmail-recipient"
              type="email"
              placeholder="Enter an authorized email address"
              value={recipient}
              onChange={event => {
                setRecipient(event.target.value)
                setConfirmed(false)
              }}
              maxLength={254}
              required
              disabled={attempted || gmailLoading}
              style={{ display: 'block', width: '100%', margin: '10px 0 16px' }}
            />
            <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', margin: '12px 0 16px' }}>
              <input
                type="checkbox"
                checked={confirmed}
                onChange={event => setConfirmed(event.target.checked)}
                required
                disabled={attempted || gmailLoading}
              />
              <span>I confirm that this recipient is authorized to receive this email and I have reviewed the approved message.</span>
            </label>
            <button
              type="submit"
              className="primary"
              disabled={!confirmed || !recipient.trim() || attempted || gmailLoading || testLoading}
            >
              {gmailLoading ? 'Sending via Gmail...' : gmailMessage ? 'Gmail Email Accepted' : attempted ? 'Check Sending Status' : 'Send Real Email'}
            </button>
            {gmailMessage && <p className="success-notice">{gmailMessage}. Check Gmail Sent and Run History.</p>}
            {gmailError && <p className="error-notice">{gmailError}</p>}
            {attempted && !gmailLoading && !gmailMessage && (
              <p>Do not resend blindly. Review Run History and Gmail Sent first.</p>
            )}
          </form>
        )}
      </div>
    </>
  )
}
