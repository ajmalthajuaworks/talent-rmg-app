import { useState } from 'react'

export default function SkillRatingModal({
  isOpen,
  onClose,
  onSubmit,
  editingCompetency,
  activeDimension,
  availableTaxonomy,
  projects
}) {
  const [formSkillId, setFormSkillId] = useState(
    editingCompetency ? (editingCompetency.skill?.id || editingCompetency.skill_id) : (availableTaxonomy[0]?.id || '')
  )
  const [formRating, setFormRating] = useState(editingCompetency?.self_assessed_rating || '')
  const [formEvidence, setFormEvidence] = useState(
    () => editingCompetency?.project_evidence?.map((p) => (typeof p === 'object' ? p.id : p)) || []
  )
  const [useCustomSkill, setUseCustomSkill] = useState(false)
  const [customName, setCustomName] = useState('')
  const [customCode, setCustomCode] = useState('')
  const [customDimension, setCustomDimension] = useState(activeDimension)
  const [customDescription, setCustomDescription] = useState('')

  if (!isOpen) return null

  const isRejectedOrRevised = editingCompetency && (
    editingCompetency.validation_status === 'REJECTED' || editingCompetency.validation_status === 'REVISED'
  )
  const needsEvidenceWarning = (formRating === 'ADVANCED' || formRating === 'EXPERT') && formEvidence.length === 0

  const handleEvidenceToggle = (projectId) => {
    setFormEvidence((prev) =>
      prev.includes(projectId) ? prev.filter((id) => id !== projectId) : [...prev, projectId]
    )
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    let selectedSkill
    if (useCustomSkill && customName.trim()) {
      const prefix = customDimension === 'FUNCTIONAL' ? 'FUNC' : customDimension === 'DOMAIN' ? 'DOM' : 'TECH'
      const generatedCode = customCode.trim().toUpperCase() || `${prefix}-${Math.floor(100 + Math.random() * 899)}`
      selectedSkill = {
        id: null,
        name: customName.trim(),
        skill_code: generatedCode,
        dimension: customDimension,
        description: customDescription.trim() || `Custom ${customDimension.toLowerCase()} skill`,
        isCustom: true,
      }
    } else {
      selectedSkill = availableTaxonomy.find((s) => s.id === parseInt(formSkillId)) || (editingCompetency?.skill) || {
        id: parseInt(formSkillId),
        name: 'Custom Skill',
        skill_code: 'CUST-001',
        dimension: activeDimension
      }
    }

    onSubmit({
      selectedSkill,
      rating: formRating,
      evidenceIds: formEvidence
    })
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>
            {isRejectedOrRevised
              ? '🔄 Re-submit Skill for Review (ENG-O11)'
              : editingCompetency
              ? '✏️ Update Skill Rating'
              : `➕ Rate ${activeDimension} Competency`}
          </h3>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            {/* Task 4 (ENG-O11): Display Previous Manager Feedback on Rejected/Revised Skills */}
            {isRejectedOrRevised && (
              <div style={{ background: '#fef2f2', border: '1.5px solid #fecaca', borderRadius: '8px', padding: '12px 14px', marginBottom: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#991b1b', fontWeight: '700', fontSize: '13px' }}>
                  <span>💬</span> Previous Manager Feedback ({editingCompetency.validation_status}):
                </div>
                <div style={{ fontSize: '13px', color: '#7f1d1d', marginTop: '4px', fontStyle: 'italic' }}>
                  "{editingCompetency.manager_feedback || 'Skill rating was rejected. Please attach supporting project evidence.'}"
                </div>
                <div style={{ fontSize: '12px', color: '#b91c1c', marginTop: '6px', fontWeight: '600' }}>
                  ⚠️ Update your project evidence selections below, then click Re-submit to send back to manager review.
                </div>
              </div>
            )}

            <div className="form-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <label style={{ margin: 0 }}>{useCustomSkill ? 'Add Custom Skill *' : 'Select Skill from Taxonomy *'}</label>
                {!editingCompetency && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ fontSize: '11px', padding: '2px 8px' }}
                    onClick={() => setUseCustomSkill(!useCustomSkill)}
                  >
                    {useCustomSkill ? '← Pick from Taxonomy' : '+ Add New Skill'}
                  </button>
                )}
              </div>
              {useCustomSkill ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', background: '#f8fafc', padding: '12px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    <div>
                      <label style={{ fontSize: '11.5px', fontWeight: '700' }}>Dimension *</label>
                      <select className="form-control" value={customDimension} onChange={(e) => setCustomDimension(e.target.value)}>
                        <option value="TECHNICAL">Technical</option>
                        <option value="DOMAIN">Domain</option>
                        <option value="FUNCTIONAL">Functional</option>
                      </select>
                    </div>
                    <div>
                      <label style={{ fontSize: '11.5px', fontWeight: '700' }}>Skill Code (optional)</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="e.g. TECH-901 (auto if blank)"
                        value={customCode}
                        onChange={(e) => setCustomCode(e.target.value)}
                        style={{ textTransform: 'uppercase' }}
                      />
                    </div>
                  </div>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Skill Name (e.g. Terraform, Healthcare Billing, Scrum Lead)"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    required
                  />
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Short description (optional)"
                    value={customDescription}
                    onChange={(e) => setCustomDescription(e.target.value)}
                  />
                </div>
              ) : (
                <select
                  className="form-control"
                  value={formSkillId}
                  onChange={(e) => setFormSkillId(e.target.value)}
                  required
                >
                  {availableTaxonomy.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.skill_code}) — {s.description}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="form-group">
              <label>Self-Assessed Proficiency Rating Level *</label>
              <select
                className="form-control"
                value={formRating}
                onChange={(e) => setFormRating(e.target.value)}
                required
              >
                <option value="">-- Select Proficiency Rating --</option>
                <option value="ZERO">Zero Skill — No theoretical or practical knowledge</option>
                <option value="TRAINED">Trained — Completed training / coursework</option>
                <option value="BEGINNER">Beginner — Basic hands-on experience under guidance</option>
                <option value="INTERMEDIATE">Intermediate — Independent execution on standard tasks</option>
                <option value="ADVANCED">Advanced — Deep expertise, mentors others & designs solutions</option>
                <option value="EXPERT">Expert — Organizational authority, cross-domain architect</option>
              </select>
            </div>

            <div className="form-group">
              <label>Link Supporting Project Evidence</label>
              <p style={{ fontSize: '12px', color: '#64748b', marginBottom: '8px' }}>
                Select project engagements where you applied this competency:
              </p>
              {projects.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '150px', overflowY: 'auto' }}>
                  {projects.map((p) => (
                    <label key={p.id} style={{ fontSize: '13px', display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={formEvidence.includes(p.id)}
                        onChange={() => handleEvidenceToggle(p.id)}
                      />
                      <span><strong>{p.project_name}</strong> ({p.customer_or_employer})</span>
                    </label>
                  ))}
                </div>
              ) : (
                <div style={{ fontSize: '12px', color: '#94a3b8' }}>
                  No projects recorded yet. You can still rate this skill and link evidence later.
                </div>
              )}

              {/* Task 3 (ENG-O10): Inline Warning for Advanced / Expert without Evidence */}
              {needsEvidenceWarning && (
                <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: '8px', padding: '10px 12px', marginTop: '10px', fontSize: '12.5px', color: '#92400e', display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                  <span style={{ fontSize: '16px' }}>⚠️</span>
                  <div>
                    <strong>Evidence Notice :</strong> <strong>{formRating}</strong> ratings require at least one linked project experience for manager validation.
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" onClick={onClose} className="btn btn-secondary">Cancel</button>
            <button type="submit" className="btn btn-primary">
              {isRejectedOrRevised
                ? '🔄 Update Evidence & Re-submit for Review'
                : 'Submit for Manager Validation'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
