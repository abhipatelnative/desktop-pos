/**
 * Table Printers Controller
 * 
 * Handles table-to-printer assignments for table-wise KOT/Bill printing.
 */

import { Request, Response } from 'express';
import { supabase } from '../config/database';

// ============================================
// TABLE-PRINTER MANAGEMENT
// ============================================

/**
 * Get tables assigned to a printer, grouped by section
 */
export const getTablesForPrinter = async (req: Request, res: Response) => {
    try {
        const { printerId } = req.params;
        const { printer_type = 'KOT' } = req.query;

        // Validate printer type
        if (typeof printer_type === 'string' && !['KOT', 'BILL'].includes(printer_type)) {
            return res.status(400).json({
                success: false,
                error: 'printer_type must be either KOT or BILL'
            });
        }

        // Determine which column to fetch based on printer type
        const printerTypeStr = typeof printer_type === 'string' ? printer_type : 'KOT';
        const columnName = printerTypeStr === 'KOT' ? 'table_printer_id' : 'bill_printer_id';

        // Get all table_printers entries for this printer with table and section details
        const { data, error } = await supabase
            .from('table_printers')
            .select(`
                id,
                table_id,
                ${columnName},
                created_at,
                restaurant_tables!inner (
                    id,
                    table_number,
                    name,
                    capacity,
                    status,
                    section_id,
                    area_id,
                    restaurant_sections!inner (
                        id,
                        name,
                        code,
                        area_id,
                        restaurant_areas!inner (
                            id,
                            name,
                            code
                        )
                    )
                )
            `)
            .eq(columnName, printerId);

        if (error) {
            console.error(`Error fetching tables for ${printerTypeStr} printer:`, error);
            return res.status(500).json({ success: false, error: error.message });
        }

        // Group tables by section
        const tablesBySection: Record<string, any> = {};

        for (const entry of data || []) {
            const table = entry.restaurant_tables as any;
            const section = table.restaurant_sections;
            const area = section.restaurant_areas;

            const sectionKey = section.id;

            if (!tablesBySection[sectionKey]) {
                tablesBySection[sectionKey] = {
                    section_id: section.id,
                    section_name: section.name,
                    section_code: section.code,
                    area_id: area.id,
                    area_name: area.name,
                    tables: []
                };
            }

            tablesBySection[sectionKey].tables.push({
                id: table.id,
                table_number: table.table_number,
                name: table.name,
                capacity: table.capacity,
                status: table.status
            });
        }

        return res.json({
            success: true,
            data: Object.values(tablesBySection),
            printer_type: printerTypeStr
        });
    } catch (error: any) {
        console.error('Error in getTablesForPrinter:', error);
        return res.status(500).json({ success: false, error: error.message });
    }
};

/**
 * Assign tables to a printer (replaces all existing assignments for this printer)
 */
