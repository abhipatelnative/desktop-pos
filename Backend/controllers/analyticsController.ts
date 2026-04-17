import { Request, Response } from 'express';
import { supabase } from '../config/database';

// IST offset: +5:30 = 330 minutes
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * Use the same UTC range as the Sales Report so bill counts match exactly.
 * Supabase stores created_at in UTC; treating the date string as UTC midnight
 * gives the same results as reportController.getReportData.
 */
const getISTDayRange = (startDate: string, endDate: string) => {
    return {
        start: `${startDate}T00:00:00.000Z`,
        end: `${endDate}T23:59:59.999Z`,
    };
};

/** Convert UTC ISO string → IST hour (0-23) */
const toISTHour = (iso: string): number => {
    const d = new Date(iso);
    return new Date(d.getTime() + IST_OFFSET_MS).getUTCHours();
};

/** Format hour number → label like "9 AM" / "12 PM" */
const hourLabel = (h: number): string => {
    if (h === 0) return '12 AM';
    if (h < 12) return `${h} AM`;
    if (h === 12) return '12 PM';
    return `${h - 12} PM`;
};

/**
 * Compute the "previous" date range of the same length, for comparison.
 * e.g. today → yesterday, this week → last week, etc.
 */
const getPreviousRange = (startDate: string, endDate: string) => {
    const s = new Date(`${startDate}T00:00:00.000Z`);
    const e = new Date(`${endDate}T23:59:59.999Z`);
    const diffMs = e.getTime() - s.getTime();
    const prevEnd = new Date(s.getTime() - 1);
    const prevStart = new Date(prevEnd.getTime() - diffMs);
    return getISTDayRange(
        prevStart.toISOString().slice(0, 10),
        prevEnd.toISOString().slice(0, 10)
    );
};

