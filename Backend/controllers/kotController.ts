import { Request, Response } from 'express';
import { Server } from 'socket.io';
import { supabase } from '../config/database';
import { printerQueue } from '../utils/printerQueue';
import { randomUUID } from 'crypto';
import { resolvePrinterForTable } from './printerHelpers';

// Helper function to resolve captain name from user ID
async function resolveCaptainName(userId: string | null | undefined): Promise<string> {
    if (!userId) return 'Waiter';

    try {
        // 1. Try pos_users by user_id (Auth ID)
        const { data: posUserByAuth } = await supabase
            .from('pos_users')
            .select('users(first_name, last_name)')
            .eq('user_id', userId)
            .maybeSingle();

        if (posUserByAuth?.users) {
            const user = posUserByAuth.users as any;
            const name = `${user.first_name || ''} ${user.last_name || ''}`.trim();
            if (name) return name;
        }

        // 2. Try pos_users by its own id (PK)
        const { data: posUserByPK } = await supabase
            .from('pos_users')
            .select('users(first_name, last_name)')
            .eq('id', userId)
            .maybeSingle();

        if (posUserByPK?.users) {
            const user = posUserByPK.users as any;
            const name = `${user.first_name || ''} ${user.last_name || ''}`.trim();
            if (name) return name;
        }

        // 3. Try direct users table
        const { data: directUser } = await supabase
            .from('users')
            .select('first_name, last_name')
            .eq('id', userId)
            .maybeSingle();

        if (directUser) {
            const name = `${directUser.first_name || ''} ${directUser.last_name || ''}`.trim();
            if (name) return name;
        }
    } catch (err) {
        console.error('❌ [KOT] Error resolving captain name:', err);
    }

    return 'Waiter';
}

// Helper function to add edit history entry for View KOT tracking
async function addEditHistoryEntry(
    orderId: string,
    actionType: string,
    details: Record<string, any>,
    performedBy?: string
): Promise<void> {
    try {
        const historyEntry = {
            id: randomUUID(),
            timestamp: new Date().toISOString(),
            action_type: actionType,
            performed_by: performedBy,
            source: 'VIEW_KOT',
            details
        };

        const { data: order } = await supabase
            .from('pos_orders')
            .select('edit_history')
            .eq('id', orderId)
            .single();

        const currentHistory = order?.edit_history || [];
        const updatedHistory = [...currentHistory, historyEntry];

        await supabase
            .from('pos_orders')
            .update({ edit_history: updatedHistory })
            .eq('id', orderId);

        console.log(`📝 [KOT] Added edit history: ${actionType} for order ${orderId}`);
    } catch (error) {
        console.error('❌ [KOT] Failed to add edit history:', error);
    }
}

// Helper function to recalculate and update order totals
// Helper function to recalculate and update order totals
async function recalculateOrderTotals(orderId: string): Promise<void> {
    try {
        const { data: allOrderItems, error: itemsError } = await supabase
            .from('pos_order_items')
            .select('line_total, tax_amount, total_amount')
            .eq('order_id', orderId)
            .eq('is_cancelled', false)
            .gt('quantity', 0);

        if (itemsError) throw itemsError;

        const newSubtotal = allOrderItems?.reduce((sum, i) => sum + (i.line_total || 0), 0) || 0;
        const newTaxAmount = allOrderItems?.reduce((sum, i) => sum + (i.tax_amount || 0), 0) || 0;

        // Fetch current order to preserve discount, service_charge, round_off
        const { data: currentOrder, error: orderFetchError } = await supabase
            .from('pos_orders')
            .select('discount_amount, discount_percentage, discount_reason, discount_code, service_charge, round_off')
            .eq('id', orderId)
            .single();

        if (orderFetchError) throw orderFetchError;

        const discountAmount = currentOrder?.discount_amount || 0;
        const serviceCharge = currentOrder?.service_charge || 0;
        const roundOff = currentOrder?.round_off || 0;

        // Recalculate discount if it's percentage-based
        let finalDiscount = discountAmount;
        if (currentOrder?.discount_percentage && currentOrder.discount_percentage > 0) {
            finalDiscount = parseFloat(((newSubtotal * currentOrder.discount_percentage) / 100).toFixed(2));
        }

        const newTotalAmount = newSubtotal + newTaxAmount + serviceCharge - finalDiscount + roundOff;

        const { error: orderUpdateError } = await supabase
            .from('pos_orders')
            .update({
                subtotal: newSubtotal,
                tax_amount: newTaxAmount,
                discount_amount: finalDiscount,
                total_amount: newTotalAmount,
                updated_at: new Date().toISOString()
            })
            .eq('id', orderId);

        if (orderUpdateError) throw orderUpdateError;

        console.log(`[KOT] Recalculated totals for order ${orderId}: subtotal=${newSubtotal}, discount=${finalDiscount}, tax=${newTaxAmount}, total=${newTotalAmount}`);

        // Sync bill amounts only when exactly one generated bill exists for this order.
        const { data: bills, error: billsError } = await supabase
            .from('pos_bills')
            .select('id, bill_number, bill_status, payment_status, subtotal, tax_amount, total_amount, updated_at')
            .eq('order_id', orderId)
            .order('created_at', { ascending: true });

        if (billsError) {
            console.error(`[KOT][BILL-SYNC] Failed to fetch bills for order ${orderId}:`, billsError);
            return;
        }

        console.log(`[KOT][BILL-SYNC] order=${orderId}, found_bills=${bills?.length || 0}`, bills || []);

        if (!bills || bills.length === 0) {
            console.log(`[KOT][BILL-SYNC] No generated bill found for order ${orderId}; skipping bill amount update`);
            return;
        }

        if (bills.length > 1) {
            console.log(`[KOT][BILL-SYNC] Multiple bills found for order ${orderId}; skipping auto amount sync to avoid wrong bill update`);
            return;
        }

        const targetBill = bills[0];
        const billSyncData: any = {
            subtotal: newSubtotal,
            tax_amount: newTaxAmount,
            discount_amount: finalDiscount,
            total_amount: newTotalAmount,
            service_charge: serviceCharge,
            round_off: roundOff,
            updated_at: new Date().toISOString()
        };
        // Also sync discount details if present on the order
        if (currentOrder?.discount_percentage != null) billSyncData.discount_percentage = currentOrder.discount_percentage;
        if (currentOrder?.discount_reason !== undefined) billSyncData.discount_reason = currentOrder.discount_reason;
        if (currentOrder?.discount_code !== undefined) billSyncData.discount_code = currentOrder.discount_code;

        const { error: billUpdateError } = await supabase
            .from('pos_bills')
            .update(billSyncData)
            .eq('id', targetBill.id);

        if (billUpdateError) {
            console.error(`[KOT][BILL-SYNC] Failed to update bill ${targetBill.id} for order ${orderId}:`, billUpdateError);
            return;
        }

        const { data: billAfter } = await supabase
            .from('pos_bills')
            .select('id, bill_number, bill_status, payment_status, subtotal, tax_amount, total_amount, discount_amount, updated_at')
            .eq('id', targetBill.id)
            .maybeSingle();

        console.log(`[KOT][BILL-SYNC] Updated bill amounts for order ${orderId}`, billAfter || { bill_id: targetBill.id });
    } catch (error) {
        console.error('❌ [KOT] Failed to recalculate order totals:', error);
    }
}

async function resetOrderAndBillsForCancelledState(orderId: string, updatedAt: string = new Date().toISOString()): Promise<void> {
    const { error: orderCancelError } = await supabase
        .from('pos_orders')
        .update({
            status: 'CANCELLED',
            subtotal: 0,
            tax_amount: 0,
            tax_breakdown: [],
            cgst_amount: 0,
            sgst_amount: 0,
            service_charge: 0,
            discount_amount: 0,
            round_off: 0,
            total_amount: 0,
            updated_at: updatedAt
        })
        .eq('id', orderId);

    if (orderCancelError) {
        console.warn(`[KOT][CANCEL-RESET] Failed to set order ${orderId} as CANCELLED:`, orderCancelError);
    } else {
        console.log(`[KOT][CANCEL-RESET] Order ${orderId} set to CANCELLED with zeroed financial fields`);
    }

    const { error: billResetError } = await supabase
        .from('pos_bills')
        .update({
            bill_status: 'CANCELLED',
            subtotal: 0,
            discount_amount: 0,
            discount_percentage: 0,
            tax_amount: 0,
            tax_breakdown: [],
            cgst_amount: 0,
            sgst_amount: 0,
            service_charge: 0,
            round_off: 0,
            total_amount: 0,
            paid_amount: 0,
            due_amount: 0,
            payment_status: 'PENDING',
            updated_at: updatedAt
        })
        .eq('order_id', orderId);

    if (billResetError) {
        console.warn(`[KOT][CANCEL-RESET] Failed to reset bills for order ${orderId}:`, billResetError);
    } else {
        console.log(`[KOT][CANCEL-RESET] Bills for order ${orderId} set to CANCELLED with zeroed financial fields`);
    }
}

// Helper function to enrich KOT data with table information
async function enrichKOTWithTableInfo(kot: any): Promise<any> {
    try {
        if (!kot.order_id) return kot;

        const { data: orderDetails, error: orderError } = await supabase
            .from('pos_orders')
            .select('id, table_id, order_type')
            .eq('id', kot.order_id)
            .single();

        if (orderError || !orderDetails) {
            console.error('❌ [KOT Enrichment] Error fetching order details:', orderError);
            return kot;
        }

        let tableNumber = null;
        if (orderDetails.table_id) {
            const { data: tableData, error: tableError } = await supabase
                .from('restaurant_tables')
                .select('table_number')
                .eq('id', orderDetails.table_id)
                .single();

            if (tableError) {
                console.error('❌ [KOT Enrichment] Error fetching table details:', tableError);
            } else if (tableData) {
                tableNumber = tableData.table_number;
            }
        }

        // Fetch restaurant details and template if not present
        if (!kot.restaurant || !kot.template) {
            const [restaurantResult, templateResult] = await Promise.all([
                supabase.from('restaurants').select('*').eq('id', kot.restaurant_id).single(),
                supabase.from('print_templates').select('*')
                    .eq('restaurant_id', kot.restaurant_id)
                    .eq('template_type', 'KOT')
                    .eq('is_default', true)
                    .maybeSingle()
            ]);

            if (restaurantResult.data) kot.restaurant = restaurantResult.data;
            if (templateResult.data) kot.template = templateResult.data;
        }

        const result = {
            ...kot,
            table_number: kot.table_number || tableNumber,
            order_type: kot.order_type || orderDetails.order_type
        };
        return result;
    } catch (error) {
        console.error('❌ [KOT Enrichment] Unexpected error:', error);
        return kot;
    }
}


