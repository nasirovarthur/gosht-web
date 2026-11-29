import HeroSliderClient from "./HeroSliderClient";
import { getHeroSlides } from "@/lib/getHeroSlides";
import { getAdminHomepageBanner } from "@/lib/getAdminHomepageBanner";
import type { LangCode } from "@/types/i18n";

export default async function HeroSlider({ lang }: { lang: LangCode }) {
  const [managedSlides, banner] = await Promise.all([getHeroSlides(), getAdminHomepageBanner(lang)]);
  const slides = [
    ...managedSlides.filter((slide) => slide.showFirst),
    ...(banner ? [banner] : []),
    ...managedSlides.filter((slide) => !slide.showFirst),
  ];
  if (!slides.length) return null;

  return <HeroSliderClient slides={slides} />;
}
