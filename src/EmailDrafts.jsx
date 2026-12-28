import { useState, useEffect, useCallback } from 'react'
import TestSendButton from './TestSendButton'
export default function EmailDrafts({ api, isAdmin }) {
  const [drafts, setDrafts] = useState([])
  const [selected, setSelected] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const [editing, setEditing] = useState(false)
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [verified, setVerified] = useState(false)
  const [reviewNote, setReviewNote] = useState('')

  const loadDrafts = useCallback(async () => {
    setLoading(true)

    try {
      const data = await api('/api/drafts')
      setDrafts(data.drafts || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [api])

  useEffect(() => {
    loadDrafts()
  }, [loadDrafts])

  const activeDraft = drafts.find(d => d.id === selected)

  const visibleDrafts = drafts.filter(
    d => d.status !== 'Superseded'
  )

  function openDraft(draft) {
    setSelected(draft.id)
    setSubject(draft.subject)
    setBody(draft.body)
    setEditing(false)
    setVerified(false)
    setReviewNote('')
    setError('')
    setMessage('')
  }

  function parseEvidence(value) {
    try {
      const result = typeof value === 'string'
        ? JSON.parse(value)
        : value

      return Array.isArray(result) ? result : []
    } catch {
      return []
    }
  }

  function safeUrl(value) {
    try {
      const url = new URL(value)

      return ['http:', 'https:'].includes(url.protocol)
        ? url.href
        : null
    } catch {
      return null
    }
  }

  async function saveDraft() {
    setBusy(true)
    setError('')
    setMessage('')

    try {
      const data = await api(
        `/api/drafts/${activeDraft.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            subject,
            body,
            version: activeDraft.version
          })
        }
      )

      setEditing(false)
      setVerified(false)
      setSelected(data.draft.id)

      await loadDrafts()

      setMessage('New draft version saved successfully.')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function reviewDraft(decision) {
    setBusy(true)
    setError('')
    setMessage('')

    try {
      await api(
        `/api/drafts/${activeDraft.id}/review`,
        {
          method: 'POST',
          body: JSON.stringify({
            decision,
            version: activeDraft.version,
            evidence_verified: verified,
            review_note: reviewNote
          })
        }
      )

      await loadDrafts()

      setMessage(`Draft ${decision.toLowerCase()} successfully.`)
      setVerified(false)

    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const inputStyle = {
    width: '100%',
    padding: '14px',
    border: '1px solid #cbd5e1',
    borderRadius: '8px',
    boxSizing: 'border-box',
    fontFamily: 'inherit'
  }

  return (
    <section className="panel">

      <div className="panel-heading">
        <h2>AI Email Drafts ({visibleDrafts.length})</h2>

        <button
          className="secondary"
          onClick={loadDrafts}
          disabled={loading || editing || busy}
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

      {loading && <p>Loading drafts...</p>}

      {!loading && !visibleDrafts.length && (
        <p>No email drafts generated yet.</p>
      )}

      {!activeDraft && visibleDrafts.map(draft => (
        <div
          key={draft.id}
          className="campaign-item"
          style={{ marginTop: '16px' }}
        >
          <h3>{draft.prospect_name}</h3>

          <p><strong>Subject:</strong> {draft.subject}</p>
          <p><strong>Status:</strong> {draft.status}</p>
          <p>Version: {draft.version}</p>

          <button
            className="primary"
            onClick={() => openDraft(draft)}
          >
            View Draft
          </button>
        </div>
      ))}

      {activeDraft && (
        <div style={{ marginTop: '20px' }}>

          <button
            className="secondary"
            disabled={busy}
            onClick={() => {
              setSelected(null)
              setEditing(false)
              setError('')
              setMessage('')
            }}
          >
            Back to Drafts
          </button>

          <h2 style={{ marginTop: '20px' }}>
            {activeDraft.prospect_name}
          </h2>

          <p>
            Status: <strong>{activeDraft.status}</strong>
            {' | '} Version: {activeDraft.version}
          </p>

          <h3>Subject</h3>

          <input
            style={inputStyle}
            value={editing ? subject : activeDraft.subject}
            onChange={e => setSubject(e.target.value)}
            readOnly={!editing || busy}
            maxLength={200}
          />

          <h3 style={{ marginTop: '20px' }}>Email Body</h3>

          <textarea
            style={inputStyle}
            rows={12}
            value={editing ? body : activeDraft.body}
            onChange={e => setBody(e.target.value)}
            readOnly={!editing || busy}
            maxLength={8000}
          />

          <h3 style={{ marginTop: '24px' }}>
            Source Evidence
          </h3>

          {parseEvidence(activeDraft.claim_evidence).map(
            (item, index) => (
              <div
                key={index}
                className="campaign-item"
                style={{ marginTop: '12px' }}
              >
                <strong>Evidence {index + 1}</strong>

                <p>{item.claim}</p>

                {safeUrl(item.source_url) && (
                  <a
                    href={safeUrl(item.source_url)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    View Original Source
                  </a>
                )}
              </div>
            )
          )}

          {isAdmin && activeDraft.status === 'Draft' && (
            <div style={{ marginTop: '25px' }}>

              {!editing ? (
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => {
                    setSubject(activeDraft.subject)
                    setBody(activeDraft.body)
                    setVerified(false)
                    setEditing(true)
                  }}
                >
                  Edit Draft
                </button>
              ) : (
                <div>
                  <p>
                    Keep the verified source quote unchanged.
                    Replace the sender placeholder and correct
                    wording. Do not add unsupported claims.
                  </p>

                  <button
                    className="primary"
                    onClick={saveDraft}
                    disabled={busy}
                  >
                    {busy ? 'Saving...' : 'Save Changes'}
                  </button>

                  <button
                    className="secondary"
                    disabled={busy}
                    style={{ marginLeft: '10px' }}
                    onClick={() => setEditing(false)}
                  >
                    Cancel
                  </button>
                </div>
              )}

              {!editing && (
                <div style={{
                  background: '#f8fafc',
                  padding: '20px',
                  borderRadius: '10px',
                  border: '1px solid #e2e8f0',
                  marginTop: '24px'
                }}>

                  <h3>Human Approval</h3>

                  <label style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '10px',
                    margin: '15px 0'
                  }}>
                    <input
                      type="checkbox"
                      checked={verified}
                      disabled={busy}
                      onChange={e => setVerified(e.target.checked)}
                    />

                    <span>
                      I have reviewed the entire draft and
                      verified every factual claim against
                      the source evidence.
                    </span>
                  </label>

                  <textarea
                    rows={3}
                    style={inputStyle}
                    placeholder="Review notes (optional)"
                    value={reviewNote}
                    maxLength={2000}
                    disabled={busy}
                    onChange={e => setReviewNote(e.target.value)}
                  />

                  <div style={{
                    display: 'flex',
                    gap: '12px',
                    marginTop: '15px'
                  }}>

                    <button
                      className="primary"
                      style={{ background: '#16a34a' }}
                      disabled={busy || !verified}
                      onClick={() => reviewDraft('Approved')}
                    >
                      Approve Draft
                    </button>

                    <button
                      className="primary"
                      style={{ background: '#dc2626' }}
                      disabled={busy}
                      onClick={() => reviewDraft('Rejected')}
                    >
                      Reject Draft
                    </button>

                  </div>
                </div>
              )}

            </div>
          )}

          <p style={{
            color: '#92400e',
            background: '#fef3c7',
            padding: '14px',
            borderRadius: '8px',
            marginTop: '20px'
          }}>
            Approval does not send an email.
            Sending requires separate checks.
          </p>
          <TestSendButton
  key={activeDraft.id}
  api={api}
  draft={activeDraft}
  isAdmin={isAdmin}
/>

        </div>
      )}

    </section>
  )
}