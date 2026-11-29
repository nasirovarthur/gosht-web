import type { MetadataRoute } from 'next'
import { getAdminRestaurantsSnapshot } from '@/lib/getAdminRestaurants'
import { SUPPORTED_LANGS, getCanonicalUrl, getLanguageAlternates } from '@/lib/seo/site'
import { pickLocalized } from '@/types/i18n'
import type { LangCode, LocalizedOptional } from '@/types/i18n'
import { hasGoshtSharedMenu } from '@/lib/restaurantMenu'
import { getAllEvents } from '@/lib/getEvents'

type SlugRecord = {
  slug?: string
  updatedAt?: string
}

type RestaurantRecord = SlugRecord & {
  _type: 'restaurantBranch' | 'restaurants'
  name?: LocalizedOptional
  branchName?: LocalizedOptional
  city?: string
  projectType?: string
  menuFiles?: { language?: string; url?: string }[]
  menu?: string
  defaultMenu?: string
}

const STATIC_PATHS = ['', 'about', 'projects', 'restaurants', 'events', 'partners', 'jobs']

async function getRestaurantRecords(): Promise<RestaurantRecord[]> {
  return (await getAdminRestaurantsSnapshot()).branches.map(item => ({
    _type: item.source === 'branch' ? 'restaurantBranch' : 'restaurants',
    slug: item.slug, updatedAt: item.updatedAt, name: item.project?.name || item.name,
    branchName: item.branchName, city: item.city, projectType: item.project?.projectType,
    menuFiles: item.menuFiles.map(file => ({ ...file, language: file.language ?? undefined })),
    menu: item.menu, defaultMenu: item.project?.defaultMenu,
  }))
}

async function getEventRecords(): Promise<SlugRecord[]> {
  return (await getAllEvents()).map(event => ({ slug: event.slug, updatedAt: event.updatedAt }))
}

function getMenuLanguages(record: RestaurantRecord, slug: string): LangCode[] {
  return SUPPORTED_LANGS.filter(lang =>
    hasGoshtSharedMenu({
      slug,
      source: record._type === 'restaurantBranch' ? 'branch' : 'legacy',
      city: record.city,
      projectType: record.projectType,
      names: [pickLocalized(record.name, lang), pickLocalized(record.branchName, lang)],
    }) ||
    Boolean(record.menu || record.defaultMenu) ||
    record.menuFiles?.some(file => file.url && (file.language == null || file.language === lang))
  )
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [restaurantRecords, eventRecords] = await Promise.all([
    getRestaurantRecords(),
    getEventRecords(),
  ])

  const entries: MetadataRoute.Sitemap = []

  for (const lang of SUPPORTED_LANGS) {
    for (const path of STATIC_PATHS) {
      entries.push({
        url: getCanonicalUrl(lang, path),
        alternates: { languages: getLanguageAlternates(path) },
      })
    }
  }

  const restaurantSlugs = new Set<string>()
  for (const record of restaurantRecords) {
    const slug = record.slug?.replace(/^\/+|\/+$/g, '')
    if (!slug || restaurantSlugs.has(slug)) continue
    restaurantSlugs.add(slug)
    const path = `restaurants/${slug}`
    const lastModified = record.updatedAt ? new Date(record.updatedAt) : undefined
    const menuLanguages = getMenuLanguages(record, slug)
    const menuAlternates = Object.fromEntries(menuLanguages.map(lang => [lang, getCanonicalUrl(lang, `${path}/menu`)]))

    for (const lang of SUPPORTED_LANGS) {
      entries.push({
        url: getCanonicalUrl(lang, path),
        lastModified,
        alternates: { languages: getLanguageAlternates(path) },
      })

      if (menuLanguages.includes(lang)) {
        entries.push({
          url: getCanonicalUrl(lang, `${path}/menu`),
          lastModified,
          alternates: { languages: menuAlternates },
        })
      }
    }
  }

  const eventSlugs = new Set<string>()
  for (const record of eventRecords) {
    const slug = record.slug?.replace(/^\/+|\/+$/g, '')
    if (!slug || eventSlugs.has(slug)) continue
    eventSlugs.add(slug)
    const path = `events/${slug}`
    for (const lang of SUPPORTED_LANGS) {
      entries.push({
        url: getCanonicalUrl(lang, path),
        lastModified: record.updatedAt ? new Date(record.updatedAt) : undefined,
        alternates: { languages: getLanguageAlternates(path) },
      })
    }
  }

  return entries
}
