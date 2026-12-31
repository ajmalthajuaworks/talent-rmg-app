import { useState } from 'react'

export default function ManualEntryForm({ profile, onSave }) {
  const [form, setForm] = useState({
    first_name: profile?.user?.first_name || '',
    last_name: profile?.user?.last_name || '',
    email: profile?.user?.email || '',
    phone: profile?.phone || '',
    location: profile?.location || '',
    linkedin_url: profile?.linkedin_url || '',
    summary: profile?.summary || ''
  })
  const [error, setError] = useState('')

  const handleSubmit = (e) => {
    e.preventDefault()
    const requiredFields = [
      ['first_name', 'First Name'],
      ['last_name', 'Last Name'],
      ['email', 'Email Address'],
      ['phone', 'Phone Number'],
      ['location', 'Location'],
      ['linkedin_url', 'LinkedIn URL'],
      ['summary', 'Professional Bio / Summary'],
    ]
    const missing = requiredFields.filter(([key]) => !String(form[key] || '').trim()).map(([, label]) => label)
    if (missing.length > 0) {
      setError(`All fields are mandatory. Please complete: ${missing.join(', ')}.`)
      return
    }
    setError('')
    onSave({
      first_name: form.first_name.trim(),
      last_name: form.last_name.trim(),
      email: form.email.trim(),
      phone: form.phone.trim(),
      location: form.location.trim(),
      linkedin_url: form.linkedin_url.trim(),
      summary: form.summary.trim(),
    })
  }

  return (
    <div className="card" style={{ borderRadius: '12px', border: '1px solid #e2e8f0' }}>
      <div className="card-header" style={{ padding: '18px 24px', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div className="card-title" style={{ fontSize: '15px', fontWeight: '800', color: '#0f172a' }}>
          <span>📝</span> Personal & Contact Details
        </div>
        <span style={{ fontSize: '11.5px', fontWeight: '700', color: '#dc2626' }}>* All fields are mandatory</span>
      </div>
      <form onSubmit={handleSubmit} style={{ padding: '24px' }}>
        {error && (
          <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#dc2626', borderRadius: '8px', padding: '10px 14px', fontSize: '12.5px', fontWeight: '600', marginBottom: '16px' }}>
            ⚠️ {error}
          </div>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px 20px', marginBottom: '16px' }}>
          <div className="form-group">
            <label>First Name <span style={{ color: '#dc2626' }}>*</span></label>
            <input type="text" className="form-control" value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} required />
          </div>
          <div className="form-group">
            <label>Last Name <span style={{ color: '#dc2626' }}>*</span></label>
            <input type="text" className="form-control" value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} required />
          </div>
          <div className="form-group">
            <label>Email Address <span style={{ color: '#dc2626' }}>*</span></label>
            <input type="email" className="form-control" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
          </div>
          <div className="form-group">
            <label>Phone Number <span style={{ color: '#dc2626' }}>*</span></label>
            <input type="text" className="form-control" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required />
          </div>
          <div className="form-group">
            <label>Location <span style={{ color: '#dc2626' }}>*</span></label>
            <input type="text" className="form-control" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} required />
          </div>
          <div className="form-group">
            <label>LinkedIn URL <span style={{ color: '#dc2626' }}>*</span></label>
            <input type="text" className="form-control" value={form.linkedin_url} onChange={(e) => setForm({ ...form, linkedin_url: e.target.value })} required />
          </div>
        </div>
        <div className="form-group" style={{ marginBottom: '20px' }}>
          <label>Professional Bio / Summary <span style={{ color: '#dc2626' }}>*</span></label>
          <textarea rows={3} className="form-control" value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} required />
        </div>
        <button type="submit" className="btn btn-primary" style={{ padding: '9px 20px', fontWeight: '700' }}>
          Save Personal Info
        </button>
      </form>
    </div>
  )
}
