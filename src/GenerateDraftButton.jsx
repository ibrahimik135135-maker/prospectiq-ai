import { useState } from 'react'

export default function GenerateDraftButton({
  api,
  prospectId,
  isAdmin
}) {
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function generateDraft() {
    setLoading(true)
    setMessage('')
    setError('')

    try {
      await api(`/api/prospects/${prospectId}/draft`, {
        method: 'POST'
      })

      setMessage(
        'Draft generation started. Check Email Drafts after a few seconds.'
      )
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  if (!isAdmin) return null

  return (
    <div style={{ marginTop: '24px' }}>

      <button
        className="primary"
        onClick={generateDraft}
        disabled={loading || Boolean(message)}
        style={{ width: '100%', padding: '14px' }}
      >
        {loading
          ? 'Generating Email Draft...'
          : message
            ? 'Draft Requested'
            : 'Generate AI Email Draft'}
      </button>

      {message && (
        <p style={{ color: '#15803d' }}>
          {message}
        </p>
      )}

      {error && (
        <p style={{ color: '#b91c1c' }}>
          {error}
        </p>
      )}

    </div>
  )
}