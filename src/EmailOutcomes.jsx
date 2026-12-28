import { useState, useEffect, useCallback } from 'react'

export default function EmailOutcomes({ api, isAdmin }) {
  const [outcomes, setOutcomes] = useState([])
  const [notes, setNotes] = useState({})
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const loadOutcomes = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const data = await api('/api/email-outcomes')
      setOutcomes(data.outcomes || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [api])

  useEffect(() => {
    loadOutcomes()
  }, [loadOutcomes])

  async function recordOutcome(item, action) {
    setBusy(true)
    setError('')
    setMessage('')

    try {
      await api(`/api/sends/${item.send_id}/outcome`, {
        method: 'POST',
        body: JSON.stringify({
          action,
          notes: notes[item.send_id] ?? item.notes ?? ''
        })
      })

      await loadOutcomes()

      setMessage(
        action === 'Replied'
          ? 'Reply recorded successfully.'
          : 'Meeting recorded successfully.'
      )

    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="panel">

      <div className="panel-heading">
        <h2>Email Send History & Outcomes</h2>

        <button
          className="secondary"
          onClick={loadOutcomes}
          disabled={loading || busy}
        >
          Refresh
        </button>
      </div>

      {error && (
        <p className="error-notice">{error}</p>
      )}

      {message && (
        <p className="success-notice">{message}</p>
      )}

      {loading && <p>Loading send history...</p>}

      {!loading && !outcomes.length && (
        <p>No email sends recorded yet.</p>
      )}

      {outcomes.map(item => (
        <div
          className="campaign-item"
          key={item.send_id}
        >

          <h3>{item.prospect_name}</h3>

          <p><strong>Subject:</strong> {item.subject}</p>
          <p>Recipient: {item.recipient_email}</p>
          <p>Mode: {item.mode}</p>
          <p>Status: {item.status}</p>

          <p>
            Reply: {
              item.replied_at
                ? 'Recorded'
                : 'Not recorded'
            }
          </p>

          <p>
            Meeting: {
              item.meeting_booked_at
                ? 'Booked'
                : 'Not recorded'
            }
          </p>

          {item.mode === 'Test' && (
            <p style={{ color: '#d97706' }}>
              Simulated test record — excluded from live metrics.
            </p>
          )}

          {isAdmin && item.status === 'Sent' && (
            <>

              <textarea
                rows={3}
                placeholder="Add outcome notes..."
                maxLength={2000}
                value={notes[item.send_id] ?? item.notes ?? ''}
                onChange={e => setNotes(previous => ({
                  ...previous,
                  [item.send_id]: e.target.value
                }))}
                style={{
                  width: '100%',
                  padding: '12px',
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  boxSizing: 'border-box'
                }}
              />

              <div style={{
                display: 'flex',
                gap: '12px',
                marginTop: '12px'
              }}>

                <button
                  className="primary"
                  disabled={busy || Boolean(item.replied_at)}
                  onClick={() => recordOutcome(item, 'Replied')}
                >
                  Mark as Replied
                </button>

                <button
                  className="primary"
                  style={{ background: '#16a34a' }}
                  disabled={busy || Boolean(item.meeting_booked_at)}
                  onClick={() => recordOutcome(item, 'MeetingBooked')}
                >
                  Mark Meeting Booked
                </button>

              </div>

            </>
          )}

        </div>
      ))}

    </section>
  )
}