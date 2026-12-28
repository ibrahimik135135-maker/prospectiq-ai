import { useState, useEffect, useCallback } from 'react'
import { Icon } from './UI'

const number = value =>
  value == null ? '—' : Number(value).toLocaleString()

const percentage = value =>
  value == null
    ? '—'
    : Number(value).toLocaleString(undefined, {
        maximumFractionDigits: 1
      }) + '%'

function Stat({ label, value, icon, tone, description }) {
  return (
    <div className="metric-card">

      <div className="metric-heading">
        <span>{label}</span>

        <span className={'metric-icon ' + tone}>
          <Icon name={icon} size={20} />
        </span>
      </div>

      <strong className="metric-value">
        {number(value)}
      </strong>

      <p>{description}</p>

    </div>
  )
}

function Detail({ label, value }) {
  return (
    <div className="detail-stat">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  )
}

export default function DashboardAnalytics({ api }) {
  const [metrics, setMetrics] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadAnalytics = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const data = await api('/api/analytics')
      setMetrics(data.analytics)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [api])

  useEffect(() => {
    loadAnalytics()
  }, [loadAnalytics])

  const m = metrics || {}

  const stages = [
    ['Discovered', m.total_prospects, 'stage-1'],
    ['With website', m.prospects_with_website, 'stage-2'],
    ['Researched', m.researched_prospects, 'stage-3'],
    ['Qualified (75+)', m.qualified_prospects, 'stage-4']
  ]

  const max = Math.max(
    1,
    ...stages.map(([, value]) => Number(value) || 0)
  )

  const coverage =
    m.enrichment_coverage == null
      ? 0
      : Math.max(
          0,
          Math.min(100, Number(m.enrichment_coverage) || 0)
        )

  return (
    <section className="analytics">

      <div className="section-heading">
        <div>
          <h2>Pipeline analytics</h2>
          <p>All-time workspace performance</p>
        </div>

        <button
          className="secondary"
          onClick={loadAnalytics}
          disabled={loading}
        >
          <Icon
            name="refresh"
            size={16}
            className={loading ? 'spin' : ''}
          />

          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      {error && (
        <p className="error-notice" role="alert">
          {error}
        </p>
      )}

      <div className="kpi-grid" aria-busy={loading}>

        <Stat
          label="Total campaigns"
          value={m.total_campaigns}
          icon="campaigns"
          tone="violet"
          description={
            number(m.completed_campaigns) + ' completed'
          }
        />

        <Stat
          label="Total prospects"
          value={m.total_prospects}
          icon="prospects"
          tone="blue"
          description={
            number(m.prospects_with_website) + ' with a website'
          }
        />

        <Stat
          label="Qualified prospects"
          value={m.qualified_prospects}
          icon="research"
          tone="green"
          description="Research fit score 75+/100"
        />

        <Stat
          label="Pending approvals"
          value={m.pending_approvals}
          icon="approvals"
          tone="amber"
          description={
            number(m.approved_drafts) + ' approved drafts'
          }
        />

      </div>

      <div className="analytics-grid">

        <div className="panel pipeline-panel">

          <div className="panel-heading">
            <div>
              <h2>Prospect pipeline</h2>

              <p className="muted">
                Company counts by discovery stage
              </p>
            </div>

            <span className="metric-icon violet">
              <Icon name="campaigns" />
            </span>
          </div>

          <div className="pipeline-bars">

            {stages.map(([label, value, cls]) => (

              <div className="pipeline-row" key={label}>

                <div className="pipeline-label">
                  <span>{label}</span>
                  <strong>{number(value)}</strong>
                </div>

                <div className="pipeline-track">

                  <div
                    className={'pipeline-fill ' + cls}
                    style={{
                      width:
                        Math.max(
                          0,
                          Math.min(
                            100,
                            ((Number(value) || 0) / max) * 100
                          )
                        ) + '%'
                    }}
                  />

                </div>

              </div>

            ))}

          </div>

        </div>

        <div className="panel coverage-panel">

          <div className="panel-heading">

            <div>
              <h2>Research coverage</h2>
              <p className="muted">
                Enrichment and targeting
              </p>
            </div>

            <Icon name="research" />

          </div>

          <div className="coverage-body">

            <div
              className="donut"
              style={{
                '--coverage': coverage + '%'
              }}
            >

              <div className="donut-inner">

                <strong>
                  {percentage(m.enrichment_coverage)}
                </strong>

                <span>Enriched</span>

              </div>

            </div>

            <div className="coverage-summary">

              <strong>
                {number(m.researched_prospects)}
                {' / '}
                {number(m.total_prospects)}
              </strong>

              <span>Prospects researched</span>

              <strong>
                {percentage(m.icp_match_rate)}
              </strong>

              <span>
                Estimated ICP match among researched
              </span>

            </div>

          </div>

        </div>

      </div>

      <div className="outreach-grid">

        <div className="panel outreach-panel">

          <div className="panel-heading">

            <div className="heading-with-icon">

              <span className="metric-icon blue">
                <Icon name="mail" />
              </span>

              <h2>Live outreach</h2>

            </div>

            <span className="subtle-tag">
              Live data
            </span>

          </div>

          <div className="metric-details">

            <Detail
              label="Emails sent"
              value={number(m.live_emails)}
            />

            <Detail
              label="Reply rate"
              value={percentage(m.reply_rate)}
            />

            <Detail
              label="Meetings booked"
              value={number(m.meetings_booked)}
            />

            <Detail
              label="Approved-to-sent"
              value={percentage(m.approved_to_sent_ratio)}
            />

          </div>

        </div>

        <div className="panel outreach-panel">

          <div className="panel-heading">

            <div className="heading-with-icon">

              <span className="metric-icon amber">
                <Icon name="shield" />
              </span>

              <h2>Test activity</h2>

            </div>

            <span className="subtle-tag test-tag">
              Simulation
            </span>

          </div>

          <div className="metric-details">

            <Detail
              label="Test emails accepted"
              value={number(m.test_emails)}
            />

            <Detail
              label="Simulated replies"
              value={number(m.test_replies)}
            />

            <Detail
              label="Simulated meetings"
              value={number(m.test_meetings)}
            />

            <Detail
              label="Suppressed entries (all)"
              value={number(m.suppressed_entries)}
            />

          </div>

        </div>

      </div>

    </section>
  )
}