export const assignTablesToPrinter = async (req: Request, res: Response) => {
    try {
        const { printerId } = req.params;
        const { table_ids, printer_type = 'KOT' } = req.body;

        if (!Array.isArray(table_ids)) {
            return res.status(400).json({
                success: false,
                error: 'table_ids must be an array'
            });
        }

        if (!['KOT', 'BILL'].includes(printer_type)) {
            return res.status(400).json({
                success: false,
                error: 'printer_type must be either KOT or BILL'
            });
        }

        // Determine which column to update based on printer type
        const columnName = printer_type === 'KOT' ? 'table_printer_id' : 'bill_printer_id';

        // Step 1: Get all tables currently assigned to this printer (for this type)
        const { data: existingAssignments, error: fetchError } = await supabase
            .from('table_printers')
            .select('table_id')
            .eq(columnName, printerId);

        if (fetchError) {
            console.error(`Error fetching existing ${printer_type} assignments:`, fetchError);
            return res.status(500).json({ success: false, error: fetchError.message });
        }

        const existingTableIds = existingAssignments?.map(a => a.table_id) || [];

        // Step 2: Remove this printer from tables that are no longer in the new assignments
        const tablesToUnassign = existingTableIds.filter(id => !table_ids.includes(id));

        if (tablesToUnassign.length > 0) {
            const updateData: any = {};
            updateData[columnName] = null;

            const { error: unassignError } = await supabase
                .from('table_printers')
                .update(updateData)
                .in('table_id', tablesToUnassign);

            if (unassignError) {
                console.error(`Error unassigning ${printer_type} printer from tables:`, unassignError);
                return res.status(500).json({ success: false, error: unassignError.message });
            }
        }

        // Step 3: Ensure all requested tables exist in table_printers junction table
        const { data: existingRows, error: rowFetchError } = await supabase
            .from('table_printers')
            .select('table_id')
            .in('table_id', table_ids);

        if (rowFetchError) {
            console.error('Error fetching existing table_printers rows:', rowFetchError);
            return res.status(500).json({ success: false, error: rowFetchError.message });
        }

        const existingTableIdSet = new Set(existingRows?.map(r => r.table_id) || []);
        const tablesToInsert = table_ids.filter(id => !existingTableIdSet.has(id));

        // Insert missing rows if needed
        if (tablesToInsert.length > 0) {
            const insertData = tablesToInsert.map((tableId: string) => ({
                table_id: tableId
            }));

            const { error: insertError } = await supabase
                .from('table_printers')
                .insert(insertData);

            if (insertError) {
                console.error('Error creating table_printers rows:', insertError);
                return res.status(500).json({ success: false, error: insertError.message });
            }
        }

        // Step 4: Update all requested tables with this printer
        const updateData: any = {};
        updateData[columnName] = printerId;

        const { error: updateError } = await supabase
            .from('table_printers')
            .update(updateData)
            .in('table_id', table_ids);

        if (updateError) {
            console.error(`Error assigning ${printer_type} printer to tables:`, updateError);
            return res.status(500).json({ success: false, error: updateError.message });
        }

        // If no tables to assign, we're done
        if (table_ids.length === 0) {
            return res.json({
                success: true,
                message: `All ${printer_type} printer assignments removed from printer`,
                data: { assigned_count: 0 }
            });
        }

        return res.json({
            success: true,
            message: `Successfully assigned ${table_ids.length} table(s) for ${printer_type} printing to printer`,
            data: {
                assigned_count: table_ids.length,
                printer_type: printer_type
            }
        });
    } catch (error: any) {
        console.error('Error in assignTablesToPrinter:', error);
        return res.status(500).json({ success: false, error: error.message });
    }
};

/**
 * Get all tables for a restaurant, including their printer assignments
 * Tables already assigned to a different printer are marked accordingly
 */
