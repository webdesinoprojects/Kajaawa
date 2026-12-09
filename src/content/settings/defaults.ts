/**
 * The home page, /tours/ and site settings as the old site had them: what the import
 * script puts in the database, and what the website shows if a setting is missing or
 * the database can't be read. Taken from the snapshot files and from what was typed into
 * the page components. No server-only imports: the import script uses it.
 */
import snapshot from "../home.snapshot.json";
import tourArchive from "../tour-archive.json";
import type { HomeSettings, SiteSettings, ToursIndexSettings } from "./schema";

const PLACEHOLDER_IMAGE = "/media/home/placeholder-image.png";
const DAY_TOURS_TITLE = "Adventure Day Tours";

type Card = { title: string; href: string; image: string | null };
type Section = { kind: string; title: string; items: (Card & { label?: string })[] };

const sections = snapshot.sections as unknown as Section[];
const tourSlugs = (s: Section) => s.items.flatMap((i) => /^\/tours\/([a-z0-9-]+)\/$/.exec(i.href)?.[1] ?? []);
const rowsOf = (kind: string) => sections.filter((s) => s.kind === kind);

/** The live site's fixed guide lists, replaced by the three automatic sections. */
const REPLACED_ROWS = new Set(["Suggested Tourism", "Suggested Things to do in Meghalaya"]);

export const defaultHome: HomeSettings = {
  seo: snapshot.seo,
  headline: ["Local Cabs", "and Hotel", "Service Provider", "in Meghalaya"],
  intro: snapshot.intro,
  heroPhotos: [
    { src: "/media/home/Laitlum-Canyons-1-kaga.jpeg", alt: "Clouds over the hills at Laitlum Canyons" },
    { src: "/media/home/Dawki-River-5.jpg", alt: "A boat on the emerald water of the Dawki river" },
    { src: "/media/home/wei-sawdong-falls-2-kaga.jpg", alt: "Wei Sawdong Falls, Cherrapunji" },
  ],
  introPhotos: [
    { src: "/media/home/Umiam-Lake-7-kaga.jpg", alt: "" },
    { src: "/media/home/Laitlum-Canyons-1-kaga.jpeg", alt: "" },
  ],
  tourRows: rowsOf("cards")
    .filter((s) => s.title !== DAY_TOURS_TITLE)
    .map((s) => ({ title: s.title, tours: tourSlugs(s) })),
  dayTours: { title: DAY_TOURS_TITLE, tours: rowsOf("cards").filter((s) => s.title === DAY_TOURS_TITLE).flatMap(tourSlugs) },
  pageRows: rowsOf("destinations")
    .filter((s) => !REPLACED_ROWS.has(s.title))
    .map((s) => ({ title: s.title, cards: s.items.map((c) => ({ title: c.title, href: c.href, image: c.image && c.image !== PLACEHOLDER_IMAGE ? c.image : null })) })),
  guideTitles: { tourism: "Suggested Tourism", placesToVisit: "Places to Visit", thingsToDo: "Things to Do" },
  cabServices: rowsOf("links").map((s) => ({ title: s.title, links: s.items.map((l) => ({ label: l.label!, href: l.href })) }))[0]!,
};

export const defaultToursIndex: ToursIndexSettings = {
  seo: { title: tourArchive.seo.title, description: tourArchive.seo.description },
  heading: tourArchive.heading,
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
};
