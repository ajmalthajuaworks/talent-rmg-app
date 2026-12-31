import { useState } from 'react'
import { downloadResumePdfApi } from '../../api'
import CustomerTailorPanel from './CustomerTailorPanel'

function SkillPill({ name, bg, color }) {
  return (
    <span style={{ display: 'inline-block', background: bg, color, padding: '3px 9px', borderRadius: '6px', fontSize: '12px', fontWeight: '600', margin: '2px 4px 2px 0' }}>
      {name}
    </span>
  )
}

function SectionTitle({ title }) {
  return (
    <h3 style={{ fontSize: '11.5px', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: '700', color: '#2563eb', borderBottom: '1px solid #e2e8f0', paddingBottom: '4px', marginBottom: '8px' }}>
      {title}
    </h3>
  )
}

export default function ResumePreview({ profile = {}, projects = [], competencies = [], certifications = [], jobDescription = '', onChangeJobDescription, onNavigate }) {
  const [viewMode, setViewMode] = useState('detailed')
  const [downloading, setDownloading] = useState(false)
  const [tailored, setTailored] = useState(null)
  const isOnePage = viewMode === 'onepage'

  const priorityNames = (tailored?.priority_skills || []).map((p) => p.trim()).filter(Boolean)
  const priorityRank = (name) => {
    const low = (name || '').trim().toLowerCase()
    if (!low || !priorityNames.length) return 999
    const exact = priorityNames.findIndex((p) => p.toLowerCase() === low)
    if (exact >= 0) return exact
    const sub = priorityNames.findIndex((p) => { const b = p.toLowerCase(); return b.length >= 2 && (low.includes(b) || b.includes(low)) })
    return sub >= 0 ? sub : 999
  }
  const sortSkills = (list) => (priorityNames.length ? [...list].sort((a, b) => priorityRank(a.skill?.name || a.skill_name) - priorityRank(b.skill?.name || b.skill_name)) : list)

  const validComps = competencies.filter((c) => (c.validation_status || '').toUpperCase() !== 'REJECTED')
  const techSkills = sortSkills(validComps.filter((c) => (c.skill?.dimension || c.dimension) === 'TECHNICAL'))
  const domainSkills = sortSkills(validComps.filter((c) => (c.skill?.dimension || c.dimension) === 'DOMAIN'))
  const functionalSkills = sortSkills(validComps.filter((c) => (c.skill?.dimension || c.dimension) === 'FUNCTIONAL'))

  const activeSummary = tailored?.tailored_summary || profile?.summary || ''
  const orderedProjects = tailored?.tailored_projects?.length ? tailored.tailored_projects : projects
  const orderedCerts = tailored?.tailored_certifications?.length ? tailored.tailored_certifications : certifications

  const shownTech = isOnePage ? techSkills.slice(0, 8) : techSkills
  const shownProjects = isOnePage ? orderedProjects.slice(0, 3) : orderedProjects
  const shownCerts = isOnePage ? orderedCerts.slice(0, 3) : orderedCerts
  const fullName = `${profile?.user?.first_name || ''} ${profile?.user?.last_name || ''}`.trim() || profile?.user?.username || 'Engineer Profile'

  const handleDownloadPdf = async () => {
    setDownloading(true)
    try { await downloadResumePdfApi(profile?.id, viewMode, tailored) }
    catch (err) { console.warn('PDF export failed:', err) }
    finally { setDownloading(false) }
  }

  return (
    <div>
      <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '18px' }}>
        <div>
          <h2 style={{ fontSize: '18px', fontWeight: '700', color: '#0f172a', margin: 0 }}>Customer-Ready Resume Generator</h2>
          <p style={{ fontSize: '12.5px', color: '#64748b', marginTop: '2px' }}>Internal codes, manager validation notes, and rating levels are excluded per compliance (SYS-08).</p>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button type="button" onClick={() => setViewMode('detailed')} className={`btn btn-sm ${!isOnePage ? 'btn-primary' : 'btn-secondary'}`}>📄 Detailed Customer Resume</button>
          <button type="button" onClick={() => setViewMode('onepage')} className={`btn btn-sm ${isOnePage ? 'btn-primary' : 'btn-secondary'}`}>⚡ 1-Page Executive Summary</button>
          <button type="button" onClick={handleDownloadPdf} disabled={downloading} className="btn btn-primary btn-sm">{downloading ? 'Generating PDF...' : '⬇️ Download PDF'}</button>
          <button type="button" onClick={() => window.print()} className="btn btn-secondary btn-sm">🖨️ Print View</button>
        </div>
      </div>

      <CustomerTailorPanel profile={profile} jobDescription={jobDescription} onChangeJobDescription={onChangeJobDescription} tailored={tailored} onTailored={setTailored} onReset={() => setTailored(null)} onNavigate={onNavigate} />

      <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: isOnePage ? '24px 32px' : '38px 46px', maxWidth: '850px', margin: '0 auto', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05)', lineHeight: isOnePage ? '1.45' : '1.6' }}>
        <div style={{ borderBottom: '2.5px solid #2563eb', paddingBottom: isOnePage ? '12px' : '18px', marginBottom: isOnePage ? '14px' : '22px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: '12px', flexWrap: 'wrap' }}>
          <div>
            <h1 style={{ fontSize: isOnePage ? '22px' : '27px', fontWeight: '800', color: '#0f172a', letterSpacing: '-0.02em', margin: 0 }}>{fullName.toUpperCase()}</h1>
            {(profile?.designation || profile?.department) && <div style={{ fontSize: '14.5px', color: '#2563eb', fontWeight: '600', marginTop: '3px' }}>{[profile.designation, profile.department].filter(Boolean).join(' · ')}</div>}
          </div>
          <div style={{ textAlign: 'right', fontSize: '12px', color: '#64748b' }}>
            {profile?.user?.email && <div>{profile.user.email}</div>}
            {profile?.location && <div>{profile.location}</div>}
            {profile?.linkedin_url && <div>{profile.linkedin_url}</div>}
          </div>
        </div>

        {activeSummary && (
          <div style={{ marginBottom: isOnePage ? '14px' : '20px' }}>
            <SectionTitle title="Professional Summary" />
            <p style={{ fontSize: '13px', color: '#334155', margin: 0 }}>{isOnePage && activeSummary.length > 260 ? `${activeSummary.slice(0, 257)}...` : activeSummary}</p>
          </div>
        )}

        <div style={{ marginBottom: isOnePage ? '14px' : '20px' }}>
          <SectionTitle title={isOnePage ? 'Core Technical Skills (Top 8)' : 'Core Technical Skills'} />
          <div>{shownTech.length > 0 ? shownTech.map((c, i) => <SkillPill key={i} name={c.skill?.name || c.skill_name} bg="#eff6ff" color="#1d4ed8" />) : <span style={{ fontSize: '13px', color: '#94a3b8' }}>None recorded yet</span>}</div>
        </div>

        {domainSkills.length > 0 && (
          <div style={{ marginBottom: isOnePage ? '14px' : '20px' }}>
            <SectionTitle title="Industry Domain Knowledge" />
            <div>{domainSkills.map((c, i) => <SkillPill key={i} name={c.skill?.name || c.skill_name} bg="#faf5ff" color="#9333ea" />)}</div>
          </div>
        )}

        {functionalSkills.length > 0 && (
          <div style={{ marginBottom: isOnePage ? '14px' : '20px' }}>
            <SectionTitle title="Demonstrated Functional Responsibilities" />
            <div>{functionalSkills.map((c, i) => <SkillPill key={i} name={c.skill?.name || c.skill_name} bg="#fff7ed" color="#ea580c" />)}</div>
          </div>
        )}

        <div style={{ marginBottom: shownCerts.length > 0 ? (isOnePage ? '14px' : '20px') : 0 }}>
          <SectionTitle title={isOnePage ? 'Key Project Engagements (Top 3)' : 'Professional Project Engagements'} />
          {shownProjects.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: isOnePage ? '12px' : '18px' }}>
              {shownProjects.map((p) => (
                <div key={p.id || p.project_name} style={{ borderLeft: '3px solid #2563eb', paddingLeft: '14px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px' }}>
                    <h4 style={{ fontSize: '14.5px', fontWeight: '700', color: '#0f172a', margin: 0 }}>{p.project_name}</h4>
                    <span style={{ fontSize: '12px', color: '#64748b', whiteSpace: 'nowrap' }}>{p.start_date} – {p.end_date || 'Present'}</span>
                  </div>
                  <div style={{ fontSize: '12.5px', color: '#2563eb', fontWeight: '600', marginTop: '2px' }}>{[p.customer_or_employer, p.industry].filter(Boolean).join(' · ')}</div>
                  {!isOnePage && p.business_problem && <div style={{ fontSize: '13px', color: '#475569', marginTop: '5px' }}><strong>Business Context:</strong> {p.business_problem}</div>}
                  {p.individual_responsibilities && <div style={{ fontSize: '12.5px', color: '#1e293b', marginTop: '4px' }}><strong>{isOnePage ? 'Impact & Role:' : 'Key Responsibilities:'}</strong> {p.individual_responsibilities}</div>}
                  {p.measurable_achievements && <div style={{ fontSize: '12.5px', color: '#15803d', marginTop: '3px' }}><strong>Key Achievements:</strong> {p.measurable_achievements}</div>}
                  {p.technology_stack && <div style={{ marginTop: '5px', fontSize: '12px', color: '#475569' }}><strong>Technologies Used:</strong> {p.technology_stack}</div>}
                </div>
              ))}
            </div>
          ) : <div style={{ fontSize: '13px', color: '#94a3b8' }}>No project experience recorded.</div>}
        </div>

        {shownCerts.length > 0 && (
          <div>
            <SectionTitle title="Professional Certifications & Credentials" />
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {shownCerts.map((c, idx) => (
                <div key={c.id || idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontSize: '13px', gap: '10px', flexWrap: 'wrap' }}>
                  <div>
                    <strong style={{ color: '#0f172a' }}>{c.name}</strong> — <span style={{ color: '#2563eb' }}>{c.issuing_organization}</span>
                    {c.credential_id && <span style={{ color: '#64748b', fontSize: '12px' }}> (ID: {c.credential_id})</span>}
                  </div>
                  <span style={{ fontSize: '12px', color: '#64748b' }}>{c.issue_date}{c.does_not_expire ? ' · Lifetime' : c.expiration_date ? ` – ${c.expiration_date}` : ''}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
