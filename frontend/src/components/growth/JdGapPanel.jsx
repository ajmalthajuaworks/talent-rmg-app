import { useState } from 'react'
import { analyzeJdGapApi } from '../../api'

const ELIGIBILITY_STYLES = {
  ELIGIBLE: { badge: '✓ Eligible for Position', bg: '#f0fdf4', border: '#bbf7d0', color: '#15803d', pillBg: '#dcfce7' },
  PARTIALLY_ELIGIBLE: { badge: '⚠️ Partially Eligible', bg: '#fffbeb', border: '#fde68a', color: '#b45309', pillBg: '#fef3c7' },
  NOT_ELIGIBLE: { badge: '✕ Not Eligible Yet', bg: '#fef2f2', border: '#fecaca', color: '#dc2626', pillBg: '#fee2e2' },
}

const STATUS_BADGE = {
  MET: { label: '✓ Met', bg: '#dcfce7', color: '#15803d' },
  GAP: { label: '⚠️ Gap', bg: '#fef3c7', color: '#b45309' },
  MISSING: { label: '✕ Missing', bg: '#fee2e2', color: '#dc2626' },
}

export default function JdGapPanel({ profile, jobDescription = '', onChangeJobDescription, onNavigate }) {
  const [jdResult, setJdResult] = useState(null)
  const [jdFile, setJdFile] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleFileChange = (e) => {
    const selected = e.target.files?.[0]
    e.target.value = ''
    if (!selected) return
    const ok = /\.(doc|docx|pdf|txt)$/i.test(selected.name)
    if (!ok) {
      setError('Unsupported file format. Please upload a .doc, .docx, .pdf, or .txt file.')
      return
    }
    setError('')
    setJdFile(selected)
    if (/\.txt$/i.test(selected.name)) {
      const reader = new FileReader()
      reader.onload = () => {
        if (onChangeJobDescription) onChangeJobDescription(String(reader.result || ''))
      }
      reader.readAsText(selected)
    }
  }

  const handleAnalyze = async () => {
    setLoading(true); setError('')
    try {
      let res
      if (jdFile) {
        const fd = new FormData()
        if (profile?.id) fd.append('employee', String(profile.id))
        fd.append('file', jdFile)
        if (jobDescription.trim()) fd.append('job_description', jobDescription)
        res = await analyzeJdGapApi(fd)
        if (res?.extracted_jd_text && onChangeJobDescription) {
          onChangeJobDescription(res.extracted_jd_text)
        }
      } else {
        res = await analyzeJdGapApi({ employee: profile?.id, job_description: jobDescription })
      }
      setJdResult(res)
    } catch (err) {
      setError(err?.message || 'Failed to analyze job description eligibility.')
    } finally {
      setLoading(false)
    }
  }

  const handleClear = () => {
    setJdResult(null); setJdFile(null); setError('')
    if (onChangeJobDescription) onChangeJobDescription('')
  }

  const exp = jdResult?.experience_analysis
  const elig = jdResult?.eligibility
  const eStyle = ELIGIBILITY_STYLES[elig?.status] || ELIGIBILITY_STYLES.PARTIALLY_ELIGIBLE
  const canRun = (jobDescription.trim().length > 0 || Boolean(jdFile)) && !loading

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div className="card" style={{ borderRadius: '12px', border: '1px solid #dbeafe', padding: '24px 28px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '12px' }}>
          <div>
            <h2 style={{ fontSize: '17px', fontWeight: '800', color: '#0f172a', margin: 0 }}>🎯 Job Description Eligibility & Skill Gap Check</h2>
            <p style={{ fontSize: '13px', color: '#64748b', margin: '4px 0 0 0' }}>Check whether your experience and validated skills qualify for a target JD, and see exact gaps to close.</p>
          </div>
          {jdResult && (
            <span className="badge" style={{ background: eStyle.pillBg, color: eStyle.color, fontWeight: '800', fontSize: '13px', padding: '6px 12px' }}>
              JD Match: {jdResult.jd_match_percentage}%
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '10px' }}>
          <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer', margin: 0 }}>
            📎 Upload JD (.doc, .docx, .pdf, .txt)
            <input type="file" accept=".doc,.docx,.pdf,.txt" style={{ display: 'none' }} onChange={handleFileChange} />
          </label>
          {jdFile && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe', padding: '4px 10px', borderRadius: '99px', fontSize: '12px', fontWeight: '600' }}>
              📄 {jdFile.name}
              <button type="button" onClick={() => setJdFile(null)} style={{ background: 'none', border: 'none', color: '#dc2626', cursor: 'pointer', fontWeight: '800', padding: 0 }} title="Remove file">✕</button>
            </span>
          )}
        </div>

        <textarea
          className="form-control" rows={4} value={jobDescription}
          onChange={(e) => onChangeJobDescription && onChangeJobDescription(e.target.value)}
          placeholder="Paste target Job Description or upload a .doc / .docx / .pdf / .txt file above..."
        />
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '12px' }}>
          <button type="button" onClick={handleAnalyze} disabled={!canRun} className="btn btn-primary btn-sm">
            {loading ? 'Analyzing...' : '🔍 Analyze JD Eligibility'}
          </button>
          <button type="button" onClick={() => onNavigate && onNavigate('resume')} className="btn btn-secondary btn-sm">
            ✨ Generate Tailored Resume →
          </button>
          {(jobDescription || jdResult || jdFile) && (
            <button type="button" onClick={handleClear} className="btn btn-secondary btn-sm">Clear</button>
          )}
        </div>
        {error && <div style={{ fontSize: '12.5px', color: '#dc2626', fontWeight: '600', marginTop: '10px' }}>⚠️ {error}</div>}
      </div>

      {jdResult && (
        <>
          {elig && (
            <div style={{ background: eStyle.bg, border: `1.5px solid ${eStyle.border}`, borderRadius: '12px', padding: '18px 22px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
              <div style={{ flex: 1, minWidth: '240px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span className="badge" style={{ background: eStyle.pillBg, color: eStyle.color, fontWeight: '800', fontSize: '12px' }}>{eStyle.badge}</span>
                  <strong style={{ fontSize: '15px', color: '#0f172a' }}>{elig.label}</strong>
                </div>
                <p style={{ fontSize: '13px', color: '#334155', margin: '6px 0 0 0' }}>{elig.reason}</p>
              </div>
              <div style={{ textAlign: 'center', padding: '10px 22px', background: '#ffffff', borderRadius: '10px', border: `1.5px solid ${eStyle.border}` }}>
                <div style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>JD Match</div>
                <div style={{ fontSize: '26px', fontWeight: '900', color: eStyle.color }}>{jdResult.jd_match_percentage}%</div>
              </div>
            </div>
          )}

          {exp && (
            <div className="card" style={{ borderRadius: '12px', padding: '16px 22px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '12px' }}>
              <div><div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: '700' }}>Candidate Years</div><div style={{ fontSize: '18px', fontWeight: '800', color: '#0f172a' }}>{exp.candidate_total_years} yrs</div></div>
              <div><div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: '700' }}>Relevant Skill Years</div><div style={{ fontSize: '18px', fontWeight: '800', color: '#2563eb' }}>{exp.relevant_years} yrs</div></div>
              <div><div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: '700' }}>Required Years</div><div style={{ fontSize: '18px', fontWeight: '800', color: '#0f172a' }}>{exp.required_years} yrs</div></div>
              <div><div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: '700' }}>Experience Status</div><div style={{ fontSize: '16px', fontWeight: '800', color: exp.status === 'MET' ? '#15803d' : '#b45309' }}>{exp.status === 'MET' ? '✓ Met' : `-${exp.experience_gap_years} yrs gap`}</div></div>
            </div>
          )}

          {jdResult.improvement_suggestions?.length > 0 && (
            <div className="card" style={{ borderRadius: '12px', padding: '18px 22px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '10px' }}>
                <strong style={{ fontSize: '14.5px', color: '#0f172a' }}>📈 What Needs to Improve</strong>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button type="button" onClick={() => onNavigate && onNavigate('skills-technical')} className="btn btn-secondary btn-sm">Manage Skills →</button>
                  <button type="button" onClick={() => onNavigate && onNavigate('projects')} className="btn btn-secondary btn-sm">Update Projects →</button>
                </div>
              </div>
              <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '13px', color: '#334155', lineHeight: '1.6' }}>
                {jdResult.improvement_suggestions.map((tip, i) => <li key={i}>{tip}</li>)}
              </ul>
            </div>
          )}

          {jdResult.skill_gaps?.length > 0 && (
            <div className="card" style={{ borderRadius: '12px', padding: '20px 24px' }}>
              <strong style={{ fontSize: '14.5px', color: '#0f172a', display: 'block', marginBottom: '12px' }}>📋 JD Skill Breakdown</strong>
              <div className="table-wrapper">
                <table>
                  <thead><tr><th>Priority</th><th>Skill</th><th>Your Exp (Yrs)</th><th>Current Level</th><th>Required Level</th><th>Status</th></tr></thead>
                  <tbody>
                    {jdResult.skill_gaps.map((g) => {
                      const b = STATUS_BADGE[g.status] || STATUS_BADGE.GAP
                      return (
                        <tr key={g.name}>
                          <td><span className="badge" style={{ background: g.priority === 'HIGH' ? '#eff6ff' : '#f1f5f9', color: g.priority === 'HIGH' ? '#1d4ed8' : '#475569', fontWeight: '700' }}>{g.priority}</span></td>
                          <td><strong>{g.name}</strong></td>
                          <td>{g.years_used} yrs</td>
                          <td>{g.current_rating}</td>
                          <td>{g.required_level}</td>
                          <td><span className="badge" style={{ background: b.bg, color: b.color, fontWeight: '800' }}>{b.label}</span></td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
