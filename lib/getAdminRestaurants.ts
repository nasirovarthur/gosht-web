import 'server-only'
import { cache } from 'react'
import type { LangCode, LocalizedOptional } from '@/types/i18n'

type Lead = { title?: LocalizedOptional; name?: LocalizedOptional; description?: LocalizedOptional; image?: string }
export type AdminRestaurant = {
  id: string
  source: 'branch' | 'legacy'
  slug: string
  city: string
  updatedAt: string
  name?: LocalizedOptional
  branchName?: LocalizedOptional
  address?: LocalizedOptional
  phone?: string
  workingHours?: LocalizedOptional
  averageCheck?: LocalizedOptional
  yearOpened?: string
  description?: LocalizedOptional
  descriptionExtended?: LocalizedOptional
  descriptionAdditional?: LocalizedOptional
  hasBanquet: boolean
  hasPlayground: boolean
  hasVipRoom: boolean
  hasKidsHaircut: boolean
  cardImage?: string
  logo?: string
  gallery: string[]
  kidsGallery: string[]
  kidsMenuUrl?: string
  menuFiles: { language: string | null; url: string }[]
  menu?: string
  map?: { coordinates?: string; latitude?: number; longitude?: number; zoom?: number }
  project?: {
    id: string; projectType: 'restaurant' | 'barbershop'; name?: LocalizedOptional; logo?: string
    detailPrimaryInfo?: LocalizedOptional; description?: LocalizedOptional
    descriptionExtended?: LocalizedOptional; descriptionAdditional?: LocalizedOptional
    defaultMenu?: string; lead?: Lead
  }
  chef?: Lead
}
export type AdminRestaurantsSnapshot = {
  branches: AdminRestaurant[]
  settings: { eyebrow?: LocalizedOptional; title?: LocalizedOptional; intro?: LocalizedOptional }
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid owned restaurant object')
  return value as Record<string, unknown>
}
function text(value: unknown): string | undefined {
  if (value == null) return undefined
  if (typeof value !== 'string' || value.length > 100_000) throw new Error('Invalid owned restaurant text')
  return value
}
function requiredText(value: unknown) {
  const result = text(value)
  if (!result?.trim()) throw new Error('Missing owned restaurant text')
  return result
}
function localized(value: unknown): LocalizedOptional | undefined {
  if (value == null) return undefined
  const fields = object(value)
  return Object.fromEntries(['ru', 'uz', 'en'].flatMap(lang => fields[lang] == null ? [] : [[lang, text(fields[lang])]]))
}
function media(value: unknown): string | undefined {
  if (value == null) return undefined
  const url = new URL(requiredText(value))
  if (url.protocol !== 'https:' || url.hostname !== 'admin.gosht.uz' || url.username || url.password || !url.pathname.startsWith('/media/')) throw new Error('Invalid owned restaurant media URL')
  return url.toString()
}
function images(value: unknown) {
  if (!Array.isArray(value) || value.length > 200) throw new Error('Invalid owned gallery')
  return value.map(item => { const url = media(item); if (!url) throw new Error('Empty owned gallery image'); return url })
}
function flag(value: unknown) {
  if (typeof value !== 'boolean') throw new Error('Invalid owned restaurant flag')
  return value
}
function slug(value: unknown) {
  const result = requiredText(value)
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(result) || result.length > 160) throw new Error('Invalid owned restaurant slug')
  return result
}
function lead(value: unknown): Lead | undefined {
  if (value == null) return undefined
  const item = object(value)
  return { title: localized(item.title), name: localized(item.name), description: localized(item.description), image: media(item.image) }
}
export function parseAdminRestaurantsSnapshot(value: unknown): AdminRestaurantsSnapshot {
  const payload = object(value)
  if (!Array.isArray(payload.branches) || payload.branches.length > 500) throw new Error('Invalid owned restaurant collection')
  const ids = new Set<string>()
  const keys = new Set<string>()
  const branches = payload.branches.map((value): AdminRestaurant => {
    const item = object(value)
    const id = requiredText(item.id)
    const branchSlug = slug(item.slug)
    if (item.source !== 'branch' && item.source !== 'legacy') throw new Error('Invalid owned restaurant source')
    if (ids.has(id) || keys.has(item.source + ':' + branchSlug)) throw new Error('Duplicate owned restaurant')
    ids.add(id); keys.add(item.source + ':' + branchSlug)
    const updatedAt = requiredText(item.updatedAt)
    if (!Number.isFinite(Date.parse(updatedAt))) throw new Error('Invalid owned restaurant timestamp')
    if (!Array.isArray(item.menuFiles) || item.menuFiles.length > 50) throw new Error('Invalid owned PDF collection')
    const project = item.project == null ? undefined : object(item.project)
    if (project && project.projectType !== 'restaurant' && project.projectType !== 'barbershop') throw new Error('Invalid owned project type')
    if (item.source === 'branch' && !project) throw new Error('Missing owned branch project')
    const map = item.map == null ? undefined : object(item.map)
    const number = (value: unknown) => {
      if (value == null) return undefined
      if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error('Invalid owned map number')
      return value
    }
    return {
      id, source: item.source, slug: branchSlug, city: requiredText(item.city), updatedAt,
      name: localized(item.name), branchName: localized(item.branchName), address: localized(item.address),
      phone: text(item.phone), workingHours: localized(item.workingHours), averageCheck: localized(item.averageCheck),
      yearOpened: text(item.yearOpened), description: localized(item.description),
      descriptionExtended: localized(item.descriptionExtended), descriptionAdditional: localized(item.descriptionAdditional),
      hasBanquet: flag(item.hasBanquet), hasPlayground: flag(item.hasPlayground),
      hasVipRoom: flag(item.hasVipRoom), hasKidsHaircut: flag(item.hasKidsHaircut),
      cardImage: media(item.cardImage), logo: media(item.logo), gallery: images(item.gallery), kidsGallery: images(item.kidsGallery),
      kidsMenuUrl: media(item.kidsMenuUrl), menu: media(item.menu),
      menuFiles: item.menuFiles.map(value => {
        const file = object(value), url = media(file.url)
        if (!url) throw new Error('Missing owned PDF URL')
        return { language: text(file.language) ?? null, url }
      }),
      map: map ? { coordinates: text(map.coordinates), latitude: number(map.latitude), longitude: number(map.longitude), zoom: number(map.zoom) } : undefined,
      project: project ? {
        id: requiredText(project.id), projectType: project.projectType as 'restaurant' | 'barbershop',
        name: localized(project.name), logo: media(project.logo), detailPrimaryInfo: localized(project.detailPrimaryInfo),
        description: localized(project.description), descriptionExtended: localized(project.descriptionExtended),
        descriptionAdditional: localized(project.descriptionAdditional), defaultMenu: media(project.defaultMenu), lead: lead(project.lead),
      } : undefined,
      chef: lead(item.chef),
    }
  })
  const settings = object(payload.settings)
  return { branches, settings: { eyebrow: localized(settings.eyebrow), title: localized(settings.title), intro: localized(settings.intro) } }
}

