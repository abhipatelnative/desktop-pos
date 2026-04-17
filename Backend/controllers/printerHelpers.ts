/**
 * Printer Resolution Helpers
 * 
 * Centralized logic for resolving which printer should be used for a table.
 * Priority: Table-wise assignments ONLY (V2 system)
 */

import { supabase } from '../config/database';

export interface Printer {
    id: string;
    name: string;
    printer_type: string;
    connection_type: string;
    ip_address?: string;
    port?: number;
    is_active: boolean;
    is_online: boolean;
    [key: string]: any;
}

/**
 * Resolves the appropriate printer for a given table
 * 
 * Resolution Priority:
 * 1. Table-wise assignment (table_printers junction table) - ONLY PRIORITY
 * 
 * Note: V2 system uses table-wise assignments exclusively.
 * Section-wise assignments are deprecated and not used.
 * 
 * @param tableId - The ID of the table
 * @param printerType - 'KOT' for kitchen printers, 'BILL' for bill printers
 * @returns Printer object or null if no printer found
 */
export async function resolvePrinterForTable(
    tableId: string,
    printerType: 'KOT' | 'BILL'
): Promise<Printer | null> {
    try {
        // Step 1: Check for table-wise assignment (ONLY PRIORITY)
        const columnName = printerType === 'KOT' ? 'table_printer_id' : 'bill_printer_id';

        const { data: tablePrinterAssignment, error: tablePrinterError } = await supabase
            .from('table_printers')
            .select(`
                ${columnName},
                printers:${columnName} (*)
            `)
            .eq('table_id', tableId)
            .single();

        if (!tablePrinterError && tablePrinterAssignment) {
            const printer = (tablePrinterAssignment as any).printers;

            if (printer && printer.is_active) {
                console.log(`✅ [Printer Resolution] Table ${tableId} → Table-wise: ${printer.name} (${printerType})`);
                return printer;
            }
        }

        console.log(`❌ [Printer Resolution] Table ${tableId} → No assigned printer found for ${printerType}. (Fallbacks disabled per V2 requirements)`);
        return null;

    } catch (error) {
        console.error(`[Printer Resolution Error] Table ${tableId}, Type ${printerType}:`, error);
        return null;
    }
}

/**
 * Resolves printers for multiple tables at once (batch operation)
 * More efficient than calling resolvePrinterForTable multiple times
 * 
 * @param tableIds - Array of table IDs
 * @param printerType - 'KOT' or 'BILL'
 * @returns Map of tableId -> Printer
 */
export async function resolvePrintersForTables(
    tableIds: string[],
    printerType: 'KOT' | 'BILL'
): Promise<Map<string, Printer | null>> {
    const result = new Map<string, Printer | null>();

    if (tableIds.length === 0) {
        return result;
    }

    try {
        // Determine which column to fetch based on printer type
        const columnName = printerType === 'KOT' ? 'table_printer_id' : 'bill_printer_id';

        // Batch fetch table-wise assignments
        const { data: tablePrinterAssignments } = await supabase
            .from('table_printers')
            .select(`
                table_id,
                ${columnName},
                printers:${columnName} (*)
            `)
            .in('table_id', tableIds);

        // Build final result map (ONLY table-wise, no fallbacks)
        if (tablePrinterAssignments) {
            for (const assignment of tablePrinterAssignments) {
                const printer = (assignment as any).printer;

                if (printer && printer.is_active) {
                    result.set(assignment.table_id, printer);
                }
            }
        }

        // Fill in nulls for tables without assignments
        for (const tableId of tableIds) {
            if (!result.has(tableId)) {
                result.set(tableId, null);
            }
        }

        return result;

    } catch (error) {
        console.error('[Batch Printer Resolution Error]:', error);
        // Return empty results on error
        for (const tableId of tableIds) {
            result.set(tableId, null);
        }
        return result;
    }
}

