/**
 * Kitchen Departments & Printers Controller
 * 
 * Handles business logic for kitchen departments and printers management.
 */

import { Request, Response } from 'express';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } from '../config/credentials';

// Initialize Supabase client with service role (for server-side operations)
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

// ============================================
// KITCHEN MANAGEMENT (1 Restaurant → 1 Kitchen)
// ============================================

/**
 * Get kitchen for a restaurant
 */
export const getKitchen = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;

        const { data, error } = await supabase
            .from('kitchens')
            .select('*')
            .eq('restaurant_id', restaurantId)
            .eq('is_deleted', false)
            .single();

        if (error) {
            if (error.code === 'PGRST116') {
                // No kitchen found
                return res.json({
                    success: true,
                    data: null,
                    message: 'No kitchen found for this restaurant'
                });
            }
            throw error;
        }

        res.json({
            success: true,
            data: data || null
        });
    } catch (error: any) {
        console.error('Error fetching kitchen:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to fetch kitchen'
        });
    }
};

/**
 * Create or update kitchen for a restaurant
 */
export const upsertKitchen = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const {
            name,
            code,
            description,
            auto_accept_orders,
            default_prep_time_minutes,
            opens_at,
            closes_at,
            is_active
        } = req.body;

        if (!name) {
            return res.status(400).json({
                success: false,
                error: 'name is required'
            });
        }

        // Check if kitchen exists
        const { data: existingKitchen } = await supabase
            .from('kitchens')
            .select('id')
            .eq('restaurant_id', restaurantId)
            .eq('is_deleted', false)
            .single();

        const kitchenData: any = {
            restaurant_id: restaurantId,
            name: name.trim(),
            code: code?.trim().toUpperCase() || null,
            description: description?.trim() || null,
            auto_accept_orders: auto_accept_orders !== undefined ? auto_accept_orders : false,
            default_prep_time_minutes: default_prep_time_minutes || 15,
            opens_at: opens_at || '09:00:00',
            closes_at: closes_at || '23:00:00',
            is_active: is_active !== undefined ? is_active : true,
            is_deleted: false
        };

        let data;
        if (existingKitchen) {
            // Update existing kitchen
            const { data: updated, error } = await supabase
                .from('kitchens')
                .update(kitchenData)
                .eq('id', existingKitchen.id)
                .select()
                .single();

            if (error) throw error;
            data = updated;
        } else {
            // Create new kitchen
            const { data: created, error } = await supabase
                .from('kitchens')
                .insert([kitchenData])
                .select()
                .single();

            if (error) throw error;
            data = created;
        }

        res.json({
            success: true,
            message: existingKitchen ? 'Kitchen updated successfully' : 'Kitchen created successfully',
            data
        });
    } catch (error: any) {
        console.error('Error upserting kitchen:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to upsert kitchen'
        });
    }
};

// ============================================
// KITCHEN DEPARTMENTS MANAGEMENT
// ============================================

/**
 * Get all kitchen departments for a restaurant
 */
export const getKitchenDepartments = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const { kitchen_id, is_active } = req.query;

        let query = supabase
            .from('kitchen_departments')
            .select('*, printers:department_printers(printer_id, is_primary, print_order, printers(*))')
            .eq('restaurant_id', restaurantId)
            .eq('is_deleted', false)
            .order('display_order', { ascending: true });

        if (kitchen_id) {
            query = query.eq('kitchen_id', kitchen_id as string);
        }

        if (is_active !== undefined) {
            query = query.eq('is_active', is_active === 'true');
        }

        const { data, error } = await query;

        if (error) throw error;

        res.json({
            success: true,
            data: data || []
        });
    } catch (error: any) {
        console.error('Error fetching kitchen departments:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to fetch kitchen departments'
        });
    }
};

/**
 * Get kitchen department by ID
 */
export const getKitchenDepartmentById = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        const { data, error } = await supabase
            .from('kitchen_departments')
            .select('*, printers:department_printers(printer_id, is_primary, print_order, printers(*))')
            .eq('id', id)
            .eq('is_deleted', false)
            .single();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                error: 'Kitchen department not found'
            });
        }

        res.json({
            success: true,
            data
        });
    } catch (error: any) {
        console.error('Error fetching kitchen department:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to fetch kitchen department'
        });
    }
};