export const analyticsController = {
    /**
     * GET /restaurants/:restaurantId/analytics/summary
     * 
     * Returns full analytics dashboard data:
     *  - KPIs with comparison to previous period
     *  - Order type breakdown (DINE_IN / TAKEAWAY / DELIVERY)
     *  - Hourly trend (orders + revenue)
     *  - Top & bottom selling items
     *  - Category-level breakdown
     *  - Payment method breakdown
     *  - Staff / captain leaderboard
     *  - Kitchen metrics (real-time + historical)
     *  - Cancellation / void analytics
     *  - Covers / pax analytics
     *  - Discount insights
     */
    getSummary: async (req: Request, res: Response) => {
        const { restaurantId } = req.params;
        const { start_date, end_date } = req.query;

        if (!start_date || !end_date) {
            return res.status(400).json({ success: false, error: 'start_date and end_date are required (YYYY-MM-DD)' });
        }

        try {
            const range = getISTDayRange(start_date as string, end_date as string);
            const prevRange = getPreviousRange(start_date as string, end_date as string);

            // ── Run all queries in parallel ──────────────────────────────────────
            const [
                billsRes,
                paymentsRes,
                orderItemsRes,
                unbilledOrdersRes,
                kitchenPendingRes,
                // Previous-period comparison
                prevBillsRes,
                // Staff joins
                staffOrdersRes,
                staffBillsRes,
                // Cancelled items
                cancelledItemsRes,
                // Categories (for item-category mapping)
                menuItemsRes,
                categoriesRes,
                // KOT tickets for kitchen dept metrics
                kotTicketsRes,
            ] = await Promise.all([
                // 1. Settled/active bills in range
                supabase
                    .from('pos_bills')
                    .select('id, order_id, subtotal, discount_amount, cgst_amount, sgst_amount, total_amount, order_type, table_number, covers, bill_status, created_at, billed_by, settled_by, settled_at')
                    .eq('restaurant_id', restaurantId)
                    .not('bill_status', 'in', '("CANCELLED","VOID")')
                    .gte('created_at', range.start)
                    .lte('created_at', range.end)
                    .order('created_at', { ascending: true }),

                // 2. Payments in range
                supabase
                    .from('pos_payments')
                    .select('bill_id, payment_method, amount, created_at')
                    .eq('restaurant_id', restaurantId)
                    .eq('status', 'SUCCESS')
                    .gte('created_at', range.start)
                    .lte('created_at', range.end),

                // 3. Order items in range (non-cancelled)
                supabase
                    .from('pos_order_items')
                    .select('item_id, item_name, quantity, line_total, total_amount, order_id, status, created_at')
                    .gte('created_at', range.start)
                    .lte('created_at', range.end)
                    .not('status', 'in', '("CANCELLED","VOID")')
                    .is('is_voided', false)
                    .order('created_at', { ascending: false }),

                // 4. Active unbilled orders
                supabase
                    .from('pos_orders')
                    .select('id, order_number, order_type, status, total_amount, order_time, completed_at, captain_id, created_by, number_of_person, discount_amount, discount_percentage, discount_reason, discount_code')
                    .eq('restaurant_id', restaurantId)
                    .not('status', 'in', '("COMPLETED","CANCELLED","VOID")')
                    .gte('order_time', range.start)
                    .lte('order_time', range.end),

                // 5. Kitchen pending items (real-time)
                supabase
                    .from('pos_order_items')
                    .select('id, status, created_at, kot_printed_at, ready_at')
                    .eq('status', 'PREPARING')
                    .is('is_voided', false),

                // 6. Previous period bills (for comparison)
                supabase
                    .from('pos_bills')
                    .select('id, total_amount, bill_status, created_at')
                    .eq('restaurant_id', restaurantId)
                    .not('bill_status', 'in', '("CANCELLED","VOID")')
                    .gte('created_at', prevRange.start)
                    .lte('created_at', prevRange.end),

                // 7. Orders with captain/staff info in range
                supabase
                    .from('pos_orders')
                    .select('id, captain_id, created_by, served_by, total_amount, status, order_type, order_time')
                    .eq('restaurant_id', restaurantId)
                    .gte('order_time', range.start)
                    .lte('order_time', range.end),

                // 8. Bills with billed_by for staff bill count
                supabase
                    .from('pos_bills')
                    .select('id, billed_by, settled_by, total_amount')
                    .eq('restaurant_id', restaurantId)
                    .not('bill_status', 'in', '("CANCELLED","VOID")')
                    .gte('created_at', range.start)
                    .lte('created_at', range.end),

                // 9. Cancelled items in range
                supabase
                    .from('pos_order_items')
                    .select('item_name, quantity, total_amount, cancel_reason, cancelled_at, order_id')
                    .eq('is_cancelled', true)
                    .gte('created_at', range.start)
                    .lte('created_at', range.end),

                // 10. Menu items (for category mapping)
                supabase
                    .from('menu_items')
                    .select('id, name, category_id')
                    .eq('restaurant_id', restaurantId)
                    .eq('is_deleted', false),

                // 11. Menu categories
                supabase
                    .from('menu_categories')
                    .select('id, name')
                    .eq('restaurant_id', restaurantId)
                    .eq('is_deleted', false),

                // 12. KOT tickets in range
                supabase
                    .from('kot_tickets')
                    .select('id, department_id, section_name, status, total_items, created_at, printed_at, served_at')
                    .eq('restaurant_id', restaurantId)
                    .gte('created_at', range.start)
                    .lte('created_at', range.end),
            ]);

            // Throw on any query error
            if (billsRes.error) throw billsRes.error;
            if (paymentsRes.error) throw paymentsRes.error;
            if (orderItemsRes.error) throw orderItemsRes.error;
            if (unbilledOrdersRes.error) throw unbilledOrdersRes.error;

            const bills = billsRes.data || [];
            const payments = paymentsRes.data || [];
            const orderItems = orderItemsRes.data || [];
            const unbilledOrders = unbilledOrdersRes.data || [];
            const preparingItems = kitchenPendingRes.data || [];
            const prevBills = prevBillsRes.data || [];
            const staffOrders = staffOrdersRes.data || [];
            const staffBills = staffBillsRes.data || [];
            const cancelledItems = cancelledItemsRes.data || [];
            const menuItems = menuItemsRes.data || [];
            const categories = categoriesRes.data || [];
            const kotTickets = kotTicketsRes.data || [];

            // ── Mutually Exclusive Sets ─────────────────────────────────────────
            // Filter unbilled orders to exclude those that already have a bill record
            // (e.g. Printed bills exist in both tables and were being double-counted)
            const billedOrderIds = new Set(bills.map(b => b.order_id).filter(Boolean));
            const uniqueUnbilledOrders = unbilledOrders.filter(o => !billedOrderIds.has(o.id));

            // ── KPIs ─────────────────────────────────────────────────────────────
            const billedRevenue = bills.reduce((s, b) => s + (parseFloat(b.total_amount) || 0), 0);
            const unbilledRevenue = uniqueUnbilledOrders.reduce((s, o) => s + (parseFloat(o.total_amount) || 0), 0);
            const totalRevenue = billedRevenue + unbilledRevenue;

            // Tax & net revenue (profit after tax)
            const totalCgst = bills.reduce((s, b) => s + (parseFloat(b.cgst_amount) || 0), 0);
            const totalSgst = bills.reduce((s, b) => s + (parseFloat(b.sgst_amount) || 0), 0);
            const totalTax = totalCgst + totalSgst;
            const netRevenue = billedRevenue - totalTax; // revenue after deducting tax

            // Order counts by bill status
            const settledBills = bills.filter(b => b.bill_status === 'SETTLED');
            const printedBills = bills.filter(b => b.bill_status === 'PRINTED');
            const settledOrderCount = settledBills.length;
            const printedOrderCount = printedBills.length;
            const billedOrderCount = settledOrderCount; // "billed" = fully settled
            const unbilledOrderCount = uniqueUnbilledOrders.length;
            const totalOrders = bills.length + unbilledOrderCount;
            const settledRevenue = settledBills.reduce((s, b) => s + (parseFloat(b.total_amount) || 0), 0);
            const avgOrderValue = settledOrderCount > 0 ? settledRevenue / settledOrderCount : 0;

            // Table turnover
            const dineInBills = bills.filter(b => b.order_type === 'DINE_IN');
            const distinctTables = new Set(dineInBills.map(b => b.table_number).filter(Boolean)).size;
            const tableTurnover = distinctTables > 0 ? +(dineInBills.length / distinctTables).toFixed(1) : 0;

            // Discount total
            const totalDiscount = bills.reduce((s, b) => s + (parseFloat(b.discount_amount) || 0), 0);
            const totalSubtotal = bills.reduce((s, b) => s + (parseFloat(b.subtotal) || 0), 0);

            // Covers / pax
            const totalCovers = bills.reduce((s, b) => s + (parseInt(b.covers) || 0), 0)
                + unbilledOrders.reduce((s, o) => s + (parseInt(o.number_of_person) || 0), 0);
            const revenuePerCover = totalCovers > 0 ? Math.round(totalRevenue / totalCovers) : 0;

            // ── Comparison with prev period ──────────────────────────────────────
            const prevRevenue = prevBills.reduce((s, b) => s + (parseFloat(b.total_amount) || 0), 0);
            const prevOrderCount = prevBills.length;
            const prevAvgOrder = prevOrderCount > 0 ? prevRevenue / prevOrderCount : 0;

            const pctChange = (curr: number, prev: number) => {
                if (prev === 0) return curr > 0 ? 100 : 0;
                return +((((curr - prev) / prev) * 100).toFixed(1));
            };

            const comparison = {
                revenueChange: pctChange(totalRevenue, prevRevenue),
                ordersChange: pctChange(totalOrders, prevOrderCount),
                avgOrderChange: pctChange(avgOrderValue, prevAvgOrder),
            };

            // ── Order Type Breakdown ─────────────────────────────────────────────
            const orderTypeMap: Record<string, { orders: number; revenue: number }> = {};
            bills.forEach(b => {
                const t = b.order_type || 'DINE_IN';
                if (!orderTypeMap[t]) orderTypeMap[t] = { orders: 0, revenue: 0 };
                orderTypeMap[t].orders += 1;
                orderTypeMap[t].revenue += parseFloat(b.total_amount) || 0;
            });
            uniqueUnbilledOrders.forEach(o => {
                const t = o.order_type || 'DINE_IN';
                if (!orderTypeMap[t]) orderTypeMap[t] = { orders: 0, revenue: 0 };
                orderTypeMap[t].orders += 1;
                orderTypeMap[t].revenue += parseFloat(o.total_amount) || 0;
            });

            const orderTypeColors: Record<string, string> = {
                DINE_IN: '#3b82f6', TAKEAWAY: '#f59e0b', DELIVERY: '#10b981',
                PICKUP: '#8b5cf6', ONLINE: '#ec4899',
            };
            const orderTypeBreakdown = Object.entries(orderTypeMap)
                .map(([type, v]) => ({
                    type,
                    label: type.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
                    orders: v.orders,
                    revenue: Math.round(v.revenue),
                    percentage: totalOrders > 0 ? +((v.orders / totalOrders) * 100).toFixed(1) : 0,
                    color: orderTypeColors[type] || '#6b7280',
                }))
                .sort((a, b) => b.orders - a.orders);

            // ── Hourly Trend ─────────────────────────────────────────────────────
            const hourlyMap: Record<number, { orders: number; revenue: number }> = {};
            for (let h = 0; h < 24; h++) hourlyMap[h] = { orders: 0, revenue: 0 };

            bills.forEach(b => {
                const h = toISTHour(b.created_at);
                hourlyMap[h].orders += 1;
                hourlyMap[h].revenue += parseFloat(b.total_amount) || 0;
            });
            uniqueUnbilledOrders.forEach(o => {
                const h = toISTHour(o.order_time);
                hourlyMap[h].orders += 1;
                hourlyMap[h].revenue += parseFloat(o.total_amount) || 0;
            });

            const activeHours = new Set([
                ...bills.map(b => toISTHour(b.created_at)),
                ...uniqueUnbilledOrders.map(o => toISTHour(o.order_time)),
            ]);
            const minHour = activeHours.size > 0 ? Math.min(...activeHours) : 9;
            const maxHour = activeHours.size > 0 ? Math.max(...activeHours) : 22;

            const hourlyData = Array.from({ length: maxHour - minHour + 1 }, (_, i) => {
                const h = minHour + i;
                return {
                    hour: hourLabel(h),
                    orders: hourlyMap[h].orders,
                    revenue: Math.round(hourlyMap[h].revenue),
                };
            });

            // ── Daily Sales Trend ──────────────────────────────────────────────────
            const toISTDateStr = (iso: string): string => {
                const d = new Date(new Date(iso).getTime() + IST_OFFSET_MS);
                return d.toISOString().slice(0, 10); // YYYY-MM-DD in IST
            };

            const dailyMap: Record<string, { orders: number; revenue: number }> = {};
            bills.forEach(b => {
                const day = toISTDateStr(b.created_at);
                if (!dailyMap[day]) dailyMap[day] = { orders: 0, revenue: 0 };
                dailyMap[day].orders += 1;
                dailyMap[day].revenue += parseFloat(b.total_amount) || 0;
            });
            uniqueUnbilledOrders.forEach(o => {
                const day = toISTDateStr(o.order_time);
                if (!dailyMap[day]) dailyMap[day] = { orders: 0, revenue: 0 };
                dailyMap[day].orders += 1;
                dailyMap[day].revenue += parseFloat(o.total_amount) || 0;
            });

            const dailySales = Object.entries(dailyMap)
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([date, v]) => {
                    // Format date as "26 Feb"
                    const d = new Date(date + 'T00:00:00');
                    const label = `${d.getDate()} ${d.toLocaleString('en-IN', { month: 'short' })}`;
                    return {
                        date,
                        label,
                        orders: v.orders,
                        revenue: Math.round(v.revenue),
                    };
                });

            // ── Top & Bottom Selling Items ───────────────────────────────────────
            const billOrderIdsProcessed = new Set(bills.map(b => b.order_id));
            const unbilledOrderIds = new Set(uniqueUnbilledOrders.map(o => o.id));
            const validOrderIds = new Set([...billOrderIdsProcessed, ...unbilledOrderIds]);

            const itemMap: Record<string, { orders: number; revenue: number; itemId?: string }> = {};
            orderItems
                .filter(i => validOrderIds.has(i.order_id))
                .forEach(item => {
                    const name = item.item_name || 'Unknown';
                    if (!itemMap[name]) itemMap[name] = { orders: 0, revenue: 0, itemId: item.item_id };
                    itemMap[name].orders += parseFloat(item.quantity) || 1;
                    itemMap[name].revenue += parseFloat(item.total_amount) || parseFloat(item.line_total) || 0;
                });

            const totalItemOrders = Object.values(itemMap).reduce((s, v) => s + v.orders, 0);
            const allItemsSorted = Object.entries(itemMap)
                .map(([name, v]) => ({
                    name,
                    orders: Math.round(v.orders),
                    revenue: Math.round(v.revenue),
                    percentage: totalItemOrders > 0 ? +((v.orders / totalItemOrders) * 100).toFixed(1) : 0,
                    itemId: v.itemId,
                }))
                .sort((a, b) => b.orders - a.orders);

            const topItems = allItemsSorted.slice(0, 10);
            const bottomItems = allItemsSorted.length > 5
                ? allItemsSorted.slice(-5).reverse()
                : [];

            // ── Category Breakdown ───────────────────────────────────────────────
            const itemCategoryMap: Record<string, string> = {};
            menuItems.forEach(mi => { if (mi.category_id) itemCategoryMap[mi.id] = mi.category_id; });
            const categoryNameMap: Record<string, string> = {};
            categories.forEach(c => { categoryNameMap[c.id] = c.name; });

            const catStatsMap: Record<string, { orders: number; revenue: number }> = {};
            allItemsSorted.forEach(item => {
                const catId = item.itemId ? itemCategoryMap[item.itemId] : null;
                const catName = catId ? (categoryNameMap[catId] || 'Uncategorized') : 'Uncategorized';
                if (!catStatsMap[catName]) catStatsMap[catName] = { orders: 0, revenue: 0 };
                catStatsMap[catName].orders += item.orders;
                catStatsMap[catName].revenue += item.revenue;
            });

            const categoryColors = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4', '#f97316', '#84cc16', '#6366f1'];
            const categoryBreakdown = Object.entries(catStatsMap)
                .map(([name, v], i) => ({
                    name,
                    orders: v.orders,
                    revenue: Math.round(v.revenue),
                    color: categoryColors[i % categoryColors.length],
                }))
                .sort((a, b) => b.revenue - a.revenue);

            // ── Payment Methods ───────────────────────────────────────────────────
            const payMap: Record<string, number> = {};
            payments.forEach(p => {
                const method = (p.payment_method || 'OTHER').toUpperCase();
                payMap[method] = (payMap[method] || 0) + (parseFloat(p.amount) || 0);
            });

            const paymentColors: Record<string, string> = {
                CASH: '#3b82f6', CARD: '#10b981', UPI: '#f59e0b',
                GPAY: '#8b5cf6', PAYTM: '#00b9f1', PHONEPE: '#5f259f',
                WALLET: '#a78bfa', BANK_TRANSFER: '#06b6d4',
                CREDIT: '#ef4444', NETBANKING: '#0ea5e9', OTHER: '#6b7280',
            };
            const totalPayments = Object.values(payMap).reduce((s, v) => s + v, 0);
            const paymentMethods = Object.entries(payMap)
                .map(([name, amount]) => ({
                    name,
                    amount: Math.round(amount),
                    value: totalPayments > 0 ? +((amount / totalPayments) * 100).toFixed(1) : 0,
                    color: paymentColors[name] || '#6b7280',
                }))
                .sort((a, b) => b.amount - a.amount);

            // ── Staff / Captain Leaderboard ──────────────────────────────────────
            // Fetch pos_users to map captain_id → name
            const staffMap: Record<string, { name: string; orders: number; revenue: number; billsSettled: number }> = {};

            // Collect unique staff IDs
            const staffIds = new Set<string>();
            staffOrders.forEach(o => {
                if (o.captain_id) staffIds.add(o.captain_id);
                if (o.created_by) staffIds.add(o.created_by);
            });
            staffBills.forEach(b => {
                if (b.billed_by) staffIds.add(b.billed_by);
                if (b.settled_by) staffIds.add(b.settled_by);
            });

            // Fetch user names for these staff IDs
            let userNameMap: Record<string, string> = {};

            // 1. Fetch from pos_users for restaurant-specific data (preferred mapping)
            const allStaffRes = await supabase
                .from('pos_users')
                .select('id, user_id, users:user_id(first_name, last_name)')
                .eq('restaurant_id', restaurantId)
                .eq('is_deleted', false);

            if (allStaffRes.data) {
                allStaffRes.data.forEach((pu: any) => {
                    const u = pu.users;
                    const fullName = u ? `${u.first_name || ''} ${u.last_name || ''}`.trim() : null;
                    const displayName = fullName || `Staff #${pu.id.slice(0, 6)}`;

                    userNameMap[pu.id] = displayName;
                    if (pu.user_id) userNameMap[pu.user_id] = displayName;
                });
            }

            // 2. Fetch from global users table for IDs not covered by pos_users (e.g., global admins)
            const resolvedIds = new Set(Object.keys(userNameMap));
            const missingIds = Array.from(staffIds).filter(id => !resolvedIds.has(id));

            if (missingIds.length > 0) {
                const { data: globalUsers } = await supabase
                    .from('users')
                    .select('id, first_name, last_name')
                    .in('id', missingIds);

                if (globalUsers) {
                    globalUsers.forEach((u: any) => {
                        const displayName = `${u.first_name || ''} ${u.last_name || ''}`.trim();
                        if (displayName) {
                            userNameMap[u.id] = displayName;
                        }
                    });
                }
            }

            // Aggregate orders by captain
            staffOrders.forEach(o => {
                const sid = o.captain_id || o.created_by;
                if (!sid) return;
                const name = userNameMap[sid] || `Staff #${sid.slice(0, 6)}`;
                if (!staffMap[sid]) staffMap[sid] = { name, orders: 0, revenue: 0, billsSettled: 0 };
                staffMap[sid].orders += 1;
                staffMap[sid].revenue += parseFloat(o.total_amount) || 0;
            });

            // Aggregate bills settled per staff
            staffBills.forEach(b => {
                const sid = b.settled_by || b.billed_by;
                if (!sid) return;
                if (!staffMap[sid]) {
                    const name = userNameMap[sid] || `Staff #${sid.slice(0, 6)}`;
                    staffMap[sid] = { name, orders: 0, revenue: 0, billsSettled: 0 };
                }
                staffMap[sid].billsSettled += 1;
            });

            const staffLeaderboard = Object.values(staffMap)
                .sort((a, b) => b.revenue - a.revenue)
                .slice(0, 10);

            // ── Cancellation / Void Analytics ────────────────────────────────────
            const totalCancelledQty = cancelledItems.reduce((s, ci) => s + (parseFloat(ci.quantity) || 1), 0);
            const totalCancelledValue = cancelledItems.reduce((s, ci) => s + (parseFloat(ci.total_amount) || 0), 0);
            const cancelRate = (totalItemOrders + totalCancelledQty) > 0
                ? +((totalCancelledQty / (totalItemOrders + totalCancelledQty)) * 100).toFixed(1)
                : 0;

            // Top cancel reasons
            const cancelReasonMap: Record<string, number> = {};
            cancelledItems.forEach(ci => {
                const reason = ci.cancel_reason || 'No reason given';
                cancelReasonMap[reason] = (cancelReasonMap[reason] || 0) + 1;
            });
            const topCancelReasons = Object.entries(cancelReasonMap)
                .map(([reason, count]) => ({ reason, count }))
                .sort((a, b) => b.count - a.count)
                .slice(0, 5);

            // Top cancelled items
            const cancelItemMap: Record<string, { name: string; count: number; value: number }> = {};
            cancelledItems.forEach(ci => {
                const n = ci.item_name || 'Unknown';
                if (!cancelItemMap[n]) cancelItemMap[n] = { name: n, count: 0, value: 0 };
                cancelItemMap[n].count += parseFloat(ci.quantity) || 1;
                cancelItemMap[n].value += parseFloat(ci.total_amount) || 0;
            });
            const topCancelledItems = Object.values(cancelItemMap)
                .sort((a, b) => b.count - a.count)
                .slice(0, 5);

            // ── Discount Insights ────────────────────────────────────────────────
            const ordersWithDiscount = [
                ...bills.filter(b => parseFloat(b.discount_amount) > 0),
            ];
            const discountRate = billedOrderCount > 0
                ? +((ordersWithDiscount.length / billedOrderCount) * 100).toFixed(1)
                : 0;

            // Discount reasons from unbilled orders (those have reason field)
            const discountReasonMap: Record<string, { count: number; total: number }> = {};
            uniqueUnbilledOrders.forEach(o => {
                if (parseFloat(o.discount_amount) > 0) {
                    const reason = o.discount_reason || 'Manual Discount';
                    if (!discountReasonMap[reason]) discountReasonMap[reason] = { count: 0, total: 0 };
                    discountReasonMap[reason].count += 1;
                    discountReasonMap[reason].total += parseFloat(o.discount_amount) || 0;
                }
            });
            const topDiscountReasons = Object.entries(discountReasonMap)
                .map(([reason, v]) => ({ reason, count: v.count, total: Math.round(v.total) }))
                .sort((a, b) => b.total - a.total)
                .slice(0, 5);

            // ── Kitchen Metrics ───────────────────────────────────────────────────
            let totalPrepTimeMin = 0;
            let prepTimeSamples = 0;
            preparingItems.forEach(item => {
                if (item.kot_printed_at && item.ready_at) {
                    const diff = (new Date(item.ready_at).getTime() - new Date(item.kot_printed_at).getTime()) / 60000;
                    if (diff > 0 && diff < 120) {
                        totalPrepTimeMin += diff;
                        prepTimeSamples++;
                    }
                }
            });
            const avgPrepTime = prepTimeSamples > 0 ? +(totalPrepTimeMin / prepTimeSamples).toFixed(1) : 0;

            const completedOrders = bills.filter(b => b.bill_status === 'SETTLED').length;
            const pendingOrders = uniqueUnbilledOrders.filter(o =>
                ['PENDING', 'CONFIRMED', 'PREPARING'].includes(o.status)
            ).length;

            // KOT ticket turnaround by department
            const deptKotMap: Record<string, { name: string; tickets: number; served: number; totalTurnMin: number; turnSamples: number }> = {};
            kotTickets.forEach(kt => {
                const deptName = kt.section_name || 'Main Kitchen';
                if (!deptKotMap[deptName]) deptKotMap[deptName] = { name: deptName, tickets: 0, served: 0, totalTurnMin: 0, turnSamples: 0 };
                deptKotMap[deptName].tickets += 1;
                if (kt.status === 'SERVED') deptKotMap[deptName].served += 1;
                if (kt.printed_at && kt.served_at) {
                    const diff = (new Date(kt.served_at).getTime() - new Date(kt.printed_at).getTime()) / 60000;
                    if (diff > 0 && diff < 180) {
                        deptKotMap[deptName].totalTurnMin += diff;
                        deptKotMap[deptName].turnSamples += 1;
                    }
                }
            });
            const departmentMetrics = Object.values(deptKotMap).map(d => ({
                name: d.name,
                totalTickets: d.tickets,
                servedTickets: d.served,
                avgTurnMin: d.turnSamples > 0 ? +(d.totalTurnMin / d.turnSamples).toFixed(1) : 0,
            }));

            // Peak hour (hour with most orders)
            let peakHour = '—';
            let peakOrders = 0;
            Object.entries(hourlyMap).forEach(([h, v]) => {
                if (v.orders > peakOrders) {
                    peakOrders = v.orders;
                    peakHour = hourLabel(parseInt(h));
                }
            });

            // ── Assemble Response ─────────────────────────────────────────────────
            return res.json({
                success: true,
                data: {
                    kpis: {
                        totalRevenue: Math.round(totalRevenue),
                        billedRevenue: Math.round(billedRevenue),
                        unbilledRevenue: Math.round(unbilledRevenue),
                        netRevenue: Math.round(netRevenue),
                        totalTax: Math.round(totalTax),
                        totalSubtotal: Math.round(totalSubtotal),
                        totalOrders,
                        totalBills: bills.length,
                        billedOrders: billedOrderCount,
                        printedOrders: printedOrderCount,
                        unbilledOrders: unbilledOrderCount,
                        avgOrderValue: Math.round(avgOrderValue),
                        tableTurnover,
                        totalDiscount: Math.round(totalDiscount),
                        totalCovers,
                        revenuePerCover,
                        peakHour,
                    },
                    comparison,
                    orderTypeBreakdown,
                    hourlyTrend: hourlyData,
                    dailySales,
                    topItems,
                    bottomItems,
                    categoryBreakdown,
                    paymentMethods,
                    staffLeaderboard,
                    cancellations: {
                        totalCancelledQty: Math.round(totalCancelledQty),
                        totalCancelledValue: Math.round(totalCancelledValue),
                        cancelRate,
                        topReasons: topCancelReasons,
                        topItems: topCancelledItems,
                    },
                    discounts: {
                        totalDiscount: Math.round(totalDiscount),
                        discountRate,
                        ordersWithDiscount: ordersWithDiscount.length,
                        topReasons: topDiscountReasons,
                    },
                    kitchen: {
                        avgPrepTimeMin: avgPrepTime,
                        completedOrders,
                        pendingOrders,
                        activelyPreparing: preparingItems.length,
                        departmentMetrics,
                    },
                },
            });
        } catch (err: any) {
            console.error('❌ analyticsController.getSummary error:', err);
            return res.status(500).json({ success: false, error: err.message || 'Server error' });
        }
    },
};
