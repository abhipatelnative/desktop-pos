import { Request, Response } from 'express';
import { supabase } from '../config/database';

// Helper function to batch arrays
const batchArray = <T,>(array: T[], batchSize: number): T[][] => {
    const batches: T[][] = [];
    for (let i = 0; i < array.length; i += batchSize) {
        batches.push(array.slice(i, i + batchSize));
    }
    return batches;
};

const BATCH_SIZE = 100;

// Use UTC so report dates match database (Supabase stores timestamps in UTC).
// "26 Feb" in report = only bills with created_at on 26 Feb in UTC.
const getLocalDayRange = (startDate: string, endDate: string) => {
    return {
        start: `${startDate}T00:00:00.000Z`,
        end: `${endDate}T23:59:59.999Z`
    };
};

// Group by UTC date (YYYY-MM-DD) so report matches DB date.
const getISTDateKey = (isoString: string | null | undefined) => {
    if (!isoString) return 'Unknown';
    try {
        const date = new Date(isoString);
        return date.toISOString().split('T')[0];
    } catch (e) {
        return 'Unknown';
    }
};

export const reportController = {
    // Get general sales report data (settled bills) - FULL VERSION WITH ALL DETAILS
    getReportData: async (req: Request, res: Response) => {
        const { restaurantId } = req.params;
        // Support both GET (query) and POST (body) for sales report
        const params = Object.keys(req.body || {}).length ? req.body : req.query;
        const { start_date, end_date, page = 1, limit = 20, payment_method } = params as Record<string, any>;

        try {
            console.log('📈 getReportData called:', { restaurantId, start_date, end_date, page, limit, payment_method });

            if (!start_date || !end_date) {
                return res.status(400).json({
                    success: false,
                    error: 'start_date and end_date are required'
                });
            }

            const startDate = String(start_date);
            const endDate = String(end_date);
            const pageNum = parseInt(String(page), 10);
            const limitNum = parseInt(String(limit), 10);
            const offset = (pageNum - 1) * limitNum;

            // Step 1: Get ALL bills for the period
            let allBillsForPeriod: any[] = [];
            let billPage = 0;
            const pageSize = 1000;
            let hasMore = true;

            while (hasMore) {
                const range = getLocalDayRange(startDate, endDate);
                const { data: bills, error: billsError } = await supabase
                    .from('pos_bills')
                    .select('id, order_id, bill_number, invoice_number, subtotal, discount_amount, tax_breakdown, total_amount, created_at, table_number, bill_status, billed_by')
                    .eq('restaurant_id', restaurantId)
                    .in('bill_status', ['SETTLED', 'PAID', 'PRINTED', 'PENDING'])
                    .gte('created_at', range.start)
                    .lte('created_at', range.end)
                    .order('created_at', { ascending: true })
                    .range(billPage * pageSize, (billPage + 1) * pageSize - 1);

                if (billsError) throw billsError;

                if (bills && bills.length > 0) {
                    allBillsForPeriod.push(...bills);
                    hasMore = bills.length === pageSize;
                    billPage++;
                    console.log(`📑 getReportData - Fetched batch ${billPage}, items: ${bills.length}, total so far: ${allBillsForPeriod.length}`);
                } else {
                    hasMore = false;
                }
            }

            console.log(`📊 getReportData - Total bills found for period: ${allBillsForPeriod.length}`);

            // Step 2: Fetch ALL payments for filtering and summary
            const range = getLocalDayRange(startDate, endDate);
            let periodPayments: any[] = [];
            let paymentPage = 0;
            const pmPageSize = 1000;
            let hasMorePayments = true;

            while (hasMorePayments) {
                const { data: payments, error: periodPayError } = await supabase
                    .from('pos_payments')
                    .select('bill_id, payment_method, amount, created_at')
                    .eq('restaurant_id', restaurantId)
                    .gte('created_at', range.start)
                    .lte('created_at', range.end)
                    .range(paymentPage * pmPageSize, (paymentPage + 1) * pmPageSize - 1);

                if (periodPayError) throw periodPayError;

                if (payments && payments.length > 0) {
                    periodPayments.push(...payments);
                    hasMorePayments = payments.length === pmPageSize;
                    paymentPage++;
                    console.log(`💰 getReportData - Fetched payment batch ${paymentPage}, items: ${payments.length}, total so far: ${periodPayments.length}`);
                } else {
                    hasMorePayments = false;
                }
            }

            console.log(`📊 getReportData - Total payments found for period: ${periodPayments.length}`);

            // Apply payment method filter if provided
            let filteredBills = allBillsForPeriod;
            if (payment_method && payment_method !== 'all') {
                const billsWithMethod = new Set((periodPayments || []).filter(p => p.payment_method === payment_method).map(p => p.bill_id));
                filteredBills = allBillsForPeriod.filter(b => billsWithMethod.has(b.id));
            }

            // Calculate totals and aggregations
            let totalAmount = 0;
            let totalDiscount = 0;
            let totalCGST = 0;
            let totalSGST = 0;
            let totalGrandTotal = 0;
            const dayWiseMap = new Map<string, any>();
            const paymentMethodsSummary = new Map<string, number>();

            // Payment summary and day-wise payment breakdown
            (periodPayments || []).forEach(pay => {
                if (payment_method && payment_method !== 'all' && pay.payment_method !== payment_method) return;

                const method = pay.payment_method?.toUpperCase() || 'CASH';
                const amt = pay.amount || 0;
                const dateKey = getISTDateKey(pay.created_at);
                if (!dayWiseMap.has(dateKey)) {
                    dayWiseMap.set(dateKey, {
                        date: dateKey, billCount: 0, subtotal: 0, discount: 0,
                        totalTax: 0, totalAmount: 0, cgst: 0, sgst: 0,
                        cash: 0, card: 0, others: 0, invoiceNumbers: []
                    });
                }
                const day = dayWiseMap.get(dateKey);
                paymentMethodsSummary.set(method, (paymentMethodsSummary.get(method) || 0) + amt);
                if (method === 'CASH') day.cash += amt;
                else if (method === 'CARD' || method === 'UPI') day.card += amt;
                else day.others += amt;
            });

            // Bill totals and day-wise counts
            filteredBills.forEach(bill => {
                const subtotal = parseFloat(bill.subtotal) || 0;
                const discount = parseFloat(bill.discount_amount) || 0;
                const grandTotal = parseFloat(bill.total_amount) || 0;

                totalAmount += subtotal;
                totalDiscount += discount;
                totalGrandTotal += grandTotal;

                const dateKey = getISTDateKey(bill.created_at);
                if (!dayWiseMap.has(dateKey)) {
                    dayWiseMap.set(dateKey, {
                        date: dateKey, billCount: 0, subtotal: 0, discount: 0,
                        totalTax: 0, totalAmount: 0, cgst: 0, sgst: 0,
                        cash: 0, card: 0, others: 0, invoiceNumbers: []
                    });
                }
                const day = dayWiseMap.get(dateKey);
                day.billCount++;
                day.subtotal += subtotal;
                day.discount += discount;
                day.totalAmount += grandTotal;
                const invNum = bill.invoice_number || bill.bill_number || '';
                if (invNum) day.invoiceNumbers.push(invNum);

                if (bill.tax_breakdown && Array.isArray(bill.tax_breakdown)) {
                    bill.tax_breakdown.forEach((tax: any) => {
                        const taxName = (tax.name || tax.title || '').toUpperCase();
                        const amt = parseFloat(tax.amount) || 0;
                        if (taxName.includes('CGST')) {
                            totalCGST += amt;
                            day.cgst += amt;
                            day.totalTax += amt;
                        } else if (taxName.includes('SGST')) {
                            totalSGST += amt;
                            day.sgst += amt;
                            day.totalTax += amt;
                        }
                    });
                }
            });

            console.log(`📊 getReportData - Grouped into ${dayWiseMap.size} days. Keys: ${Array.from(dayWiseMap.keys()).join(', ')}`);

            // Get top items summary (limited to first 500 orders for performance)
            let itemsSummary: any[] = [];
            const orderIdsForItems = filteredBills.map(b => b.order_id).filter(id => id).slice(0, 500);
            if (orderIdsForItems.length > 0) {
                const itemBatches = batchArray(orderIdsForItems, BATCH_SIZE);
                const itemAggMap = new Map<string, any>();
                for (const batch of itemBatches) {
                    const { data: batchItems } = await supabase
                        .from('pos_order_items')
                        .select('item_name, quantity, total_amount')
                        .in('order_id', batch);
                    if (batchItems) {
                        batchItems.forEach(item => {
                            const name = item.item_name || 'Unknown';
                            if (!itemAggMap.has(name)) itemAggMap.set(name, { name, quantity: 0, revenue: 0 });
                            const entry = itemAggMap.get(name);
                            entry.quantity += parseFloat(item.quantity) || 0;
                            entry.revenue += parseFloat(item.total_amount) || 0;
                        });
                    }
                }
                itemsSummary = Array.from(itemAggMap.values()).sort((a, b) => b.revenue - a.revenue).slice(0, 100);
            }

            // Step 3: Paginate filtered results
            const totalRecords = filteredBills.length;
            const totalPages = Math.ceil(totalRecords / limitNum);
            const paginatedBills = filteredBills.slice(offset, offset + limitNum);

            const billIdList = paginatedBills.map(b => b.id);
            const orderIdList = paginatedBills.map(b => b.order_id).filter(id => id);

            // Fetch details for paginated bills
            let allBills: any[] = [];
            let allPayments: any[] = [];
            let allOrders: any[] = [];
            let allOrderItems: any[] = [];

            if (billIdList.length > 0) {
                const billBatches = batchArray(billIdList, BATCH_SIZE);
                for (const batch of billBatches) {
                    const { data: bills } = await supabase.from('pos_bills').select('*').in('id', batch);
                    if (bills) allBills.push(...bills);
                    const { data: payments } = await supabase.from('pos_payments').select('*').in('bill_id', batch);
                    if (payments) allPayments.push(...payments);
                }
            }

            if (orderIdList.length > 0) {
                const orderBatches = batchArray(orderIdList, BATCH_SIZE);
                for (const batch of orderBatches) {
                    const { data: orders } = await supabase.from('pos_orders').select('*').in('id', batch);
                    if (orders) allOrders.push(...orders);
                    const { data: items } = await supabase.from('pos_order_items').select('*').in('order_id', batch);
                    if (items) allOrderItems.push(...items);
                }
            }

            // Fetch table/area info
            const { data: allTables } = await supabase.from('restaurant_tables').select('id, table_number, area_id').eq('restaurant_id', restaurantId);
            const areaIds = [...new Set((allTables || []).map(t => t.area_id).filter(id => id))];
            let allAreas: any[] = [];
            if (areaIds.length > 0) {
                const { data: areas } = await supabase.from('restaurant_areas').select('id, name').in('id', areaIds);
                if (areas) allAreas.push(...areas);
            }

            // Fetch user info for created_by, captain_id, and billed_by
            const createdByIds = [...new Set(allOrders.map(o => o.created_by).filter(id => id))];
            const captainIds = [...new Set(allOrders.map(o => o.captain_id).filter(id => id))];
            const billedByIds = [...new Set(allBills.map(b => b.billed_by).filter(id => id))];
            const allUserIds = [...new Set([...createdByIds, ...captainIds, ...billedByIds])];

            let usersMap = new Map<string, string>();
            if (allUserIds.length > 0) {
                const userBatches = batchArray(allUserIds, BATCH_SIZE);
                for (const batch of userBatches) {
                    const { data: users } = await supabase
                        .from('users')
                        .select('id, first_name, last_name')
                        .in('id', batch);

                    if (users) {
                        users.forEach((u: any) => {
                            const fullName = `${u.first_name || ''} ${u.last_name || ''}`.trim();
                            usersMap.set(u.id, fullName || 'Unknown');
                        });
                    }
                }
            }

            // Maps for lookup
            const paymentsMap = new Map();
            allPayments.forEach(p => { if (!paymentsMap.has(p.bill_id)) paymentsMap.set(p.bill_id, []); paymentsMap.get(p.bill_id).push(p); });
            const ordersMap = new Map(allOrders.map(o => [o.id, o]));
            const itemsMap = new Map();
            allOrderItems.forEach(i => { if (!itemsMap.has(i.order_id)) itemsMap.set(i.order_id, []); itemsMap.get(i.order_id).push(i); });
            const tablesMap = new Map(allTables?.map(t => [t.id, t]));
            const tablesByNumMap = new Map(allTables?.map(t => [String(t.table_number), t]));
            const areasMap = new Map(allAreas.map(a => [a.id, a]));

            const transformedOrders = allBills.map(bill => {
                const order = ordersMap.get(bill.order_id) || {};
                let areaName = null;
                let tableNumber = bill.table_number || order.table_number;
                const tableRef = order.table_id ? tablesMap.get(order.table_id) : tablesByNumMap.get(String(tableNumber));
                if (tableRef && tableRef.area_id) areaName = areasMap.get(tableRef.area_id)?.name;

                const createdById = order.created_by;
                const captainId = order.captain_id;
                const billedById = bill.billed_by;

                const createdByName = createdById ? usersMap.get(createdById) || null : null;
                const assignedToName = (captainId ? usersMap.get(captainId) : null) || createdByName;
                const billedByName = billedById ? usersMap.get(billedById) || null : null;

                return {
                    ...order,
                    bill_number: bill.invoice_number || bill.bill_number,
                    table_number: tableNumber,
                    area_name: areaName,
                    subtotal: bill.subtotal,
                    tax_breakdown: bill.tax_breakdown,
                    cgst_amount: bill.cgst_amount,
                    sgst_amount: bill.sgst_amount,
                    service_charge: bill.service_charge,
                    discount_amount: bill.discount_amount,
                    total_amount: bill.total_amount,
                    created_at: bill.created_at,
                    created_by_name: createdByName,
                    assigned_to_name: assignedToName,
                    billed_by_name: billedByName,
                    pos_bills: [{ ...bill, pos_payments: paymentsMap.get(bill.id) || [] }],
                    pos_order_items: itemsMap.get(bill.order_id) || []
                };
            }).sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());

            res.json({
                success: true,
                data: {
                    orders: transformedOrders,
                    totals: {
                        totalOrders: totalRecords,
                        totalAmount: parseFloat(totalAmount.toFixed(2)),
                        totalDiscount: parseFloat(totalDiscount.toFixed(2)),
                        totalCGST: parseFloat(totalCGST.toFixed(2)),
                        totalSGST: parseFloat(totalSGST.toFixed(2)),
                        totalGrandTotal: parseFloat(totalGrandTotal.toFixed(2))
                    },
                    pagination: { page: pageNum, limit: limitNum, totalPages, totalRecords },
                    summary: {
                        dayWise: Array.from(dayWiseMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
                        paymentMethods: Array.from(paymentMethodsSummary.entries()).map(([method, amount]) => ({ method, amount })),
                        topItems: itemsSummary
                    }
                }
            });

        } catch (error: any) {
            console.error('❌ Report error:', error);
            res.status(500).json({ success: false, error: error.message || 'Internal server error' });
        }
    },

    // Get item-wise sales report grouped by category
    getItemReportData: async (req: Request, res: Response) => {
        const { restaurantId } = req.params;
        const { start_date, end_date } = req.query;

        try {
            if (!start_date || !end_date) {
                return res.status(400).json({
                    success: false,
                    error: 'start_date and end_date are required'
                });
            }

            const startDate = start_date as string;
            const endDate = end_date as string;
            const range = getLocalDayRange(startDate, endDate);
            const startedAt = Date.now();

            // Step 1: Try DB-side aggregation (RPC) first for speed.
            // If function is unavailable, fall back to paged query path.
            let allItems: any[] = [];
            let usedRpc = false;
            const { data: rpcRows, error: rpcError } = await supabase.rpc('get_item_report_rows', {
                p_restaurant_id: restaurantId,
                p_start: range.start,
                p_end: range.end
            });

            if (!rpcError && Array.isArray(rpcRows)) {
                usedRpc = true;
                allItems = rpcRows.map((row: any) => ({
                    item_id: row.item_id,
                    item_name: row.item_name,
                    variant_id: row.variant_id,
                    variant_name: row.variant_name,
                    quantity: row.quantity,
                    line_total: row.amount
                }));
            } else {
                if (rpcError) {
                    console.warn('Item Report RPC unavailable, using fallback query:', rpcError.message || rpcError);
                }

                let lastItemId: string | null = null;
                const pageSize = 1000;
                while (true) {
                    let query = supabase
                        .from('pos_order_items')
                        .select(`
                            id,
                            item_id,
                            item_name,
                            variant_id,
                            variant_name,
                            quantity,
                            line_total,
                            pos_orders!inner(id)
                        `)
                        .eq('pos_orders.restaurant_id', restaurantId)
                        .gte('pos_orders.created_at', range.start)
                        .lte('pos_orders.created_at', range.end)
                        .or('is_cancelled.eq.false,is_cancelled.is.null')
                        .order('id', { ascending: true })
                        .limit(pageSize);

                    if (lastItemId) {
                        query = query.gt('id', lastItemId);
                    }

                    const { data: batchItems, error: itemsError } = await query;

                    if (itemsError) {
                        console.error('Item Report items query error:', itemsError);
                        throw itemsError;
                    }

                    if (!batchItems || batchItems.length === 0) {
                        break;
                    }

                    allItems.push(...batchItems);
                    lastItemId = batchItems[batchItems.length - 1].id;

                    if (batchItems.length < pageSize) {
                        break;
                    }
                }
            }

            if (!allItems.length) {
                return res.json({ success: true, data: { categories: [], grandTotalQuantity: 0, grandTotalAmount: 0 } });
            }

            // Step 2: Fetch menu/category mappings without large IN-lists to avoid 414 URI errors.
            const [menuItemsResult, categoriesResult] = await Promise.all([
                supabase
                    .from('menu_items')
                    .select('id, category_id')
                    .eq('restaurant_id', restaurantId),
                supabase
                    .from('menu_categories')
                    .select('id, name')
                    .eq('restaurant_id', restaurantId)
            ]);

            if (menuItemsResult.error) throw menuItemsResult.error;
            if (categoriesResult.error) throw categoriesResult.error;

            const menuItems = menuItemsResult.data || [];
            const categories = categoriesResult.data || [];

            const categoryMap = new Map<string, string>((categories || []).map(c => [c.id, c.name]));
            const itemCategoryMap = new Map<string, string>((menuItems || []).map(i => [i.id, i.category_id]));

            // Step 3: Group and aggregate items.
            const reportMap = new Map<string, {
                categoryName: string,
                categoryId: string,
                items: Map<string, {
                    name: string,
                    quantity: number,
                    amount: number,
                    itemId: string,
                    variantName: string | null
                }>,
                totalQuantity: number,
                totalAmount: number
            }>();

            allItems.forEach(item => {
                const categoryId = itemCategoryMap.get(item.item_id) || 'OTHER';
                const categoryName = categoryMap.get(categoryId) || 'Other';

                if (!reportMap.has(categoryId)) {
                    reportMap.set(categoryId, {
                        categoryName,
                        categoryId,
                        items: new Map(),
                        totalQuantity: 0,
                        totalAmount: 0
                    });
                }

                const catGroup = reportMap.get(categoryId)!;
                const itemKey = `${item.item_id}_${item.variant_id || 'v'}`;

                if (!catGroup.items.has(itemKey)) {
                    catGroup.items.set(itemKey, {
                        name: item.item_name,
                        quantity: 0,
                        amount: 0,
                        itemId: item.item_id,
                        variantName: item.variant_name || null
                    });
                }

                const quantity = Number(item.quantity || 0);
                const amount = Number(item.line_total || 0);

                const itemData = catGroup.items.get(itemKey)!;
                itemData.quantity += quantity;
                itemData.amount += amount;

                catGroup.totalQuantity += quantity;
                catGroup.totalAmount += amount;
            });

            // Step 4: Convert maps to sorted array.
            const finalData = Array.from(reportMap.values())
                .map(cat => ({
                    categoryName: cat.categoryName,
                    categoryId: cat.categoryId,
                    items: Array.from(cat.items.values())
                        .map(i => ({
                            ...i,
                            displayName: i.variantName ? `${i.name} (${i.variantName})` : i.name,
                            avgPrice: i.quantity > 0 ? i.amount / i.quantity : 0
                        }))
                        .sort((a, b) => b.quantity - a.quantity),
                    totalQuantity: cat.totalQuantity,
                    totalAmount: cat.totalAmount
                }))
                .sort((a, b) => b.totalAmount - a.totalAmount);

            console.log(
                `Item Report optimized: rows=${allItems.length}, categories=${finalData.length}, rpc=${usedRpc}, elapsed_ms=${Date.now() - startedAt}`
            );

            res.json({
                success: true,
                data: {
                    categories: finalData,
                    grandTotalQuantity: finalData.reduce((sum, c) => sum + c.totalQuantity, 0),
                    grandTotalAmount: finalData.reduce((sum, c) => sum + c.totalAmount, 0)
                }
            });

        } catch (error: any) {
            console.error('Item Report error:', error);
            res.status(500).json({ success: false, error: error.message || 'Failed to fetch item report' });
        }
    },
    // Get Order Summary Report - Payment method wise breakdown
    getOrderSummaryReport: async (req: Request, res: Response) => {
        const { restaurantId } = req.params;
        const { start_date, end_date } = req.query;

        try {
            console.log('📊 getOrderSummaryReport called:', { restaurantId, start_date, end_date });

            if (!start_date || !end_date) {
                return res.status(400).json({
                    success: false,
                    error: 'start_date and end_date are required'
                });
            }

            const startDate = start_date as string;
            const endDate = end_date as string;

            // Step 1: Get all payments for the period directly from pos_payments
            const range = getLocalDayRange(startDate, endDate);
            let payments: any[] = [];
            let paySumPage = 0;
            const paySumPageSize = 1000;
            let hasMorePaySum = true;

            while (hasMorePaySum) {
                const { data: batchPayments, error: paymentsError } = await supabase
                    .from('pos_payments')
                    .select(`
                        id,
                        bill_id,
                        payment_method,
                        amount,
                        status,
                        created_at,
                        pos_bills!inner (
                            id,
                            order_id,
                            bill_number,
                            invoice_number,
                            total_amount,
                            bill_status,
                            is_part_payment
                        )
                    `)
                    .eq('restaurant_id', restaurantId)
                    .eq('status', 'SUCCESS')
                    .gte('created_at', range.start)
                    .lte('created_at', range.end)
                    .range(paySumPage * paySumPageSize, (paySumPage + 1) * paySumPageSize - 1);

                if (paymentsError) throw paymentsError;

                if (batchPayments && batchPayments.length > 0) {
                    payments.push(...batchPayments);
                    hasMorePaySum = batchPayments.length === paySumPageSize;
                    paySumPage++;
                } else {
                    hasMorePaySum = false;
                }
            }

            // Step 2: Get unique order counts
            const orderIds = new Set<string>();
            const billIds = new Set<string>();

            (payments || []).forEach(payment => {
                const bill = payment.pos_bills as any;
                if (bill?.order_id) {
                    orderIds.add(bill.order_id);
                }
                if (payment.bill_id) {
                    billIds.add(payment.bill_id);
                }
            });

            // Step 3: Build payment method breakdown
            const paymentBreakdown: Record<string, {
                count: number;         // Number of payments
                orderCount: number;    // Number of unique orders
                billCount: number;     // Number of unique bills
                amount: number;        // Total amount
                orderIds: Set<string>; // Track unique orders
                billIds: Set<string>;  // Track unique bills
            }> = {};

            // Normalize payment methods
            const normalizePaymentMethod = (method: string): string => {
                const upperMethod = (method || 'CASH').toUpperCase();
                if (upperMethod === 'GOOGLE_PAY' || upperMethod === 'GOOGLEPAY' || upperMethod === 'G_PAY') {
                    return 'GPAY';
                } else if (upperMethod === 'PHONEPE' || upperMethod === 'PAYTM') {
                    return 'UPI';
                } else if (upperMethod === 'CREDIT_CARD' || upperMethod === 'DEBIT_CARD') {
                    return 'CARD';
                } else if (['CASH', 'UPI', 'GPAY', 'CARD'].includes(upperMethod)) {
                    return upperMethod;
                }
                return 'OTHER';
            };

            (payments || []).forEach(payment => {
                const normalizedMethod = normalizePaymentMethod(payment.payment_method);
                const amount = parseFloat(payment.amount) || 0;
                const bill = payment.pos_bills as any;
                const orderId = bill?.order_id;
                const billId = payment.bill_id;

                if (!paymentBreakdown[normalizedMethod]) {
                    paymentBreakdown[normalizedMethod] = {
                        count: 0,
                        orderCount: 0,
                        billCount: 0,
                        amount: 0,
                        orderIds: new Set(),
                        billIds: new Set()
                    };
                }

                paymentBreakdown[normalizedMethod].count += 1;
                paymentBreakdown[normalizedMethod].amount += amount;

                if (orderId) {
                    paymentBreakdown[normalizedMethod].orderIds.add(orderId);
                }
                if (billId) {
                    paymentBreakdown[normalizedMethod].billIds.add(billId);
                }
            });

            // Step 4: Calculate totals and convert to array
            let totalPayments = 0;
            let totalAmount = 0;

            const paymentMethods = Object.entries(paymentBreakdown).map(([method, data]) => {
                totalPayments += data.count;
                totalAmount += data.amount;

                return {
                    method,
                    paymentCount: data.count,
                    orderCount: data.orderIds.size,
                    billCount: data.billIds.size,
                    amount: parseFloat(data.amount.toFixed(2))
                };
            }).sort((a, b) => b.amount - a.amount);

            // Add percentage to each
            paymentMethods.forEach(pm => {
                (pm as any).percentage = totalAmount > 0
                    ? parseFloat(((pm.amount / totalAmount) * 100).toFixed(2))
                    : 0;
            });

            // Step 5: Get part payment statistics
            const partPaymentOrders = new Set<string>();
            const billToOrderMap = new Map<string, string>();

            (payments || []).forEach(payment => {
                const bill = payment.pos_bills as any;
                if (bill?.order_id) {
                    billToOrderMap.set(payment.bill_id, bill.order_id);
                }
            });

            // Check which bills have multiple payments (part payments)
            const billPaymentCounts = new Map<string, number>();
            (payments || []).forEach(payment => {
                const count = billPaymentCounts.get(payment.bill_id) || 0;
                billPaymentCounts.set(payment.bill_id, count + 1);
            });

            billPaymentCounts.forEach((count, billId) => {
                if (count > 1) {
                    const orderId = billToOrderMap.get(billId);
                    if (orderId) {
                        partPaymentOrders.add(orderId);
                    }
                }
            });

            res.json({
                success: true,
                data: {
                    summary: {
                        totalOrders: orderIds.size,
                        totalBills: billIds.size,
                        totalPayments,
                        totalAmount: parseFloat(totalAmount.toFixed(2)),
                        partPaymentOrders: partPaymentOrders.size
                    },
                    paymentMethods,
                    period: {
                        startDate,
                        endDate
                    }
                }
            });

        } catch (error: any) {
            console.error('❌ Order Summary Report error:', error);
            res.status(500).json({ success: false, error: error.message || 'Failed to fetch order summary report' });
        }
    },

    // ============================================
    // OPTIMIZED REPORT ENDPOINTS (Fast aggregation)
    // ============================================

    /**
     * Get Report Summary - Single endpoint for Summary, Payment, and DayWise reports.
     * Fetches only minimal columns from pos_bills + pos_payments and aggregates server-side.
     * Reduces 20+ queries down to 2 paginated loops.
     */
    getReportSummary: async (req: Request, res: Response) => {
        const { restaurantId } = req.params;
        const { start_date, end_date, payment_method } = req.query;

        try {
            if (!start_date || !end_date) {
                return res.status(400).json({ success: false, error: 'start_date and end_date are required' });
            }

            const startDate = start_date as string;
            const endDate = end_date as string;
            const range = getLocalDayRange(startDate, endDate);

            // Step 1: Fetch all bills (minimal columns only)
            let allBills: any[] = [];
            let billPage = 0;
            const pageSize = 1000;
            let hasMore = true;

            while (hasMore) {
                const { data: bills, error } = await supabase
                    .from('pos_bills')
                    .select('id, bill_number, invoice_number, subtotal, discount_amount, tax_breakdown, total_amount, created_at, bill_status, payment_status')
                    .eq('restaurant_id', restaurantId)
                    .in('bill_status', ['SETTLED', 'PAID', 'PRINTED', 'PENDING'])
                    .gte('created_at', range.start)
                    .lte('created_at', range.end)
                    .order('created_at', { ascending: true })
                    .range(billPage * pageSize, (billPage + 1) * pageSize - 1);

                if (error) throw error;
                if (bills && bills.length > 0) {
                    allBills.push(...bills);
                    hasMore = bills.length === pageSize;
                    billPage++;
                } else {
                    hasMore = false;
                }
            }

            // Step 2: Fetch payments by bill_id (not date range) to match bills correctly
            const billIds = allBills.map(b => b.id);
            let allPayments: any[] = [];

            if (billIds.length > 0) {
                const billIdBatches = batchArray(billIds, 200);
                for (const batch of billIdBatches) {
                    let payPage = 0;
                    let hasMorePay = true;

                    while (hasMorePay) {
                        const { data: payments, error } = await supabase
                            .from('pos_payments')
                            .select('bill_id, payment_method, amount, created_at')
                            .in('bill_id', batch)
                            .eq('status', 'SUCCESS')
                            .range(payPage * pageSize, (payPage + 1) * pageSize - 1);

                        if (error) throw error;
                        if (payments && payments.length > 0) {
                            allPayments.push(...payments);
                            hasMorePay = payments.length === pageSize;
                            payPage++;
                        } else {
                            hasMorePay = false;
                        }
                    }
                }
            }

            // Apply payment method filter
            let filteredBills = allBills;
            if (payment_method && payment_method !== 'all') {
                const billsWithMethod = new Set(
                    allPayments.filter(p => p.payment_method === payment_method).map(p => p.bill_id)
                );
                filteredBills = allBills.filter(b => billsWithMethod.has(b.id));
            }

            // Build payment lookup by bill_id
            const paymentsByBill = new Map<string, any[]>();
            allPayments.forEach(p => {
                if (!paymentsByBill.has(p.bill_id)) paymentsByBill.set(p.bill_id, []);
                paymentsByBill.get(p.bill_id)!.push(p);
            });

            // Aggregate everything in a single pass
            let totalAmount = 0, totalDiscount = 0, totalCGST = 0, totalSGST = 0, totalGrandTotal = 0;
            const dayWiseMap = new Map<string, any>();
            const paymentMethodsSummary = new Map<string, { amount: number; count: number }>();

            filteredBills.forEach(bill => {
                const subtotal = parseFloat(bill.subtotal) || 0;
                const discount = parseFloat(bill.discount_amount) || 0;
                const grandTotal = parseFloat(bill.total_amount) || 0;

                totalAmount += subtotal;
                totalDiscount += discount;
                totalGrandTotal += grandTotal;

                const dateKey = getISTDateKey(bill.created_at);
                if (!dayWiseMap.has(dateKey)) {
                    dayWiseMap.set(dateKey, {
                        date: dateKey, billCount: 0, subtotal: 0, discount: 0,
                        totalTax: 0, totalAmount: 0, cgst: 0, sgst: 0,
                        cash: 0, card: 0, others: 0, invoiceNumbers: [],
                        roundOff: 0
                    });
                }
                const day = dayWiseMap.get(dateKey);
                day.billCount++;
                day.subtotal += subtotal;
                day.discount += discount;
                day.totalAmount += grandTotal;

                const invNum = bill.invoice_number || bill.bill_number || '';
                if (invNum) day.invoiceNumbers.push(invNum);

                // Extract CGST/SGST from tax_breakdown
                if (bill.tax_breakdown && Array.isArray(bill.tax_breakdown)) {
                    bill.tax_breakdown.forEach((tax: any) => {
                        const taxName = (tax.name || tax.title || '').toUpperCase();
                        const amt = parseFloat(tax.amount) || 0;
                        if (taxName.includes('CGST')) {
                            totalCGST += amt;
                            day.cgst += amt;
                            day.totalTax += amt;
                        } else if (taxName.includes('SGST')) {
                            totalSGST += amt;
                            day.sgst += amt;
                            day.totalTax += amt;
                        }
                    });
                }

                // Add payment breakdown per day
                const billPayments = paymentsByBill.get(bill.id) || [];
                billPayments.forEach(pay => {
                    if (payment_method && payment_method !== 'all' && pay.payment_method !== payment_method) return;
                    const method = (pay.payment_method || 'CASH').toUpperCase();
                    const amt = pay.amount || 0;

                    // Day-wise payment
                    if (method === 'CASH') day.cash += amt;
                    else if (method === 'CARD' || method === 'UPI') day.card += amt;
                    else day.others += amt;

                    // Payment methods summary
                    if (!paymentMethodsSummary.has(method)) {
                        paymentMethodsSummary.set(method, { amount: 0, count: 0 });
                    }
                    const pmEntry = paymentMethodsSummary.get(method)!;
                    pmEntry.amount += amt;
                    pmEntry.count += 1;
                });
            });

            // Compute pending bills
            const pendingBills: any[] = [];
            let totalPending = 0;
            filteredBills.forEach(bill => {
                if (bill.payment_status === 'PENDING' || bill.payment_status === 'PARTIAL') {
                    const billPayments = paymentsByBill.get(bill.id) || [];
                    const paidAmount = billPayments.reduce((sum: number, p: any) => sum + (parseFloat(p.amount) || 0), 0);
                    const billTotal = parseFloat(bill.total_amount) || 0;
                    const pendingAmount = billTotal - paidAmount;
                    if (pendingAmount > 0) {
                        totalPending += pendingAmount;
                        pendingBills.push({
                            billNumber: bill.invoice_number || bill.bill_number || '-',
                            date: bill.created_at,
                            totalAmount: billTotal,
                            paidAmount: parseFloat(paidAmount.toFixed(2)),
                            pendingAmount: parseFloat(pendingAmount.toFixed(2)),
                            status: bill.payment_status
                        });
                    }
                }
            });

            res.json({
                success: true,
                data: {
                    totals: {
                        totalOrders: filteredBills.length,
                        totalAmount: parseFloat(totalAmount.toFixed(2)),
                        totalDiscount: parseFloat(totalDiscount.toFixed(2)),
                        totalCGST: parseFloat(totalCGST.toFixed(2)),
                        totalSGST: parseFloat(totalSGST.toFixed(2)),
                        totalGrandTotal: parseFloat(totalGrandTotal.toFixed(2))
                    },
                    summary: {
                        dayWise: Array.from(dayWiseMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
                        paymentMethods: Array.from(paymentMethodsSummary.entries()).map(([method, data]) => ({
                            method,
                            amount: parseFloat(data.amount.toFixed(2)),
                            count: data.count
                        })),
                        pendingBills,
                        totalPending: parseFloat(totalPending.toFixed(2))
                    }
                }
            });

        } catch (error: any) {
            console.error('❌ Report Summary error:', error);
            res.status(500).json({ success: false, error: error.message || 'Internal server error' });
        }
    },

    /**
     * Get GST Report - Paginated bill-level tax details with pre-computed totals.
     * Only fetches bills + payments (for payment method display). No orders/items/tables/users.
     */
    getGSTReport: async (req: Request, res: Response) => {
        const { restaurantId } = req.params;
        const { start_date, end_date, page = '1', limit = '50', payment_method } = req.query;

        try {
            if (!start_date || !end_date) {
                return res.status(400).json({ success: false, error: 'start_date and end_date are required' });
            }

            const startDate = start_date as string;
            const endDate = end_date as string;
            const pageNum = parseInt(page as string, 10);
            const limitNum = parseInt(limit as string, 10);
            const range = getLocalDayRange(startDate, endDate);

            // Step 1: Fetch ALL bills (minimal columns) for totals computation
            let allBills: any[] = [];
            let billPage = 0;
            const pageSize = 1000;
            let hasMore = true;

            while (hasMore) {
                const { data: bills, error } = await supabase
                    .from('pos_bills')
                    .select('id, order_id, bill_number, invoice_number, subtotal, discount_amount, service_charge, tax_breakdown, total_amount, created_at, bill_status, order_type, payment_status')
                    .eq('restaurant_id', restaurantId)
                    .in('bill_status', ['SETTLED', 'PAID', 'PRINTED', 'PENDING'])
                    .gte('created_at', range.start)
                    .lte('created_at', range.end)
                    .order('created_at', { ascending: true })
                    .range(billPage * pageSize, (billPage + 1) * pageSize - 1);

                if (error) throw error;
                if (bills && bills.length > 0) {
                    allBills.push(...bills);
                    hasMore = bills.length === pageSize;
                    billPage++;
                } else {
                    hasMore = false;
                }
            }

            // Step 2: Fetch payments by bill_id (not date range) to match bills correctly
            const billIds = allBills.map(b => b.id);
            let allPayments: any[] = [];

            if (billIds.length > 0) {
                const billIdBatches = batchArray(billIds, 200);
                for (const batch of billIdBatches) {
                    let payPage = 0;
                    let hasMorePay = true;

                    while (hasMorePay) {
                        const { data: payments, error } = await supabase
                            .from('pos_payments')
                            .select('bill_id, payment_method, amount')
                            .in('bill_id', batch)
                            .eq('status', 'SUCCESS')
                            .range(payPage * pageSize, (payPage + 1) * pageSize - 1);

                        if (error) throw error;
                        if (payments && payments.length > 0) {
                            allPayments.push(...payments);
                            hasMorePay = payments.length === pageSize;
                            payPage++;
                        } else {
                            hasMorePay = false;
                        }
                    }
                }
            }

            // Payment method filter
            let filteredBills = allBills;
            if (payment_method && payment_method !== 'all') {
                const billsWithMethod = new Set(
                    allPayments.filter(p => p.payment_method === payment_method).map(p => p.bill_id)
                );
                filteredBills = allBills.filter(b => billsWithMethod.has(b.id));
            }

            // Build payment methods lookup per bill
            const paymentsByBill = new Map<string, Set<string>>();
            allPayments.forEach(p => {
                if (!paymentsByBill.has(p.bill_id)) paymentsByBill.set(p.bill_id, new Set());
                if (p.payment_method) paymentsByBill.get(p.bill_id)!.add(p.payment_method);
            });

            // Compute totals in a single pass (over ALL filtered bills)
            let totalCGST = 0, totalSGST = 0, totalServiceCharge = 0, totalDiscount = 0, taxableAmount = 0, totalGrandTotal = 0;
            const byTaxTitle: Record<string, { title: string; type: string; rate: number; amount: number; count: number }> = {};
            const byDay: Record<string, any> = {};

            filteredBills.forEach(bill => {
                const subtotal = parseFloat(bill.subtotal) || 0;
                const discount = parseFloat(bill.discount_amount) || 0;
                const serviceCharge = parseFloat(bill.service_charge) || 0;
                const total = parseFloat(bill.total_amount) || 0;

                taxableAmount += subtotal;
                totalDiscount += discount;
                totalServiceCharge += serviceCharge;
                totalGrandTotal += total;

                let billCGST = 0, billSGST = 0;
                if (bill.tax_breakdown && Array.isArray(bill.tax_breakdown)) {
                    bill.tax_breakdown.forEach((tax: any) => {
                        const title = (tax.title || '').toUpperCase();
                        const amt = parseFloat(tax.amount) || 0;
                        if (title === 'CGST' || title.includes('CGST')) {
                            billCGST = amt;
                            totalCGST += amt;
                        } else if (title === 'SGST' || title.includes('SGST')) {
                            billSGST = amt;
                            totalSGST += amt;
                        }

                        if (tax.title) {
                            const key = title;
                            if (!byTaxTitle[key]) {
                                byTaxTitle[key] = { title: key, type: tax.type || '', rate: tax.rate || 0, amount: 0, count: 0 };
                            }
                            byTaxTitle[key].amount += amt;
                            byTaxTitle[key].count += 1;
                        }
                    });
                }

                // Day-wise aggregation for GST daily view
                const dateKey = getISTDateKey(bill.created_at);
                if (!byDay[dateKey]) {
                    byDay[dateKey] = {
                        date: dateKey, orders: 0, taxableAmount: 0, cgst: 0, sgst: 0,
                        serviceCharge: 0, discount: 0, totalTax: 0, totalAmount: 0
                    };
                }
                const day = byDay[dateKey];
                day.orders += 1;
                day.taxableAmount += subtotal;
                day.cgst += billCGST;
                day.sgst += billSGST;
                day.serviceCharge += serviceCharge;
                day.discount += discount;
                day.totalTax += (billCGST + billSGST);
                day.totalAmount += total;
            });

            // Paginate for order-level details
            const totalRecords = filteredBills.length;
            const totalPages = Math.ceil(totalRecords / limitNum);
            const offset = (pageNum - 1) * limitNum;
            const paginatedBills = filteredBills.slice(offset, offset + limitNum);

            // Build order details for the paginated page
            const orderDetails = paginatedBills.map(bill => {
                let billCGST = 0, billSGST = 0;
                if (bill.tax_breakdown && Array.isArray(bill.tax_breakdown)) {
                    bill.tax_breakdown.forEach((tax: any) => {
                        const title = (tax.title || '').toUpperCase();
                        if (title === 'CGST' || title.includes('CGST')) billCGST = parseFloat(tax.amount) || 0;
                        else if (title === 'SGST' || title.includes('SGST')) billSGST = parseFloat(tax.amount) || 0;
                    });
                }

                const methods = paymentsByBill.get(bill.id);
                const paymentMethod = methods && methods.size > 0 ? Array.from(methods).join(', ') : 'PENDING';
                const billNumber = bill.invoice_number || bill.bill_number || '';

                return {
                    billNumber,
                    date: bill.created_at,
                    subtotal: parseFloat(bill.subtotal) || 0,
                    discount: parseFloat(bill.discount_amount) || 0,
                    cgst: billCGST,
                    sgst: billSGST,
                    serviceCharge: parseFloat(bill.service_charge) || 0,
                    totalTax: billCGST + billSGST,
                    totalAmount: parseFloat(bill.total_amount) || 0,
                    paymentMethod,
                    taxBreakdown: bill.tax_breakdown || [],
                    orderType: (bill as any).order_type || 'DINE_IN',
                    status: (bill as any).bill_status || 'BILLED'
                };
            });

            res.json({
                success: true,
                data: {
                    totals: {
                        totalCGST: parseFloat(totalCGST.toFixed(2)),
                        totalSGST: parseFloat(totalSGST.toFixed(2)),
                        totalGST: parseFloat((totalCGST + totalSGST).toFixed(2)),
                        totalServiceCharge: parseFloat(totalServiceCharge.toFixed(2)),
                        totalDiscount: parseFloat(totalDiscount.toFixed(2)),
                        taxableAmount: parseFloat(taxableAmount.toFixed(2)),
                        totalGrandTotal: parseFloat(totalGrandTotal.toFixed(2)),
                        totalOrders: totalRecords
                    },
                    byTaxTitle: Object.values(byTaxTitle),
                    byDay: Object.values(byDay).sort((a, b) => a.date.localeCompare(b.date)),
                    orderDetails,
                    pagination: { page: pageNum, limit: limitNum, totalPages, totalRecords }
                }
            });

        } catch (error: any) {
            console.error('❌ GST Report error:', error);
            res.status(500).json({ success: false, error: error.message || 'Failed to fetch GST report' });
        }
    },

    /**
     * Get Day-Wise Report - Aggregated daily breakdown.
     * Returns one row per day with invoice range, bill count, amounts, tax, and payment splits.
     * Only 2 queries (bills + payments) instead of 20+.
     */
    getDayWiseReport: async (req: Request, res: Response) => {
        const { restaurantId } = req.params;
        const { start_date, end_date, payment_method } = req.query;

        try {
            if (!start_date || !end_date) {
                return res.status(400).json({ success: false, error: 'start_date and end_date are required' });
            }

            const startDate = start_date as string;
            const endDate = end_date as string;
            const range = getLocalDayRange(startDate, endDate);

            // Fetch bills (minimal columns)
            let allBills: any[] = [];
            let billPage = 0;
            const pageSize = 1000;
            let hasMore = true;

            while (hasMore) {
                const { data: bills, error } = await supabase
                    .from('pos_bills')
                    .select('id, bill_number, invoice_number, subtotal, discount_amount, tax_breakdown, total_amount, round_off, created_at, payment_status')
                    .eq('restaurant_id', restaurantId)
                    .in('bill_status', ['SETTLED', 'PAID', 'PRINTED', 'PENDING'])
                    .gte('created_at', range.start)
                    .lte('created_at', range.end)
                    .order('created_at', { ascending: true })
                    .range(billPage * pageSize, (billPage + 1) * pageSize - 1);

                if (error) throw error;
                if (bills && bills.length > 0) {
                    allBills.push(...bills);
                    hasMore = bills.length === pageSize;
                    billPage++;
                } else {
                    hasMore = false;
                }
            }

            // Fetch payments by bill_id (not by date range) to ensure we get ALL payments
            // for bills in the date range, even if the payment timestamp differs slightly
            const billIds = allBills.map(b => b.id);
            let allPayments: any[] = [];

            if (billIds.length > 0) {
                const billIdBatches = batchArray(billIds, 200);
                for (const batch of billIdBatches) {
                    let payPage = 0;
                    let hasMorePay = true;

                    while (hasMorePay) {
                        const { data: payments, error } = await supabase
                            .from('pos_payments')
                            .select('bill_id, payment_method, amount')
                            .in('bill_id', batch)
                            .eq('status', 'SUCCESS')
                            .range(payPage * pageSize, (payPage + 1) * pageSize - 1);

                        if (error) throw error;
                        if (payments && payments.length > 0) {
                            allPayments.push(...payments);
                            hasMorePay = payments.length === pageSize;
                            payPage++;
                        } else {
                            hasMorePay = false;
                        }
                    }
                }
            }

            // Apply payment filter
            let filteredBills = allBills;
            if (payment_method && payment_method !== 'all') {
                const billsWithMethod = new Set(
                    allPayments.filter(p => p.payment_method === payment_method).map(p => p.bill_id)
                );
                filteredBills = allBills.filter(b => billsWithMethod.has(b.id));
            }

            // Build payment lookup
            const paymentsByBill = new Map<string, any[]>();
            allPayments.forEach(p => {
                if (!paymentsByBill.has(p.bill_id)) paymentsByBill.set(p.bill_id, []);
                paymentsByBill.get(p.bill_id)!.push(p);
            });

            // Aggregate by day
            const dayMap = new Map<string, any>();
            const allPaymentMethodNames = new Set<string>();

            filteredBills.forEach(bill => {
                const dateKey = getISTDateKey(bill.created_at);
                if (!dayMap.has(dateKey)) {
                    dayMap.set(dateKey, {
                        date: dateKey,
                        invoiceNumbers: [],
                        billCount: 0,
                        myAmount: 0,
                        totalDiscount: 0,
                        netSales: 0,
                        totalTax: 0,
                        waivedOff: 0,
                        roundOff: 0,
                        totalSales: 0,
                        paymentBreakdown: {} as Record<string, number>
                    });
                }

                const day = dayMap.get(dateKey);
                const subtotal = parseFloat(bill.subtotal) || 0;
                const discount = parseFloat(bill.discount_amount) || 0;
                const total = parseFloat(bill.total_amount) || 0;
                const roundOff = parseFloat(bill.round_off) || 0;

                const invNum = bill.invoice_number || bill.bill_number || '';
                if (invNum) day.invoiceNumbers.push(invNum);

                day.billCount += 1;
                day.myAmount += subtotal;
                day.totalDiscount += discount;
                day.netSales += (subtotal - discount);
                day.roundOff += roundOff;
                day.totalSales += total;

                // Tax
                let billTax = 0;
                if (bill.tax_breakdown && Array.isArray(bill.tax_breakdown)) {
                    bill.tax_breakdown.forEach((tax: any) => {
                        const title = (tax.title || '').toUpperCase();
                        if (title === 'CGST' || title.includes('CGST') || title === 'SGST' || title.includes('SGST')) {
                            billTax += parseFloat(tax.amount) || 0;
                        }
                    });
                }
                day.totalTax += billTax;

                // Payments - track ALL methods dynamically
                const billPayments = paymentsByBill.get(bill.id) || [];
                billPayments.forEach(pay => {
                    const method = (pay.payment_method || 'OTHER').toUpperCase();
                    const amt = parseFloat(pay.amount) || 0;
                    allPaymentMethodNames.add(method);
                    day.paymentBreakdown[method] = (day.paymentBreakdown[method] || 0) + amt;
                });
            });

            const dayWiseArray = Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date));
            const paymentMethods = Array.from(allPaymentMethodNames).sort();

            // Compute totals
            const paymentTotals: Record<string, number> = {};
            paymentMethods.forEach(m => { paymentTotals[m] = 0; });

            const totals = dayWiseArray.reduce((acc, day) => {
                paymentMethods.forEach(m => {
                    paymentTotals[m] += (day.paymentBreakdown[m] || 0);
                });
                return {
                    billCount: acc.billCount + day.billCount,
                    myAmount: acc.myAmount + day.myAmount,
                    totalDiscount: acc.totalDiscount + day.totalDiscount,
                    netSales: acc.netSales + day.netSales,
                    totalTax: acc.totalTax + day.totalTax,
                    waivedOff: acc.waivedOff + day.waivedOff,
                    roundOff: acc.roundOff + day.roundOff,
                    totalSales: acc.totalSales + day.totalSales,
                    paymentBreakdown: paymentTotals
                };
            }, { billCount: 0, myAmount: 0, totalDiscount: 0, netSales: 0, totalTax: 0, waivedOff: 0, roundOff: 0, totalSales: 0, paymentBreakdown: paymentTotals });

            res.json({
                success: true,
                data: {
                    dayWise: dayWiseArray,
                    totals,
                    totalDays: dayWiseArray.length,
                    paymentMethods
                }
            });

        } catch (error: any) {
            console.error('❌ DayWise Report error:', error);
            res.status(500).json({ success: false, error: error.message || 'Failed to fetch day-wise report' });
        }
    },

    /**
     * Get GST Bills Report - Bills that have GST number (customer_gstin) filled.
     * Includes bills where is_gst_bill is true OR false, as long as customer_gstin has data.
     * Returns paginated list with full customer and bill info.
     */
    getGSTBillsReport: async (req: Request, res: Response) => {
        const { restaurantId } = req.params;
        const { start_date, end_date, page = '1', limit = '50', payment_method } = req.query;

        try {
            if (!start_date || !end_date) {
                return res.status(400).json({ success: false, error: 'start_date and end_date are required' });
            }

            const startDate = start_date as string;
            const endDate = end_date as string;
            const pageNum = parseInt(page as string, 10);
            const limitNum = parseInt(limit as string, 10);
            const range = getLocalDayRange(startDate, endDate);

            // Fetch all bills in range that have customer/GST info (is_gst_bill true or customer_name/customer_gstin present)
            let allBills: any[] = [];
            let billPage = 0;
            const pageSize = 1000;
            let hasMore = true;

            while (hasMore) {
                let query = supabase
                    .from('pos_bills')
                    .select(`
                        id, order_id, bill_number, invoice_number,
                        customer_name, customer_phone, customer_email, customer_address,
                        customer_gstin, is_gst_bill,
                        subtotal, discount_amount, service_charge, tax_breakdown, total_amount,
                        created_at, bill_status, order_type, table_number, payment_status
                    `)
                    .eq('restaurant_id', restaurantId)
                    .not('customer_gstin', 'is', null)
                    .neq('customer_gstin', '')
                    .in('bill_status', ['SETTLED', 'PAID', 'PRINTED', 'PENDING'])
                    .gte('created_at', range.start)
                    .lte('created_at', range.end)
                    .order('created_at', { ascending: false })
                    .range(billPage * pageSize, (billPage + 1) * pageSize - 1);

                const { data: bills, error } = await query;

                if (error) throw error;
                if (bills && bills.length > 0) {
                    allBills.push(...bills);
                    hasMore = bills.length === pageSize;
                    billPage++;
                } else {
                    hasMore = false;
                }
            }

            const billIds = allBills.map(b => b.id);
            let allPayments: any[] = [];

            if (billIds.length > 0) {
                const billIdBatches = batchArray(billIds, 200);
                for (const batch of billIdBatches) {
                    let payPage = 0;
                    let hasMorePay = true;
                    while (hasMorePay) {
                        const { data: payments, error } = await supabase
                            .from('pos_payments')
                            .select('bill_id, payment_method, amount')
                            .in('bill_id', batch)
                            .eq('status', 'SUCCESS')
                            .range(payPage * pageSize, (payPage + 1) * pageSize - 1);
                        if (error) throw error;
                        if (payments && payments.length > 0) {
                            allPayments.push(...payments);
                            hasMorePay = payments.length === pageSize;
                            payPage++;
                        } else {
                            hasMorePay = false;
                        }
                    }
                }
            }

            // Payment method filter
            let filteredBills = allBills;
            if (payment_method && payment_method !== 'all') {
                const billsWithMethod = new Set(
                    allPayments.filter((p: any) => p.payment_method === payment_method).map((p: any) => p.bill_id)
                );
                filteredBills = allBills.filter((b: any) => billsWithMethod.has(b.id));
            }

            const paymentsByBill = new Map<string, Set<string>>();
            allPayments.forEach((p: any) => {
                if (!paymentsByBill.has(p.bill_id)) paymentsByBill.set(p.bill_id, new Set());
                if (p.payment_method) paymentsByBill.get(p.bill_id)!.add(p.payment_method);
            });

            const totalRecords = filteredBills.length;
            const totalPages = Math.ceil(totalRecords / limitNum);
            const offset = (pageNum - 1) * limitNum;
            const paginatedBills = filteredBills.slice(offset, offset + limitNum);

            let totalAmount = 0;
            const billsList = paginatedBills.map((bill: any) => {
                const subtotal = parseFloat(bill.subtotal) || 0;
                const total = parseFloat(bill.total_amount) || 0;
                totalAmount += total;

                let cgst = 0, sgst = 0;
                if (bill.tax_breakdown && Array.isArray(bill.tax_breakdown)) {
                    bill.tax_breakdown.forEach((tax: any) => {
                        const title = (tax.title || '').toUpperCase();
                        const amt = parseFloat(tax.amount) || 0;
                        if (title.includes('CGST')) cgst = amt;
                        else if (title.includes('SGST')) sgst = amt;
                    });
                }

                const methods = paymentsByBill.get(bill.id);
                const paymentMethod = methods && methods.size > 0 ? Array.from(methods).join(', ') : 'PENDING';

                return {
                    id: bill.id,
                    billNumber: bill.invoice_number || bill.bill_number,
                    date: bill.created_at,
                    customerName: bill.customer_name || null,
                    customerPhone: bill.customer_phone || null,
                    customerEmail: bill.customer_email || null,
                    customerAddress: bill.customer_address || null,
                    gstNumber: bill.customer_gstin || null,
                    isGstBill: !!bill.is_gst_bill,
                    subtotal,
                    discount: parseFloat(bill.discount_amount) || 0,
                    serviceCharge: parseFloat(bill.service_charge) || 0,
                    cgst,
                    sgst,
                    totalTax: cgst + sgst,
                    totalAmount: total,
                    paymentMethod,
                    billStatus: bill.bill_status,
                    orderType: bill.order_type || 'DINE_IN',
                    tableNumber: bill.table_number || null
                };
            });

            const grandTotal = filteredBills.reduce((sum: number, b: any) => sum + (parseFloat(b.total_amount) || 0), 0);

            res.json({
                success: true,
                data: {
                    bills: billsList,
                    pagination: { page: pageNum, limit: limitNum, totalPages, totalRecords },
                    totals: {
                        totalBills: totalRecords,
                        totalAmount: parseFloat(grandTotal.toFixed(2))
                    }
                }
            });

        } catch (error: any) {
            console.error('❌ GST Bills Report error:', error);
            res.status(500).json({ success: false, error: error.message || 'Failed to fetch GST bills report' });
        }
    }
};