export const kotController = {
    // Generate KOT tickets from order - OPTIMIZED FOR PARALLEL PRINTING
    generateKOT: async (req: Request, res: Response) => {
        const io: Server = req.app.get('io');
        const { orderId, restaurantId, kot_comment } = req.body;

        try {
            console.log(`📋 Generating KOT for order: ${orderId} (GROUPED BY PRINTER)`);

            // ⭐ STEP 0: Validate Table Printer Assignment FIRST
            // This is critical - KOTs should NOT be created/printed for tables without assigned printers
            const { data: orderData, error: orderError } = await supabase
                .from('pos_orders')
                .select('table_id, created_by')
                .eq('id', orderId)
                .single();

            if (orderError || !orderData) {
                throw new Error(`Order not found: ${orderId}`);
            }
            // Fetch captain/user info for printing
            const reqUserId = req.headers['x-user-id'] as string | undefined;
            const effectiveUserId = reqUserId || orderData.created_by || null;
            const captainName = await resolveCaptainName(effectiveUserId);
            console.log(`👤 [KOT_LOG] Resolved captain name: ${captainName} (from effective ID: ${effectiveUserId})`);
            let tablePrinterAssignment = null;
            let tableHasAssignedPrinter = false;

            // Check if order is for a DINE_IN table and requires printer assignment
            if (orderData.table_id) {
                console.log(`🔍 Validating table printer assignment for table: ${orderData.table_id}`);

                // Check for table-wise KOT printer assignment
                tablePrinterAssignment = await resolvePrinterForTable(orderData.table_id, 'KOT');
                if (tablePrinterAssignment) {
                    tableHasAssignedPrinter = true;
                    console.log(`✅ Table ${orderData.table_id} HAS assigned KOT printer: ${tablePrinterAssignment.name}`);
                } else {
                    console.warn(`❌ Table ${orderData.table_id} has NO assigned KOT printer - KOT will NOT be created/printed`);
                    // Send toast notification and error response
                    io.emit('toast', {
                        type: 'warning',
                        message: `⚠️ No KOT printer assigned to this table. Please assign a KOT printer in Table Assignment settings.`
                    });
                    // Return error - don't create KOT without printer assignment
                    return res.status(400).json({
                        success: false,
                        error: `Table ${orderData.table_id} has no assigned KOT printer. Please assign a KOT printer before creating orders.`,
                        requiresPrinterAssignment: true
                    });
                }
            }

            // 1. Get order items with department info
            const { data: orderItems, error: itemsError } = await supabase
                .from('pos_order_items')
                .select('*, menu_items(id, department_id)')
                .eq('order_id', orderId);

            if (itemsError) throw itemsError;
            if (!orderItems || orderItems.length === 0) throw new Error("No items found");

            // Ensure quantities are numbers (not strings)
            const formattedOrderItems = orderItems.map((item: any) => ({
                ...item,
                quantity: parseFloat(parseFloat(item.quantity || 0).toFixed(2))
            }));

            // 2. Fetch all departments for items from menu_item_departments junction table
            const itemIds = formattedOrderItems.map((item: any) => item.menu_items?.id).filter(Boolean);
            let itemDepartmentsMap: Record<string, string[]> = {};

            if (itemIds.length > 0) {
                const { data: itemDepts, error: deptError } = await supabase
                    .from('menu_item_departments')
                    .select('menu_item_id, department_id')
                    .in('menu_item_id', itemIds);

                if (deptError) {
                    console.error('❌ Error fetching item departments:', deptError);
                } else if (itemDepts) {
                    // Build map of item_id -> department_ids[]
                    itemDepts.forEach((row: any) => {
                        if (!itemDepartmentsMap[row.menu_item_id]) {
                            itemDepartmentsMap[row.menu_item_id] = [];
                        }
                        if (row.department_id) {
                            itemDepartmentsMap[row.menu_item_id].push(row.department_id);
                        }
                    });
                }
            }

            // 3. Identify all unique departments (from junction table or fallback to legacy department_id)
            const allDeptIds = new Set<string>();
            formattedOrderItems.forEach((item: any) => {
                const menuItemId = item.menu_items?.id;
                const deptIds = itemDepartmentsMap[menuItemId] ||
                    (item.menu_items?.department_id ? [item.menu_items.department_id] : []);
                deptIds.forEach((deptId: string) => allDeptIds.add(deptId));
            });
            const uniqueDeptIds = Array.from(allDeptIds);

            // 3. Fetch Printers for these departments
            const { data: deptPrinters } = await supabase
                .from('department_printers')
                .select('department_id, printer_id, printers(*)')
                .in('department_id', uniqueDeptIds);

            const printerMap: Record<string, string> = {}; // deptId -> printerId
            if (deptPrinters) {
                deptPrinters.forEach((dp: any) => {
                    printerMap[dp.department_id] = dp.printer_id;
                });
            }

            // 4. Group Items (By Printer if available, else by Dept)
            // Items with multiple departments will appear in multiple groups
            const groups: Record<string, { items: any[], deptIds: Set<string>, printerId: string | null }> = {};

            formattedOrderItems.forEach((item: any) => {
                const menuItemId = item.menu_items?.id;
                // Get departments for this item (from junction table or fallback to legacy department_id)
                const itemDeptIds = itemDepartmentsMap[menuItemId] ||
                    (item.menu_items?.department_id ? [item.menu_items.department_id] : ['unknown']);

                // Add item to each department group it belongs to
                itemDeptIds.forEach((deptId: string) => {
                    const printerId = printerMap[deptId];
                    // Group key: Use PrinterID if mapped, else fallback to DeptID
                    const groupKey = printerId ? `PRINTER:${printerId}` : `DEPT:${deptId}`;

                    if (!groups[groupKey]) {
                        groups[groupKey] = {
                            items: [],
                            deptIds: new Set(),
                            printerId: printerId || null
                        };
                    }
                    groups[groupKey].items.push(item);
                    groups[groupKey].deptIds.add(deptId);
                });
            });

            // 5. Generate KOT for each Group using ATOMIC RPC (prevents race conditions)
            const successfulResults = [];

            for (const [key, group] of Object.entries(groups)) {
                try {
                    console.log(`🎫 Creating KOT atomically for group: ${key}`);

                    // Determine department_id to store (Null if mixed)
                    const distinctDepts = Array.from(group.deptIds);
                    const departmentIdToStore = distinctDepts.length === 1 ? distinctDepts[0] : null;

                    // Create KOT atomically (generates number AND inserts in single transaction)
                    const { data: kot, error: kotError } = await supabase.rpc('create_kot_atomic', {
                        p_restaurant_id: restaurantId,
                        p_order_id: orderId,
                        p_department_id: departmentIdToStore,
                        p_printer_id: group.printerId,
                        p_items: group.items,
                        p_status: 'PENDING',
                        p_created_by: effectiveUserId,
                        p_notes: kot_comment
                    }) as { data: any, error: any };

                    if (kotError) {
                        console.error(`❌ Error creating KOT for group ${key}:`, kotError);
                        continue;
                    }

                    const kotWithExtra = {
                        ...kot,
                        captain_name: captainName
                    };

                    successfulResults.push({ kot: kotWithExtra, deptIds: distinctDepts });
                } catch (err) {
                    console.error(`❌ Unexpected error creating KOT for group ${key}:`, err);
                }
            }

            // 7. Get section printer (if applicable) - use validated table printer from Step 0
            // Table printer assignment was already validated at the beginning
            const sectionPrinter = tableHasAssignedPrinter ? tablePrinterAssignment : null;

            if (sectionPrinter) {
                const printerName = typeof sectionPrinter === 'object' && 'name' in sectionPrinter
                    ? (sectionPrinter as any).name
                    : 'Unknown';
                console.log(`✅ [VALIDATED] Using assigned table printer: ${printerName} for all KOTs`);
            }

            // 7. Process Queue & Notifications
            // For Printer Queue, we pass 'combined' department if mixed, to avoid wrong single-dept emission by queue
            // We manually emit to all involved departments below
            const printJobs = await Promise.all(successfulResults.map(async (result) => {
                const enrichedKot = await enrichKOTWithTableInfo(result!.kot);
                return {
                    id: result!.kot.id,
                    kotData: enrichedKot,
                    restaurantId: restaurantId,
                    departmentId: result!.deptIds.length === 1 ? result!.deptIds[0] : 'combined',
                    priority: 'NORMAL' as const
                };
            }));

            // ✅ NEW: Add ONE master print job for the section printer if available
            if (sectionPrinter && successfulResults.length > 0) {
                // We'll use the items from the complete order if possible, 
                // or just take the kotData from one of the successful results if it contains everything.
                // In generateKOT, each result is a group. To get the full KOT, we can use the kot_number from first result.

                const printerName = typeof sectionPrinter === 'object' && 'name' in sectionPrinter
                    ? (sectionPrinter as any).name
                    : 'Unknown';
                console.log(`📍 Adding master print job for section printer: ${printerName}`);

                const masterKotData = await enrichKOTWithTableInfo({
                    ...successfulResults[0]!.kot,
                    items: formattedOrderItems, // Use ALL items for the section printer
                    kot_number: successfulResults[0]!.kot.kot_number, // Use KOT number from first result
                    printers: sectionPrinter
                });

                printJobs.push({
                    id: successfulResults[0]!.kot.id,
                    kotData: masterKotData,
                    restaurantId: restaurantId,
                    departmentId: 'section',
                    priority: 'NORMAL' as const
                });
            }

            // Add to printer queue (Handles Restaurant-level emission + Section duplication)
            await printerQueue.addBatchPrintJobs(printJobs, io);

            // Manual Emission for Department-specific screens (especially for combined KOTs)
            successfulResults.forEach(result => {
                if (result) {
                    // If combined, PrinterQueue Emitted to 'combined', so we must emit to actual depts
                    // If single, PrinterQueue Emitted to that dept already.
                    // To avoid duplicates, check:
                    if (result.deptIds.length > 1) {
                        result.deptIds.forEach(deptId => {
                            console.log(`⚡ Emitting new-kot to department: ${deptId}`);
                            io.to(`department:${deptId}`).emit('new-kot', result.kot);
                        });
                    }
                }
            });

            const finalKotTickets = successfulResults.map(r => r!.kot);
            console.log(`✅ ${finalKotTickets.length} KOTs generated (Grouped by Printer)`);
            res.json({ success: true, data: finalKotTickets });

        } catch (error: any) {
            console.error('❌ KOT generation error:', error);
            res.status(500).json({ success: false, error: error.message });
        }
    },


    // Reprint KOT — mirrors generateKOT routing/print logic exactly
    reprintKOT: async (req: Request, res: Response) => {
        const io: Server = req.app.get('io');
        const { kotId } = req.params;

        try {
            console.log(`🖨️ Reprinting KOT: ${kotId}`);

            // 1. Load the existing KOT record
            const { data: kot, error } = await supabase
                .from('kot_tickets')
                .select('*, printers(*), kitchen_departments(name)')
                .eq('id', kotId)
                .single();

            if (error || !kot) throw new Error(error?.message || 'KOT not found');

            // 2. Fetch captain name (same fallback chain as generateKOT)
            const effectiveUserId = kot.created_by || null;
            let captainName = await resolveCaptainName(effectiveUserId);
            if (captainName === 'Waiter') {
                const { data: orderData } = await supabase
                    .from('pos_orders')
                    .select('created_by')
                    .eq('id', kot.order_id)
                    .maybeSingle();
                if (orderData?.created_by) {
                    captainName = await resolveCaptainName(orderData.created_by);
                }
            }
            console.log(`👤 [KOT_LOG] Resolved captain name for reprint: ${captainName}`);

            // 3. Get order + table info (needed for STEP 0 validation and section printer)
            const { data: order, error: orderError } = await supabase
                .from('pos_orders')
                .select('table_id, order_type, restaurant_id')
                .eq('id', kot.order_id)
                .single();

            if (orderError || !order) throw new Error('Order not found for this KOT');

            // ⭐ STEP 0: Validate table printer assignment (same hard-stop as generateKOT)
            let tablePrinterAssignment = null;
            let tableHasAssignedPrinter = false;

            if (order.table_id) {
                console.log(`🔍 [REPRINT] Validating table printer assignment for table: ${order.table_id}`);
                tablePrinterAssignment = await resolvePrinterForTable(order.table_id, 'KOT');
                if (tablePrinterAssignment) {
                    tableHasAssignedPrinter = true;
                    console.log(`✅ [REPRINT] Table has assigned KOT printer: ${(tablePrinterAssignment as any).name}`);
                } else {
                    // Previously a hard stop — now we warn but continue so legacy orders can still reprint
                    console.warn(`❌ [REPRINT] Table ${order.table_id} has no assigned KOT printer — continuing with department printers only`);
                    io.emit('toast', {
                        type: 'warning',
                        message: `⚠️ No KOT printer assigned to this table. Reprint will use kitchen/section mappings only.`
                    });
                    // Note: do NOT return; allow reprint via department printers/fallbacks
                }
            }

            // 4. Use stored KOT items (snapshot at original print time)
            const formattedItems = (kot.items || [])
                .filter((item: any) => parseFloat(item.quantity || 0) > 0)
                .map((item: any) => ({
                    ...item,
                    quantity: parseFloat(parseFloat(item.quantity || 0).toFixed(2))
                }));

            if (formattedItems.length === 0) {
                return res.json({ success: true, message: 'No items to print (all quantity 0)' });
            }

            // 5. Resolve departments via fresh menu_item_departments junction table lookup
            //    (same as generateKOT — avoids stale stored department_id fields)
            const menuItemIds = formattedItems
                .map((item: any) => item.menu_item_id || item.item_id)
                .filter(Boolean);

            let itemDepartmentsMap: Record<string, string[]> = {};
            if (menuItemIds.length > 0) {
                const { data: itemDepts, error: deptError } = await supabase
                    .from('menu_item_departments')
                    .select('menu_item_id, department_id')
                    .in('menu_item_id', menuItemIds);

                if (deptError) {
                    console.error('❌ [REPRINT] Error fetching item departments:', deptError);
                } else if (itemDepts) {
                    itemDepts.forEach((row: any) => {
                        if (!itemDepartmentsMap[row.menu_item_id]) {
                            itemDepartmentsMap[row.menu_item_id] = [];
                        }
                        if (row.department_id) {
                            itemDepartmentsMap[row.menu_item_id].push(row.department_id);
                        }
                    });
                }
            }

            // 6. Collect all unique department IDs (with fallback to stored field)
            const allDeptIds = new Set<string>();
            formattedItems.forEach((item: any) => {
                const menuItemId = item.menu_item_id || item.item_id;
                const deptIds = itemDepartmentsMap[menuItemId]
                    || item.department_ids
                    || (item.department_id ? [item.department_id] : []);
                deptIds.forEach((id: string) => {
                    if (id && id !== 'NO_DEPARTMENT' && id !== 'unknown') allDeptIds.add(id);
                });
            });
            const uniqueDeptIds = Array.from(allDeptIds);

            // 7. Fetch department → printer mappings (same as generateKOT)
            const { data: deptPrinters } = await supabase
                .from('department_printers')
                .select('department_id, printer_id, printers(*)')
                .in('department_id', uniqueDeptIds);

            const printerMap: Record<string, string> = {};
            if (deptPrinters) {
                deptPrinters.forEach((dp: any) => {
                    printerMap[dp.department_id] = dp.printer_id;
                });
            }

            // 8. Group items by printer — identical algorithm to generateKOT
            const groups: Record<string, { items: any[]; deptIds: Set<string>; printerId: string | null }> = {};

            formattedItems.forEach((item: any) => {
                const menuItemId = item.menu_item_id || item.item_id;
                const itemDeptIds = itemDepartmentsMap[menuItemId]
                    || item.department_ids
                    || (item.department_id ? [item.department_id] : ['unknown']);

                itemDeptIds.forEach((deptId: string) => {
                    const printerId = printerMap[deptId];
                    const groupKey = printerId ? `PRINTER:${printerId}` : `DEPT:${deptId}`;

                    if (!groups[groupKey]) {
                        groups[groupKey] = { items: [], deptIds: new Set(), printerId: printerId || null };
                    }
                    groups[groupKey].items.push(item);
                    groups[groupKey].deptIds.add(deptId);
                });
            });

            // Fallback: if no groups resolved (no departments at all), create one group with kot.printer_id
            if (Object.keys(groups).length === 0 && kot.printer_id) {
                groups[`PRINTER:${kot.printer_id}`] = {
                    items: formattedItems,
                    deptIds: new Set(),
                    printerId: kot.printer_id
                };
            }

            const kotWithExtra = {
                ...kot,
                captain_name: captainName,
                is_reprint: true
            };

            // 9. Build print jobs — one per printer group (same structure as generateKOT)
            const groupResults: { deptIds: string[]; groupKey: string }[] = [];
            const printJobs: any[] = [];

            for (const [key, group] of Object.entries(groups)) {
                const distinctDepts = Array.from(group.deptIds);
                console.log(`🎫 [REPRINT] Building reprint job for group: ${key}`);

                // Fetch full printer record if we have a printer ID
                let printerRecord = null;
                if (group.printerId) {
                    const { data: p } = await supabase
                        .from('printers')
                        .select('*')
                        .eq('id', group.printerId)
                        .single();
                    printerRecord = p;
                }

                const enrichedKot = await enrichKOTWithTableInfo({
                    ...kotWithExtra,
                    items: group.items,
                    printers: printerRecord
                });

                printJobs.push({
                    id: kotId,
                    kotData: enrichedKot,
                    restaurantId: kot.restaurant_id,
                    departmentId: distinctDepts.length === 1 ? distinctDepts[0] : 'combined',
                    priority: 'HIGH' as const
                });

                groupResults.push({ deptIds: distinctDepts, groupKey: key });
            }

            // 10. Section/table printer job (same as generateKOT)
            const sectionPrinter = tableHasAssignedPrinter ? tablePrinterAssignment : null;

            if (sectionPrinter) {
                const printerName = typeof sectionPrinter === 'object' && 'name' in sectionPrinter
                    ? (sectionPrinter as any).name
                    : 'Unknown';
                console.log(`📍 [REPRINT] Adding master reprint job for section printer: ${printerName}`);

                const masterKotData = await enrichKOTWithTableInfo({
                    ...kotWithExtra,
                    items: formattedItems, // ALL items for section printer
                    printers: sectionPrinter
                });

                printJobs.push({
                    id: kotId,
                    kotData: masterKotData,
                    restaurantId: kot.restaurant_id,
                    departmentId: 'section',
                    priority: 'HIGH' as const
                });
            }

            // Fallback: zero jobs somehow → add one generic job
            if (printJobs.length === 0) {
                console.warn(`⚠️ [REPRINT] No print jobs built — using generic fallback`);
                const enrichedFallback = await enrichKOTWithTableInfo({
                    ...kotWithExtra,
                    items: formattedItems
                });
                printJobs.push({
                    id: kotId,
                    kotData: enrichedFallback,
                    restaurantId: kot.restaurant_id,
                    departmentId: kot.department_id || 'combined',
                    priority: 'HIGH' as const
                });
            }

            // 11. Dispatch to printer queue
            await printerQueue.addBatchPrintJobs(printJobs, io);

            // 12. Emit new-kot socket events per department (same as generateKOT)
            groupResults.forEach(({ deptIds }) => {
                if (deptIds.length > 1) {
                    // Combined group — emit to each involved department
                    deptIds.forEach(deptId => {
                        console.log(`⚡ [REPRINT] Emitting new-kot to department: ${deptId}`);
                        io.to(`department:${deptId}`).emit('new-kot', kotWithExtra);
                    });
                }
                // Single-dept case: printerQueue already emits to that department
            });

            console.log(`✅ [REPRINT] ${printJobs.length} reprint job(s) dispatched for KOT ${kot.kot_number}`);
            res.json({ success: true, message: 'KOT reprint sent' });

        } catch (error: any) {
            console.error('❌ KOT reprint error:', error);
            res.status(500).json({ success: false, error: error.message });
        }
    },


    // Update KOT status
    updateStatus: async (req: Request, res: Response) => {
        const io: Server = req.app.get('io');
        const { kotId } = req.params;
        const { status } = req.body;

        try {
            const updateData: any = { status };

            if (status === 'PRINTED') updateData.printed_at = new Date().toISOString();
            if (status === 'ACKNOWLEDGED') updateData.acknowledged_at = new Date().toISOString();
            if (status === 'READY') updateData.ready_at = new Date().toISOString();

            const { data: kot, error } = await supabase
                .from('kot_tickets')
                .update(updateData)
                .eq('id', kotId)
                .select('*')
                .single();

            if (error) throw error;

            // Emit Socket.IO event
            console.log(`⚡ Emitted kot-updated to restaurant: ${kot.restaurant_id}`);
            io.to(`restaurant:${kot.restaurant_id}`).emit('kot-updated', kot);
            console.log(`⚡ Emitted kot-updated to department: ${kot.department_id}`);
            io.to(`department:${kot.department_id}`).emit('kot-updated', kot);

            console.log(`🔄 KOT ${kot.kot_number} status updated to ${status}`);

            res.json({ success: true, data: kot });
        } catch (error: any) {
            console.error('❌ KOT update error:', error);
            res.status(500).json({ success: false, error: error.message });
        }
    },

    // Get pending KOTs for restaurant
    getPendingKOTs: async (req: Request, res: Response) => {
        const { restaurantId } = req.params;

        try {
            const { data: kots, error } = await supabase
                .from('kot_tickets')
                .select('*, printers(*), kitchen_departments(name), pos_orders(order_number)')
                .eq('restaurant_id', restaurantId)
                .eq('status', 'PENDING')
                .order('created_at', { ascending: true });

            if (error) throw error;

            res.json({ success: true, data: kots });
        } catch (error: any) {
            res.status(500).json({ success: false, error: error.message });
        }
    },

    // Get all KOTs for restaurant (with optional status filter)
    getAllKOTs: async (req: Request, res: Response) => {
        const { restaurantId } = req.params;
        const { status, order_id, start_date, end_date, page = '1', limit = '20' } = req.query;

        try {
            // Parse pagination parameters
            const pageNum = parseInt(page as string) || 1;
            const limitNum = parseInt(limit as string) || 20;
            const startRange = (pageNum - 1) * limitNum;
            const endRange = startRange + limitNum - 1;

            // Build query with count for pagination
            let query = supabase
                .from('kot_tickets')
                .select('*, printers(*), kitchen_departments(name), pos_orders(order_number, table_id)', { count: 'exact' })
                .eq('restaurant_id', restaurantId)
                .order('created_at', { ascending: false });

            // Apply filters
            if (status) {
                query = query.eq('status', status as string);
            }

            if (order_id) {
                query = query.eq('order_id', order_id as string);
            }

            if (start_date) {
                query = query.gte('created_at', new Date(start_date as string).toISOString());
            }

            if (end_date) {
                const endDate = new Date(end_date as string);
                endDate.setDate(endDate.getDate() + 1);
                query = query.lt('created_at', endDate.toISOString());
            }

            // Apply pagination
            query = query.range(startRange, endRange);

            const { data: kots, error, count } = await query;

            if (error) throw error;

            // Fetch table numbers separately to avoid relationship ambiguity
            // (pos_orders and restaurant_tables have bidirectional foreign keys)
            const kotsWithTables = await Promise.all(
                (kots || []).map(async (kot: any) => {
                    if (kot.pos_orders?.table_id) {
                        const { data: tableData } = await supabase
                            .from('restaurant_tables')
                            .select('table_number')
                            .eq('id', kot.pos_orders.table_id)
                            .single();

                        if (tableData) {
                            kot.pos_orders.restaurant_tables = { table_number: tableData.table_number };
                        }
                    }
                    return kot;
                })
            );

            res.json({
                success: true,
                data: kotsWithTables,
                pagination: {
                    page: pageNum,
                    limit: limitNum,
                    total: count || 0,
                    totalPages: Math.ceil((count || 0) / limitNum)
                }
            });
        } catch (error: any) {
            res.status(500).json({ success: false, error: error.message });
        }
    },

    // Update KOT items (for editing items in existing KOT)
    updateKOT: async (req: Request, res: Response) => {
        const io: Server = req.app.get('io');
        const { kotId } = req.params;
        const { items: rawItems, reprint = true, source = 'VIEW_KOT' } = req.body;
        console.log(`📍 updateKOT called with source: ${source}`);
        const items = (rawItems || []).map((item: any) => ({
            ...item,
            quantity: parseFloat(parseFloat(item.quantity || 0).toFixed(2))
        }));

        try {
            console.log(`\n📝 ========== UPDATING KOT: ${kotId} ==========`);
            console.log(`📦 Items received:`, JSON.stringify(items, null, 2));

            // Get existing KOT
            const { data: kot, error: kotError } = await supabase
                .from('kot_tickets')
                .select('*')
                .eq('id', kotId)
                .single();

            if (kotError || !kot) {
                console.log(`❌ KOT not found: ${kotId}`);
                return res.status(404).json({ success: false, error: 'KOT not found' });
            }

            console.log(`📋 Found KOT: ${kot.kot_number}, Order ID: ${kot.order_id}`);

            if (kot.status === 'SERVED' || kot.status === 'CANCELLED') {
                return res.status(400).json({ success: false, error: 'Cannot update served/cancelled KOT' });
            }

            // ✅ Aggressive Cleanup: Filter out items with quantity 0 for the KOT ticket JSON
            const activeKOTItems = items.filter((item: any) => parseFloat(item.quantity || 0) > 0);
            const totalQuantity = activeKOTItems.reduce((sum: number, item: any) => sum + parseFloat(item.quantity || 0), 0);

            if (activeKOTItems.length === 0) {
                // KOT is now empty — but first check if other items exist in the order
                const kotOrderItemIds = items.map((i: any) => i.order_item_id).filter(Boolean);
                if (kotOrderItemIds.length > 0) {
                    const { data: remainingItems } = await supabase
                        .from('pos_order_items')
                        .select('id')
                        .eq('order_id', kot.order_id)
                        .eq('is_cancelled', false)
                        .gt('quantity', 0)
                        .not('id', 'in', `(${kotOrderItemIds.join(',')})`);

                    if (!remainingItems || remainingItems.length === 0) {
                        console.log(`🛡️ [LAST-ITEM-GUARD] Blocked updateKOT — would leave 0 active items in order ${kot.order_id}`);
                        return res.status(400).json({
                            success: false,
                            message: 'Cannot cancel all items. The order must have at least one item. Please add another item first.'
                        });
                    }
                }

                console.log(`🗑️ KOT ${kot.kot_number} is now empty. Deleting KOT and associated zero-qty items.`);

                // Delete the KOT ticket
                const { error: deleteKOTError } = await supabase
                    .from('kot_tickets')
                    .delete()
                    .eq('id', kotId);

                if (deleteKOTError) throw deleteKOTError;

                // Delete the corresponding order items from pos_order_items
                const orderItemIdsToDelete = items.map((i: any) => i.order_item_id).filter(Boolean);
                if (orderItemIdsToDelete.length > 0) {
                    await supabase
                        .from('pos_order_items')
                        .delete()
                        .in('id', orderItemIdsToDelete);
                }

                // Recalculate order totals
                await recalculateOrderTotals(kot.order_id);

                // release table
                await checkAndUpdateTableAvailability(kot.order_id, io);

                return res.json({
                    success: true,
                    message: `KOT ${kot.kot_number} was empty and has been deleted.`,
                    data: { kotId, orderId: kot.order_id, deleted: true }
                });
            }

            let updatedKOT: any;

            // ✅ DEFERRED UPDATE: We will update the KOT ticket AFTER new items get their IDs
            // This ensures future edits can reliably match items by ID
            console.log(`⏳ Deferred KOT ticket update until after item ID generation`);

            // === EDIT HISTORY TRACKING ===
            // Track quantity changes based on source
            const oldKotItems = kot.items || [];
            const oldItemsMap = new Map<string, any>();
            oldKotItems.forEach((item: any) => {
                // ✅ PRIORITIZE UNIQUE IDs: Use order_item_id/id if available
                // Fallback to name+price for open items, or item+variant for regular items
                const key = item.order_item_id || item.id || (item.is_open_item
                    ? `open_${item.item_id}_${item.custom_name || item.item_name}_${item.custom_price || item.unit_price}`
                    : `${item.item_id}_${item.variant_id || 'null'}`);
                oldItemsMap.set(key, item);
            });

            for (const newItem of items) {
                const key = newItem.order_item_id || newItem.id || (newItem.is_open_item
                    ? `open_${newItem.item_id}_${newItem.custom_name || newItem.item_name}_${newItem.custom_price || newItem.unit_price}`
                    : `${newItem.item_id}_${newItem.variant_id || 'null'}`);
                const oldItem = oldItemsMap.get(key);

                if (oldItem) {
                    const oldQty = parseFloat(oldItem.quantity || 0);
                    const newQty = parseFloat(newItem.quantity || 0);

                    if (oldQty !== newQty) {
                        console.log(`📊 Quantity change detected for ${newItem.item_name}: ${oldQty} -> ${newQty}, source: ${source}`);

                        if (newQty === 0) {
                            // Item cancelled
                            console.log(`❌ Logging ITEM_CANCELLED for ${newItem.item_name}`);
                            await addEditHistoryEntry(
                                kot.order_id,
                                'ITEM_CANCELLED',
                                {
                                    item_name: newItem.item_name,
                                    variant_name: newItem.variant_name || undefined,
                                    cancelled_quantity: oldQty,
                                    description: `Cancelled ${newItem.item_name}${newItem.variant_name ? ` (${newItem.variant_name})` : ''} (qty: ${oldQty})`
                                }
                            );
                        } else if (newQty < oldQty) {
                            // Quantity reduced
                            console.log(`📉 Logging QUANTITY_REDUCED for ${newItem.item_name}`);
                            await addEditHistoryEntry(
                                kot.order_id,
                                'QUANTITY_REDUCED',
                                {
                                    item_name: newItem.item_name,
                                    variant_name: newItem.variant_name || undefined,
                                    old_quantity: oldQty,
                                    new_quantity: newQty,
                                    cancelled_quantity: oldQty - newQty,
                                    description: `Reduced ${newItem.item_name}${newItem.variant_name ? ` (${newItem.variant_name})` : ''} from ${oldQty} to ${newQty}`
                                }
                            );
                        } else if (newQty > oldQty) {
                            // Quantity increased - track from all sources
                            console.log(`📈 Logging QUANTITY_INCREASED for ${newItem.item_name} (source: ${source})`);
                            await addEditHistoryEntry(
                                kot.order_id,
                                'QUANTITY_INCREASED',
                                {
                                    item_name: newItem.item_name,
                                    variant_name: newItem.variant_name || undefined,
                                    old_quantity: oldQty,
                                    new_quantity: newQty,
                                    description: `Increased ${newItem.item_name}${newItem.variant_name ? ` (${newItem.variant_name})` : ''} from ${oldQty} to ${newQty}`
                                }
                            );
                        }
                    }
                }
            }
            // === END EDIT HISTORY TRACKING ===

            // Update corresponding order items in pos_order_items
            // Use values sent from frontend directly
            console.log(`\n🔄 Updating pos_order_items...`);
            for (const item of items) {
                console.log(`   Item: ${item.item_name}, order_item_id: ${item.order_item_id || 'MISSING!'}`);
                console.log(`   Values from frontend: qty=${item.quantity}, unit_price=${item.unit_price}, line_total=${item.line_total}, tax=${item.tax_amount}, total=${item.total_amount}`);

                if (item.order_item_id) {
                    // Use values from frontend, with fallback calculations if missing
                    const lineTotal = item.line_total ?? ((item.unit_price || 0) * item.quantity);
                    const taxAmount = item.tax_amount ?? 0;
                    const totalAmount = item.total_amount ?? (lineTotal + taxAmount);
                    const updatePayload: any = {
                        quantity: item.quantity,
                        unit_price: item.unit_price || 0,
                        line_total: lineTotal,
                        tax_amount: taxAmount,
                        total_amount: totalAmount
                    };
                    // For open items, keep custom_price in sync with unit_price
                    // so that on reload the frontend sees the updated price
                    if (item.is_open_item) {
                        updatePayload.custom_price = item.unit_price || 0;
                    }
                    if (Object.prototype.hasOwnProperty.call(item, 'price_change_reason')) {
                        updatePayload.price_change_reason = item.price_change_reason || null;
                    }
                    if (Object.prototype.hasOwnProperty.call(item, 'original_unit_price')) {
                        updatePayload.original_unit_price = item.original_unit_price != null ? item.original_unit_price : null;
                    }

                    console.log(`   📝 Updating: qty=${item.quantity}, line_total=${lineTotal}, tax=${taxAmount}, total=${totalAmount}`);

                    const { error: itemUpdateError } = await supabase
                        .from('pos_order_items')
                        .update(updatePayload)
                        .eq('id', item.order_item_id);

                    if (itemUpdateError) {
                        console.log(`   ❌ Error updating item: ${itemUpdateError.message}`);
                    } else {
                        console.log(`   ✅ Successfully updated pos_order_items id=${item.order_item_id}`);

                        // If quantity is 0, HARD DELETE it from pos_order_items
                        if (Number(item.quantity) === 0) {
                            console.log(`🗑️ Hard deleting cancelled order item: ${item.item_name} (id: ${item.order_item_id})`);
                            await supabase
                                .from('pos_order_items')
                                .delete()
                                .eq('id', item.order_item_id);
                        }
                    }
                } else {
                    // NEW ITEM - Insert into pos_order_items
                    console.log(`   ✨ NEW ITEM - Inserting ${item.item_name} into pos_order_items`);

                    const lineTotal = item.line_total ?? ((item.unit_price || 0) * item.quantity);
                    const taxAmount = item.tax_amount ?? 0;
                    const totalAmount = item.total_amount ?? (lineTotal + taxAmount);

                    const { data: newOrderItem, error: insertError } = await supabase
                        .from('pos_order_items')
                        .insert({
                            order_id: kot.order_id,
                            item_id: item.item_id,
                            variant_id: item.variant_id || null,
                            item_name: item.item_name,
                            variant_name: item.variant_name || null,
                            quantity: item.quantity,
                            unit_price: item.unit_price || 0,
                            line_total: lineTotal,
                            tax_amount: taxAmount,
                            total_amount: totalAmount,
                            kot_number: kot.kot_number,
                            is_open_item: item.is_open_item || false,
                            custom_name: item.is_open_item ? item.item_name : null,
                            custom_price: item.is_open_item ? (item.unit_price || item.base_price) : null,
                            price_change_reason: item.price_change_reason || null,
                            original_unit_price: item.original_unit_price != null ? item.original_unit_price : null
                        })
                        .select()
                        .single();

                    if (insertError) {
                        console.log(`   ❌ Error inserting new item: ${insertError.message}`);
                    } else {
                        console.log(`   ✅ Successfully inserted new item with id=${newOrderItem.id}`);
                        // Update the item with the new order_item_id for KOT reference
                        item.order_item_id = newOrderItem.id;
                    }
                }
            }
            // ✅ FINALIZE KOT: Update KOT items JSON AFTER all items have IDs
            const finalKOTItems = items.filter((item: any) => parseFloat(item.quantity || 0) > 0);
            const finalTotalQuantity = finalKOTItems.reduce((sum: number, item: any) => sum + parseFloat(item.quantity || 0), 0);

            const { data: kotData, error: kotPutError } = await supabase
                .from('kot_tickets')
                .update({
                    items: finalKOTItems,
                    total_items: finalTotalQuantity,
                    ticket_type: 'MODIFY'
                })
                .eq('id', kotId)
                .select('*, printers(*)')
                .single();

            if (kotPutError) throw kotPutError;
            updatedKOT = kotData;
            console.log(`✅ KOT ticket updated in database with all item IDs`);

            // Recalculate and update pos_orders totals
            await recalculateOrderTotals(kot.order_id);

            // Reprint KOT if requested - Print to ALL departments (filter items by department)
            if (reprint) {
                console.log(`\n🖨️ Preparing to reprint KOT to all departments...`);

                // ✅ Filter out items with quantity <= 0 before printing
                const itemsWithQuantity = items.filter((item: any) => parseFloat(item.quantity || 0) > 0);

                console.log(`📦 Total items: ${items.length}, Items with quantity > 0: ${itemsWithQuantity.length}`);

                // ✅ Skip printing if no items have quantity > 0
                if (itemsWithQuantity.length === 0) {
                    console.log(`⚠️ No items to print - all items have quantity 0. Skipping KOT print.`);
                    // Still emit update event but skip printing
                    console.log(`⚡ Emitted kot-updated for KOT: ${kotId}`);
                    io.to(`restaurant:${kot.restaurant_id}`).emit('kot-updated', updatedKOT);

                    console.log(`\n✅ ========== KOT UPDATE COMPLETE (NO PRINT) ==========\n`);

                    return res.json({ success: true, data: updatedKOT, message: 'KOT updated but not printed (no items with quantity > 0)' });
                }

                // Fetch captain/user info for printing
                const reqUserId = req.headers['x-user-id'] as string | undefined;
                const effectiveUserId = reqUserId || kot.created_by || null;
                const captainName = await resolveCaptainName(effectiveUserId);
                console.log(`👤 [KOT_LOG] Resolved captain name for update: ${captainName} (from effective ID: ${effectiveUserId})`);

                // ✅ PRINTER-BASED SELECTIVE PRINTING: Detect which items were modified
                // and track which PRINTERS are affected (not departments)
                const oldItemsMap = new Map<string, any>();
                (kot.items || []).forEach((item: any) => {
                    const key = item.order_item_id || item.id || (item.is_open_item
                        ? `open_${item.item_id}_${item.custom_name || item.item_name}_${item.custom_price || item.unit_price}`
                        : `${item.item_id}_${item.variant_id || 'null'}`);
                    oldItemsMap.set(key, item);
                });

                const modifiedItems: any[] = [];
                const modifiedPrinters = new Set<string>();

                // Detect modifications
                for (const newItem of itemsWithQuantity) {
                    const key = newItem.order_item_id || newItem.id || (newItem.is_open_item
                        ? `open_${newItem.item_id}_${newItem.custom_name || newItem.item_name}_${newItem.custom_price || newItem.unit_price}`
                        : `${newItem.item_id}_${newItem.variant_id || 'null'}`);
                    const oldItem = oldItemsMap.get(key);

                    let isModified = false;

                    if (!oldItem) {
                        // NEW ITEM - treat as modification
                        console.log(`➕ New item: ${newItem.item_name}`);
                        newItem.original_quantity = 0;
                        isModified = true;
                    } else if (parseFloat(oldItem.quantity || 0) !== parseFloat(newItem.quantity || 0)) {
                        // MODIFIED ITEM - quantity changed
                        console.log(`📝 Modified: ${newItem.item_name} (${oldItem.quantity} → ${newItem.quantity})`);
                        newItem.original_quantity = oldItem.quantity;
                        isModified = true;
                    }

                    if (isModified) {
                        modifiedItems.push(newItem);

                        // Get departments for this item
                        const deptIds = newItem.department_ids ||
                            (newItem.department_id ? [newItem.department_id] : []);

                        // Get printers for each department
                        for (const deptId of deptIds) {
                            if (deptId && deptId !== 'NO_DEPARTMENT' && deptId !== 'unknown') {
                                const { data: deptPrinters } = await supabase
                                    .from('department_printers')
                                    .select('printer_id')
                                    .eq('department_id', deptId);

                                deptPrinters?.forEach((dp: any) => {
                                    modifiedPrinters.add(dp.printer_id);
                                });
                            }
                        }
                    }
                }

                console.log(`📝 Modified items: ${modifiedItems.length}`);
                console.log(`🖨️ Affected printers: ${Array.from(modifiedPrinters).join(', ') || 'none'}`);

                // ✅ If no modifications detected, skip printing
                if (modifiedPrinters.size === 0) {
                    console.log(`⚠️ No modifications detected - skipping KOT print.`);
                    io.to(`restaurant:${kot.restaurant_id}`).emit('kot-updated', updatedKOT);
                    console.log(`\n✅ ========== KOT UPDATE COMPLETE (NO MODIFICATIONS) ==========\n`);
                    return res.json({ success: true, data: updatedKOT, message: 'KOT updated but not printed (no modifications detected)' });
                }

                // Create print jobs for affected printers
                const printJobs: Array<{ id: string; kotData: any; restaurantId: string; departmentId: string; priority: 'HIGH'; sectionPrinter?: any }> = [];

                console.log(`🎯 Printer-based selective printing: ${modifiedPrinters.size} printer(s) affected`);

                for (const printerId of Array.from(modifiedPrinters)) {
                    console.log(`\n🖨️ Processing printer: ${printerId}`);

                    // Get all departments connected to this printer
                    const { data: printerDepts, error: deptError } = await supabase
                        .from('department_printers')
                        .select('department_id')
                        .eq('printer_id', printerId);

                    if (deptError) {
                        console.error(`❌ Error fetching departments for printer ${printerId}:`, deptError);
                        continue;
                    }

                    const printerDeptIds = (printerDepts || []).map((pd: any) => pd.department_id);
                    console.log(`📋 Printer serves ${printerDeptIds.length} department(s)`);

                    // Get ALL items from ANY department connected to this printer
                    const printerItems = itemsWithQuantity.filter((item: any) => {
                        const itemDeptIds = item.department_ids ||
                            (item.department_id ? [item.department_id] : []);
                        return itemDeptIds.some((deptId: string) => printerDeptIds.includes(deptId));
                    });

                    if (printerItems.length === 0) {
                        console.log(`⚠️ No items for printer ${printerId}`);
                        continue;
                    }

                    const modifiedCount = printerItems.filter((item: any) =>
                        item.original_quantity !== undefined
                    ).length;

                    console.log(`� Printing ${printerItems.length} items (${modifiedCount} modified)`);

                    // Get printer details
                    const { data: printer, error: printerError } = await supabase
                        .from('printers')
                        .select('*')
                        .eq('id', printerId)
                        .single();

                    if (printerError || !printer) {
                        console.error(`❌ Printer ${printerId} not found`);
                        continue;
                    }

                    // Create print job with ALL items for this printer
                    const enrichedKot = await enrichKOTWithTableInfo({
                        ...updatedKOT,
                        items: printerItems,
                        printers: printer,
                        captain_name: captainName
                    });

                    printJobs.push({
                        id: kotId,
                        kotData: enrichedKot,
                        restaurantId: kot.restaurant_id,
                        departmentId: 'combined', // Not department-specific
                        priority: 'HIGH' as const
                    });
                }

                // ✅ NEW: Add ONE master print job for the section printer if available for update
                let finalSectionPrinter = null;
                try {
                    console.log(`🔍 Resolving section printer for table (update): ${kot.order_id}`);
                    // Fetch table_id for the order
                    const { data: orderData } = await supabase
                        .from('pos_orders')
                        .select('table_id')
                        .eq('id', kot.order_id)
                        .single();

                    if (orderData?.table_id) {
                        finalSectionPrinter = await resolvePrinterForTable(orderData.table_id, 'KOT');
                    }
                } catch (err) {
                    console.log('⚠️ Error in section printer resolution (update):', err);
                }

                if (finalSectionPrinter) {
                    console.log(`📍 Adding master update print job for section printer: ${finalSectionPrinter.name}`);
                    const enrichedSectionKot = await enrichKOTWithTableInfo({
                        ...updatedKOT,
                        items: itemsWithQuantity, // Use filtered items (quantity > 0)
                        printers: finalSectionPrinter,
                        captain_name: captainName
                    });
                    printJobs.push({
                        id: kotId,
                        kotData: enrichedSectionKot,
                        restaurantId: kot.restaurant_id,
                        departmentId: 'section',
                        priority: 'HIGH' as const
                    });
                }

                if (printJobs.length > 0) {
                    await printerQueue.addBatchPrintJobs(printJobs, io);
                    console.log(`✅ ${printJobs.length} print jobs queued for ${modifiedPrinters.size} printer(s)`);
                } else {
                    console.warn(`⚠️ No print jobs created - no departments or items found`);
                }
            }

            // Emit update event
            console.log(`⚡ Emitted kot-updated for KOT: ${kotId}`);
            io.to(`restaurant:${kot.restaurant_id}`).emit('kot-updated', updatedKOT);

            console.log(`\n✅ ========== KOT UPDATE COMPLETE ==========\n`);

            res.json({ success: true, data: updatedKOT });

            // Check table availability after KOT update
            await checkAndUpdateTableAvailability(kot.order_id, io);

        } catch (error: any) {
            console.error('❌ KOT update error:', error);
            res.status(500).json({ success: false, error: error.message });
        }
    },

    // Update KOT items V2 - Filters items by printer's connected departments
    // For V2 KOT system: ONE KOT per order, printing filtered by printer's departments
    updateKOTV2: async (req: Request, res: Response) => {
        const io: Server = req.app.get('io');
        const { kotId } = req.params;
        const { items: rawItems, reprint = true, source = 'VIEW_KOT', printer_id } = req.body;
        console.log(`📍 updateKOTV2 called with source: ${source}, printer_id: ${printer_id}`);

        const items = (rawItems || []).map((item: any) => ({
            ...item,
            quantity: parseFloat(parseFloat(item.quantity || 0).toFixed(2))
        }));

        try {
            console.log(`\n📝 ========== UPDATING KOT V2: ${kotId} ==========`);
            console.log(`📦 Items received: ${items.length}`);

            // Get existing KOT with printer info
            const { data: kot, error: kotError } = await supabase
                .from('kot_tickets')
                .select('*, printers(*)')
                .eq('id', kotId)
                .single();

            if (kotError || !kot) {
                console.log(`❌ KOT not found: ${kotId}`);
                return res.status(404).json({ success: false, error: 'KOT not found' });
            }

            console.log(`📋 Found KOT: ${kot.kot_number}, Order ID: ${kot.order_id}`);

            if (kot.status === 'SERVED' || kot.status === 'CANCELLED') {
                return res.status(400).json({ success: false, error: 'Cannot update served/cancelled KOT' });
            }

            // ✅ Aggressive Cleanup: Filter out items with quantity 0 for the KOT ticket JSON
            const activeKOTItems = items.filter((item: any) => parseFloat(item.quantity || 0) > 0);
            const totalQuantity = activeKOTItems.reduce((sum: number, item: any) => sum + parseFloat(item.quantity || 0), 0);

            if (activeKOTItems.length === 0) {
                // KOT is now empty, delete it entirely
                console.log(`🗑️ KOT ${kot.kot_number} (V2) is now empty. Deleting KOT and associated zero-qty items.`);

                // Delete the KOT ticket
                const { error: deleteKOTError } = await supabase
                    .from('kot_tickets')
                    .delete()
                    .eq('id', kotId);

                if (deleteKOTError) throw deleteKOTError;

                // Delete the corresponding order items from pos_order_items
                const orderItemIdsToDelete = items.map((i: any) => i.order_item_id).filter(Boolean);
                if (orderItemIdsToDelete.length > 0) {
                    await supabase
                        .from('pos_order_items')
                        .delete()
                        .in('id', orderItemIdsToDelete);
                }

                // Recalculate order totals
                await recalculateOrderTotals(kot.order_id);

                // release table
                await checkAndUpdateTableAvailability(kot.order_id, io);

                return res.json({
                    success: true,
                    message: `KOT ${kot.kot_number} was empty and has been deleted.`,
                    data: { kotId, orderId: kot.order_id, deleted: true }
                });
            }

            let updatedKOT: any;

            // ✅ DEFERRED UPDATE: We will update the KOT ticket AFTER new items get their IDs
            console.log(`⏳ Deferred KOT V2 ticket update until after item ID generation`);

            // === EDIT HISTORY TRACKING AND PRINT METADATA ===
            const oldKotItems = kot.items || [];
            const oldItemsMapForMetadata = new Map<string, any>();
            oldKotItems.forEach((item: any) => {
                const key = item.order_item_id || item.id || (item.is_open_item
                    ? `open_${item.item_id}_${item.custom_name || item.item_name}_${item.custom_price || item.unit_price}`
                    : `${item.item_id}_${item.variant_id || 'null'}`);
                oldItemsMapForMetadata.set(key, item);
            });

            // Enrichment: Add original_quantity for printing (to show NEW/MODIFIED tags)
            items.forEach((item: any) => {
                const key = item.order_item_id || item.id || (item.is_open_item
                    ? `open_${item.item_id}_${item.custom_name || item.item_name}_${item.custom_price || item.unit_price}`
                    : `${item.item_id}_${item.variant_id || 'null'}`);
                const oldItem = oldItemsMapForMetadata.get(key);
                if (oldItem) {
                    item.original_quantity = parseFloat(oldItem.quantity || 0);
                } else {
                    item.original_quantity = 0; // It's a new item
                }
            });

            for (const newItem of items) {
                const key = newItem.order_item_id || newItem.id || (newItem.is_open_item
                    ? `open_${newItem.item_id}_${newItem.custom_name || newItem.item_name}_${newItem.custom_price || newItem.unit_price}`
                    : `${newItem.item_id}_${newItem.variant_id || 'null'}`);
                const oldItem = oldItemsMapForMetadata.get(key);

                if (oldItem) {
                    const oldQty = parseFloat(oldItem.quantity || 0);
                    const newQty = parseFloat(newItem.quantity || 0);

                    if (oldQty !== newQty) {
                        console.log(`📊 Quantity change detected for ${newItem.item_name}: ${oldQty} -> ${newQty}`);

                        if (newQty === 0) {
                            await addEditHistoryEntry(
                                kot.order_id,
                                'ITEM_CANCELLED',
                                {
                                    item_name: newItem.item_name,
                                    variant_name: newItem.variant_name || undefined,
                                    cancelled_quantity: oldQty,
                                    description: `Cancelled ${newItem.item_name}${newItem.variant_name ? ` (${newItem.variant_name})` : ''} (qty: ${oldQty})`
                                }
                            );
                        } else if (newQty < oldQty) {
                            await addEditHistoryEntry(
                                kot.order_id,
                                'QUANTITY_REDUCED',
                                {
                                    item_name: newItem.item_name,
                                    variant_name: newItem.variant_name || undefined,
                                    old_quantity: oldQty,
                                    new_quantity: newQty,
                                    cancelled_quantity: oldQty - newQty,
                                    description: `Reduced ${newItem.item_name}${newItem.variant_name ? ` (${newItem.variant_name})` : ''} from ${oldQty} to ${newQty}`
                                }
                            );
                        } else if (newQty > oldQty) {
                            await addEditHistoryEntry(
                                kot.order_id,
                                'QUANTITY_INCREASED',
                                {
                                    item_name: newItem.item_name,
                                    variant_name: newItem.variant_name || undefined,
                                    old_quantity: oldQty,
                                    new_quantity: newQty,
                                    description: `Increased ${newItem.item_name}${newItem.variant_name ? ` (${newItem.variant_name})` : ''} from ${oldQty} to ${newQty}`
                                }
                            );
                        }
                    }
                } else if (parseFloat(newItem.quantity || 0) > 0) {
                    // Item didn't exist in old KOT
                    await addEditHistoryEntry(
                        kot.order_id,
                        'ITEM_ADDED',
                        {
                            item_name: newItem.item_name,
                            variant_name: newItem.variant_name || undefined,
                            quantity: newItem.quantity,
                            description: `Added ${newItem.item_name}${newItem.variant_name ? ` (${newItem.variant_name})` : ''} (qty: ${newItem.quantity})`
                        }
                    );
                }
            }
            // === END EDIT HISTORY TRACKING ===

            // Update corresponding order items in pos_order_items
            console.log(`\n🔄 Updating pos_order_items...`);
            for (const item of items) {
                const lineTotal = item.line_total ?? ((item.unit_price || 0) * item.quantity);
                const taxAmount = item.tax_amount ?? 0;
                const totalAmount = item.total_amount ?? (lineTotal + taxAmount);

                if (item.order_item_id) {
                    const { error: itemUpdateError } = await supabase
                        .from('pos_order_items')
                        .update({
                            quantity: item.quantity,
                            line_total: lineTotal,
                            tax_amount: taxAmount,
                            total_amount: totalAmount
                        })
                        .eq('id', item.order_item_id);

                    if (itemUpdateError) {
                        console.log(`   ❌ Error updating item: ${itemUpdateError.message}`);
                    } else {
                        console.log(`   ✅ Updated pos_order_items id=${item.order_item_id}`);

                        // If quantity is 0, HARD DELETE it from pos_order_items
                        if (Number(item.quantity) === 0) {
                            console.log(`🗑️ Hard deleting cancelled order item: ${item.item_name} (id: ${item.order_item_id})`);
                            await supabase
                                .from('pos_order_items')
                                .delete()
                                .eq('id', item.order_item_id);
                        }
                    }
                } else if (parseFloat(item.quantity || 0) > 0) {
                    // ✨ NEW ITEM - Insert into pos_order_items
                    console.log(`✨ NEW ITEM detected in Update KOT: ${item.item_name}. Inserting...`);
                    const { data: newOrderItem, error: itemInsertError } = await supabase
                        .from('pos_order_items')
                        .insert({
                            order_id: kot.order_id,
                            item_id: item.item_id,
                            variant_id: item.variant_id || null,
                            item_name: item.item_name,
                            variant_name: item.variant_name || null,
                            quantity: item.quantity,
                            unit_price: item.unit_price || 0,
                            line_total: lineTotal,
                            tax_amount: taxAmount,
                            total_amount: totalAmount,
                            kot_number: kot.kot_number,
                            is_open_item: item.is_open_item || false,
                            custom_name: item.is_open_item ? item.item_name : null,
                            custom_price: item.is_open_item ? (item.unit_price || item.base_price) : null,
                            status: 'SENT_TO_KITCHEN',
                            kot_printed_at: new Date().toISOString()
                        })
                        .select('id')
                        .single();

                    if (itemInsertError) {
                        console.log(`   ❌ Error inserting new item: ${itemInsertError.message}`);
                    } else {
                        console.log(`   ✅ Successfully inserted new item id=${newOrderItem.id}`);
                        item.order_item_id = newOrderItem.id;
                    }
                }
            }

            // ✅ FINALIZE KOT V2: Update KOT items JSON AFTER all items have IDs
            const finalKOTItemsV2 = items.filter((item: any) => parseFloat(item.quantity || 0) > 0);
            const finalTotalQuantityV2 = finalKOTItemsV2.reduce((sum: number, item: any) => sum + parseFloat(item.quantity || 0), 0);

            const { data: kotDataV2, error: kotPutErrorV2 } = await supabase
                .from('kot_tickets')
                .update({
                    items: finalKOTItemsV2,
                    total_items: finalTotalQuantityV2,
                    ticket_type: 'MODIFY'
                })
                .eq('id', kotId)
                .select('*, printers(*)')
                .single();

            if (kotPutErrorV2) throw kotPutErrorV2;
            updatedKOT = kotDataV2;
            console.log(`✅ KOT V2 ticket updated in database with all item IDs`);

            // Recalculate and update pos_orders totals
            await recalculateOrderTotals(kot.order_id);

            // V2 PRINT LOGIC: Filter items by printer's connected departments
            if (reprint) {
                console.log(`\n🖨️ V2: Preparing to print KOT filtered by printer's departments...`);

                // Filter out items with quantity <= 0
                const itemsWithQuantity = items.filter((item: any) => parseFloat(item.quantity || 0) > 0);

                if (itemsWithQuantity.length === 0) {
                    console.log(`⚠️ No items to print - all items have quantity 0. Skipping KOT print.`);
                    io.to(`restaurant:${kot.restaurant_id}`).emit('kot-updated', updatedKOT);
                    return res.json({ success: true, data: updatedKOT, message: 'KOT updated but not printed (no items with quantity > 0)' });
                }

                // Fetch captain/user info for printing
                const reqUserId = req.headers['x-user-id'] as string | undefined;
                const effectiveUserId = reqUserId || kot.created_by || null;
                const captainName = await resolveCaptainName(effectiveUserId);
                console.log(`👤 [KOT_LOG] Resolved captain name for update V2: ${captainName} (from effective ID: ${effectiveUserId})`);

                // Determine which printer to use (passed printer_id or KOT's printer)
                const targetPrinterId = printer_id || kot.printer_id;

                if (!targetPrinterId) {
                    console.log(`⚠️ No printer specified for KOT update. Using fallback logic.`);
                }

                // Get all departments connected to this printer
                console.log(`📋 Finding departments for printer: ${targetPrinterId}`);
                const { data: printerDepartments, error: deptError } = await supabase
                    .from('department_printers')
                    .select('department_id, kitchen_departments(id, name)')
                    .eq('printer_id', targetPrinterId);

                if (deptError) {
                    console.error(`❌ Error fetching printer departments:`, deptError);
                }

                const connectedDeptIds = new Set<string>();
                (printerDepartments || []).forEach((dp: any) => {
                    if (dp.department_id) {
                        connectedDeptIds.add(dp.department_id);
                    }
                });

                console.log(`📋 Printer ${targetPrinterId} connected to ${connectedDeptIds.size} department(s): ${Array.from(connectedDeptIds).join(', ')}`);

                // Filter items that belong to those departments
                const filteredItems = itemsWithQuantity.filter((item: any) => {
                    const itemDeptIds = item.department_ids || (item.department_id ? [item.department_id] : []);
                    // Item is included if ANY of its departments is connected to the printer
                    return itemDeptIds.some((deptId: string) => connectedDeptIds.has(deptId));
                });

                console.log(`📦 Filtered ${filteredItems.length} items (out of ${itemsWithQuantity.length}) for this printer`);

                if (filteredItems.length === 0) {
                    console.log(`⚠️ No items for this printer's departments. Skipping print.`);
                    io.to(`restaurant:${kot.restaurant_id}`).emit('kot-updated', updatedKOT);
                    return res.json({ success: true, data: updatedKOT, message: 'KOT updated but no items for this printer' });
                }

                // Get printer details
                const { data: printer } = await supabase
                    .from('printers')
                    .select('*')
                    .eq('id', targetPrinterId)
                    .single();

                // Create ONE print job with filtered items
                const enrichedKot = await enrichKOTWithTableInfo({
                    ...updatedKOT,
                    items: filteredItems,
                    printers: printer,
                    captain_name: captainName
                });

                const printJob = {
                    id: kotId,
                    kotData: enrichedKot,
                    restaurantId: kot.restaurant_id,
                    departmentId: 'combined',
                    priority: 'HIGH' as const
                };

                await printerQueue.addBatchPrintJobs([printJob], io);
                console.log(`✅ 1 print job queued with ${filteredItems.length} items for printer ${printer?.name || targetPrinterId}`);

                // Also print to section printer if available using new priority logic
                let sectionPrinter = null;
                try {
                    const { data: v2OrderData } = await supabase
                        .from('pos_orders')
                        .select('table_id')
                        .eq('id', kot.order_id)
                        .single();

                    if (v2OrderData?.table_id) {
                        sectionPrinter = await resolvePrinterForTable(v2OrderData.table_id, 'KOT');
                    }
                } catch (err) {
                    console.log('⚠️ Error in V2 section printer resolution:', err);
                }

                if (sectionPrinter && sectionPrinter.id !== targetPrinterId) {
                    console.log(`📍 V2: Adding master update print job for section printer: ${sectionPrinter.name}`);
                    const enrichedSectionKot = await enrichKOTWithTableInfo({
                        ...updatedKOT,
                        items: itemsWithQuantity, // All items for section printer
                        printers: sectionPrinter,
                        captain_name: captainName
                    });
                    const sectionPrintJob = {
                        id: kotId,
                        kotData: enrichedSectionKot,
                        restaurantId: kot.restaurant_id,
                        departmentId: 'section',
                        priority: 'HIGH' as const
                    };
                    await printerQueue.addBatchPrintJobs([sectionPrintJob], io);
                }
            }

            // Emit update event
            io.to(`restaurant:${kot.restaurant_id}`).emit('kot-updated', updatedKOT);
            console.log(`\n✅ ========== KOT V2 UPDATE COMPLETE ==========\n`);

            res.json({ success: true, data: updatedKOT });

            // Check table availability after KOT update
            await checkAndUpdateTableAvailability(kot.order_id, io);

        } catch (error: any) {
            console.error('❌ KOT V2 update error:', error);
            res.status(500).json({ success: false, error: error.message });
        }
    },

    // Delete KOT - Remove KOT and its items from order
    deleteKOT: async (req: Request, res: Response) => {
        const io: Server = req.app.get('io');
        const { kotId } = req.params;

        try {
            console.log(`\n🗑️ ========== DELETING KOT: ${kotId} ==========`);

            // Get the KOT with all details
            const { data: kot, error: kotError } = await supabase
                .from('kot_tickets')
                .select('*')
                .eq('id', kotId)
                .single();

            if (kotError || !kot) {
                console.log(`❌ KOT not found: ${kotId}`);
                return res.status(404).json({ success: false, error: 'KOT not found' });
            }

            console.log(`📋 Found KOT: ${kot.kot_number}, Order ID: ${kot.order_id}`);

            // Check if KOT can be deleted (don't allow deletion of served/cancelled KOTs)
            if (kot.status === 'SERVED') {
                return res.status(400).json({
                    success: false,
                    error: 'Cannot delete served KOT. Please cancel items instead.'
                });
            }

            // Get order to verify it exists
            const { data: order, error: orderError } = await supabase
                .from('pos_orders')
                .select('*')
                .eq('id', kot.order_id)
                .single();

            if (orderError || !order) {
                console.log(`❌ Order not found: ${kot.order_id}`);
                return res.status(404).json({ success: false, error: 'Order not found' });
            }

            console.log(`📦 Order found: ${order.order_number}`);
            const { data: billsBeforeDelete, error: billsBeforeError } = await supabase
                .from('pos_bills')
                .select('id, bill_number, bill_status, payment_status, total_amount, updated_at')
                .eq('order_id', kot.order_id);
            if (billsBeforeError) {
                console.warn(`[KOT][BILL-GUARD] Failed to fetch bills before KOT delete for order ${kot.order_id}:`, billsBeforeError);
            } else {
                console.log(`[KOT][BILL-GUARD] Before delete, order=${kot.order_id}, bills=${billsBeforeDelete?.length || 0}`, billsBeforeDelete || []);
            }

            // Extract order_item_ids from KOT items
            const orderItemIds: string[] = [];
            if (kot.items && Array.isArray(kot.items)) {
                kot.items.forEach((item: any) => {
                    if (item.order_item_id) {
                        orderItemIds.push(item.order_item_id);
                    }
                });
            }

            console.log(`📋 Found ${orderItemIds.length} order items to delete from KOT`);

            // ✅ GUARD: Prevent deleting the last active items in the order
            if (orderItemIds.length > 0) {
                const { data: remainingAfterDelete } = await supabase
                    .from('pos_order_items')
                    .select('id')
                    .eq('order_id', kot.order_id)
                    .eq('is_cancelled', false)
                    .gt('quantity', 0)
                    .not('id', 'in', `(${orderItemIds.join(',')})`);

                if (!remainingAfterDelete || remainingAfterDelete.length === 0) {
                    console.log(`🛡️ [LAST-ITEM-GUARD] Blocked deleteKOT — would leave 0 active items in order ${kot.order_id}`);
                    return res.status(400).json({
                        success: false,
                        message: 'Cannot delete this KOT. It contains the last items in the order. Please add another item first.'
                    });
                }
            }

            // Delete order items from pos_order_items
            if (orderItemIds.length > 0) {
                console.log(`🗑️ Deleting order items: ${orderItemIds.join(', ')}`);
                const { error: deleteItemsError } = await supabase
                    .from('pos_order_items')
                    .delete()
                    .in('id', orderItemIds);

                if (deleteItemsError) {
                    console.error(`❌ Error deleting order items:`, deleteItemsError);
                    throw new Error(`Failed to delete order items: ${deleteItemsError.message}`);
                }
                console.log(`✅ Successfully deleted ${orderItemIds.length} order items`);

                // === EDIT HISTORY TRACKING FOR DELETED ITEMS ===
                // Track each deleted item from View KOT
                for (const item of kot.items) {
                    if (item.order_item_id && parseFloat(item.quantity || 0) > 0) {
                        await addEditHistoryEntry(
                            kot.order_id,
                            'ITEM_CANCELLED',
                            {
                                item_name: item.item_name,
                                variant_name: item.variant_name || undefined,
                                cancelled_quantity: parseFloat(item.quantity || 0),
                                description: `Deleted ${item.item_name}${item.variant_name ? ` (${item.variant_name})` : ''} (qty: ${item.quantity})`
                            }
                        );
                    }
                }
                // === END EDIT HISTORY TRACKING ===
            }

            // Delete the KOT from kot_tickets
            console.log(`🗑️ Deleting KOT ticket: ${kot.kot_number}`);
            const { error: deleteKOTError } = await supabase
                .from('kot_tickets')
                .delete()
                .eq('id', kotId);

            if (deleteKOTError) {
                console.error(`❌ Error deleting KOT:`, deleteKOTError);
                throw new Error(`Failed to delete KOT: ${deleteKOTError.message}`);
            }
            console.log(`✅ Successfully deleted KOT ticket`);

            // Recalculate and update pos_orders totals
            await recalculateOrderTotals(kot.order_id);

            // Re-fetch totals for the response
            const { data: updatedOrder } = await supabase
                .from('pos_orders')
                .select('subtotal, tax_amount, total_amount')
                .eq('id', kot.order_id)
                .single();

            const newSubtotal = updatedOrder?.subtotal || 0;
            const newTaxAmount = updatedOrder?.tax_amount || 0;
            const newTotalAmount = updatedOrder?.total_amount || 0;
            const newTotalQuantity = 0; // Will be recalculated if needed, but we don't return it accurately here anymore
            const { data: billsAfterDelete, error: billsAfterError } = await supabase
                .from('pos_bills')
                .select('id, bill_number, bill_status, payment_status, total_amount, updated_at')
                .eq('order_id', kot.order_id);
            if (billsAfterError) {
                console.warn(`[KOT][BILL-GUARD] Failed to fetch bills after KOT delete for order ${kot.order_id}:`, billsAfterError);
            } else {
                console.log(`[KOT][BILL-GUARD] After delete, order=${kot.order_id}, bills=${billsAfterDelete?.length || 0}`, billsAfterDelete || []);
            }

            // Emit socket events for order and KOT updates
            console.log(`⚡ Emitted kot-deleted for KOT: ${kotId}`);
            io.to(`restaurant:${kot.restaurant_id}`).emit('kot-deleted', {
                kotId: kotId,
                kotNumber: kot.kot_number,
                orderId: kot.order_id
            });

            console.log(`⚡ Emitted order-updated for order: ${kot.order_id}`);
            io.to(`restaurant:${kot.restaurant_id}`).emit('order-updated', {
                orderId: kot.order_id,
                subtotal: newSubtotal,
                tax_amount: newTaxAmount,
                total_amount: newTotalAmount
            });

            if (kot.department_id) {
                console.log(`⚡ Emitted kot-deleted to department: ${kot.department_id}`);
                io.to(`department:${kot.department_id}`).emit('kot-deleted', {
                    kotId: kotId,
                    kotNumber: kot.kot_number,
                    orderId: kot.order_id
                });
            }

            console.log(`\n✅ ========== KOT DELETE COMPLETE ==========`);
            console.log(`✅ KOT ${kot.kot_number} deleted successfully`);
            console.log(`✅ Removed ${orderItemIds.length} items from order`);
            console.log(`✅ Updated order totals`);



            res.json({
                success: true,
                message: `KOT ${kot.kot_number} deleted successfully`,
                data: {
                    kotId: kotId,
                    kotNumber: kot.kot_number,
                    orderId: kot.order_id,
                    deletedItemsCount: orderItemIds.length,
                    newOrderTotals: {
                        subtotal: newSubtotal,
                        tax_amount: newTaxAmount,
                        total_amount: newTotalAmount,
                        total_quantity: newTotalQuantity
                    }
                }
            });

            // Check table availability after KOT deletion
            await checkAndUpdateTableAvailability(kot.order_id, io);

        } catch (error: any) {
            console.error('❌ KOT delete error:', error);
            res.status(500).json({ success: false, error: error.message });
        }
    }
};

