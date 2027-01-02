import { existingDestinations } from "@/features/destinations/server/where-it-shows";
import { codedAddress } from "@/server/content/address-code";
import "server-only";
import { taxiPackageContentSchema } from "@/content/cab-booking/schema";
import { recordAudit } from "@/features/audit/server/audit.service";
import type { SessionUser } from "@/features/auth/server/auth.service";
import type { Prisma, TaxiPackage, TaxiPackagePrice } from "@/generated/prisma/client";
import { contentChanges } from "@/server/content/content-changes";
import { ifUnchanged } from "@/server/content/if-unchanged";
import { getDb } from "@/server/db/prisma";
import { isPrismaError, PRISMA_ERRORS } from "@/server/db/prisma-errors";
import { ApiError } from "@/server/utils/api-error";
import { checkDraft } from "@/features/admin-shell/draft-check";
import {
  checkTaxiPackage,
  checkTaxiPackageDraft,
  createPackageSchema,
  issueFields,
  packageSlugSchema,
  packageStatusSchema,
  savePackageSchema,
  type TaxiPackageInput,
} from "../cab-fares-admin.schema";
import type { AdminTaxiPackage } from "../cab-fares-admin.types";
import { packagePath } from "../search";
import { allow, allowChange, cabIds, checkCabs, checkPlaces, itemChanges, parseVersion, refreshFares, requireId, savedByOthers } from "./cab-fares-admin.shared";

/**
 * Admin changes to the sightseeing taxi packages. Needs cab_fares:view to read,
 * cab_fares:edit to change. New packages start as drafts; only drafts can be deleted.
 */

type Row = TaxiPackage & { prices: TaxiPackagePrice[] };
const withPrices = { prices: { orderBy: { vehicle: { sortOrder: "asc" } } } } as const;

async function find(id: string): Promise<Row> {
  const row = await getDb().taxiPackage.findUnique({ where: { id: requireId(id, "taxi package") }, include: withPrices });
  if (!row) throw ApiError.notFound("No taxi package with this id.");
  return row;
}

const pricesOf = (row: Row, keyOf: Map<string, string>) => row.prices.map((p) => ({ vehicle: keyOf.get(p.vehicleId)!, price: p.price }));

function toAdmin(row: Row, keyOf: Map<string, string>): AdminTaxiPackage {
  return {
    id: row.id,
    slug: row.slug,
    status: row.status,
    package: { onlineBooking: true, notes: [] as TaxiPackageInput["notes"], seo: {}, ...(row.content as object), prices: pricesOf(row, keyOf), sortOrder: row.sortOrder } as TaxiPackageInput,
    version: row.updatedAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    updatedBy: row.updatedByName,
    createdById: row.createdById,
  };
}

const adminView = async (row: Row) => toAdmin(row, (await cabIds()).keyOf);

export async function listTaxiPackages(user: SessionUser): Promise<AdminTaxiPackage[]> {
  allow(user, "view");
  const [rows, { keyOf }] = await Promise.all([getDb().taxiPackage.findMany({ include: withPrices, orderBy: [{ sortOrder: "asc" }, { slug: "asc" }] }), cabIds()]);
  return rows.map((r) => toAdmin(r, keyOf));
}

export async function getTaxiPackage(user: SessionUser, id: string): Promise<AdminTaxiPackage> {
  allow(user, "view");
  return adminView(await find(id));
}

/** The package's own data (`draft`: it may have empty boxes) and everything that needs the database. Throws 422. */
async function check(raw: unknown, { message, draft = false }: { message?: string; draft?: boolean } = {}): Promise<TaxiPackageInput> {
  const checked = draft ? checkTaxiPackageDraft(raw) : checkTaxiPackage(raw);
  if (!checked.ok) throw ApiError.validation(checked.fields, message);
  // On a draft, a price row without its cab or price can't be stored: as an empty row, it means "not offered".
  const pkg = { ...checked.package, prices: checked.package.prices.filter((p) => p.vehicle && p.price) };
  checkCabs(pkg.prices, (await cabIds()).idOf, "prices");
  if (pkg.start) await checkPlaces({ start: pkg.start });
  // Ticks of destinations that no longer exist come off quietly (17 Dec 2026).
  return { ...pkg, destinations: await existingDestinations(pkg.destinations) };
}

async function toStored(pkg: TaxiPackageInput, user: SessionUser) {
  const { prices, sortOrder, ...rest } = pkg;
  // Checked already; this keeps only what the content stores. A draft may have empty boxes.
  const stored = checkDraft(taxiPackageContentSchema, rest);
  if (!stored.ok) throw ApiError.validation(issueFields(stored.error));
  const content = stored.data;
  const { idOf } = await cabIds();
  return {
    data: { content: content as Prisma.InputJsonObject, title: content.title, sortOrder, updatedById: user.id, updatedByName: user.name },
    prices: prices.map(({ vehicle, price }) => ({ price, vehicleId: idOf.get(vehicle)! })),
  };
}

