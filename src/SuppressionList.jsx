import { useState, useEffect, useCallback } from 'react'

export default function SuppressionList({ api, isAdmin }) {
  const [entries, setEntries] = useState([])
  const [kind, setKind] = useState('domain')
  const [value, setValue] = useState('')
  const [reason, setReason] = useState('')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const loadEntries = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const data = await api('/api/suppressions')
      setEntries(data.suppressions || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [api])

  useEffect(() => {
    loadEntries()
  }, [loadEntries])

  async function addEntry(e) {
    e.preventDefault()

    setBusy(true)
    setError('')
    setMessage('')

    try {
      await api('/api/suppressions', {
        method: 'POST',
        body: JSON.stringify({
          kind,
          value: value.trim(),
          reason: reason.trim() || 'Do not contact'
        })
      })

      setValue('')
      setReason('')
      await loadEntries()

      setMessage('Suppression entry added successfully.')

    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function removeEntry(id) {
    if (!window.confirm('Remove this manual suppression entry?')) {
      return
    }

    setBusy(true)
    setError('')
    setMessage('')

    try {
      await api(`/api/suppressions/${id}`, {
        method: 'DELETE'
      })

      await loadEntries()

      setMessage('Manual suppression removed.')

    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const filtered = entries.filter(entry =>
    entry.value.toLowerCase().includes(search.toLowerCase())
  )

  const domains = entries.filter(
    entry => entry.kind === 'domain'
  ).length

  const emails = entries.filter(
    entry => entry.kind === 'email'
  ).length

  const inputStyle = {
    width: '100%',
    padding: '13px',
    marginBottom: '12px',
    border: '1px solid #cbd5e1',
    borderRadius: '8px',
    boxSizing: 'border-box'
  }

  return (
    <section className="panel">

      <div className="panel-heading">
        <h2>Suppression Management</h2>

        <button
          className="secondary"
          onClick={loadEntries}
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

      <div className="cards">

        <div className="card">
          <p>Total Suppressed</p>
          <h2>{entries.length}</h2>
        </div>

        <div className="card">
          <p>Blocked Domains</p>
          <h2>{domains}</h2>
        </div>

        <div className="card">
          <p>Blocked Emails</p>
          <h2>{emails}</h2>
        </div>

      </div>

      {isAdmin && (
        <form
          onSubmit={addEntry}
          style={{ marginTop: '25px' }}
        >

          <h2>Add Suppression Entry</h2>

          <label>Suppression Type</label>

          <select
            style={inputStyle}
            value={kind}
            onChange={e => {
              setKind(e.target.value)
              setValue('')
            }}
          >
            <option value="domain">Company Domain</option>
            <option value="email">Email Address</option>
          </select>

          <label>
            {kind === 'domain'
              ? 'Company Domain'
              : 'Email Address'}
          </label>

          <input
            style={inputStyle}
            value={value}
            onChange={e => setValue(e.target.value)}
            placeholder={
              kind === 'domain'
                ? 'example.com'
                : 'contact@example.com'
            }
            required
            maxLength={254}
          />

          <label>Reason</label>

          <input
            style={inputStyle}
            value={reason}
            onChange={e => setReason(e.target.value)}
            placeholder="Do not contact"
            maxLength={500}
          />

          <button
            className="primary"
            type="submit"
            disabled={busy}
          >
            {busy ? 'Processing...' : 'Add to Suppression List'}
          </button>

        </form>
      )}

      <h2 style={{ marginTop: '35px' }}>
        Suppressed Entries
      </h2>

      <input
        style={inputStyle}
        placeholder="Search suppressed emails or domains..."
        value={search}
        onChange={e => setSearch(e.target.value)}
      />

      {loading && <p>Loading suppression list...</p>}

      {!loading && !filtered.length && (
        <p>No suppression entries found.</p>
      )}

      <div style={{ overflowX: 'auto' }}>

        <table style={{ width: '100%' }}>

          <thead>
            <tr>
              <th>Type</th>
              <th>Value</th>
              <th>Reason</th>
              <th>Source</th>
              <th>Created At</th>
              <th>Action</th>
            </tr>
          </thead>

          <tbody>

            {filtered.map(entry => (

              <tr key={entry.id}>

                <td>{entry.kind}</td>
                <td>{entry.value}</td>
                <td>{entry.reason}</td>
                <td>{entry.source}</td>

                <td>
                  {new Date(entry.created_at).toLocaleString()}
                </td>

                <td>
                  {isAdmin && entry.source === 'Manual' ? (
                    <button
                      className="secondary"
                      style={{ color: '#dc2626' }}
                      disabled={busy}
                      onClick={() => removeEntry(entry.id)}
                    >
                      Remove
                    </button>
                  ) : (
                    <span>Protected</span>
                  )}
                </td>

              </tr>

            ))}

          </tbody>

        </table>

      </div>

    </section>
  )
}