export const getTablesWithPrinterStatus = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const { for_printer_id, printer_type = 'KOT' } = req.query;

        // Validate printer type
        if (typeof printer_type === 'string' && !['KOT', 'BILL'].includes(printer_type)) {
            return res.status(400).json({
                success: false,
                error: 'printer_type must be either KOT or BILL'
            });
        }

        // Get all tables for the restaurant with their sections and areas
        const { data: tables, error: tablesError } = await supabase
            .from('restaurant_tables')
            .select(`
                id,
                table_number,
                name,
                capacity,
                status,
                section_id,
                area_id,
                is_active,
                restaurant_sections!inner (
                    id,
                    name,
                    code,
                    area_id,
                    is_active,
                    restaurant_areas!inner (
                        id,
                        name,
                        code,
                        is_active
                    )
                )
            `)
            .eq('restaurant_id', restaurantId)
            .eq('is_deleted', false)
            .eq('is_active', true)
            .order('table_number');

        if (tablesError) {
            console.error('Error fetching tables:', tablesError);
            return res.status(500).json({ success: false, error: tablesError.message });
        }

        // Get all table_printer assignments for this restaurant's tables
        const tableIds = tables?.map(t => t.id) || [];

        let printerAssignments: any[] = [];
        const printerDetailsMap: Record<string, any> = {};

        if (tableIds.length > 0) {
            // Determine which column to fetch based on printer type
            const printerTypeStr = typeof printer_type === 'string' ? printer_type : 'KOT';
            const columnName = printerTypeStr === 'KOT' ? 'table_printer_id' : 'bill_printer_id';

            const { data: assignments, error: assignmentsError } = await supabase
                .from('table_printers')
                .select(`
                    table_id, 
                    ${columnName},
                    printers:${columnName} (
                        id,
                        name,
                        printer_type
                    )
                `)
                .in('table_id', tableIds);

            if (assignmentsError) {
                console.error(`Error fetching ${printerTypeStr} printer assignments:`, assignmentsError);
            } else {
                printerAssignments = assignments || [];
                // Build printer details map
                for (const assignment of printerAssignments) {
                    const printers = (assignment as any).printers;
                    if (printers) {
                        const printerId = (assignment as any)[columnName];
                        printerDetailsMap[printerId] = printers;
                    }
                }
            }
        }

        // Create a map of table_id -> printer_id based on printer type
        const printerTypeStr = typeof printer_type === 'string' ? printer_type : 'KOT';
        const columnName = printerTypeStr === 'KOT' ? 'table_printer_id' : 'bill_printer_id';
        const tablePrinterMap: Record<string, string> = {};
        for (const assignment of printerAssignments) {
            const printerId = (assignment as any)[columnName];
            if (printerId) {
                tablePrinterMap[assignment.table_id] = printerId;
            }
        }

        // Group tables by section with printer status
        const tablesBySection: Record<string, any> = {};

        for (const table of tables || []) {
            const section = table.restaurant_sections as any;
            const area = section.restaurant_areas;

            const sectionKey = section.id;

            if (!tablesBySection[sectionKey]) {
                tablesBySection[sectionKey] = {
                    section_id: section.id,
                    section_name: section.name,
                    section_code: section.code,
                    area_id: area.id,
                    area_name: area.name,
                    tables: []
                };
            }

            const assignedPrinterId = tablePrinterMap[table.id] || null;
            const assignedPrinter = assignedPrinterId ? printerDetailsMap[assignedPrinterId] : null;
            const forPrinterId = Array.isArray(for_printer_id) ? for_printer_id[0] : for_printer_id;
            const isAssignedToCurrentPrinter = forPrinterId ? assignedPrinterId === forPrinterId : false;
            const isAssignedToOtherPrinter = forPrinterId ? (assignedPrinterId !== null && assignedPrinterId !== forPrinterId) : (assignedPrinterId !== null);

            tablesBySection[sectionKey].tables.push({
                id: table.id,
                table_number: table.table_number,
                name: table.name,
                capacity: table.capacity,
                status: table.status,
                assigned_printer_id: assignedPrinterId,
                assigned_printer_name: assignedPrinter?.name || null,
                is_assigned_to_current_printer: isAssignedToCurrentPrinter,
                is_assigned_to_other_printer: isAssignedToOtherPrinter
            });
        }

        return res.json({
            success: true,
            data: Object.values(tablesBySection)
        });
    } catch (error: any) {
        console.error('Error in getTablesWithPrinterStatus:', error);
        return res.status(500).json({ success: false, error: error.message });
    }
};

/**
 * Remove all table assignments from a printer
 */
export const removeAllTablesFromPrinter = async (req: Request, res: Response) => {
    try {
        const { printerId } = req.params;
        const { printer_type = 'KOT' } = req.query;

        // Validate printer type
        if (typeof printer_type === 'string' && !['KOT', 'BILL'].includes(printer_type)) {
            return res.status(400).json({
                success: false,
                error: 'printer_type must be either KOT or BILL'
            });
        }

        // Determine which column to clear based on printer type
        const printerTypeStr = typeof printer_type === 'string' ? printer_type : 'KOT';
        const columnName = printerTypeStr === 'KOT' ? 'table_printer_id' : 'bill_printer_id';

        // Update: Set the printer column to NULL for this printer
        const updateData: any = {};
        updateData[columnName] = null;

        const { error } = await supabase
            .from('table_printers')
            .update(updateData)
            .eq(columnName, printerId);

        if (error) {
            console.error(`Error removing ${printerTypeStr} printer from tables:`, error);
            return res.status(500).json({ success: false, error: error.message });
        }

        return res.json({
            success: true,
            message: `All ${printerTypeStr} printer assignments removed from tables`,
            printer_type: printerTypeStr
        });
    } catch (error: any) {
        console.error('Error in removeAllTablesFromPrinter:', error);
        return res.status(500).json({ success: false, error: error.message });
    }
};
