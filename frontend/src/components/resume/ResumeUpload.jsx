import { useState, useEffect } from 'react'
import { parseResumeApi, uploadProfileResumeApi, deleteProfileResumeApi } from '../../api'
import AiResumeAssistant from './AiResumeAssistant'
import ExtractedPreview from './ExtractedPreview'

const RESUME_STORAGE_KEY = 'talent_rmg_uploaded_resume'

function formatFileSize(bytes) {
  if (!bytes && bytes !== 0) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export default function ResumeUpload({
  profile, projects, competencies, certifications,
  onImportExtractedData, onSaveProfile, onUpdateProject, onAddOrUpdateRating
}) {
  const [subTab, setSubTab] = useState('extract') // 'extract' | 'coach'
  const [mode, setMode] = useState('upload') // 'upload' | 'paste'
  const [file, setFile] = useState(null)
  const [savedResume, setSavedResume] = useState(() => {
    try {
      const raw = localStorage.getItem(RESUME_STORAGE_KEY)
      return raw ? JSON.parse(raw) : null
    } catch { return null }
  })
  const [viewUrl, setViewUrl] = useState('')
  const [viewOpen, setViewOpen] = useState(false)
  const [pasteText, setPasteText] = useState('')
  const [analyzing, setAnalyzing] = useState(false)
  const [extractError, setExtractError] = useState('')
  const [extractionResult, setExtractionResult] = useState(null)
  const [imported, setImported] = useState(false)

  useEffect(() => {
    return () => {
      if (viewUrl) URL.revokeObjectURL(viewUrl)
    }
  }, [viewUrl])

  const persistResumeFile = async (selected) => {
    if (viewUrl && viewUrl.startsWith('blob:')) URL.revokeObjectURL(viewUrl)
    const objUrl = URL.createObjectURL(selected)
    setViewUrl(objUrl)
    const meta = {
      name: selected.name,
      size: selected.size,
      type: selected.type || '',
      uploadedAt: new Date().toLocaleString(),
    }
    if (/\.txt$/i.test(selected.name) || selected.type === 'text/plain') {
      const reader = new FileReader()
      reader.onload = () => {
        const next = { ...meta, textContent: String(reader.result || '') }
        setSavedResume(next)
        try { localStorage.setItem(RESUME_STORAGE_KEY, JSON.stringify(next)) } catch { /* ignore */ }
      }
      reader.readAsText(selected)
    } else {
      setSavedResume(meta)
      try { localStorage.setItem(RESUME_STORAGE_KEY, JSON.stringify(meta)) } catch { /* ignore */ }
    }
    if (profile?.id) {
      try {
        const res = await uploadProfileResumeApi(profile.id, selected)
        if (res?.resume_file) {
          setSavedResume((prev) => {
            const next = { ...(prev || meta), url: res.resume_file }
            try { localStorage.setItem(RESUME_STORAGE_KEY, JSON.stringify(next)) } catch { /* ignore */ }
            return next
          })
          if (onSaveProfile && res.profile) onSaveProfile(res.profile)
        }
      } catch (err) {
        console.warn('Could not persist resume to server:', err)
      }
    }
  }

  const handleFileChange = (e) => {
    const selected = e.target.files?.[0]
    e.target.value = ''
    if (selected) {
      setFile(selected)
      persistResumeFile(selected)
      triggerExtraction(selected)
    }
  }

  const handleDrop = (e) => {
    e.preventDefault()
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const dropped = e.dataTransfer.files[0]
      setFile(dropped)
      persistResumeFile(dropped)
      triggerExtraction(dropped)
    }
  }

  const handleDeleteResume = async () => {
    if (viewUrl && viewUrl.startsWith('blob:')) URL.revokeObjectURL(viewUrl)
    setViewUrl('')
    setFile(null)
    setSavedResume(null)
    setExtractionResult(null)
    setImported(false)
    setViewOpen(false)
    try { localStorage.removeItem(RESUME_STORAGE_KEY) } catch { /* ignore */ }
    if (profile?.id) {
      try {
        const res = await deleteProfileResumeApi(profile.id)
        if (onSaveProfile && res?.profile) onSaveProfile(res.profile)
      } catch (err) {
        console.warn('Could not delete resume from server:', err)
      }
    }
  }

  const serverResumeUrl = profile?.resume_file || savedResume?.url || ''
  const activeResumeUrl = viewUrl || serverResumeUrl
  const activeResumeName = file?.name || savedResume?.name || (serverResumeUrl ? serverResumeUrl.split('/').pop() : '')
  const hasResume = Boolean(file || savedResume || serverResumeUrl)

  const triggerExtraction = async (source) => {
    setAnalyzing(true)
    setExtractError('')
    setExtractionResult(null)
    setImported(false)
    try {
      const result = await parseResumeApi(source)
      if (!result?.extractedSkills?.length && !result?.extractedProjects?.length) {
        setExtractError('No valid skills or projects were found in the uploaded file or text. Please upload a valid resume.')
        return
      }
      setExtractionResult(result)
    } catch (err) {
      setExtractError(err?.message || 'No valid skills or projects were found in the uploaded file or text. Please upload a valid resume.')
    } finally {
      setAnalyzing(false)
    }
  }

  const handleReuploadCurrent = async () => {
    if (file) {
      triggerExtraction(file)
      return
    }
    if (serverResumeUrl) {
      setAnalyzing(true)
      setExtractError('')
      try {
        const res = await fetch(serverResumeUrl, { credentials: 'include' })
        if (!res.ok) throw new Error('Could not load the previously uploaded resume from the server.')
        const blob = await res.blob()
        const reusedFile = new File([blob], activeResumeName || 'resume.pdf', { type: blob.type || 'application/octet-stream' })
        setFile(reusedFile)
        setAnalyzing(false)
        triggerExtraction(reusedFile)
      } catch (err) {
        setAnalyzing(false)
        setExtractError(err?.message || 'Could not load the previously uploaded resume.')
      }
      return
    }
    setExtractError('No previously uploaded resume found to reupload.')
  }

  const handleImport = (customResult) => {
    const toImport = customResult && customResult.extractedSkills ? customResult : extractionResult
    if (!toImport) return
    onImportExtractedData(toImport)
    setImported(true)
  }

  const loadSampleNaukriText = () => {
    const sample = `Ajmal Thaju - Senior Full Stack Engineer (Python, React, Cloud)
Summary: Experienced software engineer with deep proficiency in Python, Django, FastAPI, React.js, PostgreSQL, Docker, Kubernetes, AWS Cloud, Redis, Kafka, REST APIs, Microservices, CI/CD, Git, Linux. Domain experience in Financial Services, Core Banking, and Healthcare. Squad leadership, Agile Scrum Master rituals, and architectural design.`
    setPasteText(sample)
  }

  return (
    <div>
      <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', flexWrap: 'wrap' }}>
        <button type="button" onClick={() => setSubTab('extract')} className={`btn btn-sm ${subTab === 'extract' ? 'btn-primary' : 'btn-secondary'}`}>
          📤 Extract from Existing Resume
        </button>
        <button type="button" onClick={() => setSubTab('coach')} className={`btn btn-sm ${subTab === 'coach' ? 'btn-primary' : 'btn-secondary'}`}>
          ✨ AI Resume Builder & Coach
        </button>
      </div>

      {subTab === 'coach' ? (
        <div className="card">
          <div className="card-header">
            <div className="card-title">
              <span>🤖</span>
              <span>AI Resume Builder & Coach</span>
            </div>
          </div>
          <div className="card-body">
            <AiResumeAssistant
              profile={profile} projects={projects} competencies={competencies} certifications={certifications}
              onSaveProfile={onSaveProfile} onUpdateProject={onUpdateProject} onAddOrUpdateRating={onAddOrUpdateRating}
            />
          </div>
        </div>
      ) : (
        <div className="card">
        <div className="card-header">
          <div className="card-title">
            <span>📄</span>
            <span>Resume Ingestion & AI Entity Extraction </span>
          </div>
          <div style={{ display: 'flex', gap: '6px' }}>
            <button
              onClick={() => setMode('upload')}
              className={`btn btn-sm ${mode === 'upload' ? 'btn-primary' : 'btn-secondary'}`}
            >
              📁 File Upload
            </button>
            <button
              onClick={() => setMode('paste')}
              className={`btn btn-sm ${mode === 'paste' ? 'btn-primary' : 'btn-secondary'}`}
            >
              📝 Paste Profile Text
            </button>
          </div>
        </div>
        <div className="card-body">
          <p style={{ color: '#64748b', fontSize: '13.5px', marginBottom: '16px', lineHeight: '1.5' }}>
            Upload an existing PDF or DOCX resume. The parser extracts your professional background, project history, individual contributions, and automatically maps skills to the organization's approved taxonomy.
          </p>

          {/* UPLOADED RESUME BOX (VIEW / DELETE) */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              flexWrap: 'wrap',
              background: hasResume ? '#f0f9ff' : '#f8fafc',
              border: hasResume ? '1px solid #bae6fd' : '1px dashed #cbd5e1',
              borderRadius: '10px',
              padding: '12px 16px',
              marginBottom: '16px',
            }}
          >
            {hasResume ? (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                  <span style={{ fontSize: '24px' }}>📄</span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '11px', fontWeight: '700', color: '#0369a1', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Uploaded Resume
                    </div>
                    <div style={{ fontSize: '13.5px', fontWeight: '700', color: '#0f172a', wordBreak: 'break-word' }}>
                      {activeResumeName}
                    </div>
                    <div style={{ fontSize: '11.5px', color: '#475569' }}>
                      {formatFileSize(file?.size ?? savedResume?.size)}
                      {savedResume?.uploadedAt ? ` · Uploaded ${savedResume.uploadedAt}` : ''}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '8px', flexShrink: 0, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={handleReuploadCurrent}
                    disabled={analyzing}
                    className="btn btn-primary btn-sm"
                  >
                    {analyzing ? '⏳ Extracting...' : '🔄 Reupload'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewOpen(true)}
                    className="btn btn-secondary btn-sm"
                  >
                    👁 View Resume
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteResume}
                    className="btn btn-sm"
                    style={{ background: '#fee2e2', color: '#dc2626', border: '1px solid #fecaca', fontWeight: '700' }}
                  >
                    🗑 Delete
                  </button>
                </div>
              </>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#64748b', fontSize: '13px' }}>
                <span style={{ fontSize: '20px' }}>📄</span>
                <span>
                  <strong style={{ color: '#334155' }}>Uploaded Resume:</strong> No resume uploaded yet. Upload a file below to view or delete it here.
                </span>
              </div>
            )}
          </div>

          {/* MODE 1: FILE UPLOAD */}
          {mode === 'upload' && (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleDrop}
              style={{
                border: '2px dashed #cbd5e1', borderRadius: '12px', padding: '32px 20px',
                textAlign: 'center', background: '#f8fafc', cursor: 'pointer', transition: 'all 0.15s ease'
              }}
              onClick={() => document.getElementById('resume-file-input').click()}
            >
              <input
                id="resume-file-input"
                type="file"
                accept=".pdf,.doc,.docx,.txt"
                style={{ display: 'none' }}
                onChange={handleFileChange}
              />
              <div style={{ fontSize: '38px', marginBottom: '6px' }}>☁️</div>
              <div style={{ fontSize: '15px', fontWeight: '700', color: '#0f172a' }}>
                {file ? file.name : 'Click to select or drag and drop your LinkedIn / Naukri resume'}
              </div>
              <div style={{ fontSize: '12.5px', color: '#64748b', marginTop: '4px' }}>
                Supports PDF, DOCX, DOC, TXT (Extracts 15–20+ skills & past projects)
              </div>
            </div>
          )}

          {/* MODE 2: PASTE TEXT DIRECTLY */}
          {mode === 'paste' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <label style={{ fontSize: '13px', fontWeight: '700' }}>Paste Resume / Profile Text:</label>
                <button type="button" onClick={loadSampleNaukriText} className="btn btn-secondary btn-sm" style={{ fontSize: '11px', padding: '3px 8px' }}>
                  Load Sample LinkedIn Profile
                </button>
              </div>
              <textarea
                className="form-control"
                rows={5}
                placeholder="Paste your LinkedIn 'About', 'Experience', and 'Skills' section, or Naukri resume summary..."
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                style={{ fontSize: '13px', lineHeight: '1.4' }}
              />
              <button
                onClick={() => triggerExtraction(pasteText)}
                disabled={!pasteText.trim() || analyzing}
                className="btn btn-primary btn-sm"
                style={{ marginTop: '10px' }}
              >
                🔍 Extract Skills & Projects from Text
              </button>
            </div>
          )}

          {analyzing && (
            <div style={{ marginTop: '20px', textAlign: 'center', padding: '16px' }}>
              <div style={{ fontSize: '14px', fontWeight: '600', color: '#2563eb', marginBottom: '8px' }}>
                Parsing resume structure & mapping 15–20 skills to taxonomy...
              </div>
              <div className="progress-container" style={{ maxWidth: '360px', margin: '0 auto' }}>
                <div className="progress-bar-fill" style={{ width: '85%' }}></div>
              </div>
            </div>
          )}

          {extractError && (
            <div style={{ marginTop: '16px', background: '#fef2f2', border: '1px solid #fecaca', color: '#dc2626', borderRadius: '8px', padding: '12px 16px', fontSize: '13px', fontWeight: '600' }}>
              ⚠️ {extractError}
            </div>
          )}

          <ExtractedPreview
            key={extractionResult ? `${extractionResult.filename || 'res'}-${extractionResult.extractedSkills?.length || 0}` : 'empty'}
            extractionResult={extractionResult}
            imported={imported}
            onImport={handleImport}
          />
        </div>
      </div>
      )}

      {viewOpen && hasResume && (
        <div className="modal-overlay" onClick={() => setViewOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '820px', width: '94%' }}>
            <div className="modal-header">
              <h3 style={{ margin: 0 }}>📄 {activeResumeName}</h3>
              <button type="button" className="modal-close" onClick={() => setViewOpen(false)}>✕</button>
            </div>
            <div className="modal-body" style={{ maxHeight: '72vh', overflowY: 'auto' }}>
              {activeResumeUrl && (/\.pdf$/i.test(activeResumeName) || file?.type === 'application/pdf') ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <iframe
                    src={activeResumeUrl}
                    title="Uploaded Resume Preview"
                    style={{ width: '100%', height: '60vh', border: '1px solid #e2e8f0', borderRadius: '8px' }}
                  />
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <a href={activeResumeUrl} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">
                      ↗ Open in New Tab
                    </a>
                    <a href={activeResumeUrl} download={activeResumeName} className="btn btn-primary btn-sm">
                      ⬇ Download PDF
                    </a>
                  </div>
                </div>
              ) : savedResume?.textContent ? (
                <pre style={{ whiteSpace: 'pre-wrap', fontSize: '12.5px', lineHeight: '1.5', background: '#f8fafc', padding: '14px', borderRadius: '8px', border: '1px solid #e2e8f0', margin: 0 }}>
                  {savedResume.textContent}
                </pre>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <p style={{ margin: 0, fontSize: '13px', color: '#475569' }}>
                    {extractionResult?.extractedSummary || 'Inline preview is available for PDF and TXT files. For DOC/DOCX files you can open or download the uploaded file below.'}
                  </p>
                  {activeResumeUrl && (
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <a href={activeResumeUrl} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">
                        ↗ Open File
                      </a>
                      <a href={activeResumeUrl} download={activeResumeName} className="btn btn-primary btn-sm">
                        ⬇ Download {activeResumeName}
                      </a>
                    </div>
                  )}
                </div>
              )}
            </div>
            <div className="modal-footer" style={{ display: 'flex', justifyContent: 'space-between' }}>
              <button
                type="button"
                onClick={handleDeleteResume}
                className="btn btn-sm"
                style={{ background: '#fee2e2', color: '#dc2626', border: '1px solid #fecaca', fontWeight: '700' }}
              >
                🗑 Delete Resume
              </button>
              <button type="button" onClick={() => setViewOpen(false)} className="btn btn-secondary btn-sm">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
