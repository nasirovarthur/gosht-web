import type { EventItem, Localized } from '@/lib/eventsData'
import { getAdminEventsSnapshot, type AdminEventEntry } from '@/lib/getAdminEvents'

type EventEntry = AdminEventEntry

export type EventsHomeLabels = { heading: Localized; allEventsLabel: Localized }
export type EventsListingLabels = { title: Localized; all: Localized; events: Localized; kids: Localized; more: Localized }
export type EventDetailLabels = { related: Localized; back: Localized }
type EventsSettings = {
  home: EventsHomeLabels & { featuredEventId?: string; sideEventFirstId?: string; sideEventSecondId?: string }
  listing: EventsListingLabels & { initialVisibleCount: number }
  detail: EventDetailLabels & { relatedLimit: number }
}

export type HomeEventsSectionData = { featuredEvent: EventItem | null; sideEvents: EventItem[]; labels: EventsHomeLabels }
export type EventsListingPageData = { events: EventItem[]; labels: EventsListingLabels; initialVisibleCount: number }
export type EventDetailPageData = { event: EventItem | null; relatedEvents: EventItem[]; labels: EventDetailLabels }

const defaultSettings: EventsSettings = {
  home: {
    heading: { uz: 'Voqealar', ru: 'События', en: 'Events' },
    allEventsLabel: { uz: 'Barcha voqealar', ru: 'Все события', en: 'All events' },
    featuredEventId: undefined, sideEventFirstId: undefined, sideEventSecondId: undefined,
  },
  listing: {
    title: { uz: 'VOQEALAR', ru: 'СОБЫТИЯ', en: 'EVENTS' },
    all: { uz: 'BARCHASI', ru: 'ВСЕ', en: 'ALL' },
    events: { uz: 'VOQEALAR', ru: 'СОБЫТИЯ', en: 'EVENTS' },
    kids: { uz: 'BOLALAR TADBIRLARI', ru: 'ДЕТСКИЕ МЕРОПРИЯТИЯ', en: 'KIDS ACTIVITIES' },
    more: { uz: "YANA KO'RISH", ru: 'СМОТРЕТЬ ЕЩЕ', en: 'LOAD MORE' },
    initialVisibleCount: 12,
  },
  detail: {
    related: { uz: 'Boshqa voqealar', ru: 'Другие события', en: 'Other events' },
    back: { uz: 'Orqaga', ru: 'Назад', en: 'Back' },
    relatedLimit: 8,
  },
}

function normalizeLocalized(value: Partial<Localized> | undefined, fallback: Localized): Localized {
  return { uz: value?.uz || fallback.uz, ru: value?.ru || value?.uz || fallback.ru, en: value?.en || value?.uz || fallback.en }
}

function toPublicEvent(event: EventEntry): EventItem {
  const { showOnHome, homePriority, sortDate, ...publicEvent } = event
  void showOnHome; void homePriority; void sortDate
  return publicEvent
}

function getTimestamp(value: string): number {
  const timestamp = new Date(value).getTime()
  return Number.isNaN(timestamp) ? 0 : timestamp
}

function sortByDateDesc(a: EventEntry, b: EventEntry): number { return getTimestamp(b.sortDate) - getTimestamp(a.sortDate) }
function sortByHomeOrder(a: EventEntry, b: EventEntry): number { return a.homePriority - b.homePriority || sortByDateDesc(a, b) }

async function fetchEventEntries(): Promise<EventEntry[]> { return (await getAdminEventsSnapshot()).events }

async function fetchEventsSettings(): Promise<EventsSettings> {
  const { settings } = await getAdminEventsSnapshot()
  return { ...defaultSettings, listing: { ...defaultSettings.listing, initialVisibleCount: settings.initialVisibleCount } }
}

async function fetchHomeEventsBlockSettings(): Promise<EventsSettings['home']> {
  const { settings } = await getAdminEventsSnapshot()
  return {
    heading: normalizeLocalized(settings.home.heading, defaultSettings.home.heading),
    allEventsLabel: normalizeLocalized(settings.home.allEventsLabel, defaultSettings.home.allEventsLabel),
    featuredEventId: settings.home.featuredEventId,
    sideEventFirstId: settings.home.sideEventFirstId,
    sideEventSecondId: settings.home.sideEventSecondId,
  }
}

export async function getAllEvents(): Promise<EventItem[]> {
  return [...await fetchEventEntries()].sort(sortByDateDesc).map(toPublicEvent)
}

export async function getHomeEventsSectionData(): Promise<HomeEventsSectionData> {
  const [events, homeSettings] = await Promise.all([fetchEventEntries(), fetchHomeEventsBlockSettings()])
  const homeCandidates = events.filter(event => event.showOnHome)
  const pool = (homeCandidates.length > 0 ? homeCandidates : events).sort(sortByHomeOrder)
  const mapById = new Map(events.map(event => [event.id, event]))
  const featuredEvent = (homeSettings.featuredEventId ? mapById.get(homeSettings.featuredEventId) : null) || pool[0] || null
  const selectedIds = new Set<string>()
  if (featuredEvent) selectedIds.add(featuredEvent.id)
  const sideEvents: EventEntry[] = []
  for (const id of [homeSettings.sideEventFirstId, homeSettings.sideEventSecondId]) {
    const event = id ? mapById.get(id) : undefined
    if (!event || selectedIds.has(event.id) || sideEvents.length >= 2) continue
    selectedIds.add(event.id); sideEvents.push(event)
  }
  for (const event of pool) {
    if (sideEvents.length >= 2) break
    if (selectedIds.has(event.id)) continue
    selectedIds.add(event.id); sideEvents.push(event)
  }
  return { featuredEvent: featuredEvent ? toPublicEvent(featuredEvent) : null, sideEvents: sideEvents.map(toPublicEvent), labels: homeSettings }
}

export async function getEventsListingPageData(): Promise<EventsListingPageData> {
  const [events, settings] = await Promise.all([getAllEvents(), fetchEventsSettings()])
  return { events, labels: settings.listing, initialVisibleCount: settings.listing.initialVisibleCount }
}

export async function getEventDetailPageData(slug: string): Promise<EventDetailPageData> {
  const [events, settings] = await Promise.all([fetchEventEntries(), fetchEventsSettings()])
  const sorted = [...events].sort(sortByDateDesc)
  const event = sorted.find(event => event.slug === slug)
  return { event: event ? toPublicEvent(event) : null,
    relatedEvents: sorted.filter(event => event.slug !== slug).slice(0, settings.detail.relatedLimit).map(toPublicEvent), labels: settings.detail }
}
