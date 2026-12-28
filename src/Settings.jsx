import { useState } from 'react'

export default function Settings({ api, isAdmin }) {
  const [link, setLink] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function generateTestLink() {
    setLoading(true)
    setError('')
    setLink('')

    try {
      const data = await api('/api/unsubscribe/test-link', {
        method: 'POST'
      })

      setLink(data.url)

    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="panel">

      <h2>Workspace Settings</h2>

      <div className="campaign-item">

        <h3>Email Configuration</h3>

        <p>Provider: Resend</p>
        <p>Sending Mode: Test</p>
        <p>Live Sending: Disabled</p>
        <p>Test Recipient: delivered@resend.dev</p>
        <p>Approval Required: Yes</p>
        <p>Rate Limit: 3 per minute / 10 per day</p>

      </div>

      <div className="campaign-item">

        <h3>Unsubscribe Testing</h3>

        <p>
          Test recipient: unsubscribe-test@example.com
        </p>

        {isAdmin && (
          <button
            className="primary"
            onClick={generateTestLink}
            disabled={loading}
          >
            {loading
              ? 'Generating...'
              : 'Generate Test Unsubscribe Link'}
          </button>
        )}

        {error && (
          <p className="error-notice">{error}</p>
        )}

        {link && (
          <div style={{ marginTop: '20px' }}>

            <p className="success-notice">
              Test unsubscribe link generated.
            </p>

            <a
              href={link}
              target="_blank"
              rel="noopener noreferrer"
            >
              Open Unsubscribe Page
            </a>

          </div>
        )}

      </div>

    </section>
  )
}