export async function createTaxiPackage(user: SessionUser, raw: unknown): Promise<AdminTaxiPackage> {
  allow(user, "edit_own");
  const body = createPackageSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const address = packageSlugSchema.safeParse(body.data.package);
  if (!address.success) throw ApiError.validation(issueFields(address.error));
  const pkg = await check(body.data.package, { draft: true });
  const db = getDb();
  // New packages get the client's address style: the name part staff wrote + "-tp101" (21 Dec 2026).
  const slug = await codedAddress("taxiPackage", address.data.slug);

  // A redirect from this address would win over the page (the proxy redirects first).
  const redirect = await db.redirect.findUnique({ where: { fromPath: packagePath(slug) }, select: { toPath: true } });
  if (redirect) throw ApiError.validation({ slug: `${packagePath(slug)} is redirected to ${redirect.toPath}. Remove that redirect first, or choose another address.` });

  const { data, prices } = await toStored(pkg, user);
  const last = await db.taxiPackage.findFirst({ orderBy: { sortOrder: "desc" }, select: { sortOrder: true } });
  let row;
  try {
    row = await db.taxiPackage.create({
      data: { ...data, slug, status: "draft", createdById: user.id, sortOrder: data.sortOrder ?? (last ? last.sortOrder + 1 : 0), prices: { create: prices } },
      include: withPrices,
    });
  } catch (error) {
    if (isPrismaError(error, PRISMA_ERRORS.uniqueViolation)) throw ApiError.validation({ slug: "A taxi package with this address already exists." });
    throw error;
  }
  await recordAudit(user, { action: "taxi_package.create", target: { type: "taxi_package", id: row.id, label: row.title }, changes: [{ field: "status", before: null, after: "draft" }] });
  // A draft isn't on the website: nothing to refresh.
  return adminView(row);
}

/** Saves the whole package (the address stays). 409 if someone saved in between. */
export async function saveTaxiPackage(user: SessionUser, id: string, raw: unknown): Promise<AdminTaxiPackage> {
  allow(user, "edit_own");
  const body = savePackageSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const before = await find(id);
  allowChange(user, before);
  const pkg = await check(body.data.package, { draft: before.status !== "published" });
  const { data, prices } = await toStored(pkg, user);

  let row;
  try {
    row = await getDb().taxiPackage.update({
      where: { id: before.id, updatedAt: parseVersion(body.data.version) },
      data: { ...data, prices: { deleteMany: {}, create: prices } },
      include: withPrices,
    });
  } catch (error) {
    if (isPrismaError(error, PRISMA_ERRORS.notFound)) throw savedByOthers("taxi package");
    throw error;
  }

  const { keyOf } = await cabIds();
  const changes = [
    ...contentChanges(before.content as Record<string, unknown>, row.content as Record<string, unknown>),
    ...itemChanges({ prices: pricesOf(before, keyOf) }, { prices: pricesOf(row, keyOf) }),
  ];
  if (changes.length) await recordAudit(user, { action: "taxi_package.update", target: { type: "taxi_package", id, label: row.title }, changes });
  if (before.status === "published") refreshFares();
  return toAdmin(row, keyOf);
}

export async function setTaxiPackageStatus(user: SessionUser, id: string, raw: unknown): Promise<AdminTaxiPackage> {
  allow(user, "edit_own");
  const body = packageStatusSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const { status } = body.data;
  const before = await find(id);
  allowChange(user, before);
  if (before.status === status) return adminView(before);
  // Never publish something the website would refuse to show. (No price is fine: it shows "Price on request".)
  if (status === "published") await check((await adminView(before)).package, { message: "This package isn't ready to publish. Fill in the fields below first." });

  const row = await ifUnchanged("taxi package", getDb().taxiPackage.update({ where: { id: before.id, updatedAt: before.updatedAt }, data: { status, updatedById: user.id, updatedByName: user.name }, include: withPrices }));
  await recordAudit(user, { action: "taxi_package.update", target: { type: "taxi_package", id, label: row.title }, changes: [{ field: "status", before: before.status, after: status }] });
  refreshFares();
  return adminView(row);
}

/** Drafts only: a published package is unpublished first. (Packages with bookings will be kept, once there are bookings.) */
export async function removeTaxiPackage(user: SessionUser, id: string): Promise<void> {
  allow(user, "edit_own");
  const before = await find(id);
  allowChange(user, before);
  // The status is part of the delete, so one published a moment ago isn't removed.
  const { count } = await getDb().taxiPackage.deleteMany({ where: { id: before.id, status: "draft" } });
  if (!count) throw ApiError.conflict("Only drafts can be deleted. Unpublish this package first.");
  // Its Cab inventory numbers go with it (the address is never reused by another package).
  await getDb().cabStock.deleteMany({ where: { pool: `package:${before.slug}` } });
  await recordAudit(user, { action: "taxi_package.delete", target: { type: "taxi_package", id, label: before.title } });
  refreshFares();
}
