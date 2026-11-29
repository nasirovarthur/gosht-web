import type { LangCode } from "@/types/i18n";

// Re-export shared types from types/i18n for backwards compatibility
export type { LangCode, Localized } from "@/types/i18n";

export type EventCategory = "event" | "kids";

export type EventItem = {
  id: string;
  slug: string;
  category: EventCategory;
  title: { uz: string; ru: string; en: string };
  date: { uz: string; ru: string; en: string };
  time: { uz: string; ru: string; en: string };
  branch: { uz: string; ru: string; en: string };
  branchSlug?: string;
  allBranches?: boolean;
  eventDate?: string;
  updatedAt?: string;
  image: string;
  localizedImages?: Partial<Record<LangCode, string>>;
  description: { uz: string; ru: string; en: string }[];
};

export function getEventImage(event: Pick<EventItem, "image" | "localizedImages">, lang: LangCode): string {
  return event.localizedImages?.[lang] || event.image;
}

/**
 * Fallback events data.
 * Returns an empty array. Real data comes from the owned events API.
 */
export const eventsData: EventItem[] = [];

export function getEventBySlug(slug: string): EventItem | undefined {
  return eventsData.find((event) => event.slug === slug);
}
