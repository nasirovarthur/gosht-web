import { getAdminSitePart } from '@/lib/getAdminSiteContent'
import type { Localized, LocalizedOptional, NavItem } from '@/types/i18n'

type NavigationItemRaw = {
  _key?: string
  label?: LocalizedOptional
  linkType?: 'internal' | 'external' | 'anchor' | 'none'
  internalPath?: string
  externalUrl?: string
  anchorId?: string
  openInNewTab?: boolean
  showInHeader?: boolean
  showInFooter?: boolean
  link?: string
}

function normalizeLocalized(value?: LocalizedOptional | null): Localized {
  return {
    uz: value?.uz || '',
    ru: value?.ru || value?.uz || '',
    en: value?.en || value?.uz || '',
  }
}

function normalizeNavigationHref(item: NavigationItemRaw): string | null {
  if (item.linkType === 'external') {
    return item.externalUrl || null
  }

  if (item.linkType === 'internal') {
    return item.internalPath || null
  }

  if (item.linkType === 'anchor') {
    return item.anchorId ? `#${item.anchorId.replace(/^#/, '')}` : null
  }

  if (item.linkType === 'none') {
    return null
  }

  const legacyLink = item.link?.trim()

  if (!legacyLink || legacyLink === '/deflink') {
    return null
  }

  if (legacyLink.startsWith('#')) {
    return legacyLink
  }

  return legacyLink
}

function normalizeNavItem(item: NavigationItemRaw, index: number): NavItem {
  return {
    _key: item._key || `nav-item-${index}`,
    label: normalizeLocalized(item.label),
    href: normalizeNavigationHref(item),
    openInNewTab: item.openInNewTab,
    showInHeader: item.showInHeader !== false,
    showInFooter: item.showInFooter !== false,
  }
}

/**
 * Fetches navigation menu items from Gosht Admin
 */
export async function getNavigation(): Promise<NavItem[]> {
  try {

    const data = await getAdminSitePart<{ items?: NavigationItemRaw[] }>('navigation')

    return (data?.items || []).map(normalizeNavItem)
  } catch (error) {
    console.error('Error fetching navigation:', error)
    return []
  }
}