// Helper: Generate KOT number - ATOMIC (using RPC to prevent race conditions)
export async function generateKOTNumber(restaurantId: string, customDate?: Date): Promise<string> {
    const maxRetries = 3;
    for (let attempt = 0; attempt < maxRetries; attempt++) {
        try {
            const date = customDate || new Date();
            const dateObj = date.toISOString().split('T')[0]; // YYYY-MM-DD format

            // Use atomic RPC function for KOT generation (prevents race conditions)
            const { data, error } = await supabase.rpc('get_next_kot_number', {
                p_restaurant_id: restaurantId,
                p_custom_date: dateObj
            });

            if (error) {
                console.error(`❌ RPC Error getting KOT number (attempt ${attempt + 1}):`, error);
                if (attempt === maxRetries - 1) throw error;
                await new Promise(resolve => setTimeout(resolve, 50 + Math.random() * 100));
                continue;
            }

            const kotNumber = data as string;
            console.log(`🎫 Got next KOT number (atomic): ${kotNumber}`);
            return kotNumber;
        } catch (error) {
            console.error(`❌ Error calling generateKOTNumber (attempt ${attempt + 1}):`, error);
            if (attempt === maxRetries - 1) {
                // Fallback to legacy method if RPC completely fails
                console.warn(`⚠️ Using legacy KOT generation method as fallback`);
                return generateKOTNumberLegacy(restaurantId, customDate);
            }
            await new Promise(resolve => setTimeout(resolve, 50 + Math.random() * 100));
        }
    }
    throw new Error('Failed to get KOT number after multiple attempts');
}

