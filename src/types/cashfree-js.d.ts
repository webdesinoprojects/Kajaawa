/**
 * Types for @cashfreepayments/cashfree-js (the package ships none). Only what this site
 * uses: load Cashfree.js, then open its checkout with an order's payment session.
 */
declare module "@cashfreepayments/cashfree-js" {
  export type CashfreeCheckoutOptions = {
    paymentSessionId: string;
    /** "_self": Cashfree's page replaces ours; "_modal": a popup over our page. */
    redirectTarget?: "_self" | "_blank" | "_top" | "_modal" | HTMLElement;
  };
  export type CashfreeCheckoutResult = { error?: { message?: string }; redirect?: boolean; paymentDetails?: unknown };
  export type Cashfree = { checkout(options: CashfreeCheckoutOptions): Promise<CashfreeCheckoutResult> };
  export function load(options: { mode: "sandbox" | "production" }): Promise<Cashfree | null>;
}
