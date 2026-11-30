import type { EventItem, LangCode } from '@/lib/eventsData'
import { getEventImage } from '@/lib/eventsData'
import { getAdminRestaurantsSnapshot, type AdminRestaurant } from '@/lib/getAdminRestaurants'
import { pickLocalized } from '@/types/i18n'
import { getEventSchema } from '@/lib/seo/schema'
import { getCanonicalUrl } from '@/lib/seo/site'

type EventVenue = Pick<AdminRestaurant, 'slug' | 'city' | 'address'>

function clock(hour: string, minute: string, meridiem?: string): number | null {
  const h = Number(hour), m = Number(minute)
  if (m > 59 || (meridiem ? h < 1 || h > 12 : h > 23)) return null
  return (meridiem ? h % 12 + (meridiem.toUpperCase() === 'PM' ? 12 : 0) : h) * 60 + m
}

function timeRange(value: string): [number, number] | null {
  const match = /^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?\s*[-–—]\s*(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i.exec(value.trim())
  if (!match || Boolean(match[3]) !== Boolean(match[6])) return null
  const start = clock(match[1], match[2], match[3]), end = clock(match[4], match[5], match[6])
  return start === null || end === null || start === end ? null : [start, end]
}

export function getEventSchedule(event: EventItem) {
  const day = event.eventDate
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !event.branchSlug || event.allBranches) return null
  const date = new Date(`${day}T00:00:00Z`)
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== day) return null
  const labels = [...Object.values(event.date), ...Object.values(event.time)].join(' ')
  if (/кажд|ежеднев|every\s+(?:day|night)|daily|har\s+kuni/i.test(labels)) return null
  const ranges = Object.values(event.time).map(timeRange).filter((range): range is [number, number] => range !== null)
  if (!ranges.length || ranges.some(range => range[0] !== ranges[0][0] || range[1] !== ranges[0][1])) return null
  const [start, end] = ranges[0]
  const endDay = end < start ? new Date(date.getTime() + 86_400_000).toISOString().slice(0, 10) : day
  const localTime = (value: number) => `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}:00+05:00`
  return { startDate: `${day}T${localTime(start)}`, endDate: `${endDay}T${localTime(end)}` }
}

export function buildEventStructuredData(event: EventItem, lang: LangCode, venue?: EventVenue) {
  const schedule = getEventSchedule(event)
  const address = pickLocalized(venue?.address, lang).trim()
  if (!schedule || venue?.city !== 'tashkent' || venue.slug !== event.branchSlug || !address) return null
  const paragraphs = event.description.map(paragraph => pickLocalized(paragraph, lang)).filter(Boolean)
  // Only advertise facts present in this language's visible event description.
  const isAccessibleForFree = paragraphs.some(text => /^(?:Участие\s*:\s*бесплатно|Admission\s*:\s*free|Ishtirok\s*:\s*bepul)[.!]?$/i.test(text.trim()))
  const performerName = paragraphs.some(text => /аниматорами GŌSHT Kids|GŌSHT Kids entertainers|GŌSHT Kids animatorlari/i.test(text)) ? 'GŌSHT Kids' : undefined
  return getEventSchema({
    lang, path: `events/${event.slug}`, name: pickLocalized(event.title, lang),
    description: paragraphs.join(' '), image: getEventImage(event, lang), ...schedule,
    locationName: pickLocalized(event.branch, lang), locationAddress: address,
    locationUrl: getCanonicalUrl(lang, `restaurants/${venue.slug}`), performerName,
    ...(isAccessibleForFree ? { isAccessibleForFree: true } : {}),
  })
}

export async function getEventStructuredData(event: EventItem, lang: LangCode) {
  if (!getEventSchedule(event)) return null
  try {
    const { branches } = await getAdminRestaurantsSnapshot()
    return buildEventStructuredData(event, lang, branches.find(branch => branch.slug === event.branchSlug && branch.city === 'tashkent'))
  } catch (error) {
    console.error('Event structured-data venue is unavailable:', error)
    return null
  }
}
