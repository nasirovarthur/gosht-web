import 'server-only'
import { cache } from 'react'
import type { EventItem, Localized } from '@/lib/eventsData'
import { isAllEventBranches } from '@/lib/eventVenue'

export type AdminEventEntry = EventItem & {
  showOnHome: boolean
  homePriority: number
  sortDate: string
}

export type AdminEventsSnapshot = {
  events: AdminEventEntry[]
  settings: {
    initialVisibleCount: number
    home: {
      heading?: Partial<Localized>
      allEventsLabel?: Partial<Localized>
      featuredEventId?: string
      sideEventFirstId?: string
      sideEventSecondId?: string
    }
  }
}

type RecordValue = Record<string, unknown>
const MAX_BYTES = 5 * 1024 * 1024

function record(value: unknown): RecordValue {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid events API object')
  return value as RecordValue
}

function text(value: unknown, maximum = 10_000): string {
  if (typeof value !== 'string' || !value.trim() || value.length > maximum) throw new Error('Invalid events API text')
  return value
}

function localized(value: unknown): Localized {
  const fields = record(value)
  return { uz: text(fields.uz), ru: text(fields.ru), en: text(fields.en) }
}

function timestamp(value: unknown): string {
  const result = text(value, 64)
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T|$)/.exec(result)
  if (!match || !Number.isFinite(Date.parse(result))) throw new Error('Invalid events API date')
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
  if (date.getUTCFullYear() !== Number(match[1]) || date.getUTCMonth() !== Number(match[2]) - 1 || date.getUTCDate() !== Number(match[3])) throw new Error('Invalid event calendar date')
  return result
}

function image(value: unknown): string {
  const url = new URL(text(value, 4096))
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) throw new Error('Invalid event image URL')
  return url.toString()
}

function slug(value: unknown): string {
  const result = text(value, 160)
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(result)) throw new Error('Invalid event slug')
  return result
}

export function parseAdminEventsSnapshot(value: unknown): AdminEventsSnapshot {
  const payload = record(value)
  if (!Array.isArray(payload.events) || payload.events.length > 500) throw new Error('Invalid events API collection')
  const ids = new Set<string>()
  const slugs = new Set<string>()
  const events = payload.events.map((value): AdminEventEntry => {
    const item = record(value)
    const id = text(item.id, 200)
    const eventSlug = slug(item.slug)
    if (ids.has(id) || slugs.has(eventSlug)) throw new Error('Duplicate event in owned API')
    ids.add(id); slugs.add(eventSlug)
    if (item.category !== 'event' && item.category !== 'kids') throw new Error('Invalid event category')
    if (typeof item.showOnHome !== 'boolean' || !Number.isSafeInteger(item.homePriority) || Number(item.homePriority) < 0 || Number(item.homePriority) > 100_000) throw new Error('Invalid event publication flags')
    if (!Array.isArray(item.description) || item.description.length > 50) throw new Error('Invalid event description')
    const localizedImages = item.localizedImages == null ? {} : record(item.localizedImages)
    const branch = localized(item.branch)
    return {
      id, slug: eventSlug, category: item.category,
      title: localized(item.title), date: localized(item.date), time: localized(item.time), branch,
      image: image(item.image),
      localizedImages: Object.fromEntries(['uz', 'ru', 'en'].flatMap(lang => localizedImages[lang] ? [[lang, image(localizedImages[lang])]] : [])),
      ...(item.branchSlug ? { branchSlug: slug(item.branchSlug) } : {}),
      allBranches: !item.branchReferenceId && isAllEventBranches(branch),
      ...(item.eventDate ? { eventDate: timestamp(item.eventDate) } : {}),
      updatedAt: timestamp(item.updatedAt),
      description: item.description.map(localized),
      showOnHome: item.showOnHome, homePriority: Number(item.homePriority), sortDate: timestamp(item.sortDate),
    }
  })
  const settings = payload.settings == null ? {} : record(payload.settings)
  const home = settings.home == null ? {} : record(settings.home)
  const count = Number(settings.initialVisibleCount)
  const label = (value: unknown) => value == null ? undefined : Object.fromEntries(
    Object.entries(record(value)).filter(([key]) => ['uz', 'ru', 'en'].includes(key))
      .map(([key, value]) => [key, typeof value === 'string' ? value.slice(0, 500) : ''])
  )
  const reference = (value: unknown) => typeof value === 'string' && value.length <= 200 ? value : undefined
  return {
    events,
    settings: {
      initialVisibleCount: Number.isFinite(count) && count > 0 ? Math.min(60, Math.floor(count)) : 12,
      home: {
        heading: label(home.heading), allEventsLabel: label(home.allEventsLabel),
        featuredEventId: reference(home.featuredEventId), sideEventFirstId: reference(home.sideEventFirstId), sideEventSecondId: reference(home.sideEventSecondId),
      },
    },
  }
}

export const getAdminEventsSnapshot = cache(async (): Promise<AdminEventsSnapshot> => {
  const base = new URL(process.env.GOSHT_ADMIN_API_URL?.trim() || 'https://admin.gosht.uz/api')
  if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password || base.search || base.hash) throw new Error('Invalid owned events API URL')
  base.pathname = `${base.pathname.replace(/\/+$/, '')}/`
  const response = await fetch(new URL('public/uz-events', base), {
    headers: { Accept: 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) throw new Error(`Owned events API returned HTTP ${response.status}`)
  if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('Owned events API did not return JSON')
  if (Number(response.headers.get('content-length')) > MAX_BYTES) throw new Error('Owned events response is too large')
  const body = await response.text()
  if (Buffer.byteLength(body, 'utf8') > MAX_BYTES) throw new Error('Owned events response is too large')
  return parseAdminEventsSnapshot(JSON.parse(body))
})
