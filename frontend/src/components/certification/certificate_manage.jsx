import { useState } from 'react'
import CertificationModal from './CertificationModal'

export default function CertificationsManager({ certifications = [], onAddCertification, onDeleteCertification }) {
  const [modalOpen, setModalOpen] = useState(false)

  const isExpired = (c) => {
    if (c.does_not_expire || !c.expiration_date) return false
    return new Date(c.expiration_date) < new Date()
  }

  return (
    <div>
      <div
        className="card"
        style={{
          borderRadius: '12px', border: '1px solid #e2e8f0',
          background: '#ffffff', boxShadow: '0 1px 3px rgba(0,0,0,0.03)', padding: '24px 28px'
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', paddingBottom: '14px', borderBottom: '1px solid #f1f5f9' }}>
          <div>
            <h2 style={{ fontSize: '16.5px', fontWeight: '800', color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span>🎓</span> Professional Certifications & Credentials
            </h2>
            <p style={{ fontSize: '12.5px', color: '#64748b', margin: '3px 0 0 0' }}>
              Maintain verified industry credentials, issuing authorities, and license validity (ENG-O15).
            </p>
          </div>
          <button onClick={() => setModalOpen(true)} className="btn btn-primary btn-sm" style={{ fontWeight: '700', borderRadius: '7px' }}>
            + Add Certification
          </button>
        </div>

        {/* Certifications List */}
        {certifications.length > 0 ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '16px' }}>
            {certifications.map((c) => {
              const expired = isExpired(c)
              return (
                <div
                  key={c.id}
                  style={{
                    padding: '18px 20px', borderRadius: '10px', border: '1.5px solid #e2e8f0', background: '#ffffff',
                    display: 'flex', flexDirection: 'column', justifyContent: 'space-between', boxShadow: '0 1px 2px rgba(0,0,0,0.02)'
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
                      <div style={{ fontSize: '14px', fontWeight: '800', color: '#0f172a', lineHeight: '1.4' }}>
                        {c.name}
                      </div>
                      <span
                        className="badge"
                        style={{
                          background: expired ? '#fee2e2' : '#dcfce7', color: expired ? '#dc2626' : '#15803d',
                          fontSize: '11px', fontWeight: '800', whiteSpace: 'nowrap'
                        }}
                      >
                        {expired ? 'EXPIRED' : c.does_not_expire ? 'LIFETIME' : 'ACTIVE'}
                      </span>
                    </div>

                    <div style={{ fontSize: '12.5px', color: '#2563eb', fontWeight: '600', marginTop: '4px' }}>
                      🏛️ {c.issuing_organization}
                    </div>

                    <div style={{ marginTop: '12px', fontSize: '12px', color: '#64748b', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      {c.credential_id && (
                        <div>
                          Credential ID: <code style={{ background: '#f1f5f9', padding: '2px 6px', borderRadius: '4px' }}>{c.credential_id}</code>
                        </div>
                      )}
                      <div>
                        📅 Issued: <strong>{c.issue_date}</strong>
                        {c.does_not_expire ? (
                          <span> · Does not expire</span>
                        ) : c.expiration_date ? (
                          <span> · Expires: <strong style={{ color: expired ? '#dc2626' : '#334155' }}>{c.expiration_date}</strong></span>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', paddingTop: '12px', borderTop: '1px solid #f1f5f9', gap: '8px' }}>
                    <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
                      {c.certificate_file && (
                        <a
                          href={c.certificate_file} target="_blank" rel="noreferrer"
                          style={{ fontSize: '12px', color: '#059669', fontWeight: '600', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                        >
                          📄 View Certificate ↗
                        </a>
                      )}
                      {c.credential_url && (
                        <a
                          href={c.credential_url} target="_blank" rel="noreferrer"
                          style={{ fontSize: '12px', color: '#2563eb', fontWeight: '600', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                        >
                          🔗 Verify Credential ↗
                        </a>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Delete certification "${c.name}"?`)) {
                          onDeleteCertification(c.id)
                        }
                      }}
                      style={{ background: 'none', border: 'none', color: '#dc2626', fontSize: '12px', fontWeight: '600', cursor: 'pointer', padding: '4px 8px' }}
                    >
                      🗑️ Delete
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <div style={{ textAlign: 'center', padding: '48px 20px', color: '#64748b' }}>
            <div style={{ fontSize: '42px', marginBottom: '8px' }}>🎓</div>
            <h4 style={{ fontSize: '15px', color: '#334155', marginBottom: '4px' }}>No Certifications Added Yet</h4>
            <p style={{ fontSize: '13px', marginBottom: '18px' }}>
              Add verified credentials (AWS, Azure, GCP, CNCF) to increase your RMG proposal match score.
            </p>
            <button onClick={() => setModalOpen(true)} className="btn btn-primary btn-sm">
              + Add Certification Now
            </button>
          </div>
        )}
      </div>

      <CertificationModal
        key={modalOpen ? 'cert-open' : 'cert-closed'}
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSubmit={onAddCertification}
      />
    </div>
  )
}