/**
 * Create kitchen department
 */
export const createKitchenDepartment = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const {
            kitchen_id,
            name,
            code,
            description,
            display_order,
            color,
            auto_print_kot,
            default_prep_time_minutes,
            is_active
        } = req.body;

        if (!kitchen_id || !name || !code) {
            return res.status(400).json({
                success: false,
                error: 'kitchen_id, name, and code are required'
            });
        }

        const { data, error } = await supabase
            .from('kitchen_departments')
            .insert({
                kitchen_id,
                restaurant_id: restaurantId,
                name: name.trim(),
                code: code.trim().toUpperCase(),
                description: description?.trim() || null,
                display_order: display_order || 0,
                color: color || '#3B82F6',
                auto_print_kot: auto_print_kot !== undefined ? auto_print_kot : true,
                default_prep_time_minutes: default_prep_time_minutes || 15,
                is_active: is_active !== undefined ? is_active : true
            })
            .select()
            .single();

        if (error) throw error;

        res.status(201).json({
            success: true,
            message: 'Kitchen department created successfully',
            data
        });
    } catch (error: any) {
        console.error('Error creating kitchen department:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to create kitchen department'
        });
    }
};

/**
 * Update kitchen department
 */
export const updateKitchenDepartment = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const {
            name,
            code,
            description,
            display_order,
            color,
            auto_print_kot,
            default_prep_time_minutes,
            is_active
        } = req.body;

        const updateData: any = {};

        if (name !== undefined) updateData.name = name.trim();
        if (code !== undefined) updateData.code = code.trim().toUpperCase();
        if (description !== undefined) updateData.description = description?.trim() || null;
        if (display_order !== undefined) updateData.display_order = display_order;
        if (color !== undefined) updateData.color = color;
        if (auto_print_kot !== undefined) updateData.auto_print_kot = auto_print_kot;
        if (default_prep_time_minutes !== undefined) updateData.default_prep_time_minutes = default_prep_time_minutes;
        if (is_active !== undefined) updateData.is_active = is_active;

        const { data, error } = await supabase
            .from('kitchen_departments')
            .update(updateData)
            .eq('id', id)
            .select()
            .single();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                error: 'Kitchen department not found'
            });
        }

        res.json({
            success: true,
            message: 'Kitchen department updated successfully',
            data
        });
    } catch (error: any) {
        console.error('Error updating kitchen department:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to update kitchen department'
        });
    }
};

/**
 * Delete kitchen department (soft delete)
 */
export const deleteKitchenDepartment = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        const { data, error } = await supabase
            .from('kitchen_departments')
            .update({ is_deleted: true, is_active: false })
            .eq('id', id)
            .select()
            .single();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                error: 'Kitchen department not found'
            });
        }

        res.json({
            success: true,
            message: 'Kitchen department deleted successfully'
        });
    } catch (error: any) {
        console.error('Error deleting kitchen department:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to delete kitchen department'
        });
    }
};

/**
 * Link printer to department
 */
export const linkDepartmentPrinter = async (req: Request, res: Response) => {
    try {
        const { departmentId } = req.params;
        const { printer_id, is_primary, print_order } = req.body;

        if (!printer_id) {
            return res.status(400).json({
                success: false,
                error: 'printer_id is required'
            });
        }

        // If setting as primary, unset other primary printers for this department
        if (is_primary) {
            await supabase
                .from('department_printers')
                .update({ is_primary: false })
                .eq('department_id', departmentId);
        }

        const { data, error } = await supabase
            .from('department_printers')
            .upsert({
                department_id: departmentId,
                printer_id,
                is_primary: is_primary || false,
                print_order: print_order || 1
            }, {
                onConflict: 'department_id,printer_id'
            })
            .select()
            .single();

        if (error) throw error;

        res.json({
            success: true,
            message: 'Printer linked to department successfully',
            data
        });
    } catch (error: any) {
        console.error('Error linking printer to department:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to link printer to department'
        });
    }
};

/**
 * Unlink printer from department
 */
export const unlinkDepartmentPrinter = async (req: Request, res: Response) => {
    try {
        const { departmentId, printerId } = req.params;

        const { error } = await supabase
            .from('department_printers')
            .delete()
            .eq('department_id', departmentId)
            .eq('printer_id', printerId);

        if (error) throw error;

        res.json({
            success: true,
            message: 'Printer unlinked from department successfully'
        });
    } catch (error: any) {
        console.error('Error unlinking printer from department:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to unlink printer from department'
        });
    }
};

