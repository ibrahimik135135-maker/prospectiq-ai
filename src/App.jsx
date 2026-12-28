import EmailOutcomes from './EmailOutcomes'
import Settings from './Settings'
import ExportProspectsButton from './ExportProspectsButton'
import DashboardAnalytics from './DashboardAnalytics'
import RunHistory from './RunHistory'
import SuppressionList from './SuppressionList'
import Approvals from './Approvals'
import EmailDrafts from './EmailDrafts'
import { useState, useEffect, useCallback } from 'react'

import {
  Show,
  SignInButton,
  SignUpButton,
  UserButton,
  OrganizationSwitcher,
  useAuth,
  useOrganization
} from '@clerk/react'

import CampaignBuilder from './CampaignBuilder'
import ResearchPanel from './ResearchPanel'

import {
  Brand,
  Icon,
  CompanyMark,
  StatusBadge,
  EmptyState
} from './UI'

import './App.css'

const API_URL = (
  import.meta.env.VITE_API_URL ||
  'http://127.0.0.1:5000'
).replace(/\/$/, '')

function Dashboard() {
  const { orgId } = useAuth()

  return <Workspace key={orgId || 'none'} />
}

function Workspace() {
  const { getToken, orgId, orgRole } = useAuth()
  const { organization } = useOrganization()

  const [page, setPage] = useState('Dashboard')
  const [apiStatus, setApiStatus] = useState('Checking...')
  const [campaigns, setCampaigns] = useState([])
  const [prospects, setProspects] = useState([])
  const [selectedCampaign, setSelectedCampaign] = useState('')
  const [selectedProspect, setSelectedProspect] = useState(null)
  const [loading, setLoading] = useState(true)
  const [prospectLoading, setProspectLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [running, setRunning] = useState({})
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')

  const [menuOpen, setMenuOpen] = useState(false)
  const [campaignFormOpen, setCampaignFormOpen] = useState(false)

  const isAdmin = orgRole === 'org:admin'

  function navigate(next) {
    setPage(next)
    setMenuOpen(false)
    setCampaignFormOpen(false)
  }

  function newCampaign() {
    navigate('Campaigns')
    setCampaignFormOpen(true)
  }

  const api = useCallback(async (path, options = {}) => {
    const token = await getToken()

    if (!token) {
      throw new Error('Authentication required')
    }

    const response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(options.body
          ? { 'Content-Type': 'application/json' }
          : {})
      }
    })

    const data = await response.json()

    if (!response.ok || !data.success) {
      throw new Error(data.message || 'Request failed')
    }

    return data

  }, [getToken])

  const loadCampaigns = useCallback(async () => {
    if (!orgId) return

    try {
      const data = await api('/api/campaigns')

      setCampaigns(data.campaigns)
      setApiStatus('Connected')

      setRunning(previous => {
        const next = {}

        for (const [id, startedAt] of Object.entries(previous)) {
          const campaign = data.campaigns.find(
            c => c.id === id
          )

          if (
            campaign &&
            ['Draft', 'Failed'].includes(campaign.status) &&
            Date.now() - startedAt < 45000
          ) {
            next[id] = startedAt
          }
        }

        return next
      })

    } catch (err) {
      setApiStatus('Connection Failed')
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [api, orgId])

  useEffect(() => {
    if (!orgId) return

    loadCampaigns()

    const interval = setInterval(loadCampaigns, 5000)

    return () => clearInterval(interval)

  }, [orgId, loadCampaigns])

  async function createCampaign(campaign) {
    if (saving) return

    setSaving(true)
    setError('')
    setNotice('')

    try {
      await api('/api/campaigns', {
        method: 'POST',
        body: JSON.stringify(campaign)
      })

      await loadCampaigns()

      setNotice('Campaign created successfully.')
      setCampaignFormOpen(false)
      setPage('Dashboard')

    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function runCampaign(id) {
    if (running[id]) return

    setRunning(previous => ({
      ...previous,
      [id]: Date.now()
    }))

    setError('')
    setNotice('')

    try {
      const data = await api(
        `/api/campaigns/${id}/run`,
        { method: 'POST' }
      )

      setNotice(data.message)
      await loadCampaigns()

    } catch (err) {
      setError(err.message)

      setRunning(previous => {
        const next = { ...previous }
        delete next[id]
        return next
      })

      await loadCampaigns()
    }
  }

  const currentCampaign = campaigns.find(
    c => c.id === selectedCampaign
  )

  const selectedStatus = currentCampaign?.status
  const selectedCount = currentCampaign?.saved_prospects

  useEffect(() => {
    if (
      !selectedCampaign ||
      !['Prospects', 'Research'].includes(page)
    ) return

    let cancelled = false

    async function loadProspects() {
      setProspectLoading(true)

      try {
        const data = await api(
          `/api/campaigns/${selectedCampaign}/prospects`
        )

        if (!cancelled) {
          setProspects(data.prospects)
        }

      } catch (err) {
        if (!cancelled) setError(err.message)
      } finally {
        if (!cancelled) setProspectLoading(false)
      }
    }

    loadProspects()

    return () => {
      cancelled = true
    }

  }, [
    api,
    selectedCampaign,
    selectedStatus,
    selectedCount,
    page
  ])

  function viewProspects(id) {
    setProspects([])
    setSelectedCampaign(id)
    setSelectedProspect(null)
    setSearch('')
    setPage('Prospects')
  }

  function viewResearch(prospect) {
    setSelectedProspect(prospect)
    setPage('Research')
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

  const filteredProspects = prospects.filter(p =>
    [p.name, p.address, p.category].some(value =>
      String(value || '')
        .toLowerCase()
        .includes(search.toLowerCase())
    )
  )

  if (!orgId) {
    return (
      <div className="organization-screen">

        <div className="organization-card">

          <Brand />

          <h1>Choose your workspace</h1>

          <p>
            Select an organization to manage your
            prospecting pipeline.
          </p>

          <div className="organization-actions">
            <OrganizationSwitcher hidePersonal />
            <UserButton />
          </div>

        </div>

      </div>
    )
  }

  const navigation = [
    {
      label: 'Workspace',
      items: [
        ['Dashboard', 'dashboard'],
        ['Campaigns', 'campaigns'],
        ['Prospects', 'prospects'],
        ['Research', 'research']
      ]
    },
    {
      label: 'Outreach',
      items: [
        ['Email Drafts', 'mail'],
        ['Approvals', 'approvals'],
        ['Suppression List', 'shield']
      ]
    },
    {
      label: 'Management',
      items: [
        ['Run History', 'history'],
        ['Settings', 'settings']
      ]
    }
  ]

  const descriptions = {
    Dashboard:
      'Monitor your prospecting pipeline and outreach performance.',
    Campaigns:
      'Create, launch and manage your discovery campaigns.',
    Prospects:
      'Find the right companies and explore their research.',
    Research:
      'Evidence-backed insights for your next conversation.',
    'Email Drafts':
      'Review and refine AI-generated outreach before sending.',
    Approvals:
      'Manage human review and track approval decisions.',
    'Suppression List':
      'Manage excluded contacts and opt-outs.',
    'Run History':
      'Track workflow activity, email sends and outcomes.',
    Settings:
      'Manage workspace configuration and sending preferences.'
  }

  return (
    <div className="app">

      {menuOpen && (
        <button
          className="mobile-scrim"
          aria-label="Close navigation"
          onClick={() => setMenuOpen(false)}
        />
      )}

      <aside
        className={
          'sidebar' + (menuOpen ? ' sidebar-open' : '')
        }
      >

        <button
          className="brand-button"
          onClick={() => navigate('Dashboard')}
        >
          <Brand />
        </button>

        <div className="sidebar-workspace">

          <span className="workspace-icon">
            <Icon name="building" size={18} />
          </span>

          <div>
            <strong>
              {organization?.name || 'Workspace'}
            </strong>

            <small>
              {isAdmin ? 'Administrator' : 'Member'}
            </small>
          </div>

        </div>

        <nav aria-label="Main navigation">

          {navigation.map(group => (

            <div className="nav-group" key={group.label}>

              <p className="nav-label">{group.label}</p>

              {group.items.map(([item, icon]) => (

                <button
                  key={item}
                  className={
                    'nav-button' +
                    (page === item ? ' active' : '')
                  }
                  aria-current={
                    page === item ? 'page' : undefined
                  }
                  onClick={() => navigate(item)}
                >

                  <Icon name={icon} />

                  <span>{item}</span>

                  {page === item && (
                    <span className="nav-indicator" />
                  )}

                </button>

              ))}

            </div>

          ))}

        </nav>

        <div className="sidebar-footer">

          <span
            className={
              'connection-dot ' +
              (apiStatus === 'Connected' ? 'online' : '')
            }
          />

          <span>
            {apiStatus === 'Connected'
              ? 'API connected'
              : apiStatus}
          </span>

        </div>

      </aside>

      <main className="main">

        <header className="topbar">

          <div className="breadcrumbs">

            <button
              className="icon-button mobile-toggle"
              aria-label="Open navigation"
              onClick={() => setMenuOpen(true)}
            >
              <Icon name="menu" />
            </button>

            <Icon name="building" size={16} />

            <span className="crumb-workspace">
              Workspace
            </span>

            <span className="crumb-divider">/</span>

            <strong>{page}</strong>

          </div>

          <div className="header-actions">

            <span
              className={
                'api-pill ' +
                (apiStatus === 'Connected'
                  ? 'connected'
                  : apiStatus === 'Connection Failed'
                    ? 'disconnected'
                    : '')
              }
            >

              <span className="connection-dot" />

              <span>
                {apiStatus === 'Connected'
                  ? 'Connected'
                  : apiStatus}
              </span>

            </span>

            <span className="header-separator" />

            <OrganizationSwitcher hidePersonal />

            <UserButton />

          </div>

        </header>

        <div className="page-content">

          <div className="page-heading">

            <div>

              <h1>
                {page === 'Dashboard' ? 'Overview' : page}
              </h1>

              <p>{descriptions[page]}</p>

            </div>

            {isAdmin &&
              ['Dashboard', 'Campaigns'].includes(page) && (

                <button
                  className="primary"
                  onClick={newCampaign}
                >
                  <Icon name="plus" size={18} />
                  New campaign
                </button>

              )}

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

          {page === 'Dashboard' && (
            <DashboardAnalytics api={api} />
          )}

          {page === 'Campaigns' &&
            isAdmin &&
            campaignFormOpen && (

              <CampaignBuilder
                onCreate={createCampaign}
                saving={saving}
                onCancel={() => setCampaignFormOpen(false)}
              />

            )}

          {['Dashboard', 'Campaigns'].includes(page) && (

            <section className="panel campaign-panel">

              <div className="panel-heading">

                <div>

                  <h2>
                    {page === 'Dashboard'
                      ? 'Recent campaigns'
                      : 'All campaigns'}
                  </h2>

                  <p className="muted">
                    {campaigns.length} campaign
                    {campaigns.length === 1 ? '' : 's'}
                    {' in your workspace'}
                  </p>

                </div>

                <div className="button-group">

                  <button
                    className="secondary"
                    onClick={loadCampaigns}
                  >
                    <Icon name="refresh" size={16} />
                    Refresh
                  </button>

                  {page === 'Dashboard' && (

                    <button
                      className="secondary"
                      onClick={() => navigate('Campaigns')}
                    >
                      View all
                      <Icon name="arrow" size={16} />
                    </button>

                  )}

                </div>

              </div>

              {loading ? (

                <p className="loading-state">
                  Loading campaigns…
                </p>

              ) : campaigns.length === 0 ? (

                <EmptyState
                  icon="campaigns"
                  title="No campaigns yet"
                  description="Create a campaign to start discovering prospects."
                  action={
                    isAdmin && (
                      <button
                        className="primary"
                        onClick={newCampaign}
                      >
                        Create campaign
                      </button>
                    )
                  }
                />

              ) : (

                <div className="table-wrap flush-table">

                  <table className="campaign-table">

                    <thead>
                      <tr>
                        <th>Campaign</th>
                        <th>Discovery progress</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>

                    <tbody>

                      {(page === 'Dashboard'
                        ? campaigns.slice(0, 5)
                        : campaigns
                      ).map(campaign => {

                        const saved = Number(
                          campaign.saved_prospects || 0
                        )

                        const target = Number(
                          campaign.volume || 0
                        )

                        const progress = target > 0
                          ? Math.min(100, (saved / target) * 100)
                          : 0

                        const starting =
                          running[campaign.id] &&
                          ['Draft', 'Failed'].includes(
                            campaign.status
                          )

                        return (
                          <tr key={campaign.id}>

                            <td>

                              <div className="company-cell">

                                <CompanyMark
                                  name={campaign.name}
                                />

                                <div>

                                  <strong>
                                    {campaign.name}
                                  </strong>

                                  <p>
                                    {[
                                      campaign.industry,
                                      campaign.country
                                    ].filter(Boolean).join(' · ')}
                                  </p>

                                </div>

                              </div>

                            </td>

                            <td>

                              <div className="progress-label">

                                <span>
                                  {saved} / {target} prospects
                                </span>

                                <strong>
                                  {Math.round(progress)}%
                                </strong>

                              </div>

                              <div
                                className="progress-track"
                                role="progressbar"
                                aria-label="Discovery progress"
                                aria-valuenow={Math.round(progress)}
                                aria-valuemin={0}
                                aria-valuemax={100}
                              >

                                <span
                                  style={{
                                    width: progress + '%'
                                  }}
                                />

                              </div>

                            </td>

                            <td>

                              <StatusBadge
                                status={
                                  starting
                                    ? 'Starting'
                                    : campaign.status
                                }
                              />

                            </td>

                            <td>

                              <div className="button-group table-actions">

                                {isAdmin &&
                                  ['Draft', 'Failed'].includes(
                                    campaign.status
                                  ) && (

                                    <button
                                      className="primary small"
                                      disabled={
                                        Boolean(running[campaign.id])
                                      }
                                      onClick={() =>
                                        runCampaign(campaign.id)
                                      }
                                    >
                                      {starting
                                        ? 'Starting…'
                                        : 'Run discovery'}
                                    </button>

                                  )}

                                <button
                                  className="secondary small"
                                  onClick={() =>
                                    viewProspects(campaign.id)
                                  }
                                >
                                  View prospects
                                  <Icon name="arrow" size={15} />
                                </button>

                              </div>

                            </td>

                          </tr>
                        )
                      })}

                    </tbody>

                  </table>

                </div>

              )}

            </section>

          )}

          {page === 'Prospects' && (

            <section className="panel">

              <div className="panel-heading">

                <div>

                  <h2>Discovered prospects</h2>

                  <p className="muted">
                    {selectedCampaign
                      ? filteredProspects.length +
                        ' matching companies'
                      : 'Choose a campaign to see results.'}
                  </p>

                </div>

                <ExportProspectsButton
                  prospects={filteredProspects}
                  campaignName={currentCampaign?.name}
                />

              </div>

              <div className="filter-bar">

                <label className="filter-field">

                  <span>Campaign</span>

                  <select
                    className="filter-control"
                    value={selectedCampaign}
                    onChange={e =>
                      viewProspects(e.target.value)
                    }
                  >

                    <option value="">
                      Select campaign
                    </option>

                    {campaigns.map(c => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.saved_prospects || 0})
                      </option>
                    ))}

                  </select>

                </label>

                <label className="filter-field">

                  <span>Search companies</span>

                  <div className="search-field">

                    <Icon name="search" />

                    <input
                      className="filter-control"
                      placeholder="Name, address or category"
                      value={search}
                      onChange={e => setSearch(e.target.value)}
                    />

                  </div>

                </label>

              </div>

              {prospectLoading ? (

                <p className="loading-state">
                  Loading prospects…
                </p>

              ) : !selectedCampaign ? (

                <EmptyState
                  icon="prospects"
                  title="Select a campaign"
                  description="Your discovered companies will appear here."
                />

              ) : filteredProspects.length === 0 ? (

                <EmptyState
                  icon="search"
                  title="No prospects found"
                  description="Try another search or campaign."
                />

              ) : (

                <div className="table-wrap flush-table">

                  <table className="prospect-table">

                    <thead>
                      <tr>
                        <th>Company</th>
                        <th>Category</th>
                        <th>Discovery score</th>
                        <th>Status</th>
                        <th>Research</th>
                      </tr>
                    </thead>

                    <tbody>

                      {filteredProspects.map(p => (

                        <tr key={p.id}>

                          <td>

                            <div className="company-cell">

                              <CompanyMark name={p.name} />

                              <div>

                                <strong>{p.name}</strong>

                                <p>{p.address}</p>

                                {safeUrl(p.website) && (

                                  <a
                                    href={safeUrl(p.website)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                  >
                                    Website
                                    <Icon name="external" size={13} />
                                  </a>

                                )}

                              </div>

                            </div>

                          </td>

                          <td>{p.category || '—'}</td>

                          <td>
                            <span className="score-chip">
                              {p.score ?? '—'}
                            </span>
                          </td>

                          <td>
                            <StatusBadge status={p.status} />
                          </td>

                          <td>
                            <button
                              className="secondary small"
                              onClick={() => viewResearch(p)}
                            >
                              View details
                              <Icon name="arrow" size={15} />
                            </button>
                          </td>

                        </tr>

                      ))}

                    </tbody>

                  </table>

                </div>

              )}

            </section>

          )}

          {page === 'Research' && (

            selectedProspect ? (

              <ResearchPanel
                key={selectedProspect.id}
                prospect={selectedProspect}
                api={api}
                isAdmin={isAdmin}
                onBack={() => navigate('Prospects')}
              />

            ) : (

              <section className="panel">

                <EmptyState
                  icon="research"
                  title="Select a prospect to research"
                  description="Open a company from your prospect list to see its evidence and fit score."
                  action={
                    <button
                      className="primary"
                      onClick={() => navigate('Prospects')}
                    >
                      Browse prospects
                      <Icon name="arrow" size={16} />
                    </button>
                  }
                />

              </section>

            )

          )}

          {page === 'Email Drafts' && (
            <EmailDrafts
              key={orgId}
              api={api}
              isAdmin={isAdmin}
            />
          )}

          {page === 'Approvals' && (
            <Approvals
              key={orgId}
              api={api}
              onOpenDrafts={() => navigate('Email Drafts')}
            />
          )}

          {page === 'Suppression List' && (
            <SuppressionList
              key={orgId}
              api={api}
              isAdmin={isAdmin}
            />
          )}

          {page === 'Run History' && (
            <>
              <RunHistory key={orgId} api={api} />

              <EmailOutcomes
                api={api}
                isAdmin={isAdmin}
              />
            </>
          )}

          {page === 'Settings' && (
            <Settings
              key={orgId}
              api={api}
              isAdmin={isAdmin}
            />
          )}

        </div>

      </main>

    </div>
  )
}

export default function App() {
  return (
    <>

      <Show when="signed-out">

        <div className="auth-screen">

          <div className="auth-content">

            <Brand />

            <div className="auth-copy">

              <h1>
                Turn insights into meaningful outreach.
              </h1>

              <p>
                Discover companies, research opportunities
                and prepare evidence-backed email drafts —
                all in one workspace.
              </p>

              <div className="auth-actions">

                <SignInButton mode="modal">

                  <button className="primary">
                    Sign in
                    <Icon name="arrow" />
                  </button>

                </SignInButton>

                <SignUpButton mode="modal">

                  <button className="secondary">
                    Create account
                  </button>

                </SignUpButton>

              </div>

            </div>

            <p className="auth-foot">
              ProspectIQ AI
            </p>

          </div>

          <div className="auth-visual">

            <div className="auth-grid" />

            <div className="auth-visual-content">

              <span className="brand-mark">
                <Icon name="logo" size={30} />
              </span>

              <h2>
                From discovery
                <br />
                to decision.
              </h2>

              <div className="auth-steps">

                {[
                  ['campaigns', 'Discover prospects'],
                  ['research', 'Research with evidence'],
                  ['mail', 'Draft personalized outreach'],
                  ['approvals', 'Review and approve']
                ].map(([icon, label], i) => (

                  <div key={label} className="auth-step">

                    <span>
                      <Icon name={icon} />
                    </span>

                    <strong>{label}</strong>

                    {i < 3
                      ? <Icon name="arrow" />
                      : <Icon name="check" />}

                  </div>

                ))}

              </div>

            </div>

          </div>

        </div>

      </Show>

      <Show when="signed-in">
        <Dashboard />
      </Show>

    </>
  )
}