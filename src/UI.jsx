const paths = {
  logo: 'M3 13l5-5 4 4 8-8M15 4h5v5M3 20h18',
  dashboard: 'M3 3h8v8H3zM15 3h6v5h-6zM15 12h6v9h-6zM3 15h8v6H3z',
  campaigns: 'M12 2v4m8 6h-4M12 18v4M4 12h4M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12z',
  prospects: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  research: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4-4M11 7v8M7 11h8',
  mail: 'M3 5h18v14H3zM3 6l9 7 9-7',
  approvals: 'M9 12l2 2 4-4M12 22s8-3 8-10V5l-8-3-8 3v7c0 7 8 10 8 10z',
  shield: 'M12 22s8-3 8-10V5l-8-3-8 3v7c0 7 8 10 8 10zM9 9l6 6m0-6-6 6',
  history: 'M3 12a9 9 0 1 0 2.6-6.4L3 8M3 3v5h5M12 7v5l3 2',
  settings: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2',
  plus: 'M12 5v14M5 12h14',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  back: 'M19 12H5m6 6-6-6 6-6',
  refresh: 'M20 7a9 9 0 0 0-15-2L2 8m0-5v5h5M4 17a9 9 0 0 0 15 2l3-3m0 5v-5h-5',
  search: 'M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-5-5',
  globe: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM2 12h20M12 2c5 5 5 15 0 20-5-5-5-15 0-20z',
  sparkles: 'M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4L12 2z',
  external: 'M13 5h6v6M19 5l-9 9M19 13v6H5V5h6',
  check: 'M5 12l4 4L19 6',
  menu: 'M4 6h16M4 12h16M4 18h16',
  close: 'M6 6l12 12M18 6L6 18',
  building: 'M3 21h18M5 21V4h10v17m0-10h4v10M8 8h4m-4 4h4m-4 4h4',
  info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 11v6m0-10h.01'
}

export function Icon({
  name,
  size = 19,
  className = ''
}) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name] || paths.info} />
    </svg>
  )
}

export function Brand() {
  return (
    <div className="brand">
      <span className="brand-mark">
        <Icon name="logo" size={24} />
      </span>

      <span>
        ProspectIQ
        <span className="brand-ai"> AI</span>
      </span>
    </div>
  )
}

export function StatusBadge({ status }) {
  const label = status || 'Unknown'

  return (
    <span
      className={
        'status status-' +
        String(label)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
      }
    >
      <span className="status-dot" />
      {label}
    </span>
  )
}

export function CompanyMark({ name = '' }) {
  const initials =
    String(name || '')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(word => word[0]?.toUpperCase())
      .join('') || 'C'

  const color =
    String(name)
      .split('')
      .reduce(
        (n, c) => n + c.charCodeAt(0),
        0
      ) % 4

  return (
    <span
      aria-hidden="true"
      className={'company-mark company-mark-' + color}
    >
      {initials}
    </span>
  )
}

export function EmptyState({
  icon = 'info',
  title,
  description,
  action
}) {
  return (
    <div className="empty-state">

      <div className="empty-icon">
        <Icon name={icon} size={25} />
      </div>

      <h3>{title}</h3>

      {description && <p>{description}</p>}

      {action}

    </div>
  )
}