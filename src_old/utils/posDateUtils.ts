/**
 * POS bill/order created_at display: handles mixed timezone storage per restaurant.
 *
 * - Manual/new bills: created_at is stored as UTC → we show in IST (convert).
 * - Imported bills: created_at was stored as IST → we show as-is (no conversion).
 *
 * Use IMPORTED_AS_IST_RANGES_BY_RESTAURANT to define, per restaurant, the date ranges
 * when bills were imported (IST). Any bill whose date falls in one of those ranges
 * is shown as IST; all other bills are treated as UTC and converted to IST.
 *
 * Replace the placeholder keys with your actual restaurant IDs from the app.
 */
export type ImportedDateRange = { start: string; end: string }; // 'YYYY-MM-DD'

// Replace 'RESTAURANT_1_ID' and 'RESTAURANT_2_ID' with your actual restaurant IDs (same as in app/URL).
export const IMPORTED_AS_IST_RANGES_BY_RESTAURANT: Record<string, ImportedDateRange[]> = {
    // Restaurant 1: Dec 2025 manual (UTC). Jan 2026 imported. Feb 1–11 imported, 12 Feb UTC, 13–20 Feb imported, 21+ Feb UTC.
    'b02020ab-ccbc-4487-8955-e9b5819ca027': [
        { start: '2026-01-01', end: '2026-01-31' },
        { start: '2026-02-01', end: '2026-02-11' },
        { start: '2026-02-13', end: '2026-02-20' },
    ],
    // Restaurant 2: Dec 2025 + Jan 2026 + Feb 1–28 all imported (IST).
    '4aa6b59e-3ad2-47d1-aaba-0b8f1db94234': [
        { start: '2025-12-01', end: '2025-12-31' },
        { start: '2026-01-01', end: '2026-01-31' },
        { start: '2026-02-01', end: '2026-02-28' },
    ],
};

/** Get bill date in IST as YYYY-MM-DD for range checks. */
function getBillDateInIST(createdAt: string): string {
    const d = new Date(createdAt);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }); // 'YYYY-MM-DD'
}

/** True if this bill's date falls in a range where created_at was stored as IST (imported). */
export function isCreatedAtStoredAsIST(createdAt: string, restaurantId?: string | null): boolean {
    const dateStr = getBillDateInIST(createdAt);
    if (!dateStr || !restaurantId) return false;
    const ranges = IMPORTED_AS_IST_RANGES_BY_RESTAURANT[restaurantId];
    if (!ranges?.length) return false;
    return ranges.some((r) => dateStr >= r.start && dateStr <= r.end);
}

function formatOpts(
    createdAt: string,
    restaurantId?: string | null
): { d: Date; showAsIST: boolean } {
    const d = new Date(createdAt);
    const showAsIST = isCreatedAtStoredAsIST(createdAt, restaurantId);
    return { d, showAsIST };
}

/** Format for list/card: "MMM dd, HH:mm" */
export function formatBillCreatedAtList(createdAt: string, restaurantId?: string | null): string {
    const { d, showAsIST } = formatOpts(createdAt, restaurantId);
    if (isNaN(d.getTime())) return '—';
    const opts: Intl.DateTimeFormatOptions = { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false };
    return showAsIST ? d.toLocaleString('en-IN', { ...opts, timeZone: 'UTC' }) : d.toLocaleString('en-IN', opts);
}

/** Format for table: "d MMM yyyy HH:mm:ss" */
export function formatBillCreatedAtTable(createdAt: string, restaurantId?: string | null): string {
    const { d, showAsIST } = formatOpts(createdAt, restaurantId);
    if (isNaN(d.getTime())) return '—';
    const opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false };
    return showAsIST ? d.toLocaleString('en-IN', { ...opts, timeZone: 'UTC' }) : d.toLocaleString('en-IN', opts);
}

/** Format for sheet header: "MMM dd, yyyy - hh:mm a" */
export function formatBillCreatedAtSheet(createdAt: string, restaurantId?: string | null): string {
    const { d, showAsIST } = formatOpts(createdAt, restaurantId);
    if (isNaN(d.getTime())) return '—';
    const opts: Intl.DateTimeFormatOptions = { month: 'short', day: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true };
    return showAsIST ? d.toLocaleString('en-IN', { ...opts, timeZone: 'UTC' }) : d.toLocaleString('en-IN', opts);
}

/** Date only for bill print: "dd/mm/yy" */
export function formatBillCreatedAtDate(createdAt: string, restaurantId?: string | null): string {
    const { d, showAsIST } = formatOpts(createdAt, restaurantId);
    if (isNaN(d.getTime())) return '—';
    const opts: Intl.DateTimeFormatOptions = { day: '2-digit', month: '2-digit', year: '2-digit' };
    return showAsIST ? d.toLocaleDateString('en-IN', { ...opts, timeZone: 'UTC' }) : d.toLocaleDateString('en-IN', opts);
}

/** Time only for bill print: "HH:mm" */
export function formatBillCreatedAtTime(createdAt: string, restaurantId?: string | null): string {
    const { d, showAsIST } = formatOpts(createdAt, restaurantId);
    if (isNaN(d.getTime())) return '—';
    const opts: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit', hour12: false };
    return showAsIST ? d.toLocaleTimeString('en-IN', { ...opts, timeZone: 'UTC' }) : d.toLocaleTimeString('en-IN', opts);
}

/** KOT/small: "hh:mm a" */
export function formatBillCreatedAtKotShort(createdAt: string, restaurantId?: string | null): string {
    const { d, showAsIST } = formatOpts(createdAt, restaurantId);
    if (isNaN(d.getTime())) return '—';
    const opts: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit', hour12: true };
    return showAsIST ? d.toLocaleTimeString('en-IN', { ...opts, timeZone: 'UTC' }) : d.toLocaleTimeString('en-IN', opts);
}

/** KOT card: "dd MMM, hh:mm a" */
export function formatBillCreatedAtKotCard(createdAt: string, restaurantId?: string | null): string {
    const { d, showAsIST } = formatOpts(createdAt, restaurantId);
    if (isNaN(d.getTime())) return '—';
    const opts: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true };
    return showAsIST ? d.toLocaleString('en-IN', { ...opts, timeZone: 'UTC' }) : d.toLocaleString('en-IN', opts);
}
