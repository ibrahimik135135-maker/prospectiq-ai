import GenerateDraftButton from './GenerateDraftButton'
import { Icon, CompanyMark, StatusBadge } from './UI'
import { useState, useEffect } from 'react'

export default function ResearchPanel({
  prospect,
  api,
  isAdmin,
  onBack
}) {
  const [research, setResearch] = useState(null)
  const [evidence, setEvidence] = useState([])
  const [starting, setStarting] = useState(false)
  const [requestedAt, setRequestedAt] = useState(0)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let cancelled = false
    let loading = false

    async function loadResearch() {
      if (loading) return

      loading = true

      try {
        const data = await api(
          `/api/prospects/${prospect.id}/research`
        )

        if (cancelled) return

        setResearch(data.research)
        setEvidence(data.evidence || [])

        setRequestedAt(previous => {
          if (
            ['Processing', 'Completed'].includes(
              data.research.status
            ) ||
            Date.now() - previous > 45000
          ) {
            return 0
          }

          return previous
        })

      } catch (err) {
        if (!cancelled) setError(err.message)
      } finally {
        loading = false
      }
    }

    loadResearch()

    const timer = setInterval(loadResearch, 5000)

    return () => {
      cancelled = true
      clearInterval(timer)
    }

  }, [prospect.id, api])

  async function startResearch() {
    setStarting(true)
    setRequestedAt(Date.now())
    setError('')
    setNotice('')

    try {
      const data = await api(
        `/api/prospects/${prospect.id}/research`,
        { method: 'POST' }
      )

      setNotice(data.message)

    } catch (err) {
      setError(err.message)
      setRequestedAt(0)
    } finally {
      setStarting(false)
    }
  }

  function safeUrl(value) {
    try {
      const url = new URL(value)

      return ['http:', 'https:'].includes(url.protocol)
        ? url.href
        : undefined

    } catch {
      return undefined
    }
  }

  const status = research?.status || 'Pending'

  const canStart =
    research &&
    isAdmin &&
    prospect.website &&
    ['Pending', 'Failed'].includes(status) &&
    !starting &&
    !requestedAt

  return (
    <div className="research-detail">

      <section className="panel research-overview">

        <div className="panel-heading">

          <button
            className="secondary"
            onClick={onBack}
          >
            <Icon name="back" size={16} />
            Back to prospects
          </button>

          <StatusBadge
            status={!research ? 'Loading' : status}
          />

        </div>

        <div className="research-company">

          <CompanyMark name={prospect.name} />

          <div>
            <h2>{prospect.name}</h2>

            <p>{prospect.address}</p>

            {safeUrl(prospect.website) && (
              <a
                href={safeUrl(prospect.website)}
                target="_blank"
                rel="noopener noreferrer"
              >
                Company website
                <Icon name="external" size={15} />
              </a>
            )}
          </div>

        </div>

        <div className="cards research-metrics">

          <div className="card">
            <p>Discovery score</p>

            <h2>
              {prospect.score ?? '—'}
              <small>/100</small>
            </h2>
          </div>

          <div className="card">
            <p>Research fit score</p>

            <h2>
              {research?.fit_score ?? '—'}
              <small>/100</small>
            </h2>
          </div>

          <div className="card">
            <p>Source evidence</p>
            <h2>{evidence.length}</h2>
          </div>

        </div>

        {error && (
          <p className="error-notice" role="alert">
            {error}
          </p>
        )}

        {notice && (
          <p className="success-notice" role="status">
            {notice}
          </p>
        )}

        {canStart && (
          <button
            className="primary"
            onClick={startResearch}
          >
            <Icon name="sparkles" size={18} />

            {status === 'Failed'
              ? 'Retry research'
              : 'Start AI research'}
          </button>
        )}

        {(status === 'Processing' ||
          starting ||
          requestedAt > 0) && (

          <p className="loading-state">
            <Icon name="refresh" className="spin" />
            Research in progress. Please wait…
          </p>

        )}

        {!prospect.website && (
          <p>Company website unavailable.</p>
        )}

      </section>

      {status === 'Completed' && (

        <>

          <div className="research-grid">

            <section className="panel research-insights">

              <div className="panel-heading">

                <h2>Research insights</h2>

                <span className="metric-icon violet">
                  <Icon name="sparkles" />
                </span>

              </div>

              <div className="insight-section">
                <h3>Business summary</h3>
                <p>{research.summary}</p>
              </div>

              <div className="insight-section">

                <h3>Business context</h3>

                <p style={{ whiteSpace: 'pre-wrap' }}>
                  {research.business_context}
                </p>

              </div>

              <div className="opportunity-box">

                <h3>
                  <Icon name="sparkles" size={18} />
                  Potential opportunity
                </h3>

                <p>{research.opportunity}</p>

              </div>

              <div className="insight-section">

                <h3>Score rationale</h3>
                <p>{research.rationale}</p>

              </div>

            </section>

            <section className="panel evidence-panel">

              <div className="panel-heading">

                <h2>Source evidence</h2>

                <span className="subtle-tag">
                  {evidence.length} sources
                </span>

              </div>

              {evidence.map((item, index) => (

                <div
                  className="evidence-item"
                  key={item.id}
                >

                  <div className="evidence-label">

                    <span className="metric-icon blue">
                      <Icon name="globe" size={17} />
                    </span>

                    <strong>Evidence {index + 1}</strong>

                  </div>

                  <blockquote>
                    {item.excerpt}
                  </blockquote>

                  {safeUrl(item.source_url) && (

                    <a
                      href={safeUrl(item.source_url)}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      View original source
                      <Icon name="external" size={14} />
                    </a>

                  )}

                  <p className="muted">

                    Retrieved: {
                      new Date(
                        item.retrieved_at
                      ).toLocaleString()
                    }

                  </p>

                </div>

              ))}

            </section>

          </div>

          <section className="panel next-step">

            <div className="heading-with-icon">

              <span className="metric-icon green">
                <Icon name="approvals" />
              </span>

              <div>

                <h2>Prepare outreach</h2>

                <p className="muted">
                  AI research and opportunity hypotheses
                  require human verification.
                </p>

              </div>

            </div>

            <GenerateDraftButton
              key={prospect.id}
              api={api}
              prospectId={prospect.id}
              isAdmin={isAdmin}
            />

          </section>

        </>

      )}

    </div>
  )
}