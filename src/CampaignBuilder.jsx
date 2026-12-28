import { useState } from 'react'
import { Icon } from './UI'

export default function CampaignBuilder({
  onCreate,
  onCancel,
  saving = false
}) {
  const [form, setForm] = useState({
    name: '',
    industry: '',
    country: '',
    icp: '',
    service: '',
    exclusions: '',
    volume: 20
  })

  function handleChange(e) {
    const { name, value } = e.target

    setForm(prev => ({
      ...prev,
      [name]: value
    }))
  }

  function handleSubmit(e) {
    e.preventDefault()

    if (!saving) {
      onCreate({
        ...form,
        volume: Number(form.volume)
      })
    }
  }

  return (
    <section className="panel campaign-builder">

      <div className="panel-heading">

        <div className="heading-with-icon">

          <span className="metric-icon violet">
            <Icon name="campaigns" />
          </span>

          <div>
            <h2>Create a campaign</h2>
            <p className="muted">
              Define your target market and ideal customer.
            </p>
          </div>

        </div>

        {onCancel && (
          <button
            className="icon-button"
            onClick={onCancel}
            disabled={saving}
            aria-label="Close campaign form"
          >
            <Icon name="close" />
          </button>
        )}

      </div>

      <form
        className="campaign-form form-grid"
        onSubmit={handleSubmit}
      >

        <label className="full-field">
          Campaign name
          <input
            name="name"
            value={form.name}
            onChange={handleChange}
            placeholder="UK Real Estate Campaign"
            required
            disabled={saving}
          />
        </label>

        <label>
          Target industry
          <input
            name="industry"
            value={form.industry}
            onChange={handleChange}
            placeholder="Real Estate"
            required
            disabled={saving}
          />
        </label>

        <label>
          Target country
          <input
            name="country"
            value={form.country}
            onChange={handleChange}
            placeholder="United Kingdom"
            required
            disabled={saving}
          />
        </label>

        <label className="full-field">
          Product or service offered
          <input
            name="service"
            value={form.service}
            onChange={handleChange}
            placeholder="AI Customer Support Automation"
            required
            disabled={saving}
          />
        </label>

        <label>
          Ideal customer profile (ICP)
          <textarea
            name="icp"
            value={form.icp}
            onChange={handleChange}
            placeholder="Small real estate agencies"
            required
            disabled={saving}
          />
        </label>

        <label>
          Exclusions (optional)
          <textarea
            name="exclusions"
            value={form.exclusions}
            onChange={handleChange}
            placeholder="Large enterprises"
            disabled={saving}
          />
        </label>

        <label>
          Target number of companies
          <input
            type="number"
            min="1"
            max="100"
            name="volume"
            value={form.volume}
            onChange={handleChange}
            required
            disabled={saving}
          />

          <small>
            Between 1 and 100 companies.
          </small>
        </label>

        <div className="form-footer full-field">

          {onCancel && (
            <button
              type="button"
              className="secondary"
              onClick={onCancel}
              disabled={saving}
            >
              Cancel
            </button>
          )}

          <button
            className="primary"
            type="submit"
            disabled={saving}
          >
            <Icon name="plus" size={18} />

            {saving
              ? 'Creating…'
              : 'Create campaign'}
          </button>

        </div>

      </form>

    </section>
  )
}