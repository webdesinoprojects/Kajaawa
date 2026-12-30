"use client";

/** Admin → Site settings (admins only): what shows on every page (decisions 10.37, 10.38, 10.42). */
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { siteSchema, SOCIAL_NETWORKS, type SiteSettings } from "@/content/settings/schema";
import { ContentEditor, EditorSectionCard, type EditorSection } from "@/features/admin-shell/components/content-editor";
import { ImageFields, List, Row, Select, Text, Toggle } from "@/features/admin-shell/components/form-kit";
import { LinkPagesProvider, PageLinkPicker } from "@/features/links/components/page-link-picker";
import type { LinkablePage } from "@/features/links/link-page.types";
import { issueFields } from "@/features/experiences/experiences-admin.schema";
import type { AdminSetting } from "../settings-admin.types";
import { AddedGap, ADDED_NAMES } from "@/features/sections/components/added-sections-editor";
import { LIST_PAGE_SLOTS } from "../list-page-slots";

const SECTIONS: readonly EditorSection[] = [
  { id: "contact", title: "Contact details", roots: ["contact"] },
  { id: "footer", title: "Footer", roots: ["social", "copyright"] },
  { id: "taxi-links", title: "Our Taxi Service", roots: ["taxiLinks", "destinationsTaxiLinks"] },
  { id: "destinations-list", title: "Destinations list", roots: ["listPages.destinations"] },
  { id: "taxi-packages-list", title: "Taxi packages list", roots: ["listPages.taxiPackages"] },
  { id: "share", title: "Share photo", roots: ["shareImage"] },
];

const NAMES: Record<string, string> = {
  ...ADDED_NAMES, listPages: "List pages", destinations: "Destinations list, section", taxiPackages: "Taxi packages list, section",
  contact: "Contact details", street: "Street", city: "City", region: "State", postalCode: "PIN code", country: "Country",
  phone: "Phone", whatsapp: "WhatsApp", email: "Email", social: "Social link", network: "Network", copyright: "Copyright line", shareImage: "Share photo",
  taxiLinks: "Our Taxi Service", links: "Link", label: "Link text", href: "Page", title: "Title",
};

const NETWORK_LABELS: Record<(typeof SOCIAL_NETWORKS)[number], string> = { facebook: "Facebook", twitter: "X (Twitter)", instagram: "Instagram", youtube: "YouTube" };

const check = (data: SiteSettings) => {
  const parsed = siteSchema.safeParse(data);
  return parsed.success ? null : issueFields(parsed.error);
};

export function SiteEditor({ initial, linkPages }: { initial: AdminSetting<SiteSettings>; /** Every page a link can open, picked by search. */ linkPages: LinkablePage[] }) {
  return (
    <LinkPagesProvider pages={linkPages}>
    <ContentEditor<SiteSettings>
      bodyKey="content"
      api={`${ADMIN_API}/settings/site/`}
      adminPath={ADMIN_PATHS.siteSettings}
      publicPath={() => "/contact-us/"}
      single
      initial={{ id: initial.id, slug: "", status: "published", version: initial.version, data: initial.content }}
      blank={() => initial.content}
      check={check}
      canEdit
      sections={SECTIONS}
      names={NAMES}
    >
      {() => (
        <>
          <EditorSectionCard id="contact" title="Contact details" text="Shown on every page, on Contact Us, in the cab booking box and given to Google.">
            <p className="rounded-xl border border-mandarin/40 bg-mandarin/10 px-4 py-3 text-[0.9rem] sm:col-span-2">
              The name, address and phone number must match your Google Business listing exactly. If they differ, Google can rank the business lower in local search.
            </p>
            <Text path={["contact", "name"]} label="Business name" wide />
            <Row>
              <Text path={["contact", "phone"]} label="Phone" hint="With the country code: +91-6033114867." />
              <Text path={["contact", "whatsapp"]} label="WhatsApp number" hint="With the country code. It can differ from the phone." />
            </Row>
            <Text path={["contact", "email"]} label="Email" wide />
            <Text path={["contact", "street"]} label="Street" wide />
            <Row>
              <Text path={["contact", "city"]} label="City" />
              <Text path={["contact", "region"]} label="State" />
            </Row>
            <Row>
              <Text path={["contact", "postalCode"]} label="PIN code" />
              <Text path={["contact", "country"]} label="Country code" hint="Two letters: IN." />
            </Row>
          </EditorSectionCard>

          <EditorSectionCard id="footer" title="Footer" text="The footer's links to your own pages are fixed.">
            <List
              path={["social"]}
              label="Social links"
              make={() => ({ network: "facebook" as const, href: "" })}
              addLabel="Add link"
              title={(s: { network: keyof typeof NETWORK_LABELS; href: string }) => `${NETWORK_LABELS[s.network]}${s.href ? ` · ${s.href}` : ""}`}
            >
              {(p) => (
                <>
                  <Select path={[...p, "network"]} label="Network" options={SOCIAL_NETWORKS.map((value) => ({ value, label: NETWORK_LABELS[value] }))} />
                  <Text path={[...p, "href"]} label="Address" placeholder="https://…" />
                </>
              )}
            </List>
            <Text path={["copyright"]} label="Copyright line" wide />
          </EditorSectionCard>

          <EditorSectionCard
            id="taxi-links"
            title="Our Taxi Service"
            text="The row of links just above the footer. Its title and links are the same everywhere; each page turns the row on or off in its own editor (Settings → Our Taxi Service). Without any link, the row is hidden everywhere."
          >
            <Text path={["taxiLinks", "title"]} label="Title" wide maxLength={80} hint="e.g. “Our Taxi Service”." />
            <List
              path={["taxiLinks", "links"]}
              label="Links"
              make={() => ({ label: "", href: "" })}
              max={20}
              addLabel="Add link"
              title={(l: { label: string; href: string }) => l.label || l.href || "New link"}
            >
              {(p) => (
                <>
                  <Text path={[...p, "label"]} label="Link text" maxLength={80} hint="e.g. “Shillong Airport Taxi”." />
                  <PageLinkPicker path={[...p, "href"]} label="Opens" />
                </>
              )}
            </List>
            <Toggle path={["destinationsTaxiLinks"]} label="Show it on the Destinations list (/destinations/)" hint="That page has no editor of its own, so its switch is here." fallback />
          </EditorSectionCard>

          {/* These two pages have no form of their own (30 Dec 2026). */}
          <EditorSectionCard id="destinations-list" title="Destinations list" text="Your own sections on /destinations/, above and below its cards.">
            <ListPageGaps list="destinations" />
          </EditorSectionCard>
          <EditorSectionCard id="taxi-packages-list" title="Taxi packages list" text="Your own sections on /taxi-packages/, above and below its packages.">
            <ListPageGaps list="taxiPackages" />
          </EditorSectionCard>

          <EditorSectionCard id="share" title="Share photo" text="Shown when a page with no photo of its own is shared (WhatsApp, Facebook…).">
            <ImageFields path={["shareImage"]} label="Share photo" />
          </EditorSectionCard>
        </>
      )}
    </ContentEditor>
    </LinkPagesProvider>
  );
}

/** Both gaps of one list page: above and below its list. */
function ListPageGaps({ list }: { list: keyof SiteSettings["listPages"] }) {
  const path = ["listPages", list];
  return (
    <>
      <AddedGap box path={path} slots={LIST_PAGE_SLOTS} slot="top" note="above the list" />
      <AddedGap box path={path} slots={LIST_PAGE_SLOTS} slot="bottom" note="below the list" />
    </>
  );
}
