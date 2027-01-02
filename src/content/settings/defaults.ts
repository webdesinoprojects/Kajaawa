/**
 * The home page, /tours/ and site settings as the old site had them: what the import
 * script puts in the database, and what the website shows if a setting is missing or
 * the database can't be read. Taken from the snapshot files and from what was typed into
 * the page components. No server-only imports: the import script uses it.
 */
import snapshot from "../home.snapshot.json";
import tourArchive from "../tour-archive.json";
import { labelIdFrom } from "../labels/schema";
import { legacyPagesInOrder } from "../pages/categories";
import { GUIDE_ROWS, type TypedCardRow } from "./home-rows";
import { ICON_LINK_DEFAULTS } from "./icon-links";
import { HOME_FILM_DEFAULTS, HOME_TEXT_DEFAULTS, TOP_DESTINATIONS_TITLE, TOURS_DESTINATIONS_DEFAULTS, type DestinationIndexSettings, type HomeSettings, type SiteSettings, type ToursIndexSettings } from "./schema";

const PLACEHOLDER_IMAGE = "/wp-content/uploads/2022/04/placeholder-image.png";
const DAY_TOURS_TITLE = "Adventure Day Tours";

type Card = { title: string; href: string; image: string | null };
type Section = { kind: string; title: string; items: (Card & { label?: string })[] };

const sections = snapshot.sections as unknown as Section[];
const tourSlugs = (s: Section) => s.items.flatMap((i) => /^\/tours\/([a-z0-9-]+)\/$/.exec(i.href)?.[1] ?? []);
const rowsOf = (kind: string) => sections.filter((s) => s.kind === kind);

/** The live site's fixed guide lists, replaced by the three guide rows. */
const REPLACED_ROWS = new Set(["Suggested Tourism", "Suggested Things to do in Meghalaya"]);

const GUIDE_TITLES: Record<string, string> = { tourism: "Suggested Tourism", "places-to-visit": "Places to Visit", "things-to-do": "Things to Do" };

/**
 * The live site's typed page-card rows ("Our Camping Tours"…). The import script ticks each
 * card's page into its row and keeps the card's own title and photo where they differ
 * (src/content/settings/home-rows.ts, decided 15 Dec 2026).
 */
export const defaultHomeCardRows: TypedCardRow[] = rowsOf("destinations")
  .filter((s) => !REPLACED_ROWS.has(s.title))
  .map((s) => ({
    id: labelIdFrom(s.title),
    cards: s.items.map((c) => ({ title: c.title, href: c.href, image: c.image && c.image !== PLACEHOLDER_IMAGE ? c.image : null })),
  }));
const cardRowTitles = new Map(rowsOf("destinations").map((s) => [labelIdFrom(s.title), s.title]));

export const defaultHome: HomeSettings = {
  seo: snapshot.seo,
  headline: ["Local Cabs", "and Hotel", "Service Provider", "in Meghalaya"],
  intro: snapshot.intro,
  heroPhotos: [
    { src: "/wp-content/uploads/2026/02/Laitlum-Canyons-1-kaga.jpeg", alt: "Clouds over the hills at Laitlum Canyons" },
    { src: "/wp-content/uploads/2022/01/Dawki-River-5.jpg", alt: "A boat on the emerald water of the Dawki river" },
    { src: "/wp-content/uploads/2022/06/wei-sawdong-falls-2-kaga.jpg", alt: "Wei Sawdong Falls, Cherrapunji" },
  ],
  introPhotos: [
    { src: "/wp-content/uploads/2022/05/Umiam-Lake-7-kaga.jpg", alt: "" },
    { src: "/wp-content/uploads/2026/02/Laitlum-Canyons-1-kaga.jpeg", alt: "" },
  ],
  tourRows: rowsOf("cards")
    .filter((s) => s.title !== DAY_TOURS_TITLE)
    .map((s) => ({ title: s.title, tours: tourSlugs(s) })),
  dayTours: { title: DAY_TOURS_TITLE, tours: rowsOf("cards").filter((s) => s.title === DAY_TOURS_TITLE).flatMap(tourSlugs) },
  // The guide rows first (in the pages' own order), then the typed rows in their card order.
  pageRows: [
    ...GUIDE_ROWS.map((g) => ({ id: g.id, title: GUIDE_TITLES[g.id]!, order: legacyPagesInOrder(g.category) })),
    ...defaultHomeCardRows.map((r) => ({ id: r.id, title: cardRowTitles.get(r.id)!, order: r.cards.map((c) => c.href) })),
  ],
  cabServices: rowsOf("links").map((s) => ({ title: s.title, links: s.items.map((l) => ({ label: l.label!, href: l.href })) }))[0]!,
  heroTexts: HOME_TEXT_DEFAULTS.hero,
  readMore: HOME_TEXT_DEFAULTS.readMore,
  findBanner: HOME_TEXT_DEFAULTS.findBanner,
  why: HOME_TEXT_DEFAULTS.why,
  showHeroFilm: true,
  heroMedia: { kind: "film", film: HOME_FILM_DEFAULTS.film, poster: HOME_FILM_DEFAULTS.poster },
  iconLinks: ICON_LINK_DEFAULTS,
  topDestinations: { title: TOP_DESTINATIONS_TITLE, picks: [] },
  notices: { show: false, colour: "dark", items: [] },
  added: [],
  reviews: HOME_TEXT_DEFAULTS.reviews,
};

export const defaultToursIndex: ToursIndexSettings = {
  seo: { title: tourArchive.seo.title, description: tourArchive.seo.description },
  heading: tourArchive.heading,
  destinations: { ...TOURS_DESTINATIONS_DEFAULTS, text: "", order: [] },
  added: [],
};

/** /attractions/ until someone edits it (1 Jan 2027). */
export const defaultAttractionsIndex: DestinationIndexSettings = {
  seo: {
    title: "Tourist Attractions & Places to Visit | Kajaawa",
    description: "Waterfalls, lakes, viewpoints and more: choose a destination to see its places to visit, or browse every attraction with photos, timings and tips.",
  },
  destinations: { title: "Explore attractions by destination", text: "", order: [], allTitle: "All attractions" },
  added: [],
};

/** /things-to-do/ until someone edits it (1 Jan 2027). */
export const defaultThingsIndex: DestinationIndexSettings = {
  seo: {
    title: "Things to Do, Activities & Experiences | Kajaawa",
    description: "Camping, water sports, treks, sightseeing and more: choose a destination to see its things to do, or browse every experience with photos and prices.",
  },
  destinations: { title: "Explore things to do by destination", text: "", order: [], allTitle: "All things to do" },
  added: [],
};

const [call, whatsapp, email] = snapshot.topbar;

export const defaultSite: SiteSettings = {
  contact: {
    name: "Kajaawa Tours and Cabs",
    street: "Lumdiengjri Road, Garikhana",
    city: "Shillong",
    region: "Meghalaya",
    postalCode: "793002",
    country: "IN",
    phone: call!.value,
    whatsapp: whatsapp!.value,
    email: email!.value,
  },
  social: snapshot.footer.followUs.links as SiteSettings["social"],
  copyright: snapshot.footer.copyright,
  shareImage: { src: snapshot.hero.src, alt: snapshot.hero.alt },
  listPages: { destinations: [], taxiPackages: [] },
};
