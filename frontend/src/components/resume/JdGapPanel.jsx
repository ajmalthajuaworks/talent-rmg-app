import { useState } from 'react'
import { analyzeJdGapApi } from '../../api'

const STATUS_BADGE = {
  MET: { label: '✓ Met', bg: '#dcfce7', color: '#15803d' },
  GAP: { label: '⚠️ Gap', bg: '#fef3c7', color: '#b45309' },
  MISSING: { label: '✕ Missing', bg: '#fee2e2', color: '#dc2626' },
}

export default function JdGapPanel({ profile, jdResult, onApplyJdResult, onClear }) {
  const [open, setOpen] = useState(true)
  const [jdText, setJdText] = useState('')
  const [jdFile, setJdFile] = useState(null)
  const [reqYears, setReqYears] = useState('')
  const [prioInput, setPrioInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleFileChange = (e) => {
    const selected = e.target.files?.[0]
    e.target.value = ''
    if (!selected) return
    if (!/\.(doc|docx|pdf|txt)$/i.test(selected.name)) {
      setError('Unsupported file format. Please upload a .doc, .docx, .pdf, or .txt file.')
      return
    }
    setError('')
    setJdFile(selected)
    if (/\.txt$/i.test(selected.name)) {
      const reader = new FileReader()
      reader.onload = () => setJdText(String(reader.result || ''))
      reader.readAsText(selected)
    }
  }

  const handleAnalyze = async () => {
    setLoading(true); setError('')
    try {
      const prioritySkills = prioInput.split(',').map((s) => s.trim()).filter(Boolean)
      let res
      if (jdFile) {
        const fd = new FormData()
        if (profile?.id) fd.append('employee', String(profile.id))
        fd.append('file', jdFile)
        if (jdText.trim()) fd.append('job_description', jdText)
        if (prioritySkills.length) fd.append('priority_skills', JSON.stringify(prioritySkills))
        if (reqYears !== '') fd.append('required_years', String(reqYears))
        res = await analyzeJdGapApi(fd)
        if (res?.extracted_jd_text) setJdText(res.extracted_jd_text)
      } else {
        res = await analyzeJdGapApi({
          employee: profile?.id,
          job_description: jdText,
          priority_skills: prioritySkills,
          required_years: reqYears !== '' ? Number(reqYears) : null,
        })
      }
      onApplyJdResult(res)
    } catch (err) {
      setError(err?.message || 'Failed to analyze job description.')
    } finally {
      setLoading(false)
    }
  }

  const handleClear = () => {
    setJdText(''); setJdFile(null); setReqYears(''); setPrioInput(''); setError(''); onClear()
  }

  const exp = jdResult?.experience_analysis
  const canRun = (jdText.trim() || prioInput.trim() || jdFile) && !loading

  return (
    <div className="card no-print" style={{ marginBottom: '18px', border: '1px solid #dbeafe' }}>
      <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
        <div className="card-title" style={{ cursor: 'pointer' }} onClick={() => setOpen(!open)}>
          <span>🎯</span>
          <span>Experience-Prioritized JD Gap Analysis & Tailoring</span>
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          {jdResult && (
            <span className="badge" style={{ background: jdResult.jd_match_percentage >= 75 ? '#dcfce7' : '#fef3c7', color: jdResult.jd_match_percentage >= 75 ? '#15803d' : '#b45309', fontWeight: '800' }}>
              Position Match: {jdResult.jd_match_percentage}%
            </span>
          )}
          <button type="button" onClick={() => setOpen(!open)} className="btn btn-secondary btn-sm">
            {open ? 'Hide' : 'Show'}
          </button>
        </div>
      </div>

      {open && (
        <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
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
            className="form-control" rows={3} value={jdText} onChange={(e) => setJdText(e.target.value)}
            placeholder="Paste Customer Job Description or upload a .doc / .docx / .pdf / .txt file above..."
          />
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <div style={{ width: '160px' }}>
              <label style={{ fontSize: '11.5px', fontWeight: '700', color: '#475569', display: 'block', marginBottom: '4px' }}>Min Years Required</label>
              <input type="number" min="0" step="0.5" className="form-control" value={reqYears} onChange={(e) => setReqYears(e.target.value)} placeholder="Auto" />
            </div>
            <div style={{ flex: 1, minWidth: '220px' }}>
              <label style={{ fontSize: '11.5px', fontWeight: '700', color: '#475569', display: 'block', marginBottom: '4px' }}>Priority Skills (comma-separated)</label>
              <input type="text" className="form-control" value={prioInput} onChange={(e) => setPrioInput(e.target.value)} placeholder="e.g. Python, AWS Cloud, PostgreSQL" />
            </div>
            <button type="button" onClick={handleAnalyze} disabled={!canRun} className="btn btn-primary btn-sm">
              {loading ? 'Analyzing...' : '🎯 Analyze Position Fit & Tailor Resume'}
            </button>
            {jdResult && <button type="button" onClick={handleClear} className="btn btn-secondary btn-sm">Clear JD</button>}
          </div>

          {error && <div style={{ fontSize: '12.5px', color: '#dc2626', fontWeight: '600' }}>⚠️ {error}</div>}

          {jdResult && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '4px' }}>
              {exp && (
                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '10px 14px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', fontSize: '12.5px' }}>
                  <span><strong>Candidate Total:</strong> {exp.candidate_total_years} yrs</span>
                  <span><strong>Relevant Stack:</strong> {exp.relevant_years} yrs</span>
                  <span><strong>Position Required:</strong> {exp.required_years} yrs</span>
                  <span style={{ fontWeight: '700', color: exp.status === 'MET' ? '#15803d' : '#b45309' }}>
                    {exp.status === 'MET' ? '✓ Met' : `⚠️ -${exp.experience_gap_years} yrs Gap`}
                  </span>
                </div>
              )}

              {jdResult.skill_gaps?.length > 0 && (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
                    <thead>
                      <tr style={{ textAlign: 'left', borderBottom: '1px solid #e2e8f0', color: '#475569' }}>
                        <th style={{ padding: '6px 8px' }}>Skill</th>
                        <th style={{ padding: '6px 8px' }}>Priority</th>
                        <th style={{ padding: '6px 8px' }}>Project Exp</th>
                        <th style={{ padding: '6px 8px' }}>Current</th>
                        <th style={{ padding: '6px 8px' }}>Required</th>
                        <th style={{ padding: '6px 8px' }}>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {jdResult.skill_gaps.map((g) => {
                        const badge = STATUS_BADGE[g.status] || STATUS_BADGE.GAP
                        return (
                          <tr key={g.name} style={{ borderBottom: '1px solid #f1f5f9' }}>
                            <td style={{ padding: '6px 8px', fontWeight: '600' }}>{g.name}</td>
                            <td style={{ padding: '6px 8px' }}>{g.priority}</td>
                            <td style={{ padding: '6px 8px' }}>{g.years_used} yrs</td>
                            <td style={{ padding: '6px 8px' }}>{g.current_rating}</td>
                            <td style={{ padding: '6px 8px' }}>{g.required_level}</td>
                            <td style={{ padding: '6px 8px' }}>
                              <span className="badge" style={{ background: badge.bg, color: badge.color, fontSize: '11px', fontWeight: '700' }}>{badge.label}</span>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
