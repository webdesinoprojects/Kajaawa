"use client";

/**
 * Admin → Blog categories: the list of blog categories ("Travel Guides", "Travel
 * Itineraries"…). Renaming one changes it everywhere; its address stays the same.
 */
import { ADMIN_API, ADMIN_PATHS } from "@/config/admin";
import { blogCategoriesSchema, blogCategoryPath, type BlogCategoriesSettings, type BlogCategory } from "@/content/blog/categories";
import { ContentEditor, EditorSectionCard, type EditorSection } from "@/features/admin-shell/components/content-editor";
import { List, Text } from "@/features/admin-shell/components/form-kit";
import { issueFields } from "@/features/experiences/experiences-admin.schema";
import type { AdminSetting } from "@/features/settings/settings-admin.types";

const SECTIONS: readonly EditorSection[] = [{ id: "categories", title: "Categories", roots: ["categories"] }];
const NAMES: Record<string, string> = { categories: "Category", name: "Name", id: "Address" };

const check = (data: BlogCategoriesSettings) => {
  const parsed = blogCategoriesSchema.safeParse(data);
  return parsed.success ? null : issueFields(parsed.error);
};

export function BlogCategoriesEditor({ initial, canEdit }: { initial: AdminSetting<BlogCategoriesSettings>; canEdit: boolean }) {
  return (
    <ContentEditor<BlogCategoriesSettings>
      bodyKey="content"
      api={`${ADMIN_API}/settings/blog-categories/`}
      adminPath={ADMIN_PATHS.blogCategories}
      publicPath={() => "/blog/"}
      single
      initial={{ id: initial.id, slug: "", status: "published", version: initial.version, data: initial.content }}
      blank={() => initial.content}
      check={check}
      canEdit={canEdit}
      sections={SECTIONS}
      names={NAMES}
    >
      {() => (
        <EditorSectionCard
          id="categories"
          title="Categories"
          text={
            <p>
              What blog posts are about: Travel Guides, Travel Itineraries… They show in the blog&apos;s breadcrumbs (Home › Blog › Categories › Travel Guides), and each will
              get its own list page. Renaming a category changes it everywhere; its address stays the same, so links keep working. Travel Guides and Travel Itineraries
              fill the travel guides and itineraries rows on the destination pages, so they can be renamed but not removed.
            </p>
          }
        >
          <List
            path={["categories"]}
            label="Categories"
            make={() => ({ name: "" }) as unknown as BlogCategory}
            addLabel="Add category"
            title={(c: BlogCategory) => c.name || "New category"}
          >
            {(p, c: BlogCategory) => (
              <>
                <Text path={[...p, "name"]} label="Name" wide maxLength={60} hint="e.g. “Travel Guides”. Shown in breadcrumbs and on the category's page." />
                <p className="text-[0.85rem] text-moss sm:col-span-2">
                  {c.id ? (
                    <>
                      Address: <span className="font-mono text-ink">{blogCategoryPath(c.id)}</span> (fixed)
                    </>
                  ) : (
                    "The address is made from the name when you save, and can't be changed after."
                  )}
                </p>
              </>
            )}
          </List>
        </EditorSectionCard>
      )}
    </ContentEditor>
  );
}
