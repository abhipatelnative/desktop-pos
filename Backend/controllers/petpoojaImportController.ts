import { Request, Response } from 'express';
import { supabase } from '../config/database';
import { Server } from 'socket.io';
import { generateOrderNumber } from './orderController';
import { generateKOTNumber } from './kotController';

/**
 * PetPooja Import Controller
 * 
 * Handles importing "Item Wise Invoice Report" from PetPooja POS.
 * Groups items by Invoice Number and creates Order, KOT, Bill, and Payment records.
 */

interface PetPoojaRow {
    Restaurant: string;
    Date: string;
    Timestamp: string;
    'Invoice No.': string;
    'Payment Type': string;
    'Order Type': string;
    'Item Name': string;
    Price: string;
    'Qty.': string;
    'Sub Total': string;
    Discount: string;
    Tax: string;
    'Final Total': string;
    Status: string;
    'Table No.': string;
    Area: string;
    'Server Name': string;
    Category: string;
    Phone: string;
    Name: string;
    [key: string]: string;
}

/**
 * Robust CSV parser that handles quoted values with commas
 */
function parseCSV(csvText: string): string[][] {
    const rows: string[][] = [];
    let currentRow: string[] = [];
    let currentCell = '';
    let inQuotes = false;

    for (let i = 0; i < csvText.length; i++) {
        const char = csvText[i];
        const nextChar = csvText[i + 1];

        if (char === '"') {
            if (inQuotes && nextChar === '"') {
                currentCell += '"';
                i++;
            } else {
                inQuotes = !inQuotes;
            }
        } else if (char === ',' && !inQuotes) {
            currentRow.push(currentCell.trim());
            currentCell = '';
        } else if ((char === '\r' || char === '\n') && !inQuotes) {
            if (currentCell !== '' || currentRow.length > 0) {
                currentRow.push(currentCell.trim());
                rows.push(currentRow);
                currentRow = [];
                currentCell = '';
            }
            if (char === '\r' && nextChar === '\n') i++;
        } else {
            currentCell += char;
        }
    }

    if (currentCell !== '' || currentRow.length > 0) {
        currentRow.push(currentCell.trim());
        rows.push(currentRow);
    }

    return rows;
}

/**
 * Calculate tax breakdown from subtotal based on restaurant's tax configuration
 * Tax amounts are kept at exactly 4 decimal places for precision
 */
function calculateTaxBreakdown(subtotal: number, taxConfig: any[], orderType: string = 'dine_in') {
    const taxBreakdown: any[] = [];
    let totalTax = 0;
    let cgstAmount = 0;
    let sgstAmount = 0;

    taxConfig.forEach((tax: any) => {
        if (!tax.is_active) return;

        // Check if tax applies to this order type
        const orderTypeKey = orderType.toLowerCase().replace('_', '');
        if (tax.order_types && !tax.order_types[orderTypeKey] && !tax.order_types['dine_in']) {
            return;
        }

        if (tax.type === 'PERCENTAGE') {
            // Calculate tax and keep at exactly 4 decimal places (no rounding beyond that)
            const taxAmount = parseFloat(((subtotal * tax.amount) / 100).toFixed(4));

            totalTax += taxAmount;
            if (tax.title?.toUpperCase().includes('CGST')) {
                cgstAmount = taxAmount;
            } else if (tax.title?.toUpperCase().includes('SGST')) {
                sgstAmount = taxAmount;
            }

            taxBreakdown.push({
                title: tax.title,
                rate: tax.amount,
                amount: taxAmount, // Already at 4 decimals
                type: 'PERCENTAGE'
            });
        }
    });

    // Ensure precision
    totalTax = parseFloat(totalTax.toFixed(4));

    return { taxBreakdown, totalTax, cgstAmount, sgstAmount, serviceCharge: 0 };
}

/**
 * Apply rounding based on restaurant settings
 */
