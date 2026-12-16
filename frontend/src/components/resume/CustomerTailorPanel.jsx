import { useState } from 'react'
import { tailorCustomerResumeApi } from '../../api'

export default function CustomerTailorPanel({ profile, tailored, onTailored, onReset }) {
  const [customerDetails, setCustomerDetails] = useState('')
  const [wantedSkills, setWantedSkills] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleTailor = async () => {
    setLoading(true); setError('')
    try {
      const res = await tailorCustomerResumeApi({
        employee: profile?.id,
        customer_details: customerDetails,
        wanted_skills: wantedSkills,
      })
      onTailored(res)
    } catch (err) {
      setError(err?.message || 'Unable to tailor resume right now.')
    } finally {
      setLoading(false)
    }
  }

  const handleReset = () => {
    setCustomerDetails(''); setWantedSkills(''); setError(''); onReset()
  }

  const canRun = (customerDetails.trim() || wantedSkills.trim()) && !loading

  return (
    <div className="card no-print" style={{ marginBottom: '18px', border: '1px solid #dbeafe' }}>
      <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
        <div className="card-title">
          <span>✨</span>
          <span>AI Customer Resume Tailoring</span>
        </div>
        {tailored && (
          <span className="badge" style={{ background: '#dcfce7', color: '#15803d', fontWeight: '700' }}>
            ✓ Tailored for Customer
          </span>
        )}
      </div>
      <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <textarea
          className="form-control" rows={3} value={customerDetails}
          onChange={(e) => setCustomerDetails(e.target.value)}
          placeholder="Paste Customer Project Details / Requirements (e.g., FinTech cloud migration requiring AWS, Python microservices, and zero-downtime release orchestration)..."
        />
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div style={{ flex: 1, minWidth: '240px' }}>
            <label style={{ fontSize: '11.5px', fontWeight: '700', color: '#475569', display: 'block', marginBottom: '4px' }}>
              Skills Customer Wants (comma-separated)
            </label>
            <input
              type="text" className="form-control" value={wantedSkills}
              onChange={(e) => setWantedSkills(e.target.value)}
              placeholder="e.g. AWS Cloud, Python, Docker, PostgreSQL"
            />
          </div>
          <button type="button" onClick={handleTailor} disabled={!canRun} className="btn btn-primary btn-sm">
            {loading ? 'Tailoring...' : '✨ AI Tailor Resume'}
          </button>
          {tailored && (
            <button type="button" onClick={handleReset} className="btn btn-secondary btn-sm">
              ↺ Reset to Original
            </button>
          )}
        </div>

        {error && <div style={{ fontSize: '12.5px', color: '#dc2626', fontWeight: '600' }}>⚠️ {error}</div>}

        {tailored && (
          <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {tailored.priority_skills?.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
                <span style={{ fontSize: '12px', fontWeight: '700', color: '#0f172a' }}>Arranged Priority Order:</span>
                {tailored.priority_skills.map((s) => (
                  <span key={s} style={{ background: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe', padding: '2px 8px', borderRadius: '6px', fontSize: '11.5px', fontWeight: '600' }}>
                    {s}
                  </span>
                ))}
              </div>
            )}
            {tailored.ai_recommendations?.length > 0 && (
              <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '12.5px', color: '#334155', lineHeight: '1.5' }}>
                {tailored.ai_recommendations.map((rec, i) => <li key={i}>{rec}</li>)}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
