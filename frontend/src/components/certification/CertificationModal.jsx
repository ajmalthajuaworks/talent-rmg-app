import { useState } from 'react'
import { parseCertificateApi } from '../../api'

export default function CertificationModal({ isOpen, onClose, onSubmit }) {
  const [formData, setFormData] = useState({
    name: '',
    issuing_organization: 'Amazon Web Services',
    credential_id: '',
    credential_url: '',
    issue_date: new Date().toISOString().split('T')[0],
    expiration_date: '',
    does_not_expire: false,
    verification_status: 'ACTIVE',
    certificate_file: null
  })
  const [parsing, setParsing] = useState(false)
  const [parseMsg, setParseMsg] = useState('')

  const quickOrgs = ['Amazon Web Services', 'Microsoft', 'Google Cloud', 'CNCF / Linux Foundation', 'Cisco', 'HashiCorp', 'Oracle']

  if (!isOpen) return null

  const handleFileSelect = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setFormData((prev) => ({ ...prev, certificate_file: file }))
    setParsing(true)
    setParseMsg('⏳ Extracting certificate details...')
    try {
      const res = await parseCertificateApi(file)
      const d = res?.data || {}
      setFormData((prev) => ({
        ...prev,
        certificate_file: file,
        name: d.name || prev.name,
        issuing_organization: d.issuing_organization || prev.issuing_organization,
        credential_id: d.credential_id || prev.credential_id,
        credential_url: d.credential_url || prev.credential_url,
        issue_date: d.issue_date || prev.issue_date,
        expiration_date: d.does_not_expire ? '' : (d.expiration_date || prev.expiration_date),
        does_not_expire: Boolean(d.does_not_expire),
      }))
      setParseMsg('✨ Auto-filled from certificate. Please review and save.')
    } catch (err) {
      console.warn(err)
      setParseMsg('⚠️ Could not auto-fill certificate; file attached for upload.')
    } finally {
      setParsing(false)
    }
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    onSubmit({
      ...formData,
      expiration_date: formData.does_not_expire ? null : formData.expiration_date || null
    })
    onClose()
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: '580px' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800' }}>🎓 Add Professional Certification</h3>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ background: '#f8fafc', border: '1.5px dashed #cbd5e1', borderRadius: '8px', padding: '12px 14px' }}>
              <label style={{ fontSize: '12.5px', fontWeight: '700', color: '#0f172a', display: 'block', marginBottom: '6px' }}>
                📄 Upload Certificate PDF / Image (AI Auto-Fill)
              </label>
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                onChange={handleFileSelect}
                disabled={parsing}
                style={{ fontSize: '12.5px', width: '100%' }}
              />
              {parseMsg && (
                <div style={{ fontSize: '12px', marginTop: '6px', color: parsing ? '#2563eb' : '#047857', fontWeight: '600' }}>
                  {parseMsg}
                </div>
              )}
            </div>

            <div className="form-group" style={{ margin: 0 }}>
              <label style={{ fontSize: '12.5px', fontWeight: '600', marginBottom: '4px', display: 'block' }}>Certification Name *</label>
              <input
                type="text" required className="form-control"
                placeholder="e.g. AWS Certified Solutions Architect - Associate"
                value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              />
            </div>
            <div className="form-group" style={{ margin: 0 }}>
              <label style={{ fontSize: '12.5px', fontWeight: '600', marginBottom: '4px', display: 'block' }}>Issuing Organization *</label>
              <input
                type="text" required className="form-control"
                placeholder="e.g. Amazon Web Services"
                value={formData.issuing_organization} onChange={(e) => setFormData({ ...formData, issuing_organization: e.target.value })}
              />
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '6px' }}>
                {quickOrgs.map((org) => (
                  <button
                    key={org} type="button" onClick={() => setFormData({ ...formData, issuing_organization: org })}
                    style={{ fontSize: '11px', padding: '2px 8px', borderRadius: '4px', border: '1px solid #cbd5e1', background: '#f8fafc', cursor: 'pointer' }}
                  >
                    {org}
                  </button>
                ))}
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div className="form-group" style={{ margin: 0 }}>
                <label style={{ fontSize: '12.5px', fontWeight: '600', marginBottom: '4px', display: 'block' }}>Credential ID</label>
                <input
                  type="text" className="form-control" placeholder="e.g. AWS-PSA-98213"
                  value={formData.credential_id} onChange={(e) => setFormData({ ...formData, credential_id: e.target.value })}
                />
              </div>
              <div className="form-group" style={{ margin: 0 }}>
                <label style={{ fontSize: '12.5px', fontWeight: '600', marginBottom: '4px', display: 'block' }}>Verification URL</label>
                <input
                  type="url" className="form-control" placeholder="https://credly.com/..."
                  value={formData.credential_url} onChange={(e) => setFormData({ ...formData, credential_url: e.target.value })}
                />
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div className="form-group" style={{ margin: 0 }}>
                <label style={{ fontSize: '12.5px', fontWeight: '600', marginBottom: '4px', display: 'block' }}>Issue Date *</label>
                <input
                  type="date" required className="form-control"
                  value={formData.issue_date} onChange={(e) => setFormData({ ...formData, issue_date: e.target.value })}
                />
              </div>
              {!formData.does_not_expire && (
                <div className="form-group" style={{ margin: 0 }}>
                  <label style={{ fontSize: '12.5px', fontWeight: '600', marginBottom: '4px', display: 'block' }}>Expiration Date</label>
                  <input
                    type="date" className="form-control"
                    value={formData.expiration_date} onChange={(e) => setFormData({ ...formData, expiration_date: e.target.value })}
                  />
                </div>
              )}
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px' }}>
              <input
                type="checkbox" checked={formData.does_not_expire}
                onChange={(e) => setFormData({ ...formData, does_not_expire: e.target.checked })}
              />
              <span>This certification does not expire (Lifetime validity)</span>
            </label>
          </div>
          <div className="modal-footer" style={{ marginTop: '16px' }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={parsing}>Save Certification</button>
          </div>
        </form>
      </div>
    </div>
  )
}