function applyRounding(amount: number, roundingEnabled: boolean, roundingMethod: string, roundingTo: number): { roundedAmount: number, roundOff: number } {
    if (!roundingEnabled) {
        return { roundedAmount: amount, roundOff: 0 };
    }

    const roundTo = roundingTo || 1;
    let roundedAmount = amount;

    switch (roundingMethod) {
        case 'ROUND_UP':
            roundedAmount = Math.ceil(amount / roundTo) * roundTo;
            break;
        case 'ROUND_DOWN':
            roundedAmount = Math.floor(amount / roundTo) * roundTo;
            break;
        case 'ROUND_NEAREST':
        default:
            roundedAmount = Math.round(amount / roundTo) * roundTo;
            break;
    }

    const roundOff = parseFloat((roundedAmount - amount).toFixed(2));
    return { roundedAmount: parseFloat(roundedAmount.toFixed(2)), roundOff };
}

export const processPetPoojaCSVData = async (csvContent: string, restaurantId: string, userId: string | null) => {
    const startTime = Date.now();
    const allRows = parseCSV(csvContent);

    let headerIndex = -1;
    for (let i = 0; i < allRows.length; i++) {
        if (allRows[i].includes('Restaurant') && allRows[i].includes('Invoice No.')) {
            headerIndex = i;
            break;
        }
    }

    if (headerIndex === -1) {
        throw new Error('Invalid PetPooja CSV format: Header not found');
    }

    const headers = allRows[headerIndex].map(h => h.trim());
    const dataRows = allRows.slice(headerIndex + 1);

    const ungroupedRecords: PetPoojaRow[] = dataRows
        .filter(row => row.length >= headers.length)
        .map(row => {
            const obj: any = {};
            headers.forEach((header, index) => {
                obj[header] = row[index];
            });
            return obj as PetPoojaRow;
        })
        .filter(record => record.Status === 'Success');

    if (ungroupedRecords.length === 0) {
        return { success: true, message: 'No valid "Success" records found to import', summary: { success: 0 } };
    }

    // Group by Invoice No.
    const groupedInvoicesMap = new Map<string, PetPoojaRow[]>();
    ungroupedRecords.forEach(record => {
        const invoiceNo = record['Invoice No.'];
        if (!groupedInvoicesMap.has(invoiceNo)) {
            groupedInvoicesMap.set(invoiceNo, []);
        }
        groupedInvoicesMap.get(invoiceNo)!.push(record);
    });

    // Collect all invoice numbers and their dates
    const invoiceData = Array.from(groupedInvoicesMap.entries()).map(([invoiceNo, items]) => {
        const timestamp = new Date(items[0].Timestamp);
        const startOfDay = new Date(timestamp);
        startOfDay.setHours(0, 0, 0, 0);
        const endOfDay = new Date(timestamp);
        endOfDay.setHours(23, 59, 59, 999);
        return { invoiceNo, timestamp, startOfDay, endOfDay, items };
    });

    // 1. Bulk check for duplicates
    const { data: existingBills } = await supabase
        .from('pos_bills')
        .select('invoice_number, created_at')
        .eq('restaurant_id', restaurantId)
        .in('invoice_number', invoiceData.map(d => d.invoiceNo));

    const existingInvoiceSet = new Set<string>();
    existingBills?.forEach(b => {
        const date = b.created_at.split('T')[0];
        existingInvoiceSet.add(`${b.invoice_number}_${date}`);
    });

    // Filter out duplicates
    const newInvoices = invoiceData.filter(d => {
        const dateStr = d.timestamp.toISOString().split('T')[0];
        return !existingInvoiceSet.has(`${d.invoiceNo}_${dateStr}`);
    });

    const duplicateCount = invoiceData.length - newInvoices.length;
    if (newInvoices.length === 0) {
        return {
            success: true,
            message: 'All records in CSV are already imported',
            summary: { totalUniqueInvoices: invoiceData.length, success: 0, duplicates: duplicateCount, errors: 0 }
        };
    }

    // 2. Pre-fetch mappings and restaurant settings
    const [tablesResponse, menuItemsResponse, usersResponse, restaurantResponse, itemDepartmentsResponse, sectionsResponse] = await Promise.all([
        supabase.from('restaurant_tables').select('id, table_number').eq('restaurant_id', restaurantId),
        supabase.from('menu_items').select('id, name, is_open_item, department_id').eq('restaurant_id', restaurantId).eq('is_deleted', false),
        supabase.from('users').select('id, first_name, last_name, email').eq('is_active', true).eq('is_deleted', false),
        supabase.from('restaurants').select('taxes, rounding_enabled, rounding_method, rounding_to').eq('id', restaurantId).single(),
        supabase.from('menu_item_departments').select('menu_item_id, department_id'),
        supabase.from('restaurant_sections').select('id, name, code').eq('restaurant_id', restaurantId).eq('is_deleted', false)
    ]);

    if (restaurantResponse.error) {
        console.error('❌ Error fetching restaurant settings:', restaurantResponse.error);
    }

    if (!restaurantResponse.data) {
        throw new Error(`Restaurant not found for ID: ${restaurantId}`);
    }

    const restaurantSettings = restaurantResponse.data;
    const taxConfig = restaurantSettings.taxes || [];

    const tableMap = new Map<string, string>();
    tablesResponse.data?.forEach(t => {
        if (t.table_number) {
            tableMap.set(t.table_number.toString().trim().toLowerCase(), t.id);
        }
    });

    const menuItemMap = new Map<string, any>();
    menuItemsResponse.data?.forEach(item => {
        if (item.name) {
            const normalizedItemName = item.name.toLowerCase().trim().replace(/\s+/g, ' ');
            menuItemMap.set(normalizedItemName, item);
        }
    });

    // Create user map with fuzzy name matching
    // Supports: "John Doe", "JohnDoe", "johndoe", "C1" (first="C", last="1"), etc.
    const userMap = new Map<string, string>();
    usersResponse.data?.forEach(user => {
        const firstName = (user.first_name || '').toLowerCase().trim();
        const lastName = (user.last_name || '').toLowerCase().trim();
        const fullName = `${firstName} ${lastName}`.trim();
        const fullNameNoSpace = `${firstName}${lastName}`;

        // Map all variations
        if (fullName) userMap.set(fullName, user.id); // "john doe"
        if (fullNameNoSpace) userMap.set(fullNameNoSpace, user.id); // "johndoe"
        if (firstName) userMap.set(firstName, user.id); // "john"

        // Email username mapping (e.g., "john" from "john@example.com")
        if (user.email) {
            const emailUser = user.email.split('@')[0].toLowerCase().trim();
            userMap.set(emailUser, user.id);
        }
    });

    // Create item-to-department map
    const itemDepartmentMap = new Map<string, string>(); // menu_item_id -> department_id
    itemDepartmentsResponse.data?.forEach(mapping => {
        itemDepartmentMap.set(mapping.menu_item_id, mapping.department_id);
    });

    // Create section name map (Area field from CSV -> section name)
    const sectionMap = new Map<string, string>(); // normalized area name -> section name
    sectionsResponse.data?.forEach(section => {
        if (section.name) {
            const normalizedName = section.name.toLowerCase().trim();
            sectionMap.set(normalizedName, section.name);
        }
        if (section.code) {
            const normalizedCode = section.code.toLowerCase().trim();
            sectionMap.set(normalizedCode, section.name);
        }
    });

    const openItemTemplate = menuItemsResponse.data?.find(item => item.is_open_item || item.name?.toLowerCase().includes('open item'));
    const fallbackItemId = openItemTemplate?.id || menuItemsResponse.data?.[0]?.id || null;

    // 3. Resolve Sequences by Date
    const dateGroups = new Map<string, typeof newInvoices>();
    newInvoices.forEach(inv => {
        const dateStr = inv.timestamp.toISOString().split('T')[0];
        if (!dateGroups.has(dateStr)) dateGroups.set(dateStr, []);
        dateGroups.get(dateStr)!.push(inv);
    });

    const preparedOrders: any[] = [];
    const invoiceMapping = new Map<string, any>(); // To link back after insert

    for (const [dateStr, invoices] of dateGroups.entries()) {
        const date = new Date(dateStr);
        const startOfDay = new Date(date); startOfDay.setHours(0, 0, 0, 0);
        const endOfDay = new Date(date); endOfDay.setHours(23, 59, 59, 999);

        // Fetch current max sequence once per date
        const [orderNumbers, kotNumbers] = await Promise.all([
            supabase.from('pos_orders').select('order_number').eq('restaurant_id', restaurantId).gte('created_at', startOfDay.toISOString()).lte('created_at', endOfDay.toISOString()),
            supabase.from('kot_tickets').select('kot_number').eq('restaurant_id', restaurantId).gte('created_at', startOfDay.toISOString()).lte('created_at', endOfDay.toISOString())
        ]);

        const getNextSeq = (nums: any[], prefix: string) => {
            const seqs = nums.map(n => {
                const match = n[Object.keys(n)[0]].match(/-(\d{3})$/);
                return match ? parseInt(match[1], 10) : 0;
            });
            return seqs.length > 0 ? Math.max(...seqs) : 0;
        };

        let orderSeq = getNextSeq(orderNumbers.data || [], 'ORD');
        let kotSeq = getNextSeq(kotNumbers.data || [], 'KOT');

        const formattedDate = dateStr.replace(/-/g, '');

        invoices.forEach(inv => {
            orderSeq++;
            kotSeq++;
            const orderNumber = `ORD-${formattedDate}-${String(orderSeq).padStart(3, '0')}`;
            const kotNumber = `KOT-${formattedDate}-${String(kotSeq).padStart(3, '0')}`;

            const firstItem = inv.items[0];
            const subtotal = inv.items.reduce((sum, item) => sum + parseFloat(item['Sub Total']?.replace(/,/g, '') || '0'), 0);
            const discountAmount = inv.items.reduce((sum, item) => sum + parseFloat(item.Discount?.replace(/,/g, '') || '0'), 0);

            const tableNoRaw = firstItem['Table No.'];
            const tableNo = (tableNoRaw && tableNoRaw !== 'N/A') ? tableNoRaw.toString().trim().toLowerCase() : null;
            const tableId = tableNo ? tableMap.get(tableNo) : null;

            // Debug: Log table lookup failures
            if (tableNo && !tableId) {
                console.warn(`⚠️ Table not found: "${tableNoRaw}" (normalized: "${tableNo}") for Invoice ${inv.invoiceNo}`);
            }

            const orderType = firstItem['Order Type']?.toLowerCase().includes('dine') ? 'DINE_IN' :
                (firstItem['Order Type']?.toLowerCase().includes('del') ? 'DELIVERY' : 'TAKEAWAY');

            // Calculate subtotal after discount (tax should be on discounted amount)
            const subtotalAfterDiscount = subtotal - discountAmount;

            // Calculate tax from subtotal AFTER discount using restaurant's tax configuration
            const { taxBreakdown, totalTax, cgstAmount, sgstAmount } = calculateTaxBreakdown(subtotalAfterDiscount, taxConfig, orderType);

            // Calculate total before rounding (subtotal after discount + tax)
            const totalBeforeRounding = subtotalAfterDiscount + totalTax

            // Apply rounding based on restaurant settings
            const { roundedAmount: totalAmount, roundOff } = applyRounding(
                totalBeforeRounding,
                restaurantSettings.rounding_enabled || false,
                restaurantSettings.rounding_method || 'ROUND_NEAREST',
                parseFloat(restaurantSettings.rounding_to || '1')
            );

            // Check if this is a part payment
            const importedPartPayment = /part\s+payment/i.test(firstItem['Payment Type'] || '');

            // Lookup assigned user (Assign To field only, NOT Server Name)
            const assignedToRaw = firstItem['Assign To'];
            const assignedToName = (assignedToRaw && assignedToRaw !== 'N/A' && assignedToRaw.trim() !== '')
                ? assignedToRaw.toString().trim().toLowerCase().replace(/\s+/g, '')
                : null;
            const assignedToUserId = assignedToName ? userMap.get(assignedToName) : null;

            // Also try with spaces preserved for names like "john doe"
            const assignedToNameWithSpace = (assignedToRaw && assignedToRaw !== 'N/A' && assignedToRaw.trim() !== '')
                ? assignedToRaw.toString().trim().toLowerCase()
                : null;
            const captainId = assignedToUserId || (assignedToNameWithSpace ? userMap.get(assignedToNameWithSpace) : null);

            // Debug: Log user lookup failures
            if (assignedToRaw && assignedToRaw !== 'N/A' && assignedToRaw.trim() !== '' && !captainId) {
                console.warn(`⚠️ User not found for assignment: "${assignedToRaw}" (tried: "${assignedToName}", "${assignedToNameWithSpace}") for Invoice ${inv.invoiceNo}`);
            }

            preparedOrders.push({
                restaurant_id: restaurantId,
                order_number: orderNumber,
                order_type: orderType,
                order_source: 'POS',
                table_id: tableId,
                status: 'COMPLETED',
                subtotal,
                tax_amount: totalTax,
                cgst_amount: cgstAmount || (totalTax / 2),
                sgst_amount: sgstAmount || (totalTax / 2),
                tax_breakdown: taxBreakdown,
                discount_amount: discountAmount,
                round_off: roundOff,
                total_amount: totalAmount,
                covers: parseInt(firstItem.Covers) || 1,
                number_of_person: parseInt(firstItem.Covers) || 1,
                customer_name: firstItem.Name !== 'N/A' ? firstItem.Name : null,
                customer_phone: firstItem.Phone !== 'N/A' ? firstItem.Phone : null,
                customer_address: firstItem.Address !== 'N/A' ? firstItem.Address : null,
                customer_gst: firstItem.GST !== 'N/A' ? firstItem.GST : null,
                is_gst_bill: !!(firstItem.GST && firstItem.GST !== 'N/A'),
                imported_part_payment: importedPartPayment,
                captain_id: captainId,
                created_by: userId, confirmed_by: userId, served_by: userId,
                created_at: inv.timestamp.toISOString(), updated_at: inv.timestamp.toISOString(),
                order_time: inv.timestamp.toISOString(), confirmed_at: inv.timestamp.toISOString(),
                served_time: inv.timestamp.toISOString(), completed_at: inv.timestamp.toISOString()
            });

            invoiceMapping.set(orderNumber, {
                inv,
                kotNumber,
                totals: { subtotal, taxAmount: totalTax, cgstAmount, sgstAmount, discountAmount, totalAmount, roundOff, taxBreakdown }
            });
        });
    }

    // 4. Bulk Insert Orders
    const { data: insertedOrders, error: ordersError } = await supabase.from('pos_orders').insert(preparedOrders).select('id, order_number, order_type, captain_id');
    if (ordersError) throw ordersError;

    // 5. Prepare Order Items
    const preparedItems: any[] = [];
    const orderIdentifierMap = new Map<string, any>();

    insertedOrders?.forEach(order => {
        const map = invoiceMapping.get(order.order_number);
        if (!map) return;
        orderIdentifierMap.set(order.id, map);
        const { inv } = map;

        const orderItems = inv.items.map((item: any) => {
            const itemName = (item['Item Name'] || '').trim();
            const unitPrice = parseFloat(item.Price?.replace(/,/g, '') || '0');
            const lookupName = itemName.toLowerCase().trim().replace(/\s+/g, ' ');
            const resolvedItem = menuItemMap.get(lookupName);
            const isUnknown = !resolvedItem;
            const itemId = resolvedItem?.id || fallbackItemId;

            // Get department_id from menu_item_departments mapping
            const departmentId = itemId ? itemDepartmentMap.get(itemId) : null;

            return {
                order_id: order.id,
                item_id: itemId,
                item_name: itemName,
                variant_name: item.Variation || null,
                quantity: parseFloat(item['Qty.']),
                unit_price: unitPrice,
                discount_amount: parseFloat(item.Discount?.replace(/,/g, '') || '0'),
                tax_amount: parseFloat(item.Tax?.replace(/,/g, '') || '0'),
                cgst_amount: parseFloat(item.Tax?.replace(/,/g, '') || '0') / 2,
                sgst_amount: parseFloat(item.Tax?.replace(/,/g, '') || '0') / 2,
                line_total: parseFloat(item['Sub Total']?.replace(/,/g, '') || '0'),
                total_amount: parseFloat(item['Final Total']?.replace(/,/g, '') || '0'),
                status: 'SERVED',
                department_id: departmentId,
                is_open_item: isUnknown || resolvedItem?.is_open_item || false,
                custom_name: (isUnknown || resolvedItem?.is_open_item) ? itemName : null,
                custom_price: (isUnknown || resolvedItem?.is_open_item) ? unitPrice : null,
                created_at: inv.timestamp.toISOString()
            };
        });
        preparedItems.push(...orderItems);
    });

    // Bulk Insert Items
    const { data: insertedItems, error: itemsError } = await supabase.from('pos_order_items').insert(preparedItems).select('id, order_id, item_name, quantity');
    if (itemsError) throw itemsError;

    // Group inserted items by Order ID for KOT Tickets
    const itemsByOrder = new Map<string, any[]>();
    insertedItems?.forEach(item => {
        if (!itemsByOrder.has(item.order_id)) itemsByOrder.set(item.order_id, []);
        itemsByOrder.get(item.order_id)!.push({
            ...item,
            order_item_id: item.id
        });
    });

    // 6. Prepare Tickets and Bills
    const preparedTickets: any[] = [];
    const preparedBills: any[] = [];
    const billsToPaymentsMap = new Map<string, any>();

    insertedOrders?.forEach(order => {
        const data = orderIdentifierMap.get(order.id);
        if (!data) return;
        const { inv, kotNumber, totals } = data;
        const firstItem = inv.items[0];

        // Get department_id from the first order item (all items in a KOT should have same department)
        const orderItems = itemsByOrder.get(order.id) || [];
        const firstOrderItem = orderItems[0];
        const departmentId = firstOrderItem?.department_id || null;

        // Get section_name from Area field
        const areaRaw = firstItem.Area;
        const areaNormalized = (areaRaw && areaRaw !== 'N/A') ? areaRaw.toString().trim().toLowerCase() : null;
        const sectionName = areaNormalized ? sectionMap.get(areaNormalized) : null;

        // KOT Tickets
        preparedTickets.push({
            restaurant_id: restaurantId, order_id: order.id, kot_number: kotNumber,
            order_type: order.order_type,
            table_number: firstItem['Table No.'] !== 'N/A' ? firstItem['Table No.'] : null,
            customer_name: firstItem.Name !== 'N/A' ? firstItem.Name : null,
            covers: parseInt(firstItem.Covers) || 1,
            status: 'SERVED', priority: 'NORMAL', ticket_type: 'NEW',
            department_id: departmentId,
            section_name: sectionName,
            items: orderItems,
            total_items: orderItems.length,
            created_by: userId, created_at: inv.timestamp.toISOString(),
            updated_at: inv.timestamp.toISOString(), printed_at: inv.timestamp.toISOString(), served_at: inv.timestamp.toISOString()
        });

        // Bills
        preparedBills.push({
            restaurant_id: restaurantId, order_id: order.id, bill_number: inv.invoiceNo, invoice_number: inv.invoiceNo,
            order_type: order.order_type,
            table_number: firstItem['Table No.'] !== 'N/A' ? firstItem['Table No.'] : null,
            covers: parseInt(firstItem.Covers) || 1,
            customer_name: firstItem.Name !== 'N/A' ? firstItem.Name : null,
            customer_phone: firstItem.Phone !== 'N/A' ? firstItem.Phone : null,
            customer_gstin: firstItem.GST !== 'N/A' ? firstItem.GST : null,
            customer_address: firstItem.Address !== 'N/A' ? firstItem.Address : null,
            subtotal: totals.subtotal,
            tax_amount: totals.taxAmount,
            cgst_amount: totals.cgstAmount,
            sgst_amount: totals.sgstAmount,
            tax_breakdown: totals.taxBreakdown,
            service_charge: totals.serviceCharge,
            discount_amount: totals.discountAmount,
            round_off: totals.roundOff,
            total_amount: totals.totalAmount,
            paid_amount: totals.totalAmount,
            due_amount: 0,
            is_gst_bill: !!(firstItem.GST && firstItem.GST !== 'N/A'),
            is_part_payment: false,
            payment_status: 'PAID',
            bill_status: 'SETTLED',
            billed_by: order.captain_id || userId,
            settled_by: null,
            created_at: inv.timestamp.toISOString(),
            settled_at: inv.timestamp.toISOString(),
            updated_at: inv.timestamp.toISOString()
        });
        billsToPaymentsMap.set(inv.invoiceNo, {
            timestamp: inv.timestamp,
            totalAmount: totals.totalAmount,
            paymentType: firstItem['Payment Type'],
            orderId: order.id
        });
    });

    // Bulk Insert Tickets and Bills
    const [ticketsResult, billsResult] = await Promise.all([
        supabase.from('kot_tickets').insert(preparedTickets),
        supabase.from('pos_bills').insert(preparedBills).select('id, invoice_number')
    ]);

    if (billsResult.error) throw billsResult.error;
    const insertedBills = billsResult.data;

    // 7. Bulk Insert Payments
    const preparedPayments: any[] = [];
    insertedBills?.forEach(bill => {
        const data = billsToPaymentsMap.get(bill.invoice_number);
        if (!data) return;
        const isPartPayment = /part\s+payment/i.test(data.paymentType || '');
        const paymentMethod = isPartPayment ? 'CASH' : (data.paymentType?.trim().toUpperCase() || 'CASH');

        preparedPayments.push({
            bill_id: bill.id,
            order_id: data.orderId,
            restaurant_id: restaurantId,
            payment_method: paymentMethod,
            amount: data.totalAmount,
            status: 'SUCCESS',
            created_at: data.timestamp.toISOString()
        });
    });

    if (preparedPayments.length > 0) {
        await supabase.from('pos_payments').insert(preparedPayments);
    }

    const duration = Date.now() - startTime;
    return {
        success: true,
        summary: {
            totalUniqueInvoices: invoiceData.length,
            success: newInvoices.length,
            duplicates: duplicateCount,
            errors: 0
        },
        performance: { durationMs: duration }
    };
};

export const importPetPoojaCSV = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        let userId = req.headers['x-user-id'] as string;

        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        if (userId && !uuidRegex.test(userId)) {
            userId = null as any;
        }

        if (!req.file) {
            return res.status(400).json({ success: false, error: 'No CSV file uploaded' });
        }

        const csvContent = req.file.buffer.toString('utf8');
        const result = await processPetPoojaCSVData(csvContent, restaurantId, userId);

        return res.status(200).json(result);

    } catch (error: any) {
        console.error('❌ PetPooja Import Global Error:', error);
        return res.status(500).json({ success: false, error: error.message });
    }
};
