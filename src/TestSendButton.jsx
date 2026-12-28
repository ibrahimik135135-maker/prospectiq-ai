import { useState } from 'react'

export default function TestSendButton({ api, draft, isAdmin }) {
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  if (!isAdmin || draft.status !== 'Approved') {
    return null
  }

  async function sendTest() {
    if (!window.confirm(
      'Send a simulated test email through Resend?'
    )) {
      return
    }

    setLoading(true)
    setError('')
    setMessage('')

    try {
      const data = await api(
        `/api/drafts/${draft.id}/test-send`,
        { method: 'POST' }
      )

      setMessage(data.message)

    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{
      padding: '20px',
      border: '1px solid #e2e8f0',
      borderRadius: '10px',
      marginTop: '24px'
    }}>

      <h3>Email Sending — Test Mode</h3>

      <p>Recipient: delivered@resend.dev</p>

      <p>No email will be sent to the actual prospect.</p>

      <button
        className="primary"
        style={{ background: '#16a34a' }}
        onClick={sendTest}
        disabled={loading || Boolean(message)}
      >
        {loading
          ? 'Sending Test Email...'
          : message
            ? 'Test Email Accepted'
            : 'Send Test Email'}
      </button>

      {message && (
        <p className="success-notice">{message}</p>
      )}

      {error && (
        <p className="error-notice">{error}</p>
      )}

    </div>
  )
}