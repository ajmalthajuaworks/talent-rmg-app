import { useState, useEffect, useMemo, useCallback } from 'react'
import { Auth, Sidebar, TopNavbar, ProfileOverview, ProfileSetup, ResumeUpload, ProjectsManager, SkillsManager, ValidationStatus, ResumePreview, RoadmapModal, NotificationPopup, CertificationsManager, GapAnalysis } from './components'
import { mapExtractedCompetencies } from './data/initialData'
import { getMeApi, getProjectsApi, addProjectApi, updateProjectApi, deleteProjectApi, getCompetenciesApi, submitCompetencyRatingApi, deleteCompetencyRatingApi, logoutApi, updateProfileApi, completeReminderApi, getCertificationsApi, addCertificationApi, deleteCertificationApi } from './api'
import { getProfileHealthApi } from './resumeApi'

export default function App() {
  const [user, setUser] = useState(null)
  const [authChecking, setAuthChecking] = useState(true)
  const [currentTab, setCurrentTab] = useState(() => sessionStorage.getItem('talent_rmg_tab') || 'validation-status')
  const [roadmapOpen, setRoadmapOpen] = useState(false)
  const [notifDismissed, setNotifDismissed] = useState(false)
  const [notifForcedOpen, setNotifForcedOpen] = useState(false)
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)
  const [isOffline, setIsOffline] = useState(typeof navigator !== 'undefined' ? !navigator.onLine : false)
  const [cachedNotifications] = useState(() => {
    try {
      const saved = localStorage.getItem('talent_rmg_notifications')
      return saved ? JSON.parse(saved) : []
    } catch { return [] }
  })
  const [jobDescription, setJobDescription] = useState('')
  const [feedbackMsg, setFeedbackMsg] = useState('')
  const [projects, setProjects] = useState([])
  const [competencies, setCompetencies] = useState([])
  const [certifications, setCertifications] = useState([])
  const [profileHealth, setProfileHealth] = useState(null)
  const [profile, setProfile] = useState({
    employee_id: '', designation: '', department: '', phone: '', location: '', summary: '',
    years_of_experience: '', linkedin_url: '', user: { first_name: '', last_name: '', username: '', email: '' }
  })

  const loadUserData = useCallback((u) => {
    const empId = u?.profile?.id || u?.user_id
    if (!empId) return
    getProjectsApi(empId).then((d) => { const l = Array.isArray(d) ? d : d?.results; if (Array.isArray(l)) setProjects(l) }).catch((err) => console.warn(err))
    getCompetenciesApi(empId).then((d) => { const l = Array.isArray(d) ? d : d?.results; if (Array.isArray(l)) setCompetencies(l) }).catch((err) => console.warn(err))
    getCertificationsApi(empId).then((d) => { const l = Array.isArray(d) ? d : d?.results; if (Array.isArray(l)) setCertifications(l) }).catch((err) => console.warn(err))
    getProfileHealthApi(empId).then(setProfileHealth).catch((err) => console.warn(err))
  }, [])

  useEffect(() => {
    const goOnline = () => setIsOffline(false)
    const goOffline = () => setIsOffline(true)
    window.addEventListener('online', goOnline)
    window.addEventListener('offline', goOffline)

    let active = true
    const verifySession = () => {
      getMeApi()
        .then((profileData) => {
          if (!active || !profileData) return
          const restored = {
            user_id: profileData.user?.id,
            username: profileData.user?.username || profileData.username,
            profile: profileData,
          }
          setUser(restored)
          setProfile(profileData)
          loadUserData(restored)
        })
        .catch(() => {
          if (!active) return
          localStorage.removeItem('talent_rmg_user')
          sessionStorage.removeItem('talent_rmg_user')
          setUser(null)
        })
        .finally(() => {
          if (active) setAuthChecking(false)
        })
    }
    verifySession()

    const handlePageShow = (event) => {
      if (event.persisted) {
        verifySession()
      }
    }
    window.addEventListener('pageshow', handlePageShow)

    return () => {
      active = false
      window.removeEventListener('online', goOnline)
      window.removeEventListener('offline', goOffline)
      window.removeEventListener('pageshow', handlePageShow)
    }
  }, [loadUserData])

  useEffect(() => {
    if (user && currentTab) {
      try { sessionStorage.setItem('talent_rmg_tab', currentTab) } catch { /* ignore */ }
    }
  }, [user, currentTab])

  const liveNotifications = useMemo(() => {
    const items = []
    const daysUntilDue = profileHealth?.days_until_due ?? profile?.days_until_due
    const daysSince = profileHealth?.days_since_update ?? profile?.days_since_update ?? 0
    const freshness = profileHealth?.freshness_status || profile?.freshness_status || 'FRESH'
    if (freshness === 'OVERDUE' || daysUntilDue === 0) {
      items.push({
        id: `profile-overdue-${profile?.id || 'me'}`,
        type: 'PROFILE_OVERDUE',
        title: `Profile Refresh Overdue (${daysSince} days since last update)`,
        message: 'Your 90-day profile freshness cycle has expired. Please review and update your profile, projects, and skills.',
        targetTab: 'profile-setup',
        actionLabel: 'Update Profile →',
      })
    } else if (freshness === 'WARNING' || (typeof daysUntilDue === 'number' && daysUntilDue <= 15)) {
      items.push({
        id: `profile-due-soon-${profile?.id || 'me'}`,
        type: 'PROFILE_DUE_SOON',
        title: `Profile Update Due in ${daysUntilDue} Day${daysUntilDue === 1 ? '' : 's'}`,
        message: 'Your quarterly profile refresh is ending soon. Update your details and recent project history to stay compliant.',
        targetTab: 'profile-setup',
        actionLabel: 'Update Profile →',
      })
    }
    if (profile?.needs_project_update || profile?.reminder_status === 'ACTION_REQUIRED') {
      items.push({
        id: `profile-update-${profile?.id || 'me'}`,
        type: 'PROFILE_UPDATE',
        title: 'Admin Requested a Profile / Project Update',
        message: profile?.admin_feedback || 'Please update your profile details and recent project history for RMG readiness.',
        targetTab: 'profile-setup',
        actionLabel: 'Update Profile →',
      })
    }
    competencies.forEach((c) => {
      const st = (c.validation_status || '').toUpperCase()
      if (st === 'REJECTED' || st === 'REVISED') {
        items.push({
          id: `comp-${c.id}-${st}`,
          type: st === 'REJECTED' ? 'SKILL_REJECTED' : 'SKILL_REVISED',
          title: `${c.skill?.name || c.skill_name || 'Skill'} (${c.skill?.skill_code || c.skill_code || ''})`,
          message: c.manager_feedback || (st === 'REJECTED' ? 'Admin rejected this competency rating. Please attach supporting project evidence and re-submit.' : 'Admin revised this competency rating. Review the feedback and re-submit if needed.'),
          targetTab: 'validation-status',
          actionLabel: 'Review Validation →',
        })
      }
    })
    projects.forEach((p) => {
      if ((p.validation_status || '').toUpperCase() === 'REJECTED') {
        items.push({
          id: `proj-${p.id}-REJECTED`,
          type: 'PROJECT_REJECTED',
          title: `Project: ${p.project_name}`,
          message: 'This project submission was rejected by the admin. Please review and update its details.',
          targetTab: 'projects',
          actionLabel: 'Open Projects →',
        })
      }
    })
    // Staffing demand popup notifications temporarily commented out:
    // const mySkillNames = new Set(competencies.map((c) => (c.skill?.name || c.skill_name || '').toLowerCase()))
    // openDemands.forEach((d) => {
    //   const reqSkills = Array.isArray(d.required_skills) ? d.required_skills : []
    //   const matched = reqSkills.filter((nm) => mySkillNames.has(nm.toLowerCase()))
    //   const matchHint = matched.length > 0 ? ` Matches your skill(s): ${matched.join(', ')}.` : ''
    //   items.push({
    //     id: `demand-${d.id}`,
    //     type: 'STAFFING_DEMAND',
    //     title: `Open Role: ${d.functional_role} — ${d.project_name}`,
    //     message: `${d.positions_count} position(s) for ${d.customer || 'Internal'}${reqSkills.length ? ` · Skills: ${reqSkills.join(', ')}` : ''}${d.target_joining_date ? ` · Target: ${d.target_joining_date}` : ''}.${matchHint}`,
    //     targetTab: 'gap-analysis',
    //     actionLabel: 'Check Fit →',
    //   })
    // })
    return items
  }, [profile, profileHealth, competencies, projects])

  const notifications = isOffline && liveNotifications.length === 0 ? cachedNotifications : liveNotifications
  const notifOpen = notifForcedOpen || (Boolean(user) && notifications.length > 0 && !notifDismissed)

  useEffect(() => {
    if (!user || liveNotifications.length === 0) return
    try {
      localStorage.setItem('talent_rmg_notifications', JSON.stringify(liveNotifications))
    } catch { /* ignore quota errors */ }
  }, [user, liveNotifications])

  const refreshHealth = (id) => {
    const target = id || profile?.id || user?.profile?.id
    if (target) getProfileHealthApi(target).then(setProfileHealth).catch((err) => console.warn(err))
  }

  const notify = (msg) => { setFeedbackMsg(msg); setTimeout(() => setFeedbackMsg(''), 4500) }
  const handleAuthSuccess = (d) => {
    setUser(d); setNotifDismissed(false); setNotifForcedOpen(false); if (d.profile) setProfile(d.profile)
    loadUserData(d); notify(`Welcome, ${d.profile?.user?.first_name || d.username}!`)
  }

  const handleLogout = async () => {
    try { await logoutApi() } catch (err) { console.warn(err) }
    setUser(null); setNotifDismissed(false); setNotifForcedOpen(false); setCurrentTab('validation-status'); setProfile({ employee_id: '', designation: '', department: '', user: { first_name: '', last_name: '', username: '', email: '' } })
    setProjects([]); setCompetencies([]); setCertifications([]); setProfileHealth(null); setJobDescription(''); localStorage.clear(); sessionStorage.clear()
  }

  const handleSaveProfile = async (updated) => {
    const payload = {
      employee_id: updated.employee_id, user_id: user?.user_id || user?.id,
      first_name: updated.user?.first_name, last_name: updated.user?.last_name, email: updated.user?.email,
      designation: updated.designation, department: updated.department, phone: updated.phone,
      location: updated.location, summary: updated.summary, years_of_experience: updated.years_of_experience,
      target_position: updated.target_position, linkedin_url: updated.linkedin_url,
      employment_history: updated.employment_history
    }
    try {
      const res = await updateProfileApi(payload)
      const p = res?.profile || updated
      setProfile(p); if (user) setUser((prev) => ({ ...prev, profile: p }))
    } catch { setProfile(updated); if (user) setUser((prev) => ({ ...prev, profile: updated })) }
    notify('Profile details saved successfully.'); refreshHealth()
  }

  const handleCompleteReminder = async () => {
    try {
      const res = await completeReminderApi(profile?.id || user?.profile?.id)
      const p = res?.profile || { ...profile, reminder_status: 'COMPLETED_BY_EMPLOYEE', needs_project_update: false }
      setProfile(p); if (user) setUser((prev) => ({ ...prev, profile: p }))
    } catch { setProfile((prev) => ({ ...prev, reminder_status: 'COMPLETED_BY_EMPLOYEE' })) }
    notify('Project portfolio reminder marked as completed!'); refreshHealth()
  }

  const handleAddProject = async (p) => {
    try { const c = await addProjectApi({ ...p, employee: profile?.id || user?.profile?.id }); setProjects([c, ...projects]) }
    catch { setProjects([{ ...p, id: Date.now() }, ...projects]) }
    notify(`Project "${p.project_name}" added.`); refreshHealth()
  }
  const handleUpdateProject = async (id, fields) => {
    try {
      const updated = await updateProjectApi(id, fields)
      setProjects(projects.map((p) => (p.id === id ? { ...p, ...updated } : p)))
      notify('Project details updated and saved to database.'); refreshHealth()
    } catch (err) { console.error('Failed to save project edit:', err); notify('Failed to save project to server. Check backend.') }
  }
  const handleDeleteProject = async (id) => {
    try { await deleteProjectApi(id, profile?.id || user?.profile?.id) } catch (err) { console.warn(err) }
    setProjects(projects.filter((p) => p.id !== id)); notify('Project removed.'); refreshHealth()
  }

  const handleAddOrUpdateRating = async (c) => {
    const empId = profile?.id || user?.profile?.id
    const skillId = c.skill_id || c.skill?.id || (typeof c.skill === 'number' ? c.skill : null)
    const code = c.skill_code || c.skill?.skill_code
    const idx = competencies.findIndex((x) => (c.id && x.id === c.id) || (code && (x.skill?.skill_code === code || x.skill_code === code)) || (x.skill?.id || x.skill_id) === skillId)
    const payload = {
      id: (typeof c.id === 'number' && c.id < 1000000000) ? c.id : null,
      employee: empId, skill: skillId, skill_id: skillId, skill_code: code, skill_name: c.skill_name || c.skill?.name,
      dimension: c.dimension || c.skill?.dimension, self_assessed_rating: c.self_assessed_rating, validation_status: 'PENDING',
      manager_feedback: c.manager_feedback || '', project_evidence: (c.project_evidence || []).map((p) => (typeof p === 'object' ? p.id : p))
    }
    try {
      const saved = await submitCompetencyRatingApi(payload)
      const merged = { ...c, ...saved, skill: saved?.skill || c.skill }
      const list = [...competencies]
      if (idx >= 0) list[idx] = merged; else list.unshift(merged)
      setCompetencies(list)
    } catch {
      const list = [...competencies]
      if (idx >= 0) list[idx] = { ...list[idx], ...c }; else list.unshift(c)
      setCompetencies(list)
    }
    notify(`Rating for ${c.skill?.name || c.skill_name || 'Skill'} submitted for manager review.`); refreshHealth()
  }

  const handleBulkAddRatings = async (newRatingsList) => {
    const empId = profile?.id || user?.profile?.id
    const updated = [...competencies]
    for (const item of newRatingsList) {
      const idx = updated.findIndex((x) => (x.skill?.id || x.skill_id) === item.skill_id)
      if (idx >= 0) updated[idx] = { ...updated[idx], ...item }; else updated.unshift(item)
    }
    setCompetencies(updated); notify(`Batch added ${newRatingsList.length} skills!`)
    for (const item of newRatingsList) {
      try {
        await submitCompetencyRatingApi({
          employee: empId, skill: item.skill_id, skill_id: item.skill_id,
          skill_code: item.skill_code || item.skill?.skill_code, skill_name: item.skill_name || item.skill?.name,
          dimension: item.dimension || item.skill?.dimension, self_assessed_rating: item.self_assessed_rating, validation_status: 'PENDING'
        })
      } catch (err) { console.warn(err) }
    }
    refreshHealth()
  }

  const handleDeleteRating = async (id) => {
    try { await deleteCompetencyRatingApi(id) } catch (err) { console.warn(err) }
    setCompetencies(competencies.filter((c) => c.id !== id)); notify('Rating removed.'); refreshHealth()
  }

  const handleImportExtractedData = async (extracted) => {
    const empId = profile?.id || user?.profile?.id
    const toStr = (v) => (Array.isArray(v) ? v.join(', ') : String(v ?? ''))
    const rawProjs = Array.isArray(extracted?.extractedProjects) ? extracted.extractedProjects : []
    const newProjs = rawProjs.map((p, i) => ({
      ...p, id: Date.now() + i, employee: empId,
      technology_stack: toStr(p.technology_stack), individual_responsibilities: toStr(p.individual_responsibilities)
    }))
    const newComps = mapExtractedCompetencies(Array.isArray(extracted?.extractedSkills) ? extracted.extractedSkills : [], newProjs)
    setProjects([...newProjs, ...projects]); setCompetencies([...newComps, ...competencies]); setCurrentTab('projects')
    if (extracted?.extractedYearsOfExperience) {
      const yrs = String(extracted.extractedYearsOfExperience)
      setProfile((prev) => ({ ...prev, years_of_experience: yrs }))
      try { await updateProfileApi({ employee_id: profile?.employee_id || empId, user_id: user?.user_id || user?.id, years_of_experience: yrs }) } catch (err) { console.warn(err) }
    }
    notify(`Imported ${newProjs.length} projects and ${newComps.length} skills!`)
    for (const p of newProjs) { try { await addProjectApi(p) } catch (err) { console.warn(err) } }
    for (const c of newComps) { try { await submitCompetencyRatingApi({ employee: empId, skill: c.skill_id, skill_code: c.skill_code || c.skill?.skill_code, skill_name: c.skill_name || c.skill?.name, dimension: c.dimension || c.skill?.dimension, self_assessed_rating: c.self_assessed_rating || null, validation_status: c.self_assessed_rating ? 'PENDING' : 'DRAFT' }) } catch (err) { console.warn(err) } }
    refreshHealth()
  }

  const handleAddCertification = async (data) => {
    const empId = profile?.id || user?.profile?.id
    try { const created = await addCertificationApi({ ...data, employee: empId }); setCertifications([created, ...certifications]) }
    catch { setCertifications([{ ...data, id: Date.now() }, ...certifications]) }
    notify(`Certification "${data.name}" added.`); refreshHealth()
  }
  const handleDeleteCertification = async (id) => {
    try { await deleteCertificationApi(id) } catch (err) { console.warn(err) }
    setCertifications(certifications.filter((c) => c.id !== id)); notify('Certification removed.'); refreshHealth()
  }

  if (authChecking) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#f8fafc', color: '#475569', fontSize: '14px', fontWeight: '600' }}>
        Checking session...
      </div>
    )
  }
  if (!user) return <Auth onAuthSuccess={handleAuthSuccess} />
  const pendingCount = competencies.filter(c => ['PENDING', 'DRAFT'].includes((c.validation_status || 'DRAFT').toUpperCase())).length

  return (
    <div className="app-container">
      <Sidebar currentTab={currentTab} setCurrentTab={setCurrentTab} profile={profile} user={user} pendingCount={pendingCount} onOpenRoadmap={() => setRoadmapOpen(true)} onLogout={handleLogout} mobileOpen={mobileSidebarOpen} onToggleMobile={() => setMobileSidebarOpen((v) => !v)} onCloseMobile={() => setMobileSidebarOpen(false)} />
      <main className="main-content">
        <TopNavbar currentTab={currentTab} profile={profile} health={profileHealth} notificationCount={notifications.length} onOpenNotifications={() => { setNotifDismissed(false); setNotifForcedOpen(true) }} onNavigate={setCurrentTab} onLogout={handleLogout} />
        <div className="scroll-body">
          {feedbackMsg && <div className="alert alert-success"><span>✅</span><span>{feedbackMsg}</span></div>}
          {currentTab === 'validation-status' && <ValidationStatus competencies={competencies} projects={projects} onAddOrUpdateRating={handleAddOrUpdateRating} onNavigate={setCurrentTab} />}
          {currentTab === 'overview' && <ProfileOverview key={`${profile?.id || ''}-${profile?.designation || ''}-${profile?.department || ''}-${profile?.summary || ''}`} profile={profile} projects={projects} competencies={competencies} certifications={certifications} health={profileHealth} onSaveProfile={handleSaveProfile} onNavigate={setCurrentTab} onCompleteReminder={handleCompleteReminder} />}
          {currentTab === 'profile-setup' && <ProfileSetup key={`${profile?.id || ''}-${profile?.designation || ''}-${profile?.department || ''}`} profile={profile} onSaveProfile={handleSaveProfile} onNavigate={setCurrentTab} />}
          {currentTab === 'resume-upload' && <ResumeUpload profile={profile} projects={projects} competencies={competencies} certifications={certifications} onImportExtractedData={handleImportExtractedData} onSaveProfile={handleSaveProfile} onUpdateProject={handleUpdateProject} onAddOrUpdateRating={handleAddOrUpdateRating} />}
          {currentTab === 'projects' && <ProjectsManager projects={projects} onAddProject={handleAddProject} onUpdateProject={handleUpdateProject} onDeleteProject={handleDeleteProject} />}
          {(currentTab === 'skills' || currentTab.startsWith('skills-')) && (
            <SkillsManager key={currentTab} profile={profile} onSaveProfile={handleSaveProfile} competencies={competencies} projects={projects} initialDimension={currentTab === 'skills-domain' ? 'DOMAIN' : currentTab === 'skills-functional' ? 'FUNCTIONAL' : 'TECHNICAL'} onAddOrUpdateRating={handleAddOrUpdateRating} onBulkAddRatings={handleBulkAddRatings} onDeleteRating={handleDeleteRating} />
          )}
          {currentTab === 'resume' && <ResumePreview profile={profile} projects={projects} competencies={competencies} certifications={certifications} jobDescription={jobDescription} onChangeJobDescription={setJobDescription} onNavigate={setCurrentTab} />}
          {currentTab === 'gap-analysis' && <GapAnalysis profile={profile} competencies={competencies} projects={projects} jobDescription={jobDescription} onChangeJobDescription={setJobDescription} onAddOrUpdateRating={handleAddOrUpdateRating} onNavigate={setCurrentTab} />}
          {currentTab === 'certifications' && <CertificationsManager certifications={certifications} onAddCertification={handleAddCertification} onDeleteCertification={handleDeleteCertification} />}
        </div>
      </main>
      <RoadmapModal isOpen={roadmapOpen} onClose={() => setRoadmapOpen(false)} />
      <NotificationPopup
        isOpen={notifOpen}
        isOffline={isOffline}
        notifications={notifications}
        onClose={() => { setNotifForcedOpen(false); setNotifDismissed(true) }}
        onNavigate={setCurrentTab}
        onCompleteReminder={handleCompleteReminder}
      />
    </div>
  )
}
