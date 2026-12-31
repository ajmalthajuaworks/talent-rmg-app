import { useState, useMemo, useEffect } from 'react'
import AdjacentSkills from './AdjacentSkills'
import JdGapPanel from './JdGapPanel'
import { TARGET_CAREER_PROFILES, RATING_LEVELS } from './careerProfilesData'
import { computeSkillExperienceMap } from './experienceUtils'
import { getPositionsApi } from '../../api'

function parseAdminPosition(pos) {
  const rawSkills = String(pos.required_skills || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const requirements = rawSkills.map((entry, idx) => {
    const match = entry.match(/^(.*?)\s*\(\s*(\d+(?:\.\d+)?)\s*\+?\s*yrs?\s*\)$/i)
    const skillName = (match ? match[1] : entry).trim()
    const minYears = match ? parseFloat(match[2]) : (pos.min_years_experience || 1)
    const minRating = minYears >= 5 ? 'EXPERT' : minYears >= 3 ? 'ADVANCED' : minYears >= 1 ? 'INTERMEDIATE' : 'BEGINNER'
    return {
      skillCode: `POS-${pos.id}-${idx + 1}`,
      skillName,
      minYears,
      minRating,
      isCore: true,
    }
  })
  return {
    id: `admin-${pos.id}`,
    title: pos.title,
    department: pos.department || 'General',
    minYears: Number(pos.min_years_experience || 0),
    experienceTarget: `${Number(pos.min_years_experience || 0)}+ Years`,
    description: pos.description || `Admin-defined position with ${requirements.length} required skill(s).`,
    isAdmin: true,
    requirements,
  }
}

export default function GapAnalysis({ profile = {}, competencies = [], projects = [], jobDescription = '', onChangeJobDescription, onAddOrUpdateRating, onNavigate }) {
  const [selectedProfileId, setSelectedProfileId] = useState('fullstack-senior')
  const [activeGrowthTab, setActiveGrowthTab] = useState(() => (jobDescription?.trim() ? 'jd' : 'benchmarks'))
  const [adminProfiles, setAdminProfiles] = useState([])

  useEffect(() => {
    getPositionsApi()
      .then((data) => {
        if (Array.isArray(data)) setAdminProfiles(data.map(parseAdminPosition))
      })
      .catch(() => {})
  }, [])

  const allProfiles = useMemo(
    () => [...adminProfiles, ...TARGET_CAREER_PROFILES],
    [adminProfiles]
  )

  const selectedProfile = useMemo(() => {
    return allProfiles.find((p) => p.id === selectedProfileId) || allProfiles[0]
  }, [allProfiles, selectedProfileId])

  const { skillYears, totalProjectYears } = useMemo(() => computeSkillExperienceMap(projects), [projects])
  const employeeYears = Math.round((totalProjectYears > 0 ? totalProjectYears : (parseFloat(profile?.years_of_experience) || 0)) * 10) / 10
  const expMet = employeeYears >= selectedProfile.minYears
  const expDiff = Math.max(0, Math.round((selectedProfile.minYears - employeeYears) * 10) / 10)

  const currentSkillMap = useMemo(() => {
    const map = {}
    competencies.forEach((c) => {
      const code = c.skill?.skill_code || c.skill_code
      const name = c.skill?.name || c.skill_name
      const rating = c.approved_rating || c.self_assessed_rating || null
      if (code) map[code] = { rating, obj: c }
      if (name) map[name.toLowerCase()] = { rating, obj: c }
    })
    return map
  }, [competencies])

  const analysisResults = useMemo(() => {
    let metCount = 0; let skillFractionSum = 0
    const rows = []
    for (const req of selectedProfile.requirements) {
      const targetVal = RATING_LEVELS[req.minRating] || 3
      const current = currentSkillMap[req.skillCode] || currentSkillMap[req.skillName.toLowerCase()]
      const currentRating = current ? current.rating : null
      const currentVal = currentRating ? (RATING_LEVELS[currentRating] || 0) : 0
      const yearsExp = skillYears[req.skillName.toLowerCase()] || 0
      const expGap = Math.max(0, Math.round((req.minYears - yearsExp) * 10) / 10)
      const diff = targetVal - currentVal

      let status = 'MET'; let gapText = 'Target Met'
      if (!currentRating) { status = 'MISSING'; gapText = 'Not Rated on Profile' }
      else if (currentVal < targetVal && yearsExp < req.minYears) { status = 'GAP'; gapText = `Need +${diff} lvl & +${expGap} yrs` }
      else if (currentVal < targetVal) { status = 'GAP'; gapText = `Need +${diff} level${diff > 1 ? 's' : ''}` }
      else if (yearsExp < req.minYears) { status = 'GAP'; gapText = `Need +${expGap} yrs exp` }
      else { metCount += 1 }

      const ratingRatio = currentRating ? Math.min(currentVal, targetVal) / targetVal : 0
      const expRatio = req.minYears > 0 ? Math.min(1, yearsExp / req.minYears) : 1
      skillFractionSum += currentRating ? (0.6 * ratingRatio + 0.4 * expRatio) : 0
      rows.push({ ...req, yearsExp, targetVal, currentRating: currentRating || 'Not Rated', status, gapText, isMet: status === 'MET' })
    }
    rows.sort((a, b) => (Number(b.isCore) - Number(a.isCore)) || (b.yearsExp - a.yearsExp))
    const skillScore = (skillFractionSum / (selectedProfile.requirements.length || 1)) * 100
    const posExpScore = (selectedProfile.minYears > 0 ? Math.min(1, employeeYears / selectedProfile.minYears) : 1) * 100
    const readinessPercentage = Math.round(0.7 * skillScore + 0.3 * posExpScore)
    return { rows, metCount, totalCount: selectedProfile.requirements.length, readinessPercentage }
  }, [selectedProfile, currentSkillMap, skillYears, employeeYears])

  return (
    <div>
      <div style={{ display: 'flex', gap: '12px', marginBottom: '20px' }}>
        <button type="button" onClick={() => setActiveGrowthTab('benchmarks')} className={`btn btn-sm ${activeGrowthTab === 'benchmarks' ? 'btn-primary' : 'btn-secondary'}`} style={{ fontWeight: '700', borderRadius: '8px' }}>
          📊 Target Career Benchmarks
        </button>
        <button type="button" onClick={() => setActiveGrowthTab('adjacent')} className={`btn btn-sm ${activeGrowthTab === 'adjacent' ? 'btn-primary' : 'btn-secondary'}`} style={{ fontWeight: '700', borderRadius: '8px' }}>
          🔄 Adjacent & Transferable Skills
        </button>
        <button type="button" onClick={() => setActiveGrowthTab('jd')} className={`btn btn-sm ${activeGrowthTab === 'jd' ? 'btn-primary' : 'btn-secondary'}`} style={{ fontWeight: '700', borderRadius: '8px' }}>
          🎯 Job Description Match
        </button>
      </div>

      {activeGrowthTab === 'adjacent' ? (
        <AdjacentSkills competencies={competencies} projects={projects} onAddOrUpdateRating={onAddOrUpdateRating} />
      ) : activeGrowthTab === 'jd' ? (
        <JdGapPanel profile={profile} jobDescription={jobDescription} onChangeJobDescription={onChangeJobDescription} onNavigate={onNavigate} />
      ) : (
        <>
          <div className="card" style={{ borderRadius: '12px', border: '1px solid #e2e8f0', background: '#ffffff', boxShadow: '0 1px 3px rgba(0,0,0,0.03)', padding: '24px 28px', marginBottom: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px' }}>
              <div>
                <h2 style={{ fontSize: '17px', fontWeight: '800', color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span>📊</span> Competency Gap Analysis & Career Benchmarks
                </h2>
                <p style={{ fontSize: '13px', color: '#64748b', margin: '4px 0 0 0' }}>
                  Evaluates both skill ratings and hands-on years of experience against the selected target position (ENG-O13).
                </p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '12.5px', fontWeight: '700', color: '#334155' }}>Target Profile:</span>
                <select value={selectedProfileId} onChange={(e) => setSelectedProfileId(e.target.value)} className="form-control" style={{ fontWeight: '700', fontSize: '13px', minWidth: '280px', borderColor: '#2563eb' }}>
                  {allProfiles.map((p) => (<option key={p.id} value={p.id}>{p.title}</option>))}
                </select>
              </div>
            </div>

            <div style={{ marginTop: '20px', padding: '16px 20px', background: '#f8fafc', borderRadius: '10px', border: '1px solid #e2e8f0', display: 'grid', gridTemplateColumns: '1fr auto', gap: '20px', alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: '14.5px', fontWeight: '800', color: '#0f172a' }}>{selectedProfile.title}</div>
                <div style={{ fontSize: '12.5px', color: '#64748b', marginTop: '4px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                  <span>Unit: <strong>{selectedProfile.department}</strong> · Target: <strong>{selectedProfile.experienceTarget}</strong> · Your Experience: <strong>{employeeYears} yrs</strong></span>
                  <span className="badge" style={{ background: expMet ? '#dcfce7' : '#fef3c7', color: expMet ? '#15803d' : '#b45309', fontWeight: '800', fontSize: '11px' }}>
                    {expMet ? `✓ Experience Met (${employeeYears} / ${selectedProfile.minYears}+ yrs)` : `⚠️ Need +${expDiff} yrs (${employeeYears} / ${selectedProfile.minYears} yrs needed)`}
                  </span>
                </div>
                <div style={{ fontSize: '13px', color: '#334155', marginTop: '6px' }}>{selectedProfile.description}</div>
              </div>
              <div style={{ textAlign: 'center', padding: '12px 24px', background: '#ffffff', borderRadius: '8px', border: '1.5px solid #bfdbfe' }}>
                <div style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Target Role Fit</div>
                <div style={{ fontSize: '26px', fontWeight: '900', color: analysisResults.readinessPercentage >= 75 ? '#16a34a' : analysisResults.readinessPercentage >= 50 ? '#d97706' : '#2563eb', marginTop: '2px' }}>
                  {analysisResults.readinessPercentage}%
                </div>
                <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>{analysisResults.metCount} of {analysisResults.totalCount} Skills Met</div>
              </div>
            </div>

            <div style={{ marginTop: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: '600', color: '#475569', marginBottom: '6px' }}>
                <span>Weighted Role Readiness (70% Skills & Rating/Exp + 30% Position Tenure)</span>
                <span>{analysisResults.readinessPercentage}% Match</span>
              </div>
              <div className="progress-container" style={{ height: '10px' }}>
                <div className="progress-bar-fill" style={{ width: `${analysisResults.readinessPercentage}%`, background: analysisResults.readinessPercentage >= 75 ? '#16a34a' : analysisResults.readinessPercentage >= 50 ? '#d97706' : '#2563eb' }} />
              </div>
            </div>
          </div>

          <div className="card" style={{ borderRadius: '12px', border: '1px solid #e2e8f0', background: '#ffffff', boxShadow: '0 1px 3px rgba(0,0,0,0.03)', padding: '24px 28px' }}>
            <div className="card-header" style={{ padding: '0 0 16px 0', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div className="card-title" style={{ fontSize: '15px', fontWeight: '800' }}>📋 Required Competencies & Readiness Delta</div>
              <button onClick={() => onNavigate && onNavigate('skills-technical')} className="btn btn-primary btn-sm">+ Manage Skills →</button>
            </div>
            <div className="table-wrapper" style={{ marginTop: '14px' }}>
              <table>
                <thead>
                  <tr>
                    <th>Skill Code</th>
                    <th>Required Competency</th>
                    <th>Exp (Yrs)</th>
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
                      <td>
                        <strong>{row.skillName}</strong>
                        {row.isCore && <span className="badge" style={{ marginLeft: '6px', background: '#eff6ff', color: '#1d4ed8', fontSize: '10.5px', fontWeight: '800' }}>Core</span>}
                      </td>
                      <td><span style={{ fontWeight: '700', color: row.yearsExp >= row.minYears ? '#15803d' : '#0f172a' }}>{row.yearsExp} / {row.minYears} yrs</span></td>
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