// ============================================
// PRINTERS MANAGEMENT
// ============================================

/**
 * Get all printers for a restaurant
 */
export const getPrinters = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const { is_active, is_kot_printer, is_bill_printer } = req.query;

        let query = supabase
            .from('printers')
            .select('*, departments:department_printers(department_id, is_primary, print_order, kitchen_departments(*))')
            .eq('restaurant_id', restaurantId)
            .eq('is_deleted', false)
            .order('created_at', { ascending: false });

        if (is_active !== undefined) {
            query = query.eq('is_active', is_active === 'true');
        }

        if (is_kot_printer !== undefined) {
            query = query.eq('is_kot_printer', is_kot_printer === 'true');
        }

        if (is_bill_printer !== undefined) {
            query = query.eq('is_bill_printer', is_bill_printer === 'true');
        }

        const { data, error } = await query;

        if (error) throw error;

        res.json({
            success: true,
            data: data || []
        });
    } catch (error: any) {
        console.error('Error fetching printers:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to fetch printers'
        });
    }
};

/**
 * Get printer by ID
 */
export const getPrinterById = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        const { data, error } = await supabase
            .from('printers')
            .select('*, departments:department_printers(department_id, is_primary, print_order, kitchen_departments(*))')
            .eq('id', id)
            .eq('is_deleted', false)
            .single();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                error: 'Printer not found'
            });
        }

        res.json({
            success: true,
            data
        });
    } catch (error: any) {
        console.error('Error fetching printer:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to fetch printer'
        });
    }
};

/**
 * Create printer
 */
export const createPrinter = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const {
            name,
            printer_type,
            connection_type,
            ip_address,
            port,
            mac_address,
            usb_device_path,
            paper_width,
            dpi,
            print_logo,
            print_header,
            print_footer,
            header_text,
            footer_text,
            font_size,
            bold_item_names,
            is_kot_printer,
            is_bill_printer,
            is_report_printer,
            is_online,
            is_default,
            is_active
        } = req.body;

        if (!name || !printer_type || !connection_type) {
            return res.status(400).json({
                success: false,
                error: 'name, printer_type, and connection_type are required'
            });
        }

        // If setting as default, unset other default printers
        if (is_default) {
            await supabase
                .from('printers')
                .update({ is_default: false })
                .eq('restaurant_id', restaurantId);
        }

        const { data, error } = await supabase
            .from('printers')
            .insert({
                restaurant_id: restaurantId,
                name: name.trim(),
                printer_type,
                connection_type,
                ip_address: ip_address || null,
                port: port || 9100,
                mac_address: mac_address || null,
                usb_device_path: usb_device_path || null,
                paper_width: paper_width || 80,
                dpi: dpi || 203,
                print_logo: print_logo !== undefined ? print_logo : true,
                print_header: print_header !== undefined ? print_header : true,
                print_footer: print_footer !== undefined ? print_footer : true,
                header_text: header_text?.trim() || null,
                footer_text: footer_text?.trim() || null,
                font_size: font_size || 'NORMAL',
                bold_item_names: bold_item_names !== undefined ? bold_item_names : true,
                is_kot_printer: is_kot_printer || false,
                is_bill_printer: is_bill_printer || false,
                is_report_printer: is_report_printer || false,
                is_online: is_online !== undefined ? is_online : true,
                is_default: is_default || false,
                is_active: is_active !== undefined ? is_active : true
            })
            .select()
            .single();

        if (error) throw error;

        res.status(201).json({
            success: true,
            message: 'Printer created successfully',
            data
        });
    } catch (error: any) {
        console.error('Error creating printer:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to create printer'
        });
    }
};

/**
 * Update printer
 */