export const getAdminRestaurantsSnapshot = cache(async (): Promise<AdminRestaurantsSnapshot> => {
  const base = new URL(process.env.GOSHT_ADMIN_API_URL?.trim() || 'https://admin.gosht.uz/api')
  if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password || base.search || base.hash) throw new Error('Invalid owned restaurants API URL')
  base.pathname = `${base.pathname.replace(/\/+$/, '')}/`
  const response = await fetch(new URL('public/uz-restaurants', base), {
    headers: { Accept: 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) throw new Error(`Owned restaurants API returned HTTP ${response.status}`)
  if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('Owned restaurants API did not return JSON')
  const maximum = 5 * 1024 * 1024
  if (Number(response.headers.get('content-length')) > maximum) throw new Error('Owned restaurants response is too large')
  const body = await response.text()
  if (Buffer.byteLength(body, 'utf8') > maximum) throw new Error('Owned restaurants response is too large')
  return parseAdminRestaurantsSnapshot(JSON.parse(body))
})

function pageData(item: AdminRestaurant, language: LangCode) {
  return { ...item,
    menuFiles: item.menuFiles.filter(file => file.language == null || file.language === language).map(file => file.url),
    menuLanguages: item.menuFiles.map(file => file.language),
  }
}
export async function getBranchRestaurantBySlug(slug: string, language: LangCode) {
  const item = (await getAdminRestaurantsSnapshot()).branches.find(item => item.source === 'branch' && item.slug === slug.replace(/^\/+|\/+$/g, ''))
  return item ? pageData(item, language) : null
}
export async function getLegacyRestaurantBySlug(slug: string, language: LangCode) {
  const item = (await getAdminRestaurantsSnapshot()).branches.find(item => item.source === 'legacy' && item.slug === slug.replace(/^\/+|\/+$/g, ''))
  return item ? pageData(item, language) : null
}
