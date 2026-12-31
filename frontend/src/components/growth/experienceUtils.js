import { DEFAULT_SKILL_TAXONOMY } from '../../data/initialData'

const DAY_MS = 86400000

function parseInterval(project) {
  if (!project?.start_date) return null
  const start = new Date(project.start_date).getTime()
  const end = project.end_date ? new Date(project.end_date).getTime() : Date.now()
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return null
  return [start, end]
}

function mergeYears(intervals) {
  if (!intervals.length) return 0
  const sorted = [...intervals].sort((a, b) => a[0] - b[0])
  const merged = [[sorted[0][0], sorted[0][1]]]
  for (let i = 1; i < sorted.length; i += 1) {
    const [s, e] = sorted[i]
    const last = merged[merged.length - 1]
    if (s <= last[1]) last[1] = Math.max(last[1], e)
    else merged.push([s, e])
  }
  const totalDays = merged.reduce((sum, [s, e]) => sum + Math.max(0, (e - s) / DAY_MS), 0)
  return Math.round((totalDays / 365.25) * 10) / 10
}

function skillMatchesText(skillName, hay) {
  const parts = String(skillName || '').toLowerCase().split(/[/&,]/).map((s) => s.trim()).filter((s) => s.length >= 2)
  return parts.some((tok) => hay.includes(tok))
}

export function computeSkillExperienceMap(projects = []) {
  const buckets = {}
  const allIntervals = []
  projects.forEach((p) => {
    const iv = parseInterval(p)
    if (!iv) return
    allIntervals.push(iv)
    const hay = `${p.technology_stack || ''} ${p.individual_responsibilities || ''} ${p.industry || ''}`.toLowerCase()
    DEFAULT_SKILL_TAXONOMY.forEach((sk) => {
      if (skillMatchesText(sk.name, hay)) {
        const key = sk.name.toLowerCase()
        buckets[key] = buckets[key] || []
        buckets[key].push(iv)
      }
    })
    String(p.technology_stack || '').split(',').map((t) => t.trim().toLowerCase()).filter(Boolean).forEach((tok) => {
      buckets[tok] = buckets[tok] || []
      buckets[tok].push(iv)
    })
  })
  const skillYears = {}
  Object.entries(buckets).forEach(([k, ivs]) => { skillYears[k] = mergeYears(ivs) })
  let totalProjectYears = 0
  if (allIntervals.length > 0) {
    const earliestStart = Math.min(...allIntervals.map(([s]) => s))
    const latestEnd = Math.max(...allIntervals.map(([, e]) => e))
    const spanDays = Math.max(0, (latestEnd - earliestStart) / DAY_MS)
    totalProjectYears = Math.round((spanDays / 365.25) * 10) / 10
  }
  return { skillYears, totalProjectYears }
}
