import { getAdminRestaurantsSnapshot } from "@/lib/getAdminRestaurants";
import type { LocalizedOptional } from "@/types/i18n";


type RestaurantBranchRaw = {
  _id: string;
  slug?: string;
  projectType?: "restaurant" | "barbershop";
  city?: string;
  branchName?: LocalizedOptional;
  projectId?: string;
  projectName?: LocalizedOptional;
  projectLogo?: string;
  projectDescription?: LocalizedOptional;
  projectPrimaryInfo?: LocalizedOptional;
  cardImage?: string;
  gallery?: string[];
  address?: LocalizedOptional;
  phone?: string;
  workingHours?: LocalizedOptional;
  averageCheck?: LocalizedOptional;
  hasBanquet?: boolean;
  hasPlayground?: boolean;
  hasVipRoom?: boolean;
  hasKidsHaircut?: boolean;
  defaultMenuFile?: string;
  menuFiles?: string[];
  menuFile?: string;
  mapCoordinates?: string;
  mapZoom?: number;
};

export type RestaurantBranchItem = {
  id: string;
  slug?: string;
  projectType: "restaurant" | "barbershop";
  city: string;
  branchName: LocalizedOptional;
  projectId: string;
  projectName: LocalizedOptional;
  projectLogo?: string;
  projectDescription?: LocalizedOptional;
  projectPrimaryInfo?: LocalizedOptional;
  cardImage?: string;
  gallery: string[];
  address?: LocalizedOptional;
  phone?: string;
  workingHours?: LocalizedOptional;
  averageCheck?: LocalizedOptional;
  hasBanquet: boolean;
  hasPlayground: boolean;
  hasVipRoom: boolean;
  hasKidsHaircut: boolean;
  menuUrls: string[];
  menuUrl?: string;
  mapCoordinates?: [number, number];
  mapZoom?: number;
  mapLink?: string;
};

export type RestaurantProjectItem = {
  id: string;
  name: LocalizedOptional;
  logo?: string;
  description?: LocalizedOptional;
  branches: RestaurantBranchItem[];
};

export type RestaurantsDirectoryData = {
  projects: RestaurantProjectItem[];
  branches: RestaurantBranchItem[];
  availableCities: string[];
};


function normalizeSlug(slug?: string): string | undefined {
  if (!slug) return undefined;
  const cleaned = slug.replace(/^\/+|\/+$/g, "");
  return cleaned || undefined;
}

function parseCoordinates(rawValue?: string): [number, number] | undefined {
  if (!rawValue) return undefined;

  const [lonRaw, latRaw] = rawValue.split(",").map((item) => item.trim());
  if (!lonRaw || !latRaw) return undefined;

  const lon = Number(lonRaw);
  const lat = Number(latRaw);
  if (Number.isNaN(lat) || Number.isNaN(lon)) return undefined;

  return [lat, lon];
}

function buildMapLink(coordinates?: [number, number], zoom = 15): string | undefined {
  if (!coordinates) return undefined;
  const [lat, lon] = coordinates;
  return `https://yandex.uz/maps/?ll=${lon}%2C${lat}&z=${zoom}`;
}

function buildMenuUrls(item: Pick<RestaurantBranchRaw, "menuFiles" | "menuFile" | "defaultMenuFile">): string[] {
  const urls = [
    ...(Array.isArray(item.menuFiles) ? item.menuFiles : []),
    ...(item.menuFile ? [item.menuFile] : []),
  ];

  if (urls.length === 0 && item.defaultMenuFile) {
    urls.push(item.defaultMenuFile);
  }

  return Array.from(new Set(urls.filter(Boolean)));
}

export async function getRestaurantBranchesData({
  cities = ["tashkent"],
}: {
  cities?: readonly ("tashkent" | "new_york")[];
} = {}): Promise<RestaurantsDirectoryData> {
  const rawData: RestaurantBranchRaw[] = (await getAdminRestaurantsSnapshot()).branches
    .filter(item => item.source === "branch" && cities.some(city => city === item.city))
    .map(item => ({
      _id: item.id, slug: item.slug, city: item.city, projectType: item.project?.projectType,
      branchName: item.branchName, projectId: item.project?.id, projectName: item.project?.name,
      projectLogo: item.project?.logo, projectDescription: item.project?.description,
      projectPrimaryInfo: item.project?.detailPrimaryInfo, cardImage: item.cardImage, gallery: item.gallery,
      address: item.address, phone: item.phone, workingHours: item.workingHours, averageCheck: item.averageCheck,
      hasBanquet: item.hasBanquet, hasPlayground: item.hasPlayground, hasVipRoom: item.hasVipRoom, hasKidsHaircut: item.hasKidsHaircut,
      defaultMenuFile: item.project?.defaultMenu, menuFiles: item.menuFiles.map(file => file.url), menuFile: item.menu,
      mapCoordinates: item.map?.coordinates, mapZoom: item.map?.zoom,
    }));

  const branches = rawData
    .map<RestaurantBranchItem | null>((item) => {
      if (!item.projectId || !item.projectName) {
        return null;
      }

      const mapCoordinates = parseCoordinates(item.mapCoordinates);
      const mapZoom = typeof item.mapZoom === "number" ? item.mapZoom : 15;
      const menuUrls = buildMenuUrls(item);

      return {
        id: item._id,
        slug: normalizeSlug(item.slug),
        projectType: item.projectType === "barbershop" ? "barbershop" : "restaurant",
        city: item.city || "tashkent",
        branchName: item.branchName || item.projectName,
        projectId: item.projectId,
        projectName: item.projectName,
        projectLogo: item.projectLogo,
        projectDescription: item.projectDescription,
        projectPrimaryInfo: item.projectPrimaryInfo,
        cardImage: item.cardImage,
        gallery: item.gallery || [],
        address: item.address,
        phone: item.phone,
        workingHours: item.workingHours,
        averageCheck: item.averageCheck,
        hasBanquet: item.hasBanquet === true,
        hasPlayground: item.hasPlayground === true,
        hasVipRoom: item.hasVipRoom === true,
        hasKidsHaircut: item.hasKidsHaircut === true,
        menuUrls,
        menuUrl: menuUrls[0],
        mapCoordinates,
        mapZoom,
        mapLink: buildMapLink(mapCoordinates, mapZoom),
      };
    })
    .filter((item): item is RestaurantBranchItem => Boolean(item));

  const projectsMap = new Map<string, RestaurantProjectItem>();

  for (const branch of branches) {
    if (!projectsMap.has(branch.projectId)) {
      projectsMap.set(branch.projectId, {
        id: branch.projectId,
        name: branch.projectName,
        logo: branch.projectLogo,
        description: branch.projectDescription,
        branches: [],
      });
    }

    projectsMap.get(branch.projectId)?.branches.push(branch);
  }

  return {
    projects: Array.from(projectsMap.values()),
    branches,
    availableCities: Array.from(new Set(branches.map((branch) => branch.city))).filter(Boolean),
  };
}
