export default function ExportProspectsButton({
  prospects,
  campaignName
}) {
  function exportCSV() {
    const headers = [
      'Company',
      'Website',
      'Address',
      'Category',
      'Discovery Score',
      'Rationale',
      'Evidence URL',
      'Status'
    ]

    function escapeCSV(value) {
      let text = String(value ?? '')

      // Protect against CSV formula injection
      if (/^\s*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text)) {
        text = "'" + text
      }

      return '"' + text.replace(/"/g, '""') + '"'
    }

    const rows = prospects.map(p => [
      p.name,
      p.website,
      p.address,
      p.category,
      p.score,
      p.rationale,
      p.evidence_url,
      p.status
    ])

    const csv = [headers, ...rows]
      .map(row => row.map(escapeCSV).join(','))
      .join('\r\n')

    const blob = new Blob(
      ['\uFEFF', csv],
      { type: 'text/csv;charset=utf-8;' }
    )

    const url = URL.createObjectURL(blob)

    const filename = String(campaignName || 'prospects')
      .replace(/[^a-zA-Z0-9_-]/g, '-')
      .slice(0, 80)

    const link = document.createElement('a')

    link.href = url
    link.download = `${filename}-prospects.csv`

    document.body.appendChild(link)

    link.click()
    link.remove()

    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <button
      className="primary"
      disabled={!prospects.length}
      onClick={exportCSV}
      style={{ margin: '15px 0' }}
    >
      Export CSV ({prospects.length})
    </button>
  )
}