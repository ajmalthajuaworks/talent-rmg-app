import { useState, useMemo } from 'react'
import AdjacentSkills from './AdjacentSkills'
import { TARGET_CAREER_PROFILES, RATING_LEVELS } from './careerProfilesData'

export default function GapAnalysis({ competencies = [], projects = [], onAddOrUpdateRating, onNavigate }) {
  const [selectedProfileId, setSelectedProfileId] = useState('fullstack-senior')
  const [activeGrowthTab, setActiveGrowthTab] = useState('benchmarks')

  const selectedProfile = useMemo(() => {
    return TARGET_CAREER_PROFILES.find((p) => p.id === selectedProfileId) || TARGET_CAREER_PROFILES[0]
  }, [selectedProfileId])

  const currentSkillMap = useMemo(() => {
    const map = {}
    competencies.forEach((c) => {
      const code = c.skill?.skill_code || c.skill_code
      const name = c.skill?.name || c.skill_name
      const rating = c.approved_rating || c.self_assessed_rating || 'ZERO'
      if (code) map[code] = { rating, obj: c }
      if (name) map[name.toLowerCase()] = { rating, obj: c }
    })
    return map
  }, [competencies])

  const analysisResults = useMemo(() => {
    let metCount = 0; let totalScoreEarned = 0; let totalScoreTarget = 0
    const rows = []
    for (const req of selectedProfile.requirements) {
      const targetVal = RATING_LEVELS[req.minRating] || 3
      totalScoreTarget += targetVal
      const current = currentSkillMap[req.skillCode] || currentSkillMap[req.skillName.toLowerCase()]
      const currentRating = current ? current.rating : null
      const currentVal = currentRating ? (RATING_LEVELS[currentRating] || 0) : 0
      totalScoreEarned += Math.min(currentVal, targetVal)
      let status = 'MET'; let gapText = 'Target Met'
      if (!currentRating) { status = 'MISSING'; gapText = 'Not Rated on Profile' }
      else if (currentVal < targetVal) { const diff = targetVal - currentVal; status = 'GAP'; gapText = `Need +${diff} level${diff > 1 ? 's' : ''}` }
      else { metCount += 1 }
      rows.push({ ...req, currentRating: currentRating || 'Not Rated', status, gapText, isMet: status === 'MET' })
    }
    const readinessPercentage = Math.round((totalScoreEarned / (totalScoreTarget || 1)) * 100)
    return { rows, metCount, totalCount: selectedProfile.requirements.length, readinessPercentage }
  }, [selectedProfile, currentSkillMap])

  return (
    <div>
      <div style={{ display: 'flex', gap: '12px', marginBottom: '20px' }}>
        <button
          type="button" onClick={() => setActiveGrowthTab('benchmarks')}
          className={`btn btn-sm ${activeGrowthTab === 'benchmarks' ? 'btn-primary' : 'btn-secondary'}`}
          style={{ fontWeight: '700', borderRadius: '8px' }}
        >
          📊 Target Career Benchmarks 
        </button>
        <button
          type="button" onClick={() => setActiveGrowthTab('adjacent')}
          className={`btn btn-sm ${activeGrowthTab === 'adjacent' ? 'btn-primary' : 'btn-secondary'}`}
          style={{ fontWeight: '700', borderRadius: '8px' }}
        >
          🔄 Adjacent & Transferable Skills 
        </button>
      </div>

      {activeGrowthTab === 'adjacent' ? (
        <AdjacentSkills competencies={competencies} projects={projects} onAddOrUpdateRating={onAddOrUpdateRating} />
      ) : (
        <>
          <div className="card" style={{ borderRadius: '12px', border: '1px solid #e2e8f0', background: '#ffffff', boxShadow: '0 1px 3px rgba(0,0,0,0.03)', padding: '24px 28px', marginBottom: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px' }}>
              <div>
                <h2 style={{ fontSize: '17px', fontWeight: '800', color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span>📊</span> Competency Gap Analysis & Career Benchmarks
                </h2>
                <p style={{ fontSize: '13px', color: '#64748b', margin: '4px 0 0 0' }}>
                  Benchmark verified skill levels against target engineering profiles to identify readiness gaps (ENG-O13).
                </p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '12.5px', fontWeight: '700', color: '#334155' }}>Target Profile:</span>
                <select value={selectedProfileId} onChange={(e) => setSelectedProfileId(e.target.value)} className="form-control" style={{ fontWeight: '700', fontSize: '13px', minWidth: '280px', borderColor: '#2563eb' }}>
                  {TARGET_CAREER_PROFILES.map((p) => (<option key={p.id} value={p.id}>{p.title}</option>))}
                </select>
              </div>
            </div>

            <div style={{ marginTop: '20px', padding: '16px 20px', background: '#f8fafc', borderRadius: '10px', border: '1px solid #e2e8f0', display: 'grid', gridTemplateColumns: '1fr auto', gap: '20px', alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: '14.5px', fontWeight: '800', color: '#0f172a' }}>{selectedProfile.title}</div>
                <div style={{ fontSize: '12.5px', color: '#64748b', marginTop: '3px' }}>
                  Unit: <strong>{selectedProfile.department}</strong> · Experience Target: <strong>{selectedProfile.experienceTarget}</strong>
                </div>
                <div style={{ fontSize: '13px', color: '#334155', marginTop: '6px' }}>{selectedProfile.description}</div>
              </div>
              <div style={{ textAlign: 'center', padding: '12px 24px', background: '#ffffff', borderRadius: '8px', border: '1.5px solid #bfdbfe' }}>
                <div style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Target Role Fit</div>
                <div style={{ fontSize: '26px', fontWeight: '900', color: analysisResults.readinessPercentage >= 75 ? '#16a34a' : analysisResults.readinessPercentage >= 50 ? '#d97706' : '#2563eb', marginTop: '2px' }}>
                  {analysisResults.readinessPercentage}%
                </div>
                <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                  {analysisResults.metCount} of {analysisResults.totalCount} Skills Met
                </div>
              </div>
            </div>

            <div style={{ marginTop: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: '600', color: '#475569', marginBottom: '6px' }}>
                <span>Competency Coverage</span>
                <span>{analysisResults.readinessPercentage}% Match</span>
              </div>
              <div className="progress-container" style={{ height: '10px' }}>
                <div className="progress-bar-fill" style={{ width: `${analysisResults.readinessPercentage}%`, background: analysisResults.readinessPercentage >= 75 ? '#16a34a' : analysisResults.readinessPercentage >= 50 ? '#d97706' : '#2563eb' }} />
              </div>
            </div>
          </div>

          <div className="card" style={{ borderRadius: '12px', border: '1px solid #e2e8f0', background: '#ffffff', boxShadow: '0 1px 3px rgba(0,0,0,0.03)', padding: '24px 28px' }}>
            <div className="card-header" style={{ padding: '0 0 16px 0', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div className="card-title" style={{ fontSize: '15px', fontWeight: '800' }}>
                📋 Required Competencies & Readiness Delta
              </div>
              <button onClick={() => onNavigate && onNavigate('skills-technical')} className="btn btn-primary btn-sm">
                + Manage Skills →
              </button>
            </div>
            <div className="table-wrapper" style={{ marginTop: '14px' }}>
              <table>
                <thead>
                  <tr>
                    <th>Skill Code</th>
                    <th>Required Competency</th>
                    <th>Target Minimum Level</th>
                    <th>Your Current Level</th>
                    <th>Gap Status (ENG-O13)</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {analysisResults.rows.map((row, idx) => (
                    <tr key={idx}>
                      <td><code>{row.skillCode}</code></td>
                      <td><strong>{row.skillName}</strong></td>
                      <td><span className="badge badge-rating" style={{ background: '#f1f5f9', color: '#1e293b', border: '1px solid #cbd5e1' }}>{row.minRating}</span></td>
                      <td>
                        <span className="badge" style={{ background: row.currentRating === 'Not Rated' ? '#f1f5f9' : '#eff6ff', color: row.currentRating === 'Not Rated' ? '#94a3b8' : '#1d4ed8', border: '1px solid', borderColor: row.currentRating === 'Not Rated' ? '#e2e8f0' : '#bfdbfe' }}>
                          {row.currentRating}
                        </span>
                      </td>
                      <td>
                        {row.status === 'MET' && <span className="badge" style={{ background: '#dcfce7', color: '#15803d', fontWeight: '800' }}>✓ Target Met</span>}
                        {row.status === 'GAP' && <span className="badge" style={{ background: '#fef3c7', color: '#b45309', fontWeight: '800' }}>⚠️ {row.gapText}</span>}
                        {row.status === 'MISSING' && <span className="badge" style={{ background: '#fee2e2', color: '#dc2626', fontWeight: '800' }}>✕ Not on Profile</span>}
                      </td>
                      <td>
                        <button type="button" onClick={() => onNavigate && onNavigate('skills-technical')} className="btn btn-outline btn-sm" style={{ fontSize: '11.5px', padding: '4px 10px' }}>
                          {row.status === 'MET' ? 'View' : 'Rate Skill →'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
