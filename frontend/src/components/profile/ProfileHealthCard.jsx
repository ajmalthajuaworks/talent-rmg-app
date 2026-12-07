export default function ProfileHealthCard({ health, profile, projects = [], competencies = [], certifications = [], onNavigate }) {
  const total = competencies.length
  const approved = competencies.filter((c) => c.validation_status === 'APPROVED').length
  const pending = competencies.filter((c) => ['PENDING', 'DRAFT'].includes((c.validation_status || 'DRAFT').toUpperCase())).length
  const rejected = competencies.filter((c) => c.validation_status === 'REJECTED').length
  const revised = competencies.filter((c) => c.validation_status === 'REVISED').length
  const dims = new Set(competencies.map((c) => c.skill?.dimension || c.dimension).filter(Boolean)).size
  const hasProj = projects.some((p) => (p.individual_responsibilities || '').trim() && (p.technology_stack || '').trim())
  const compFallback = (profile?.designation && profile?.department ? 15 : 0) + (profile?.summary?.trim() ? 15 : 0)
    + (hasProj ? 30 : 0) + (dims ? Math.round((25 * Math.min(dims, 3)) / 3) : 0) + (certifications.length > 0 ? 15 : 0)
  const valFallback = total > 0 ? Math.round((approved / total) * 100) : 0
  const evFallback = total > 0 ? Math.round((competencies.filter((c) => (c.project_evidence?.length || 0) > 0).length / total) * 100) : 0
  const daysSince = health?.days_since_update ?? profile?.days_since_update ?? 0
  const daysLeft = health?.days_until_due ?? profile?.days_until_due ?? Math.max(0, 90 - daysSince)
  const freshFallback = daysSince <= 30 ? 100 : daysSince <= 60 ? 75 : daysSince <= 89 ? 45 : 15

  const completeness = health?.completeness_score ?? compFallback
  const validation = health?.validation_score ?? valFallback
  const evidence = health?.evidence_score ?? evFallback
  const freshness = health?.freshness_score ?? freshFallback
  const overall = health?.overall_health_score ?? Math.round(0.4 * completeness + 0.25 * validation + 0.2 * evidence + 0.15 * freshness)
  const grade = health?.health_grade || (overall >= 85 ? 'EXCELLENT' : overall >= 65 ? 'GOOD' : 'NEEDS_ATTENTION')
  const stats = health?.validation_stats || { total, approved, pending, rejected, revised }
  const reminderMsg = health?.reminder_message || (daysSince >= 60 ? `Profile refresh recommended (${daysLeft} days left in 90-day cycle).` : '')

  const gradeColors = grade === 'EXCELLENT'
    ? { bg: '#dcfce7', color: '#15803d', bar: '#16a34a' }
    : grade === 'GOOD'
      ? { bg: '#dbeafe', color: '#1d4ed8', bar: '#2563eb' }
      : { bg: '#fef3c7', color: '#b45309', bar: '#d97706' }

  const lastDate = profile?.last_substantive_update
    ? new Date(profile.last_substantive_update).toLocaleDateString()
    : 'Today'

  const metrics = [
    { label: 'Completeness (40%)', val: completeness, color: '#2563eb' },
    { label: 'Validation Approval Rate (25%)', val: validation, color: '#16a34a' },
    { label: 'Project Evidence Coverage (20%)', val: evidence, color: '#7c3aed' },
    { label: 'Profile Freshness (15%)', val: freshness, color: daysSince >= 90 ? '#dc2626' : '#0891b2' },
  ]

  return (
    <div className="card" style={{ marginBottom: '24px' }}>
      <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div className="card-title">
          <span>🩺</span>
          <span>Profile Health & Freshness (ENG-O18 / ENG-O19)</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span style={{ fontSize: '20px', fontWeight: '800', color: gradeColors.bar }}>{overall}/100</span>
          <span className="badge" style={{ background: gradeColors.bg, color: gradeColors.color, fontWeight: '800', fontSize: '11px' }}>
            {grade.replace('_', ' ')}
          </span>
        </div>
      </div>
      <div className="card-body">
        {reminderMsg && (
          <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: '8px', padding: '10px 14px', marginBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '13px', color: '#92400e', fontWeight: '600' }}>⚠️ {reminderMsg}</span>
            <button type="button" onClick={() => onNavigate && onNavigate('projects')} className="btn btn-primary btn-sm">
              Update Now →
            </button>
          </div>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '14px' }}>
          {metrics.map((m) => (
            <div key={m.label} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '10px 12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '6px' }}>
                <span>{m.label}</span>
                <span style={{ color: m.color, fontWeight: '800' }}>{m.val}%</span>
              </div>
              <div className="progress-container" style={{ height: '7px' }}>
                <div className="progress-bar-fill" style={{ width: `${m.val}%`, background: m.color }} />
              </div>
            </div>
          ))}
        </div>
        <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', fontSize: '12px', color: '#64748b' }}>
          <span>Last substantive update: <strong>{lastDate}</strong> ({daysSince}d ago · {daysLeft}d left in 90-day cycle)</span>
          <span>
            Validation: <strong style={{ color: '#16a34a' }}>{stats.approved} Approved</strong> · <strong>{stats.pending} Pending</strong> · <strong style={{ color: '#dc2626' }}>{stats.rejected} Rejected</strong> · <strong style={{ color: '#7c3aed' }}>{stats.revised} Revised</strong>
          </span>
        </div>
      </div>
    </div>
  )
}
