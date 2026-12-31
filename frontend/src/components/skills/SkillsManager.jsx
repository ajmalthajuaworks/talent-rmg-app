import { useState, useEffect } from 'react'
import { DEFAULT_SKILL_TAXONOMY, getSkillsApi, getPositionsApi } from '../../api'
import SkillsTable from './SkillsTable'
import SkillRatingModal from './SkillRatingModal'
import BulkSkillModal from './BulkSkillModal'

export default function SkillsManager({
  profile,
  onSaveProfile,
  competencies,
  projects,
  onAddOrUpdateRating,
  onBulkAddRatings,
  onDeleteRating,
  initialDimension = 'TECHNICAL'
}) {
  const [activeDimension, setActiveDimension] = useState(initialDimension)
  const [reviewFilter, setReviewFilter] = useState('ALL')
  const [modalOpen, setModalOpen] = useState(false)
  const [bulkModalOpen, setBulkModalOpen] = useState(false)
  const [editingCompetency, setEditingCompetency] = useState(null)
  const [taxonomy, setTaxonomy] = useState(DEFAULT_SKILL_TAXONOMY)
  const [adminPositions, setAdminPositions] = useState([])
  const [targetPosition, setTargetPosition] = useState(profile?.target_position || '')
  const [targetSaved, setTargetSaved] = useState(false)

  useEffect(() => {
    setTargetPosition(profile?.target_position || '')
  }, [profile?.target_position])

  useEffect(() => {
    getSkillsApi()
      .then((data) => {
        const list = Array.isArray(data) ? data : data?.results
        if (Array.isArray(list) && list.length > 0) setTaxonomy(list)
      })
      .catch(() => {})
    getPositionsApi()
      .then((data) => {
        if (Array.isArray(data)) setAdminPositions(data)
      })
      .catch(() => {})
  }, [])

  const handleSaveTargetPosition = (e) => {
    e.preventDefault()
    if (!onSaveProfile) return
    onSaveProfile({ ...profile, target_position: targetPosition.trim() })
    setTargetSaved(true)
    setTimeout(() => setTargetSaved(false), 3000)
  }

  const filteredCompetencies = competencies.filter((c) => {
    const dimMatch = (c.skill?.dimension || c.dimension) === activeDimension
    if (!dimMatch) return false
    const status = (c.validation_status || 'DRAFT').toUpperCase()
    if (reviewFilter === 'PENDING') return status === 'PENDING' || status === 'DRAFT'
    if (reviewFilter === 'APPROVED') return status === 'APPROVED'
    if (reviewFilter === 'REJECTED') return status === 'REJECTED' || status === 'REVISED'
    return true
  })

  const availableTaxonomy = taxonomy.filter(
    (s) => s.dimension === activeDimension
  )

  const openAddModal = () => {
    setEditingCompetency(null)
    setModalOpen(true)
  }

  const openEditModal = (comp) => {
    setEditingCompetency(comp)
    setModalOpen(true)
  }

  const handleModalSubmit = ({ selectedSkill, rating, evidenceIds }) => {
    if (selectedSkill.isCustom) {
      setTaxonomy((prev) => [
        { ...selectedSkill, id: selectedSkill.id || Date.now() },
        ...prev.filter((s) => s.skill_code !== selectedSkill.skill_code),
      ])
    }
    onAddOrUpdateRating({
      id: editingCompetency ? editingCompetency.id : Date.now(),
      skill: selectedSkill,
      skill_id: selectedSkill.id,
      skill_code: selectedSkill.skill_code,
      skill_name: selectedSkill.name,
      dimension: selectedSkill.dimension,
      self_assessed_rating: rating,
      approved_rating: null,
      validation_status: 'PENDING',
      manager_feedback: '',
      project_evidence: evidenceIds.map((id) => projects.find((p) => p.id === id)).filter(Boolean)
    })
    setModalOpen(false)
  }

  return (
    <div>
      <div className="card" style={{ marginBottom: '16px', border: '1px solid #dbeafe', background: '#f8fafc' }}>
        <div className="card-body" style={{ padding: '14px 20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '13px', fontWeight: '700', color: '#0f172a', whiteSpace: 'nowrap' }}>
              💼 Current Position:
            </span>
            <span
              className="badge"
              style={{
                background: targetPosition ? '#eff6ff' : '#f1f5f9',
                color: targetPosition ? '#1d4ed8' : '#64748b',
                border: targetPosition ? '1px solid #bfdbfe' : '1px solid #e2e8f0',
                fontSize: '13px',
                fontWeight: '700',
                padding: '5px 12px',
              }}
            >
              {targetPosition || 'Not assigned by Admin yet'}
            </span>
            <span style={{ fontSize: '11.5px', color: '#64748b' }}>
              (Set by Admin)
            </span>
          </div>
          {(() => {
            const matched = adminPositions.find(
              (p) => p.title.toLowerCase() === (targetPosition || '').trim().toLowerCase()
            )
            if (!matched) return null
            return (
              <div style={{ marginTop: '8px', fontSize: '12px', color: '#334155', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                <span><strong>Min Exp:</strong> {matched.min_years_experience}+ yrs</span>
                {matched.required_skills && (
                  <span><strong>Required Skills:</strong> {matched.required_skills}</span>
                )}
              </div>
            )
          })()}
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="card-title">
            <span>⚙️</span>
            <span>Competency Framework & Skills Rating</span>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button onClick={() => setBulkModalOpen(true)} className="btn btn-secondary btn-sm" style={{ fontWeight: '600' }}>
              ⚡ Quick Batch Add / Paste
            </button>
            <button onClick={openAddModal} className="btn btn-primary btn-sm" style={activeDimension === 'FUNCTIONAL' ? { background: '#ea580c', borderColor: '#ea580c' } : {}}>
              + Add / Rate Skill
            </button>
          </div>
        </div>
        <div className="card-body">
          <p style={{ color: '#64748b', fontSize: '13.5px', marginBottom: '20px' }}>
            Rate your proficiency against the approved 6-level framework (Zero, Trained, Beginner, Intermediate, Advanced, Expert). Use <strong>Quick Batch Add</strong> to add 10–20+ skills from LinkedIn/Naukri at once.
          </p>

          <div style={{ display: 'flex', gap: '8px', borderBottom: '2px solid #e2e8f0', marginBottom: '20px' }}>
            {[
              { key: 'TECHNICAL', label: 'Technical Skills', icon: '⚙️', color: '#2563eb' },
              { key: 'DOMAIN', label: 'Domain Competencies', icon: '🌐', color: '#c026d3' },
              { key: 'FUNCTIONAL', label: 'Functional Roles', icon: '🧩', color: '#ea580c' },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveDimension(tab.key)}
                style={{
                  padding: '10px 18px', background: 'none', border: 'none',
                  borderBottom: activeDimension === tab.key ? `2px solid ${tab.color}` : '2px solid transparent',
                  marginBottom: '-2px', fontWeight: activeDimension === tab.key ? '700' : '500',
                  color: activeDimension === tab.key ? tab.color : '#64748b', fontSize: '13.5px',
                  cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px'
                }}
              >
                <span>{tab.icon}</span>
                <span>{tab.label}</span>
                <span
                  style={{
                    display: 'inline-block', padding: '2px 7px', borderRadius: '99px', fontSize: '11px', fontWeight: '700',
                    background: tab.key === 'FUNCTIONAL' ? '#fff7ed' : tab.key === 'DOMAIN' ? '#fdf4ff' : '#eff6ff',
                    color: tab.key === 'FUNCTIONAL' ? '#ea580c' : tab.key === 'DOMAIN' ? '#c026d3' : '#1d4ed8',
                    border: tab.key === 'FUNCTIONAL' ? '1px solid #fed7aa' : tab.key === 'DOMAIN' ? '1px solid #f5d0fe' : '1px solid #bfdbfe'
                  }}
                >
                  {competencies.filter((c) => (c.skill?.dimension || c.dimension) === tab.key).length}
                </span>
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '12px', fontWeight: '700', color: '#64748b' }}>STATUS:</span>
            {[
              { key: 'ALL', label: 'All Rated' },
              { key: 'PENDING', label: '⏳ Pending Review' },
              { key: 'APPROVED', label: '✓ Approved' },
              { key: 'REJECTED', label: '✕ Rejected / Revisions' },
            ].map((seg) => (
              <button
                key={seg.key}
                type="button"
                onClick={() => setReviewFilter(seg.key)}
                className={`btn btn-sm ${reviewFilter === seg.key ? 'btn-primary' : 'btn-secondary'}`}
                style={{ fontSize: '11.5px', padding: '4px 10px' }}
              >
                {seg.label}
              </button>
            ))}
          </div>

          {filteredCompetencies.length > 0 ? (
            <SkillsTable
              competencies={filteredCompetencies}
              onEdit={openEditModal}
              onDelete={onDeleteRating}
            />
          ) : (
            <div style={{ textAlign: 'center', padding: '36px', color: '#64748b' }}>
              <div style={{ fontSize: '32px', marginBottom: '8px' }}>⭐</div>
              <h4 style={{ fontSize: '14px', color: '#334155', marginBottom: '4px' }}>
                No {activeDimension.toLowerCase()} competencies rated yet
              </h4>
              <p style={{ fontSize: '13px', marginBottom: '14px' }}>
                Select from the standard {activeDimension.toLowerCase()} taxonomy to submit your self-assessment.
              </p>
              <button onClick={openAddModal} className="btn btn-primary btn-sm" style={activeDimension === 'FUNCTIONAL' ? { background: '#ea580c', borderColor: '#ea580c' } : {}}>
                + Rate {activeDimension} Skill
              </button>
            </div>
          )}
        </div>
      </div>

      <SkillRatingModal
        key={`${editingCompetency?.id || 'new'}-${activeDimension}-${modalOpen}`}
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSubmit={handleModalSubmit}
        editingCompetency={editingCompetency}
        activeDimension={activeDimension}
        availableTaxonomy={availableTaxonomy}
        projects={projects}
      />

      <BulkSkillModal
        isOpen={bulkModalOpen}
        onClose={() => setBulkModalOpen(false)}
        onSubmit={onBulkAddRatings}
        projects={projects}
      />
    </div>
  )
}