/**
 * Legacy KOT number generation (fallback if RPC fails)
 * NOT atomic - should only be used as fallback
 */
async function generateKOTNumberLegacy(restaurantId: string, customDate?: Date): Promise<string> {
    const date = customDate || new Date();
    const dateStr = date.toISOString().split('T')[0].replace(/-/g, '');

    // Get start and end of the day for proper date range
    const startOfDay = new Date(date);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(date);
    endOfDay.setHours(23, 59, 59, 999);

    const { data: allKots } = await supabase
        .from('kot_tickets')
        .select('kot_number')
        .eq('restaurant_id', restaurantId)
        .gte('created_at', startOfDay.toISOString())
        .lte('created_at', endOfDay.toISOString());

    let sequence = 1;
    if (allKots && allKots.length > 0) {
        const maxSequence = Math.max(...allKots.map(kot => {
            const match = kot.kot_number.match(/-(\d{3})$/);
            return match ? parseInt(match[1], 10) : 0;
        }));
        sequence = maxSequence + 1;
    }

    return `KOT-${dateStr}-${String(sequence).padStart(3, '0')}`;
}

// Core Helper for Table Availability
export const checkAndUpdateTableAvailability = async (orderId: string, io: Server) => {
    try {
        console.log(`\n🔍 [AVAILABILITY_CHECK_BACKEND] Checking order: ${orderId}`);

        // 1. Get all active (not cancelled AND quantity > 0) items for this order
        const { data: activeItems, error: itemsError } = await supabase
            .from('pos_order_items')
            .select('*')
            .eq('order_id', orderId)
            .eq('is_cancelled', false)
            .gt('quantity', 0);

        if (itemsError) throw itemsError;

        // 2. Get the order to find the table_id and restaurant_id
        const { data: order, error: orderError } = await supabase
            .from('pos_orders')
            .select('table_id, restaurant_id')
            .eq('id', orderId)
            .single();

        if (orderError) throw orderError;

        if (!order || !order.table_id) {
            console.log('ℹ️ Order has no table assigned. Skipping availability update.');
            return;
        }

        const activeCount = activeItems?.length || 0;
        console.log(`ℹ️ [AVAILABILITY] Active items count: ${activeCount}`);

        if (activeCount === 0) {
            console.log(`🎯 [AVAILABILITY_BACKEND] No active items remain. Setting table ${order.table_id} to AVAILABLE.`);
            // Apply same cancellation reset rules as item-cancel flow.
            await resetOrderAndBillsForCancelledState(orderId, new Date().toISOString());


            // Update table status
            const { data: updatedTable, error: tableError } = await supabase
                .from('restaurant_tables')
                .update({
                    status: 'AVAILABLE',
                    current_order_id: null
                })
                .eq('id', order.table_id)
                .eq('current_order_id', orderId)
                .select('id')
                .maybeSingle();

            if (tableError) throw tableError;

            // Order + bill financials are already cancelled/zeroed above.

            console.log(`[AVAILABILITY_BACKEND] Order ${orderId} cancelled and financials reset because no active items remain.`);

            if (updatedTable) {
                // Emit socket event for real-time update
                io.to(`restaurant:${order.restaurant_id}`).emit('table-updated', {
                    tableId: order.table_id,
                    status: 'AVAILABLE',
                    orderId: null
                });
                console.log('⚡ Emitted table-updated (AVAILABLE) for table:', order.table_id);
            } else {
                console.log(`⏭️ [AVAILABILITY_BACKEND] Skipped table clear because table is no longer owned by order ${orderId}`);
            }
        }
    } catch (error) {
        console.error('❌ Error in checkAndUpdateTableAvailability:', error);
    }
};
