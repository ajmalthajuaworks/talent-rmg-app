import { useState } from 'react'
import { aiResumeAssistApi } from '../../api'
import { DEFAULT_SKILL_TAXONOMY } from '../../data/initialData'

const QUICK_ROLES = ['Senior Full-Stack Engineer', 'Cloud & DevOps Architect', 'Backend Lead']

export default function AiResumeAssistant({
  profile = {}, projects = [], competencies = [], certifications = [],
  onSaveProfile, onUpdateProject, onAddOrUpdateRating
}) {
  const [targetRole, setTargetRole] = useState(profile?.designation || QUICK_ROLES[0])
  const [selectedProjectId, setSelectedProjectId] = useState(projects[0]?.id ? String(projects[0].id) : '')
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [result, setResult] = useState(null)
  const [appliedMsg, setAppliedMsg] = useState('')
  const [addedCodes, setAddedCodes] = useState([])

  const activeProjectId = selectedProjectId || (projects[0]?.id ? String(projects[0].id) : '')

  const runAssist = async (action) => {
    setLoading(true); setErrorMsg(''); setAppliedMsg('')
    try {
      const res = await aiResumeAssistApi({
        employee: profile?.id,
        action,
        target_role: targetRole,
        project_id: activeProjectId ? Number(activeProjectId) : null,
      })
      setResult(res?.data || res)
    } catch (err) {
      setErrorMsg(err?.message || 'Unable to generate AI suggestions right now.')
    } finally {
      setLoading(false)
    }
  }

  const handleApplySummary = async () => {
    if (!result?.polished_summary || !onSaveProfile) return
    await onSaveProfile({ ...profile, summary: result.polished_summary })
    setAppliedMsg('Executive summary applied to Profile Bio.')
  }

  const handleApplyProject = async () => {
    if (!result?.polished_project || !activeProjectId || !onUpdateProject) return
    await onUpdateProject(Number(activeProjectId), result.polished_project)
    setAppliedMsg('Polished details saved to project.')
  }

  const handleAddSkill = (sk) => {
    if (!onAddOrUpdateRating) return
    const matched = DEFAULT_SKILL_TAXONOMY.find(
      (t) => t.skill_code === sk.code || t.name.toLowerCase() === (sk.name || '').toLowerCase()
    )
    onAddOrUpdateRating({
      skill: matched || { name: sk.name, skill_code: sk.code, dimension: sk.dimension || 'TECHNICAL' },
      skill_id: matched?.id,
      skill_code: matched?.skill_code || sk.code,
      skill_name: matched?.name || sk.name,
      dimension: matched?.dimension || sk.dimension || 'TECHNICAL',
      self_assessed_rating: 'INTERMEDIATE',
      project_evidence: [],
    })
    setAddedCodes((prev) => [...prev, sk.code || sk.name])
  }

  const existingNames = new Set(competencies.map((c) => (c.skill?.name || c.skill_name || '').toLowerCase()))

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '16px' }}>
        <label style={{ fontSize: '13px', fontWeight: '700', color: '#0f172a', display: 'block', marginBottom: '6px' }}>
          Target Customer / Engineering Role ({projects.length} projects · {competencies.length} skills · {certifications.length} certs loaded)
        </label>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            type="text" className="form-control" style={{ flex: 1, minWidth: '220px' }}
            value={targetRole} onChange={(e) => setTargetRole(e.target.value)}
            placeholder="e.g. Senior Full-Stack Engineer"
          />
          <button type="button" onClick={() => runAssist('tailor_resume')} disabled={loading} className="btn btn-primary btn-sm">
            {loading ? 'Generating...' : '✨ Generate AI Resume Suggestions'}
          </button>
        </div>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '8px' }}>
          {QUICK_ROLES.map((role) => (
            <button key={role} type="button" onClick={() => setTargetRole(role)} className={`btn btn-sm ${targetRole === role ? 'btn-primary' : 'btn-secondary'}`} style={{ fontSize: '11.5px' }}>
              {role}
            </button>
          ))}
        </div>
        {errorMsg && <div style={{ marginTop: '10px', fontSize: '12.5px', color: '#dc2626', fontWeight: '600' }}>⚠️ {errorMsg}</div>}
        {appliedMsg && <div style={{ marginTop: '10px', fontSize: '12.5px', color: '#15803d', fontWeight: '600' }}>✅ {appliedMsg}</div>}
      </div>

      <div className="card" style={{ border: '1px solid #e2e8f0', borderRadius: '10px', padding: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '8px' }}>
          <strong style={{ fontSize: '14px', color: '#0f172a' }}>✍️ AI Summary Writer</strong>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="button" onClick={() => runAssist('polish_summary')} disabled={loading} className="btn btn-secondary btn-sm">✨ Rewrite Summary</button>
            {result?.polished_summary && (
              <button type="button" onClick={handleApplySummary} className="btn btn-primary btn-sm">✓ Apply to Profile Bio</button>
            )}
          </div>
        </div>
        <p style={{ fontSize: '13px', color: result?.polished_summary ? '#1e293b' : '#64748b', margin: 0, lineHeight: '1.55' }}>
          {result?.polished_summary || profile?.summary || 'Click "Generate AI Resume Suggestions" to craft a tailored customer-ready bio.'}
        </p>
      </div>

      <div className="card" style={{ border: '1px solid #e2e8f0', borderRadius: '10px', padding: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '10px' }}>
          <strong style={{ fontSize: '14px', color: '#0f172a' }}>🛠️ Project Enhancer</strong>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <select className="form-control" style={{ minWidth: '200px' }} value={activeProjectId} onChange={(e) => setSelectedProjectId(e.target.value)} disabled={projects.length === 0}>
              {projects.length === 0 && <option value="">No projects yet</option>}
              {projects.map((p) => <option key={p.id} value={p.id}>{p.project_name}</option>)}
            </select>
            <button type="button" onClick={() => runAssist('polish_project')} disabled={loading || !activeProjectId} className="btn btn-secondary btn-sm">
              ✨ Polish Selected Project
            </button>
            {result?.polished_project && activeProjectId && (
              <button type="button" onClick={handleApplyProject} className="btn btn-primary btn-sm">✓ Save to Project</button>
            )}
          </div>
        </div>
        {result?.polished_project ? (
          <div style={{ fontSize: '12.5px', color: '#334155', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div><strong>Business Problem:</strong> {result.polished_project.business_problem}</div>
            <div><strong>Responsibilities:</strong> {result.polished_project.individual_responsibilities}</div>
            <div style={{ color: '#15803d' }}><strong>Measurable Achievements:</strong> {result.polished_project.measurable_achievements}</div>
          </div>
        ) : <p style={{ fontSize: '12.5px', color: '#64748b', margin: 0 }}>Select a project and click "Polish Selected Project" to upgrade client-ready impact phrasing.</p>}
      </div>

      {result && (
        <div className="card" style={{ border: '1px solid #e2e8f0', borderRadius: '10px', padding: '16px' }}>
          <strong style={{ fontSize: '14px', color: '#0f172a', display: 'block', marginBottom: '10px' }}>🎯 AI Recommendations & Coaching Tips</strong>
          <ul style={{ paddingLeft: '18px', fontSize: '12.5px', color: '#334155', margin: '0 0 12px 0', lineHeight: '1.5' }}>
            {(result.improvement_tips || []).map((tip, i) => <li key={i}>{tip}</li>)}
          </ul>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {(result.recommended_skills || []).map((sk) => {
              const already = existingNames.has((sk.name || '').toLowerCase()) || addedCodes.includes(sk.code || sk.name)
              return (
                <div key={sk.code || sk.name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', background: '#f8fafc', padding: '8px 12px', borderRadius: '8px' }}>
                  <div style={{ fontSize: '12.5px' }}><strong>{sk.name}</strong> <span style={{ color: '#64748b' }}>({sk.dimension}) — {sk.reason}</span></div>
                  <button type="button" onClick={() => handleAddSkill(sk)} disabled={already} className={`btn btn-sm ${already ? 'btn-secondary' : 'btn-primary'}`}>
                    {already ? '✓ Added' : '+ Add Skill'}
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
