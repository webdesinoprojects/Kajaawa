/** What the admin screens read. Safe for the browser. */
import type { PackageStatus, TaxiPackageInput } from "./cab-fares-admin.schema";

type Saved = {
  id: string;
  /** Send this back with the next save; a save is refused if someone saved in between. */
  version: string;
  updatedAt: string;
  updatedBy: string | null;
};

/** A cab type, route, transfer, or one city's hourly packages. `key` is its fixed short name. */
export type AdminFare<T> = Saved & { key: string; item: T };

export type AdminTaxiPackage = Saved & { slug: string; status: PackageStatus; package: TaxiPackageInput };

export type AdminFareRecord<T> = Saved & { key: string; content: T };
