import { useState, useEffect, useCallback } from 'react'

export default function RunHistory({ api }) {
  const [events, setEvents] = useState([])
  const [filter, setFilter] = useState('All')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadHistory = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const data = await api('/api/run-history')
      setEvents(data.events || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [api])

  useEffect(() => {
    loadHistory()
  }, [loadHistory])

  const labels = {
    campaigns: 'Campaign',
    prospect_research: 'Research',
    email_drafts: 'Email Draft',
    draft_approvals: 'Approval',
    email_sends: 'Email Sending',
    suppression_entries: 'Suppression'
  }

  const filtered = events.filter(event =>
    filter === 'All' || event.entity_type === filter
  )

  return (
    <section className="panel">

      <div className="panel-heading">
        <h2>Run History</h2>

        <button
          className="secondary"
          onClick={loadHistory}
          disabled={loading}
        >
          Refresh
        </button>
      </div>

      {error && (
        <p className="error-notice">{error}</p>
      )}

      <div className="cards">

        <div className="card">
          <p>Recent Events</p>
          <h2>{events.length}</h2>
        </div>

        <div className="card">
          <p>Successful Status Events</p>

          <h2 style={{ color: '#16a34a' }}>
            {events.filter(e =>
              ['Completed', 'Approved', 'Sent'].includes(e.status)
            ).length}
          </h2>
        </div>

        <div className="card">
          <p>Failed Events</p>

          <h2 style={{ color: '#dc2626' }}>
            {events.filter(e =>
              e.status === 'Failed'
            ).length}
          </h2>
        </div>

      </div>

      <select
        value={filter}
        onChange={e => setFilter(e.target.value)}
        style={{
          padding: '12px',
          borderRadius: '8px',
          margin: '20px 0'
        }}
      >
        <option value="All">All Events</option>

        {Object.entries(labels).map(([key, label]) => (
          <option key={key} value={key}>
            {label}
          </option>
        ))}
      </select>

      {loading && <p>Loading history...</p>}

      {!loading && filtered.length === 0 && (
        <p>No activity recorded yet.</p>
      )}

      <div style={{ overflowX: 'auto' }}>

        <table style={{ width: '100%' }}>

          <thead>
            <tr>
              <th>Module</th>
              <th>Event</th>
              <th>Status</th>
              <th>Mode</th>
              <th>Reference ID</th>
              <th>Date & Time</th>
            </tr>
          </thead>

          <tbody>

            {filtered.map(event => (
              <tr key={event.id}>

                <td>
                  {labels[event.entity_type] ||
                    event.entity_type}
                </td>

                <td>{event.event_action}</td>

                <td>{event.status || '—'}</td>

                <td>{event.metadata?.mode || '—'}</td>

                <td title={event.entity_id}>
                  {event.entity_id.slice(0, 8)}...
                </td>

                <td>
                  {new Date(
                    event.occurred_at
                  ).toLocaleString()}
                </td>

              </tr>
            ))}

          </tbody>

        </table>

      </div>

    </section>
  )
}