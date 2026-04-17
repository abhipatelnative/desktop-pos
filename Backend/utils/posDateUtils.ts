/**
 * POS bill/order created_at display: same logic as Frontend posDateUtils.
 * - Manual/new bills: created_at is UTC → show in IST (convert).
 * - Imported bills: created_at was stored as IST → show as-is (no conversion).
 * Keep IMPORTED_AS_IST_RANGES_BY_RESTAURANT in sync with Frontend/src/utils/posDateUtils.ts
 */

export type ImportedDateRange = { start: string; end: string };

export const IMPORTED_AS_IST_RANGES_BY_RESTAURANT: Record<string, ImportedDateRange[]> = {
    'b02020ab-ccbc-4487-8955-e9b5819ca027': [
        { start: '2026-01-01', end: '2026-01-31' },
        { start: '2026-02-01', end: '2026-02-11' },
        { start: '2026-02-13', end: '2026-02-20' },
    ],
    '4aa6b59e-3ad2-47d1-aaba-0b8f1db94234': [
        { start: '2025-12-01', end: '2025-12-31' },
        { start: '2026-01-01', end: '2026-01-31' },
        { start: '2026-02-01', end: '2026-02-28' },
    ],
};

function getBillDateInIST(createdAt: string): string {
    const d = new Date(createdAt);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

export function isCreatedAtStoredAsIST(createdAt: string, restaurantId?: string | null): boolean {
    const dateStr = getBillDateInIST(createdAt);
    if (!dateStr || !restaurantId) return false;
    const ranges = IMPORTED_AS_IST_RANGES_BY_RESTAURANT[restaurantId];
    if (!ranges?.length) return false;
    return ranges.some((r) => dateStr >= r.start && dateStr <= r.end);
}

function formatOpts(createdAt: string, restaurantId?: string | null): { d: Date; showAsIST: boolean } {
    const d = new Date(createdAt);
    const showAsIST = isCreatedAtStoredAsIST(createdAt, restaurantId);
    return { d, showAsIST };
}

/** Date only for bill print: "dd/mm/yy" */
export function formatBillCreatedAtDate(createdAt: string, restaurantId?: string | null): string {
    const { d, showAsIST } = formatOpts(createdAt, restaurantId);
    if (isNaN(d.getTime())) return '—';
    const opts: Intl.DateTimeFormatOptions = { day: '2-digit', month: '2-digit', year: '2-digit' };
    return showAsIST
        ? d.toLocaleDateString('en-IN', { ...opts, timeZone: 'UTC' })
        : d.toLocaleDateString('en-IN', { ...opts, timeZone: 'Asia/Kolkata' });
}

/** Time only for bill print: "HH:mm" */
export function formatBillCreatedAtTime(createdAt: string, restaurantId?: string | null): string {
    const { d, showAsIST } = formatOpts(createdAt, restaurantId);
    if (isNaN(d.getTime())) return '—';
    const opts: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit', hour12: false };
    return showAsIST
        ? d.toLocaleTimeString('en-IN', { ...opts, timeZone: 'UTC' })
        : d.toLocaleTimeString('en-IN', { ...opts, timeZone: 'Asia/Kolkata' });
}
