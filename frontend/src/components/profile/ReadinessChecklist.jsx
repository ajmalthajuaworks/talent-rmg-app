export default function ReadinessChecklist({ profile, projects = [], competencies = [], onNavigate }) {
  // Check if ANY project has information gaps (ENG-O12)
  const incompleteProjects = projects.filter((p) => {
    const missingProblem = !p.business_problem || p.business_problem.trim() === ''
    const missingResp = !p.individual_responsibilities || p.individual_responsibilities.trim() === ''
    const missingOutcome = !p.measurable_achievements || p.measurable_achievements.trim() === ''
    const missingTech = !p.technology_stack || p.technology_stack.trim() === ''
    return missingProblem || missingResp || missingOutcome || missingTech
  })

  const hasProjectGaps = incompleteProjects.length > 0

  const hasEvidenceLinked = competencies.some(
    (c) => (c.project_evidence && c.project_evidence.length > 0) || (c.supporting_projects && c.supporting_projects.length > 0)
  )

  const items = [
    {
      label: 'Standard Identification',
      sub: 'Employee ID, designation & department set',
      done: Boolean(profile?.designation && profile?.department),
      tab: 'overview'
    },
    {
      label: 'Professional Summary & Bio',
      sub: 'Overview for staffing coordinators',
      done: Boolean(profile?.summary && profile.summary.trim() !== ''),
      tab: 'overview'
    },
    {
      label: 'Project Engagements Quality',
      sub: hasProjectGaps 
        ? `⚠️ ${incompleteProjects.length} project(s) have missing details / gaps`
        : `${projects.length} project(s) fully documented`,
      done: projects.length > 0 && !hasProjectGaps,
      tab: 'projects'
    },
    {
      label: '3-Dimensional Competencies',
      sub: 'Technical, Domain & Functional rated',
      done:
        competencies.some((c) => (c.skill?.dimension || c.dimension) === 'TECHNICAL') &&
        competencies.some((c) => (c.skill?.dimension || c.dimension) === 'DOMAIN') &&
        competencies.some((c) => (c.skill?.dimension || c.dimension) === 'FUNCTIONAL'),
      tab: 'skills-technical'
    },
    {
      label: 'Verifiable Project Evidence',
      sub: 'Ratings backed by real project delivery',
      done: hasEvidenceLinked,
      tab: 'projects'
    }
  ]

  const gapsCount = items.filter((x) => !x.done).length

  return (
    <div className="card">
      <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div className="card-title">
          <span>📋</span> Profile Readiness & Gaps
        </div>
        <span
          className="badge"
          style={{
            background: gapsCount === 0 ? '#dcfce7' : '#fef3c7',
            color: gapsCount === 0 ? '#15803d' : '#b45309',
            fontSize: '11px',
            fontWeight: '800'
          }}
        >
          {gapsCount === 0 ? '✓ No Gaps' : `${gapsCount} Info Gap${gapsCount > 1 ? 's' : ''}`}
        </span>
      </div>

      <div className="card-body">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {items.map((item, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
              <span style={{ color: item.done ? '#16a34a' : '#dc2626', fontWeight: '800', fontSize: '14px', lineHeight: '1.2' }}>
                {item.done ? '✓' : '✗'}
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '13px', fontWeight: item.done ? '600' : '700', color: item.done ? '#334155' : '#0f172a' }}>
                  {item.label}
                </div>
                <div style={{ fontSize: '11.5px', color: '#64748b' }}>
                  {item.sub}
                </div>
              </div>
              {!item.done && (
                <button
                  type="button"
                  onClick={() => onNavigate && onNavigate(item.tab)}
                  style={{ background: 'none', border: 'none', color: '#2563eb', fontSize: '11.5px', fontWeight: '700', cursor: 'pointer', padding: '0 4px', whiteSpace: 'nowrap' }}
                >
                  Fix →
                </button>
              )}
            </div>
          ))}
        </div>

        <div style={{ marginTop: '20px', paddingTop: '16px', borderTop: '1px solid #f1f5f9', display: 'flex', gap: '8px' }}>
          <button onClick={() => onNavigate('resume-upload')} className="btn btn-secondary btn-sm" style={{ flex: 1, fontSize: '12px' }}>
            Upload Resume
          </button>
          <button onClick={() => onNavigate('projects')} className="btn btn-primary btn-sm" style={{ flex: 1, fontSize: '12px' }}>
            Manage Projects
          </button>
        </div>
      </div>
    </div>
  )
}