export const updatePrinter = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const {
            name,
            printer_type,
            connection_type,
            ip_address,
            port,
            mac_address,
            usb_device_path,
            paper_width,
            dpi,
            print_logo,
            print_header,
            print_footer,
            header_text,
            footer_text,
            font_size,
            bold_item_names,
            is_kot_printer,
            is_bill_printer,
            is_report_printer,
            is_online,
            is_default,
            is_active
        } = req.body;

        // Get current printer to check restaurant_id
        const { data: currentPrinter } = await supabase
            .from('printers')
            .select('restaurant_id')
            .eq('id', id)
            .single();

        // If setting as default, unset other default printers for same restaurant
        if (is_default && currentPrinter) {
            await supabase
                .from('printers')
                .update({ is_default: false })
                .eq('restaurant_id', currentPrinter.restaurant_id)
                .neq('id', id);
        }

        const updateData: any = {};

        if (name !== undefined) updateData.name = name.trim();
        if (printer_type !== undefined) updateData.printer_type = printer_type;
        if (connection_type !== undefined) updateData.connection_type = connection_type;
        if (ip_address !== undefined) updateData.ip_address = ip_address || null;
        if (port !== undefined) updateData.port = port;
        if (mac_address !== undefined) updateData.mac_address = mac_address || null;
        if (usb_device_path !== undefined) updateData.usb_device_path = usb_device_path || null;
        if (paper_width !== undefined) updateData.paper_width = paper_width;
        if (dpi !== undefined) updateData.dpi = dpi;
        if (print_logo !== undefined) updateData.print_logo = print_logo;
        if (print_header !== undefined) updateData.print_header = print_header;
        if (print_footer !== undefined) updateData.print_footer = print_footer;
        if (header_text !== undefined) updateData.header_text = header_text?.trim() || null;
        if (footer_text !== undefined) updateData.footer_text = footer_text?.trim() || null;
        if (font_size !== undefined) updateData.font_size = font_size;
        if (bold_item_names !== undefined) updateData.bold_item_names = bold_item_names;
        if (is_kot_printer !== undefined) updateData.is_kot_printer = is_kot_printer;
        if (is_bill_printer !== undefined) updateData.is_bill_printer = is_bill_printer;
        if (is_report_printer !== undefined) updateData.is_report_printer = is_report_printer;
        if (is_online !== undefined) updateData.is_online = is_online;
        if (is_default !== undefined) updateData.is_default = is_default;
        if (is_active !== undefined) updateData.is_active = is_active;

        const { data, error } = await supabase
            .from('printers')
            .update(updateData)
            .eq('id', id)
            .select()
            .single();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                error: 'Printer not found'
            });
        }

        res.json({
            success: true,
            message: 'Printer updated successfully',
            data
        });
    } catch (error: any) {
        console.error('Error updating printer:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to update printer'
        });
    }
};

/**
 * Delete printer (soft delete)
 */
export const deletePrinter = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        const { data, error } = await supabase
            .from('printers')
            .update({ is_deleted: true, is_active: false })
            .eq('id', id)
            .select()
            .single();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                error: 'Printer not found'
            });
        }

        res.json({
            success: true,
            message: 'Printer deleted successfully'
        });
    } catch (error: any) {
        console.error('Error deleting printer:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to delete printer'
        });
    }
};

/**
 * Test printer connection - emits socket event for paper feed
 */
export const testPrinter = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        // Get printer details
        const { data: printer, error } = await supabase
            .from('printers')
            .select('*')
            .eq('id', id)
            .single();

        if (error || !printer) {
            return res.status(404).json({
                success: false,
                error: 'Printer not found'
            });
        }

        // Update last_checked_at
        await supabase
            .from('printers')
            .update({ last_checked_at: new Date().toISOString() })
            .eq('id', id);

        // Get socket.io instance from app
        const io = req.app.get('io');

        if (io && printer.ip_address) {
            // Emit test-printer event to print agent for paper feed
            io.to(`restaurant:${printer.restaurant_id}`).emit('test-printer', {
                id: printer.id,
                name: printer.name,
                ip_address: printer.ip_address,
                port: printer.port || 9100,
                printer_type: printer.printer_type
            });
            console.log(`🧪 Test print event emitted for: ${printer.name} (${printer.ip_address})`);
        }

        res.json({
            success: true,
            message: 'Printer test initiated - paper feed sent',
            data: {
                printer_id: id,
                printer_name: printer.name,
                ip_address: printer.ip_address,
                connection_type: printer.connection_type,
                is_online: printer.is_online
            }
        });
    } catch (error: any) {
        console.error('Error testing printer:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to test printer'
        });
    }
};

