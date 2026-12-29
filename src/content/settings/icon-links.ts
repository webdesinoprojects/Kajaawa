/**
 * The home page's icon links under the search bar (client request, 29 Dec 2026): the icons to
 * choose from in Admin → Home page, with the names staff see. Safe for the browser.
 */
export const LINK_ICONS = ["destination", "tours", "cabs", "attractions", "experiences", "hotels", "camping", "packages", "airport", "hourly", "calendar", "food", "photos", "star", "guide", "all"] as const;
export type LinkIcon = (typeof LINK_ICONS)[number];

export const LINK_ICON_LABELS: Record<LinkIcon, string> = {
  destination: "Map pin (destinations)",
  tours: "Binoculars (tours)",
  cabs: "Car (cabs)",
  attractions: "Flag (attractions)",
  experiences: "Paddle (experiences)",
  hotels: "Bed (hotels)",
  camping: "Tent (camping)",
  packages: "Steering wheel (taxi packages)",
  airport: "Plane (airport)",
  hourly: "Clock (hourly)",
  calendar: "Calendar",
  food: "Cup (food)",
  photos: "Photo",
  star: "Star",
  guide: "Page (guides)",
  all: "Four squares (all)",
};

/** What the home page shows until someone changes it. */
export const ICON_LINK_DEFAULTS: { icon: LinkIcon; label: string; href: string }[] = [
  { icon: "destination", label: "Destinations", href: "/destinations/" },
  { icon: "tours", label: "Tours", href: "/tours/" },
  { icon: "cabs", label: "Cabs", href: "/cars/" },
];
