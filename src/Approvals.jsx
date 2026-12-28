import { useState, useEffect, useCallback } from 'react'

export default function Approvals({ api, onOpenDrafts }) {
  const [approvals, setApprovals] = useState([])
  const [pending, setPending] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadApprovals = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const [history, drafts] = await Promise.all([
        api('/api/approvals'),
        api('/api/drafts')
      ])

      setApprovals(history.approvals || [])

      setPending(
        (drafts.drafts || []).filter(
          draft => draft.status === 'Draft'
        )
      )

    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [api])

  useEffect(() => {
    loadApprovals()
  }, [loadApprovals])

  const approved = approvals.filter(
    item => item.decision === 'Approved'
  ).length

  const rejected = approvals.filter(
    item => item.decision === 'Rejected'
  ).length

  return (
    <section className="panel">

      <div className="panel-heading">
        <h2>Approval Management</h2>

        <button
          className="secondary"
          onClick={loadApprovals}
          disabled={loading}
        >
          Refresh
        </button>
      </div>

      {error && (
        <p className="error-notice">{error}</p>
      )}

      {loading && <p>Loading approvals...</p>}

      <div className="cards">

        <div className="card">
          <p>Pending Approvals</p>
          <h2>{pending.length}</h2>
        </div>

        <div className="card">
          <p>Approved</p>
          <h2 style={{ color: '#16a34a' }}>
            {approved}
          </h2>
        </div>

        <div className="card">
          <p>Rejected</p>
          <h2 style={{ color: '#dc2626' }}>
            {rejected}
          </h2>
        </div>

      </div>

      <h2 style={{ marginTop: '30px' }}>
        Pending Approval Queue
      </h2>

      {!loading && pending.length === 0 && (
        <p>No drafts waiting for approval.</p>
      )}

      {pending.map(draft => (
        <div
          className="campaign-item"
          key={draft.id}
        >
          <h3>{draft.prospect_name}</h3>
          <p>{draft.subject}</p>
          <p>Version: {draft.version}</p>

          <button
            className="primary"
            onClick={onOpenDrafts}
          >
            Open Email Drafts
          </button>
        </div>
      ))}

      <h2 style={{ marginTop: '30px' }}>
        Approval History
      </h2>

      {!loading && approvals.length === 0 && (
        <p>No approval history found.</p>
      )}

      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%' }}>

          <thead>
            <tr>
              <th>Company</th>
              <th>Subject</th>
              <th>Version</th>
              <th>Decision</th>
              <th>Evidence</th>
              <th>Reviewed At</th>
            </tr>
          </thead>

          <tbody>
            {approvals.map(item => (
              <tr key={item.id}>

                <td>{item.prospect_name}</td>

                <td>{item.subject}</td>

                <td>{item.draft_version}</td>

                <td style={{
                  color: item.decision === 'Approved'
                    ? '#16a34a'
                    : '#dc2626',
                  fontWeight: 'bold'
                }}>
                  {item.decision}
                </td>

                <td>
                  {item.evidence_verified
                    ? 'Verified'
                    : 'Not verified'}
                </td>

                <td>
                  {new Date(
                    item.reviewed_at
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