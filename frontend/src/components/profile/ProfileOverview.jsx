import { useState, useMemo, useEffect } from 'react'
import { getPositionsApi } from '../../api'
import { computeSkillExperienceMap } from '../growth/experienceUtils'
import ReadinessChecklist from './ReadinessChecklist'

export default function ProfileOverview({
  profile = {},
  projects = [],
  competencies = [],
  certifications = [],
  health = null,
  onNavigate,
  onCompleteReminder
}) {
  const [adminPositions, setAdminPositions] = useState([])
  const [historyModalOpen, setHistoryModalOpen] = useState(false)

  useEffect(() => {
    getPositionsApi()
      .then((data) => { if (Array.isArray(data)) setAdminPositions(data) })
      .catch(() => {})
  }, [])

  const fullName = `${profile?.user?.first_name || ''} ${profile?.user?.last_name || ''}`.trim() || profile?.user?.username || 'Employee'
  const initials = fullName.split(/\s+/).map((n) => n[0]).join('').slice(0, 2).toUpperCase() || 'EM'

  // Counts
  const approvedSkills = competencies.filter((c) => c.validation_status === 'APPROVED').length
  const pendingSkills = competencies.filter((c) => ['PENDING', 'DRAFT'].includes((c.validation_status || 'DRAFT').toUpperCase())).length
  const actionSkills = competencies.filter((c) => ['REJECTED', 'REVISED'].includes((c.validation_status || '').toUpperCase())).length

  const approvedProjects = projects.filter((p) => ['APPROVED', 'VALIDATED'].includes((p.validation_status || '').toUpperCase())).length
  const pendingProjects = projects.filter((p) => !['APPROVED', 'VALIDATED', 'REJECTED'].includes((p.validation_status || '').toUpperCase())).length

  const techCount = competencies.filter((c) => (c.skill?.dimension || c.dimension) === 'TECHNICAL').length
  const domainCount = competencies.filter((c) => (c.skill?.dimension || c.dimension) === 'DOMAIN').length
  const funcCount = competencies.filter((c) => (c.skill?.dimension || c.dimension) === 'FUNCTIONAL').length
  const totalSkills = competencies.length || 1

  // Experience & Completeness
  const { totalProjectYears } = useMemo(() => computeSkillExperienceMap(projects), [projects])
  const employeeYears = Math.round((totalProjectYears > 0 ? totalProjectYears : (parseFloat(profile?.years_of_experience) || 0)) * 10) / 10

  let completenessScore = 0
  if (profile?.designation && profile?.department) completenessScore += 20
  if (projects.length >= 1) completenessScore += 30
  if (techCount > 0) completenessScore += 20
  if (domainCount > 0) completenessScore += 15
  if (funcCount > 0) completenessScore += 15

  // Freshness
  const daysUntilDue = health?.days_until_due ?? profile?.days_until_due ?? 90
  const daysSince = health?.days_since_update ?? profile?.days_since_update ?? 0
  const freshness = health?.freshness_status || profile?.freshness_status || 'FRESH'
  const isOverdue = freshness === 'OVERDUE' || daysUntilDue === 0
  const isWarning = !isOverdue && (freshness === 'WARNING' || daysUntilDue <= 15)
  const freshnessColor = isOverdue ? '#dc2626' : isWarning ? '#d97706' : '#16a34a'

  // Target Position Fit
  const matchedPos = useMemo(() => {
    const target = (profile?.target_position || '').trim().toLowerCase()
    if (!target) return adminPositions[0] || null
    return adminPositions.find((p) => p.title.toLowerCase() === target) || null
  }, [profile?.target_position, adminPositions])

  const posFit = useMemo(() => {
    if (!matchedPos) return null
    const raw = String(matchedPos.required_skills || '').split(',').map((s) => s.trim()).filter(Boolean)
    const names = raw.map((entry) => entry.replace(/\s*\([^)]*\)\s*$/, '').trim()).filter(Boolean)
    const lowerSet = new Set(competencies.map((c) => (c.skill?.name || c.skill_name || '').toLowerCase()))
    const met = names.filter((nm) => lowerSet.has(nm.toLowerCase()))
    const missing = names.filter((nm) => !lowerSet.has(nm.toLowerCase()))
    const pct = names.length > 0 ? Math.round((met.length / names.length) * 100) : 0
    return { title: matchedPos.title, metCount: met.length, totalCount: names.length, missing, pct, minYears: matchedPos.min_years_experience || 0 }
  }, [matchedPos, competencies])

  // Action Required Items
  const hasReminder = profile?.needs_project_update || profile?.admin_feedback || profile?.reminder_status === 'ACTION_REQUIRED'
  const isCompleted = profile?.reminder_status === 'COMPLETED_BY_EMPLOYEE'
  const actionItems = useMemo(() => {
    const list = []
    if (isOverdue) {
      list.push({ id: 'overdue', icon: '⚠️', color: '#dc2626', title: 'Profile Refresh Overdue', desc: `${daysSince} days since last update.`, tab: 'profile-setup' })
    } else if (isWarning) {
      list.push({ id: 'due-soon', icon: '⏳', color: '#d97706', title: 'Update Due Soon', desc: `Quarterly review ends in ${daysUntilDue} day${daysUntilDue === 1 ? '' : 's'}.`, tab: 'profile-setup' })
    }
    if (hasReminder && !isCompleted) {
      list.push({ id: 'admin-rem', icon: '🔔', color: '#d97706', title: 'Admin Requested Update', desc: profile?.admin_feedback || 'Please update your profile & projects.', tab: 'projects' })
    }
    competencies.filter((c) => ['REJECTED', 'REVISED'].includes((c.validation_status || '').toUpperCase())).forEach((c) => {
      list.push({
        id: `c-${c.id}`, icon: '✕', color: '#dc2626',
        title: `Skill ${c.validation_status}: ${c.skill?.name || c.skill_name}`,
        desc: c.manager_feedback || 'Attach project evidence and resubmit.',
        tab: 'validation-status'
      })
    })
    projects.filter((p) => (p.validation_status || '').toUpperCase() === 'REJECTED').forEach((p) => {
      list.push({
        id: `p-${p.id}`, icon: '✕', color: '#dc2626',
        title: `Project Rejected: ${p.project_name}`,
        desc: 'Edit details and resubmit for approval.',
        tab: 'projects'
      })
    })
    return list
  }, [isOverdue, isWarning, daysSince, daysUntilDue, hasReminder, isCompleted, profile?.admin_feedback, competencies, projects])

  // Update History (latest 5 shown + "See all history →" modal)
  const historyItems = useMemo(() => {
    const items = []
    if (profile?.last_substantive_update) {
      items.push({
        id: 'prof-upd', icon: '👤', color: '#2563eb',
        title: 'Profile updated',
        detail: `${profile.designation || 'Role'} · ${profile.department || 'Department'}`,
        date: new Date(profile.last_substantive_update).toLocaleDateString(),
        ts: new Date(profile.last_substantive_update).getTime() || 0,
      })
    }
    if (profile?.resume_file) {
      const baseTs = profile?.last_substantive_update ? new Date(profile.last_substantive_update).getTime() - 1 : Number.MAX_SAFE_INTEGER
      items.push({
        id: 'resume-upd', icon: '📄', color: '#0284c7',
        title: 'Resume uploaded',
        detail: String(profile.resume_file).split('/').pop(),
        date: 'Saved on server',
        ts: baseTs,
      })
    }
    projects.forEach((p, idx) => {
      const st = (p.validation_status || 'PENDING').toUpperCase()
      items.push({
        id: `hist-proj-${p.id || idx}`, icon: '💼',
        color: st === 'APPROVED' ? '#16a34a' : st === 'REJECTED' ? '#dc2626' : '#d97706',
        title: `Project ${st === 'APPROVED' ? 'approved' : st === 'REJECTED' ? 'rejected' : 'submitted'}: ${p.project_name}`,
        detail: `${p.customer_or_employer || 'Client'} · ${p.start_date || ''}`,
        date: p.start_date || 'Recent',
        ts: p.start_date ? new Date(p.start_date).getTime() : 0,
      })
    })
    competencies.forEach((c, idx) => {
      const st = (c.validation_status || 'PENDING').toUpperCase()
      items.push({
        id: `hist-skill-${c.id || idx}`, icon: '⚙️',
        color: st === 'APPROVED' ? '#16a34a' : st === 'REJECTED' ? '#dc2626' : '#2563eb',
        title: `Skill ${st.toLowerCase()}: ${c.skill?.name || c.skill_name || 'Skill'}`,
        detail: `Rating: ${c.approved_rating || c.self_assessed_rating || 'UNRATED'}`,
        date: c.skill?.dimension || c.dimension || 'Competency',
        ts: (c.id || 0) < 1000000000 ? (c.id || 0) : 0,
      })
    })
    certifications.forEach((cert, idx) => {
      items.push({
        id: `hist-cert-${cert.id || idx}`, icon: '🏅', color: '#7c3aed',
        title: `Certification added: ${cert.name}`,
        detail: cert.issuing_organization || '',
        date: cert.issue_date || 'Active',
        ts: cert.issue_date ? new Date(cert.issue_date).getTime() : 0,
      })
    })
    return items.sort((a, b) => (b.ts || 0) - (a.ts || 0))
  }, [profile, projects, competencies, certifications])

  const recentHistory = historyItems.slice(0, 5)
  const hasResume = Boolean(profile?.resume_file)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Admin Notice Banner */}
      {(hasReminder || isCompleted) && (
        <div
          style={{
            background: isCompleted ? '#f0fdf4' : profile.needs_project_update ? '#fffbeb' : '#f8fafc',
            border: `1.5px solid ${isCompleted ? '#bbf7d0' : profile.needs_project_update ? '#fde68a' : '#cbd5e1'}`,
            borderRadius: '12px', padding: '14px 18px',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '14px', flexWrap: 'wrap'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span style={{ fontSize: '20px' }}>{isCompleted ? '✅' : '⚠️'}</span>
            <div>
              <div style={{ fontWeight: '700', fontSize: '13.5px', color: '#0f172a' }}>
                {isCompleted ? 'Update Completed — Awaiting Admin Review' : 'Action Required: Profile / Project Update Requested'}
              </div>
              {profile.admin_feedback && (
                <div style={{ fontSize: '12.5px', color: '#334155', fontStyle: 'italic' }}>"{profile.admin_feedback}"</div>
              )}
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            {!isCompleted && onCompleteReminder && (
              <button onClick={onCompleteReminder} className="btn btn-secondary btn-sm" style={{ background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0' }}>
                ✓ Mark Completed
              </button>
            )}
            <button onClick={() => onNavigate && onNavigate('projects')} className="btn btn-primary btn-sm">
              Update Projects →
            </button>
          </div>
        </div>
      )}

      {/* 1. Hero Profile Banner */}
      <div className="card" style={{ borderRadius: '14px', padding: '20px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '18px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', minWidth: 0 }}>
          <div style={{ width: '58px', height: '58px', borderRadius: '50%', background: '#2563eb', color: '#fff', display: 'grid', placeItems: 'center', fontSize: '20px', fontWeight: '800', flexShrink: 0 }}>
            {initials}
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h2 style={{ margin: 0, fontSize: '19px', fontWeight: '800', color: '#0f172a', textTransform: 'uppercase' }}>{fullName}</h2>
              {profile?.employee_id && (
                <span className="badge" style={{ background: '#f1f5f9', color: '#475569', fontFamily: 'monospace', fontWeight: '700' }}>{profile.employee_id}</span>
              )}
              <span className="badge" style={{ background: completenessScore >= 80 ? '#dcfce7' : '#fef3c7', color: completenessScore >= 80 ? '#15803d' : '#b45309', fontWeight: '700' }}>
                {completenessScore >= 80 ? '✓ Bench Ready' : 'In Progress'}
              </span>
            </div>
            <div style={{ fontSize: '13.5px', color: '#64748b', marginTop: '3px' }}>
              {profile?.designation || 'Add designation'} · {profile?.department || 'Add department'}
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px', fontSize: '12px' }}>
              {profile?.target_position && (
                <span style={{ background: '#eff6ff', color: '#1d4ed8', padding: '3px 10px', borderRadius: '99px', fontWeight: '600' }}>
                  💼 Current Position: {profile.target_position}
                </span>
              )}
              {profile?.location && (
                <span style={{ background: '#f8fafc', color: '#475569', border: '1px solid #e2e8f0', padding: '3px 10px', borderRadius: '99px' }}>
                  📍 {profile.location}
                </span>
              )}
              <span style={{ background: hasResume ? '#f0fdf4' : '#fef2f2', color: hasResume ? '#15803d' : '#dc2626', border: `1px solid ${hasResume ? '#bbf7d0' : '#fecaca'}`, padding: '3px 10px', borderRadius: '99px', fontWeight: '600' }}>
                {hasResume ? '📄 Resume Uploaded' : '📄 No Resume'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. 4 KPI Stat Cards */}
      <div className="stat-grid">
        <div className="stat-card">
          <div className="stat-card-label">Profile Completeness</div>
          <div className="stat-card-value" style={{ color: '#2563eb' }}>{completenessScore}%</div>
          <div className="progress-container" style={{ marginTop: '6px' }}>
            <div className="progress-bar-fill" style={{ width: `${completenessScore}%` }} />
          </div>
          <div className="stat-card-desc" style={{ marginTop: '6px' }}>{completenessScore === 100 ? 'Fully benchmarked' : 'Complete remaining sections'}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card-label">Experience & Projects</div>
          <div className="stat-card-value">{employeeYears} yrs</div>
          <div className="stat-card-desc"><strong>{projects.length}</strong> Projects · {approvedProjects} Approved · {pendingProjects} Pending</div>
        </div>
        <div className="stat-card">
          <div className="stat-card-label">Skills Rated</div>
          <div className="stat-card-value" style={{ color: '#16a34a' }}>{competencies.length}</div>
          <div className="stat-card-desc">{approvedSkills} Approved · {pendingSkills} Pending · {actionSkills} Action</div>
        </div>
        <div className="stat-card">
          <div className="stat-card-label">Certifications</div>
          <div className="stat-card-value" style={{ color: '#7c3aed' }}>{certifications.length}</div>
          <div className="stat-card-desc">{certifications.length > 0 ? 'Active credentials on file' : 'Add your first certification'}</div>
        </div>
      </div>

      {/* 3. Main 2-Column Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.8fr) minmax(300px, 1fr)', gap: '20px', alignItems: 'start' }}>
        {/* Left Column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Current Position Readiness */}
          {posFit && (
            <div className="card" style={{ borderRadius: '12px' }}>
              <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div className="card-title">💼 Current Position Readiness</div>
                  <div className="card-subtitle">Comparing your skills against <strong>{posFit.title}</strong> ({posFit.minYears}+ yrs required)</div>
                </div>
                <span className="badge" style={{ background: '#eff6ff', color: '#1d4ed8', fontWeight: '800', fontSize: '12.5px', padding: '5px 12px' }}>
                  {posFit.pct}% Fit
                </span>
              </div>
              <div className="card-body">
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', fontWeight: '600', marginBottom: '6px' }}>
                  <span>{posFit.metCount} of {posFit.totalCount} required skills met</span>
                  <span style={{ color: '#64748b' }}>Your exp: {employeeYears} yrs</span>
                </div>
                <div className="progress-container" style={{ height: '10px', marginBottom: '12px' }}>
                  <div className="progress-bar-fill" style={{ width: `${posFit.pct}%`, background: posFit.pct >= 75 ? '#16a34a' : '#2563eb' }} />
                </div>
                {posFit.missing.length > 0 ? (
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center', fontSize: '12px' }}>
                    <span style={{ color: '#64748b', fontWeight: '600' }}>Gaps:</span>
                    {posFit.missing.slice(0, 5).map((nm) => (
                      <span key={nm} className="badge" style={{ background: '#fee2e2', color: '#dc2626', fontWeight: '700' }}>{nm}</span>
                    ))}
                  </div>
                ) : (
                  <div style={{ fontSize: '12.5px', color: '#15803d', fontWeight: '600' }}>✓ All required skills matched!</div>
                )}
              </div>
            </div>
          )}

          {/* Skills Breakdown */}
          <div className="card" style={{ borderRadius: '12px' }}>
            <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div className="card-title">📊 Skills Breakdown by Dimension</div>
                <div className="card-subtitle">Distribution across Technical, Domain, and Functional ratings</div>
              </div>
              <button onClick={() => onNavigate && onNavigate('skills-technical')} className="btn btn-secondary btn-sm">Manage Skills →</button>
            </div>
            <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {[
                { label: '⚙️ Technical Skills', count: techCount, color: '#2563eb' },
                { label: '🌐 Domain Competencies', count: domainCount, color: '#c026d3' },
                { label: '🧩 Functional Roles', count: funcCount, color: '#ea580c' },
              ].map((row) => {
                const pct = Math.round((row.count / totalSkills) * 100)
                return (
                  <div key={row.label}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', fontWeight: '600', marginBottom: '5px' }}>
                      <span>{row.label}</span>
                      <span style={{ color: '#475569' }}>{row.count} skills ({competencies.length ? pct : 0}%)</span>
                    </div>
                    <div className="progress-container" style={{ height: '9px' }}>
                      <div className="progress-bar-fill" style={{ width: `${competencies.length ? pct : 0}%`, background: row.color }} />
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Recent Projects */}
          <div className="card" style={{ borderRadius: '12px' }}>
            <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div className="card-title">💼 Recent Project Highlights</div>
              <button onClick={() => onNavigate && onNavigate('projects')} className="btn btn-secondary btn-sm">View All →</button>
            </div>
            <div className="card-body">
              {projects.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {projects.slice(0, 3).map((p) => {
                    const st = (p.validation_status || 'PENDING').toUpperCase()
                    const stStyle = st === 'APPROVED' || st === 'VALIDATED'
                      ? { bg: '#dcfce7', color: '#15803d' }
                      : st === 'REJECTED'
                        ? { bg: '#fee2e2', color: '#dc2626' }
                        : { bg: '#fef3c7', color: '#b45309' }
                    return (
                      <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', paddingBottom: '10px', borderBottom: '1px solid #f1f5f9' }}>
                        <div>
                          <div style={{ fontWeight: '700', fontSize: '13.5px', color: '#0f172a' }}>{p.project_name}</div>
                          <div style={{ fontSize: '12px', color: '#64748b' }}>
                            {p.customer_or_employer}{p.technology_stack ? ` · ${p.technology_stack.split(',').slice(0, 3).join(', ')}` : ''}
                          </div>
                        </div>
                        <span className="badge" style={{ background: stStyle.bg, color: stStyle.color, fontWeight: '800', fontSize: '10.5px' }}>
                          {st}
                        </span>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <div style={{ fontSize: '13px', color: '#64748b', textAlign: 'center', padding: '16px 0' }}>
                  No projects added yet.
                </div>
              )}
            </div>
          </div>
          {/* Certifications & Credentials */}
          <div className="card" style={{ borderRadius: '12px' }}>
            <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div className="card-title">🏅 Certifications & Credentials</div>
              <button onClick={() => onNavigate && onNavigate('certifications')} className="btn btn-secondary btn-sm">Manage →</button>
            </div>
            <div className="card-body">
              {certifications.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {certifications.slice(0, 3).map((cert) => (
                    <div key={cert.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', paddingBottom: '8px', borderBottom: '1px solid #f1f5f9' }}>
                      <div>
                        <div style={{ fontWeight: '700', fontSize: '13.5px', color: '#0f172a' }}>{cert.name}</div>
                        <div style={{ fontSize: '12px', color: '#64748b' }}>
                          {cert.issuing_organization}{cert.issue_date ? ` · Issued ${cert.issue_date}` : ''}
                        </div>
                      </div>
                      <span className="badge" style={{ background: cert.verification_status === 'VERIFIED' ? '#dcfce7' : '#eff6ff', color: cert.verification_status === 'VERIFIED' ? '#15803d' : '#1d4ed8', fontWeight: '800', fontSize: '10.5px' }}>
                        {cert.verification_status || 'ACTIVE'}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px', color: '#64748b', flexWrap: 'wrap', gap: '10px' }}>
                  <span>No certifications added yet. Showcase your verified credentials to boost bench readiness.</span>
                  <button onClick={() => onNavigate && onNavigate('certifications')} className="btn btn-primary btn-sm">+ Add Certification</button>
                </div>
              )}
            </div>
          </div>

          {/* Top Rated Skills Snapshot */}
          <div className="card" style={{ borderRadius: '12px' }}>
            <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div className="card-title">⭐ Top Skills & Evidence</div>
              <button onClick={() => onNavigate && onNavigate('skills-technical')} className="btn btn-secondary btn-sm">View All →</button>
            </div>
            <div className="card-body">
              {competencies.length > 0 ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {competencies.slice(0, 10).map((c) => {
                    const rating = c.approved_rating || c.self_assessed_rating || 'UNRATED'
                    const st = (c.validation_status || 'DRAFT').toUpperCase()
                    const bg = st === 'APPROVED' ? '#f0fdf4' : st === 'REJECTED' ? '#fef2f2' : '#eff6ff'
                    const border = st === 'APPROVED' ? '#bbf7d0' : st === 'REJECTED' ? '#fecaca' : '#bfdbfe'
                    const color = st === 'APPROVED' ? '#15803d' : st === 'REJECTED' ? '#dc2626' : '#1d4ed8'
                    return (
                      <span
                        key={c.id}
                        style={{
                          display: 'inline-flex', alignItems: 'center', gap: '6px',
                          background: bg, border: `1px solid ${border}`, color: '#0f172a',
                          borderRadius: '8px', padding: '5px 10px', fontSize: '12px', fontWeight: '600'
                        }}
                      >
                        <span>{c.skill?.name || c.skill_name}</span>
                        <span style={{ color, fontWeight: '800', fontSize: '10.5px' }}>{rating}</span>
                      </span>
                    )
                  })}
                </div>
              ) : (
                <div style={{ fontSize: '13px', color: '#64748b' }}>No skills rated yet.</div>
              )}
            </div>
          </div>

          {/* Profile & Contact Details */}
          <div className="card" style={{ borderRadius: '12px' }}>
            <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div className="card-title">👤 Profile & Contact Details</div>
                <div className="card-subtitle">Employee identity and contact information on file</div>
              </div>
              <button onClick={() => onNavigate && onNavigate('profile-setup')} className="btn btn-secondary btn-sm">Edit Profile →</button>
            </div>
            <div className="card-body">
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '14px 20px', fontSize: '13px' }}>
                <div>
                  <div style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Full Name</div>
                  <div style={{ fontWeight: '700', color: '#0f172a', marginTop: '2px', textTransform: 'uppercase' }}>{fullName}</div>
                </div>
                <div>
                  <div style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Employee ID</div>
                  <div style={{ fontWeight: '700', color: '#0f172a', marginTop: '2px', fontFamily: 'monospace' }}>{profile?.employee_id || '—'}</div>
                </div>
                <div>
                  <div style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Email Address</div>
                  <div style={{ fontWeight: '600', color: '#0f172a', marginTop: '2px', wordBreak: 'break-word' }}>{profile?.user?.email || 'Not provided'}</div>
                </div>
                <div>
                  <div style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Phone Number</div>
                  <div style={{ fontWeight: '600', color: '#0f172a', marginTop: '2px' }}>{profile?.phone || 'Not provided'}</div>
                </div>
                <div>
                  <div style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Designation</div>
                  <div style={{ fontWeight: '600', color: '#0f172a', marginTop: '2px' }}>{profile?.designation || '—'}</div>
                </div>
                <div>
                  <div style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Department</div>
                  <div style={{ fontWeight: '600', color: '#0f172a', marginTop: '2px' }}>{profile?.department || '—'}</div>
                </div>
                <div>
                  <div style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Current Position</div>
                  <div style={{ fontWeight: '600', color: '#1d4ed8', marginTop: '2px' }}>{profile?.target_position || 'Not assigned'}</div>
                </div>
                <div>
                  <div style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Location</div>
                  <div style={{ fontWeight: '600', color: '#0f172a', marginTop: '2px' }}>{profile?.location || 'Not provided'}</div>
                </div>
                {profile?.linkedin_url && (
                  <div style={{ gridColumn: '1 / -1' }}>
                    <div style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>LinkedIn</div>
                    <a href={profile.linkedin_url.startsWith('http') ? profile.linkedin_url : `https://${profile.linkedin_url}`} target="_blank" rel="noreferrer" style={{ fontWeight: '600', color: '#2563eb', wordBreak: 'break-all' }}>
                      {profile.linkedin_url} ↗
                    </a>
                  </div>
                )}
              </div>
              {profile?.summary && (
                <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid #f1f5f9' }}>
                  <div style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', marginBottom: '4px' }}>Professional Summary</div>
                  <p style={{ margin: 0, fontSize: '13px', color: '#334155', lineHeight: '1.5' }}>{profile.summary}</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Profile Freshness */}
          <div className="card" style={{ borderRadius: '12px' }}>
            <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div className="card-title">🛡 Profile Freshness</div>
              <span className="badge" style={{ background: `${freshnessColor}18`, color: freshnessColor, fontWeight: '800', fontSize: '10.5px' }}>
                {isOverdue ? 'OVERDUE' : isWarning ? 'DUE SOON' : 'FRESH'}
              </span>
            </div>
            <div className="card-body">
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '14px' }}>
                <div style={{ width: '64px', height: '64px', borderRadius: '50%', border: `4px solid ${freshnessColor}`, display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                  <div style={{ textAlign: 'center', lineHeight: 1.1 }}>
                    <div style={{ fontSize: '16px', fontWeight: '900', color: '#0f172a' }}>{daysUntilDue}d</div>
                    <div style={{ fontSize: '10px', color: '#64748b' }}>left</div>
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '13.5px', fontWeight: '700', color: '#0f172a' }}>{daysSince} of 90 days elapsed</div>
                  <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>Keep your profile refreshed quarterly for staffing readiness.</div>
                </div>
              </div>
              <button onClick={() => onNavigate && onNavigate('profile-setup')} className="btn btn-primary btn-sm" style={{ width: '100%' }}>
                Review & Update Profile
              </button>
            </div>
          </div>

          {/* Action Required */}
          <div className="card" style={{ borderRadius: '12px' }}>
            <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div className="card-title">🔔 Action Required</div>
              <span className="badge" style={{ background: actionItems.length ? '#fee2e2' : '#dcfce7', color: actionItems.length ? '#dc2626' : '#15803d', fontWeight: '800' }}>
                {actionItems.length}
              </span>
            </div>
            <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {actionItems.length > 0 ? actionItems.slice(0, 4).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate && onNavigate(item.tab)}
                  style={{ textAlign: 'left', background: '#f8fafc', border: '1px solid #e2e8f0', borderLeft: `3px solid ${item.color}`, borderRadius: '8px', padding: '9px 11px', cursor: 'pointer' }}
                >
                  <div style={{ fontSize: '12.5px', fontWeight: '700', color: item.color }}>{item.icon} {item.title}</div>
                  <div style={{ fontSize: '11.5px', color: '#64748b', marginTop: '2px' }}>{item.desc}</div>
                </button>
              )) : (
                <div style={{ fontSize: '12.5px', color: '#15803d', fontWeight: '600' }}>✓ No pending actions — everything looks great!</div>
              )}
            </div>
          </div>

          {/* Update History (Latest 5 + See all history →) */}
          <div className="card" style={{ borderRadius: '12px' }}>
            <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div className="card-title">🕘 Recent Updates</div>
              <span style={{ fontSize: '11.5px', color: '#64748b', fontWeight: '600' }}>Last {Math.min(5, historyItems.length)}</span>
            </div>
            <div className="card-body">
              {recentHistory.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {recentHistory.map((h) => (
                    <div key={h.id} style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', paddingBottom: '8px', borderBottom: '1px solid #f1f5f9' }}>
                      <span style={{ fontSize: '15px', lineHeight: 1.3 }}>{h.icon}</span>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: '12.5px', fontWeight: '700', color: '#0f172a', wordBreak: 'break-word' }}>{h.title}</div>
                        <div style={{ fontSize: '11.5px', color: '#64748b' }}>
                          {h.detail}{h.date ? ` · ${h.date}` : ''}
                        </div>
                      </div>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => setHistoryModalOpen(true)}
                    style={{ background: 'none', border: 'none', color: '#2563eb', fontWeight: '700', fontSize: '12.5px', cursor: 'pointer', padding: '4px 0 0 0', textAlign: 'right' }}
                  >
                    See all history →
                  </button>
                </div>
              ) : (
                <div style={{ fontSize: '12.5px', color: '#64748b' }}>No updates recorded yet.</div>
              )}
            </div>
          </div>

          <ReadinessChecklist profile={profile} projects={projects} competencies={competencies} onNavigate={onNavigate} />
        </div>
      </div>

      {/* Full Update History Modal */}
      {historyModalOpen && (
        <div className="modal-overlay" onClick={() => setHistoryModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '640px', width: '94%' }}>
            <div className="modal-header">
              <h3 style={{ margin: 0 }}>🕘 Complete Update History ({historyItems.length})</h3>
              <button type="button" className="modal-close" onClick={() => setHistoryModalOpen(false)}>✕</button>
            </div>
            <div className="modal-body" style={{ maxHeight: '65vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {historyItems.map((h) => (
                <div key={h.id} style={{ display: 'flex', gap: '12px', alignItems: 'flex-start', padding: '10px 12px', border: '1px solid #e2e8f0', borderLeft: `3px solid ${h.color}`, borderRadius: '8px', background: '#fff' }}>
                  <span style={{ fontSize: '16px' }}>{h.icon}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '13px', fontWeight: '700', color: '#0f172a' }}>{h.title}</div>
                    <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>{h.detail}{h.date ? ` · ${h.date}` : ''}</div>
                  </div>
                </div>
              ))}
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setHistoryModalOpen(false)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
