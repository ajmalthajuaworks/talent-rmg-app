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
  if (!res || !res.ok) throw new Error(`Request failed (${res?.status || 'offline'})`)
  return res
}

export async function getProfileHealthApi(employeeId) {
  const endpoint = employeeId ? `/employees/${employeeId}/health/` : '/profile/health/'
  const res = await fetchTalent(endpoint, { headers: { Accept: 'application/json' } })
  return res.json()
}

export async function downloadResumePdfApi(employeeId, mode = 'detailed') {
  const endpoint = employeeId
    ? `/employees/${employeeId}/export-pdf/?mode=${encodeURIComponent(mode)}`
    : `/resume/export-pdf/?mode=${encodeURIComponent(mode)}`
  const res = await fetchTalent(endpoint)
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
