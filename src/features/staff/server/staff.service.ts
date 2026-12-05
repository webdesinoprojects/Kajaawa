import "server-only";
import { diffFields, recordAudit } from "@/features/audit/server/audit.service";
import type { SessionUser } from "@/features/auth/server/auth.service";
import { generateTemporaryPassword, hashPassword } from "@/server/auth/password";
import { isPermission, normalizePermissions, type Role } from "@/server/auth/permissions";
import { isUuid } from "@/server/db/ids";
import { getDb } from "@/server/db/prisma";
import { isPrismaError, PRISMA_ERRORS } from "@/server/db/prisma-errors";
import { ApiError } from "@/server/utils/api-error";
import { createStaffSchema, staffFieldErrors, updateStaffSchema } from "../staff.schema";
import type { StaffMember, TemporaryPasswordReply } from "../staff.types";

/**
 * Staff management: list, add, edit, deactivate, reset password. Admins only.
 * Users and sessions live in PostgreSQL (`admin_users`, `admin_sessions`, via Prisma).
 *
 * Every function takes the logged-in admin (`actor`) and checks the role itself,
 * so a route that forgets its guard still can't use it.
 *
 * Safety rules:
 *  - You can't change your own role, deactivate yourself or reset your own
 *    password here (use the account page for your password).
 *  - The last active admin can't be demoted or deactivated, so the admin can
 *    never be locked out. (Two admins demoting each other at the same instant
 *    could still both succeed; rare enough to accept for now.)
 *  - Deactivating someone or resetting their password logs them out at once, in the
 *    same transaction as the change (both or neither).
 *  - Admins can do everything, so their saved permission list is kept empty.
 */

function assertAdmin(actor: SessionUser): void {
  if (actor.role !== "admin") throw ApiError.forbidden();
}

/** Every admin user, active first, then by name. */
export async function listStaff(actor: SessionUser): Promise<StaffMember[]> {
  assertAdmin(actor);
  const users = await getDb().adminUser.findMany({ orderBy: [{ active: "desc" }, { name: "asc" }] });
  return users.map((u) => toStaffMember(u, actor));
}

/** One staff member, or 404. */
export async function getStaff(actor: SessionUser, id: string): Promise<StaffMember> {
  assertAdmin(actor);
  return toStaffMember(await findOr404(id), actor);
}

/**
 * Adds a staff member (or another admin) with a generated temporary password.
 * They must change it at first login. The password is returned once, for the
 * admin to pass on; only its hash is saved.
 */
export async function createStaff(actor: SessionUser, raw: unknown): Promise<TemporaryPasswordReply> {
  assertAdmin(actor);
  const parsed = createStaffSchema.safeParse(raw);
  if (!parsed.success) throw ApiError.validation(staffFieldErrors(parsed.error));
  const input = parsed.data;

  const permissions = checkedPermissions(input.role, input.permissions);
  const temporaryPassword = generateTemporaryPassword();

  let user;
  try {
    user = await getDb().adminUser.create({
      data: {
        name: input.name,
        email: input.email,
        role: input.role,
        permissions,
        active: true,
        mustChangePassword: true,
        passwordHash: await hashPassword(temporaryPassword),
      },
    });
  } catch (error) {
    // email is the only unique column a new user can clash on.
    if (isPrismaError(error, PRISMA_ERRORS.uniqueViolation)) {
      throw new ApiError(409, "CONFLICT", "Someone already uses this email.", { email: "Someone already uses this email." });
    }
    throw error;
  }
  await recordAudit(actor, {
    action: "staff.create",
    target: { type: "staff", id: user.id, label: user.name },
    changes: diffFields({}, { role: user.role, permissions: user.permissions }, ["role", "permissions"]),
  });
  return { staff: toStaffMember(user, actor), temporaryPassword };
}

