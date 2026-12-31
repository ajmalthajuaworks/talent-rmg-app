async function fetchTalent(endpoint, options = {}) {
  let res
  try {
    res = await fetch(`/api/talent${endpoint}`, { credentials: 'include', ...options })
  } catch {
    res = null
  }
  if (!res || res.status === 404) {
    try {
      const direct = await fetch(`http://127.0.0.1:8000/api/talent${endpoint}`, { credentials: 'include', ...options })
      if (direct && direct.status !== 404) res = direct
    } catch (err) {
      console.warn(err)
    }
  }
  if (!res || !res.ok) {
    const errData = res ? await res.json().catch(() => ({})) : {}
    throw new Error(errData.error || errData.detail || `Request failed (${res?.status || 'offline'})`)
  }
  return res
}

export async function getProfileHealthApi(employeeId) {
  const endpoint = employeeId ? `/employees/${employeeId}/health/` : '/profile/health/'
  const res = await fetchTalent(endpoint, { headers: { Accept: 'application/json' } })
  return res.json()
}

export async function downloadResumePdfApi(employeeId, mode = 'detailed', tailoredData = null) {
  const base = employeeId ? `/employees/${employeeId}/export-pdf/` : '/resume/export-pdf/'
  const isTailorObj = Boolean(tailoredData && !Array.isArray(tailoredData))
  let res
  if (isTailorObj) {
    res = await fetchTalent(base, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode,
        priority_skills: tailoredData.priority_skills || [],
        tailored_summary: tailoredData.tailored_summary || '',
        tailored_projects: tailoredData.tailored_projects || [],
        tailored_certifications: tailoredData.tailored_certifications || [],
      }),
    })
  } else {
    const prio = Array.isArray(tailoredData) ? tailoredData : []
    const qs = `mode=${encodeURIComponent(mode)}${prio.length ? `&priority_skills=${encodeURIComponent(prio.join(','))}` : ''}`
    res = await fetchTalent(`${base}?${qs}`)
  }
  const blob = await res.blob()
  const url = window.URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `customer_resume_${mode}.pdf`
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.URL.revokeObjectURL(url)
}

export async function aiResumeAssistApi(payload) {
  const res = await fetchTalent('/resume/ai-assist/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload || {}),
  })
  return res.json()
}

export async function analyzeJdGapApi(payload) {
  if (payload instanceof FormData) {
    const res = await fetchTalent('/resume/jd-gap/', {
      method: 'POST',
      headers: { Accept: 'application/json' },
      body: payload,
    })
    return res.json()
  }
  const res = await fetchTalent('/resume/jd-gap/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload || {}),
  })
  return res.json()
}

export async function tailorCustomerResumeApi(payload) {
  const res = await fetchTalent('/resume/tailor/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload || {}),
  })
  return res.json()
}
