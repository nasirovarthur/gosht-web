import 'server-only'
import { cache } from 'react'

export type SiteContentPart = 'navigation' | 'footer' | 'feedback' | 'about' | 'partners'
  | 'projectsPage' | 'companyProjects' | 'jobsSettings' | 'jobProfessions' | 'jobVacancies'
  | 'homeHero' | 'homeRunningLine' | 'homeGroupStory' | 'homeEvents'
const parts: SiteContentPart[] = ['navigation', 'footer', 'feedback', 'about', 'partners', 'projectsPage',
  'companyProjects', 'jobsSettings', 'jobProfessions', 'jobVacancies', 'homeHero', 'homeRunningLine', 'homeGroupStory', 'homeEvents']
const collections = new Set(['companyProjects', 'jobProfessions', 'jobVacancies'])

export function parseAdminSiteContent(value: unknown): Record<SiteContentPart, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid owned site content')
  const data = value as Record<string, unknown>
  for (const key of parts) {
    if (!(key in data)) throw new Error(`Missing owned site section: ${key}`)
    if (collections.has(key) ? !Array.isArray(data[key]) : data[key] !== null && (typeof data[key] !== 'object' || Array.isArray(data[key]))) {
      throw new Error(`Invalid owned site section: ${key}`)
    }
  }
  function validate(item: unknown, depth = 0): void {
    if (depth > 30) throw new Error('Owned site content is too deeply nested')
    if (typeof item === 'string' && /https?:\/\/(?:[^/]+\.)?sanity\.io\b/i.test(item)) throw new Error('Unmigrated site media')
    if (Array.isArray(item)) { if (item.length > 2000) throw new Error('Owned collection is too large'); item.forEach(child => validate(child, depth + 1)) }
    else if (item && typeof item === 'object') Object.values(item).forEach(child => validate(child, depth + 1))
  }
  validate(data)
  return Object.fromEntries(parts.map(key => [key, data[key]])) as Record<SiteContentPart, unknown>
}

const getAdminSiteContent = cache(async () => {
  const base = new URL(process.env.GOSHT_ADMIN_API_URL?.trim() || 'https://admin.gosht.uz/api')
  if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password || base.search || base.hash) throw new Error('Invalid owned content API URL')
  base.pathname = `${base.pathname.replace(/\/+$/, '')}/`
  const response = await fetch(new URL('public/uz-site-content', base), {
    cache: 'no-store', headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) throw new Error(`Owned content API returned HTTP ${response.status}`)
  if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('Owned content API did not return JSON')
  const maximum = 5 * 1024 * 1024
  if (Number(response.headers.get('content-length')) > maximum) throw new Error('Owned content response is too large')
  const body = await response.text()
  if (Buffer.byteLength(body, 'utf8') > maximum) throw new Error('Owned content response is too large')
  return parseAdminSiteContent(JSON.parse(body))
})

export async function getAdminSitePart<T>(key: SiteContentPart): Promise<T> {
  return (await getAdminSiteContent())[key] as T
}