/** Changes name, role, permissions and/or active. Applies the safety rules above. */
export async function updateStaff(actor: SessionUser, id: string, raw: unknown): Promise<StaffMember> {
  assertAdmin(actor);
  const parsed = updateStaffSchema.safeParse(raw);
  if (!parsed.success) throw ApiError.validation(staffFieldErrors(parsed.error));
  const input = parsed.data;

  const db = getDb();
  const target = await findOr404(id);
  const isSelf = target.id === actor.id;

  const nextRole: Role = input.role ?? target.role;
  const nextActive = input.active ?? target.active;

  if (isSelf && nextRole !== target.role) throw ApiError.forbidden("You can't change your own role. Ask another admin.");
  if (isSelf && !nextActive) throw ApiError.forbidden("You can't deactivate yourself. Ask another admin.");

  // Losing an active admin (demoted or deactivated): there must be another one left.
  const losesAdmin = target.role === "admin" && target.active && (nextRole !== "admin" || !nextActive);
  if (losesAdmin) {
    const otherAdmins = await db.adminUser.count({ where: { id: { not: target.id }, role: "admin", active: true } });
    if (otherAdmins === 0) throw ApiError.conflict("This is the only active admin. Make someone else an admin first.");
  }

  const data: { name?: string; role?: Role; active?: boolean; permissions?: string[] } = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.role !== undefined) data.role = input.role;
  if (input.active !== undefined) data.active = input.active;
  // Permissions: given → checked and saved; becoming admin → cleared; otherwise unchanged.
  if (input.permissions !== undefined || nextRole === "admin") {
    data.permissions = checkedPermissions(nextRole, input.permissions ?? target.permissions);
  }

  // Deactivated: log them out everywhere, in the same transaction as the change.
  const deactivated = target.active && !nextActive;
  const [updated] = await notFoundIfGone(
    db.$transaction([
      db.adminUser.update({ where: { id: target.id }, data }),
      ...(deactivated ? [db.adminSession.deleteMany({ where: { userId: target.id } })] : []),
    ]),
  );

  const changes = diffFields(target, updated, ["name", "role", "permissions", "active"]);
  if (changes.length) await recordAudit(actor, { action: "staff.update", target: { type: "staff", id: target.id, label: updated.name }, changes });

  return toStaffMember(updated, actor);
}

/**
 * Sets a new generated temporary password, forces a change at next login, and
 * logs the person out everywhere. Returned once, for the admin to pass on.
 */
export async function resetStaffPassword(actor: SessionUser, id: string): Promise<TemporaryPasswordReply> {
  assertAdmin(actor);
  const db = getDb();
  const target = await findOr404(id);
  if (target.id === actor.id) throw ApiError.forbidden("Change your own password on your account page.");

  const temporaryPassword = generateTemporaryPassword();
  const passwordHash = await hashPassword(temporaryPassword);
  const [updated] = await notFoundIfGone(
    db.$transaction([
      db.adminUser.update({ where: { id: target.id }, data: { passwordHash, mustChangePassword: true } }),
      db.adminSession.deleteMany({ where: { userId: target.id } }),
    ]),
  );
  await recordAudit(actor, { action: "staff.password_reset", target: { type: "staff", id: target.id, label: updated.name } });

  return { staff: toStaffMember(updated, actor), temporaryPassword };
}

// ─── helpers ─────────────────────────────────────────────────────────────────

async function findOr404(id: string) {
  if (!isUuid(id)) throw ApiError.notFound("No staff member with this id.");
  const user = await getDb().adminUser.findUnique({ where: { id } });
  if (!user) throw ApiError.notFound("No staff member with this id.");
  return user;
}

/** The row was deleted between reading and saving it: a 404 rather than a 500. */
async function notFoundIfGone<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (isPrismaError(error, PRISMA_ERRORS.notFound)) throw ApiError.notFound("This staff member no longer exists.");
    throw error;
  }
}

/** Admins: always none. Staff: every value must be a real permission (else 422), saved cleaned. */
function checkedPermissions(role: Role, values: readonly string[]): string[] {
  if (role === "admin") return [];
  const unknown = values.filter((v) => !isPermission(v));
  if (unknown.length) throw ApiError.validation({ permissions: `Unknown permission: ${unknown.join(", ")}.` });
  return normalizePermissions(values);
}

type StoredUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  permissions: string[];
  active: boolean;
  mustChangePassword: boolean;
  lastLoginAt?: Date | null;
  createdAt?: Date | null;
};

function toStaffMember(u: StoredUser, actor: SessionUser): StaffMember {
  const { id } = u;
  return {
    id,
    name: u.name,
    email: u.email,
    role: u.role,
    permissions: u.role === "admin" ? [] : normalizePermissions(u.permissions),
    active: u.active,
    mustChangePassword: u.mustChangePassword,
    lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
    createdAt: u.createdAt ? u.createdAt.toISOString() : null,
    isYou: id === actor.id,
  };
}
