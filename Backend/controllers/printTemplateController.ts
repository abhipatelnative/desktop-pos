/**
 * Print Templates Controller
 * 
 * Handles CRUD operations for print templates (KOT, Bill, Report).
 */

import { Request, Response } from 'express';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } from '../config/credentials';

// Initialize Supabase client with service role
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

// Template types
type TemplateType = 'KOT' | 'BILL' | 'REPORT';

// Default template configurations
const DEFAULT_KOT_CONFIG = {
    header: {
        show_logo: false,
        show_restaurant_name: false,
        restaurant_name_size: "normal",
        show_restaurant_address: false,
        show_restaurant_phone: false,
        show_gstin: false,
        custom_header_lines: []
    },
    body: {
        show_template_title: true,
        template_title: "*** KOT ***",
        show_number: true,
        show_date_time: true,
        date_format: "DD/MM/YYYY",
        time_format: "12h",
        show_table_number: true,
        show_order_type: true,
        show_waiter_name: false,
        show_customer_name: false,
        show_covers: false,
        item_format: "numbered",
        show_item_quantity: true,
        quantity_position: "after_name",
        quantity_style: "large",
        show_variants: true,
        show_addons: true,
        show_item_price: false,
        show_instructions: true,
        instruction_style: "bold",
        show_item_notes: true
    },
    totals: {
        show_subtotal: false,
        show_discount: false,
        show_tax_breakdown: false,
        show_service_charge: false,
        show_round_off: false,
        show_grand_total: false,
        grand_total_style: "normal"
    },
    payment: {
        show_payment_mode: false,
        show_amount_paid: false,
        show_change: false,
        show_qr_code: false
    },
    footer: {
        show_footer: true,
        footer_text: "Please prepare this order",
        show_preparation_time: false,
        show_order_notes: true,
        custom_footer_lines: [],
        show_terms: false,
        terms_text: ""
    },
    formatting: {
        font_size: "normal",
        bold_item_names: true,
        separator_style: "dashed",
        separator_char: "=",
        line_width: 32,
        paper_cut: true,
        blank_lines_after: 3
    }
};

const DEFAULT_BILL_CONFIG = {
    header: {
        show_logo: true,
        show_restaurant_name: true,
        restaurant_name_size: "large",
        show_restaurant_address: true,
        show_restaurant_phone: true,
        show_gstin: true,
        custom_header_lines: []
    },
    body: {
        show_template_title: true,
        template_title: "TAX INVOICE",
        show_number: true,
        show_date_time: true,
        date_format: "DD/MM/YYYY",
        time_format: "12h",
        show_table_number: true,
        show_order_type: true,
        show_waiter_name: true,
        show_customer_name: true,
        show_covers: true,
        item_format: "numbered",
        show_item_quantity: true,
        quantity_position: "before_name",
        quantity_style: "normal",
        show_variants: true,
        show_addons: true,
        show_item_price: true,
        show_instructions: false,
        instruction_style: "normal",
        show_item_notes: false
    },
    totals: {
        show_subtotal: true,
        show_discount: true,
        show_tax_breakdown: true,
        show_service_charge: true,
        show_round_off: true,
        show_grand_total: true,
        grand_total_style: "large_bold"
    },
    payment: {
        show_payment_mode: true,
        show_amount_paid: true,
        show_change: true,
        show_qr_code: false
    },
    footer: {
        show_footer: true,
        footer_text: "Thank you for dining with us!",
        show_preparation_time: false,
        show_order_notes: false,
        custom_footer_lines: ["Visit Again!"],
        show_terms: false,
        terms_text: ""
    },
    formatting: {
        font_size: "normal",
        bold_item_names: true,
        separator_style: "dashed",
        separator_char: "-",
        line_width: 32,
        paper_cut: true,
        blank_lines_after: 3
    }
};

// ============================================
// PRINT TEMPLATES CRUD
// ============================================

/**
 * Get all print templates for a restaurant
 */
export const getPrintTemplates = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const { template_type, is_active } = req.query;

        let query = supabase
            .from('print_templates')
            .select('*')
            .eq('restaurant_id', restaurantId)
            .eq('is_deleted', false)
            .order('template_type', { ascending: true })
            .order('is_default', { ascending: false })
            .order('name', { ascending: true });

        if (template_type) {
            query = query.eq('template_type', template_type as string);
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
        console.error('Error fetching print templates:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to fetch print templates'
        });
    }
};

/**
 * Get print template by ID
 */
export const getPrintTemplateById = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        const { data, error } = await supabase
            .from('print_templates')
            .select('*')
            .eq('id', id)
            .eq('is_deleted', false)
            .single();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                error: 'Print template not found'
            });
        }

        res.json({
            success: true,
            data
        });
    } catch (error: any) {
        console.error('Error fetching print template:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to fetch print template'
        });
    }
};

/**
 * Get default template for a restaurant by type
 */
export const getDefaultTemplate = async (req: Request, res: Response) => {
    try {
        const { restaurantId, templateType } = req.params;

        const { data, error } = await supabase
            .from('print_templates')
            .select('*')
            .eq('restaurant_id', restaurantId)
            .eq('template_type', templateType)
            .eq('is_default', true)
            .eq('is_active', true)
            .eq('is_deleted', false)
            .single();

        if (error && error.code !== 'PGRST116') throw error;

        // If no default found, return the default config
        if (!data) {
            const defaultConfig = templateType === 'KOT' ? DEFAULT_KOT_CONFIG : DEFAULT_BILL_CONFIG;
            return res.json({
                success: true,
                data: {
                    id: null,
                    template_type: templateType,
                    name: `Default ${templateType} Template`,
                    template_config: defaultConfig,
                    paper_width: 80,
                    is_default: true
                },
                is_system_default: true
            });
        }

        res.json({
            success: true,
            data,
            is_system_default: false
        });
    } catch (error: any) {
        console.error('Error fetching default template:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to fetch default template'
        });
    }
};

/**
 * Create print template
 */
export const createPrintTemplate = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const {
            template_type,
            name,
            description,
            template_config,
            paper_width,
            is_default,
            is_active
        } = req.body;

        // Validate required fields
        if (!template_type || !name) {
            return res.status(400).json({
                success: false,
                error: 'template_type and name are required'
            });
        }

        // Validate template_type
        if (!['KOT', 'BILL', 'REPORT'].includes(template_type)) {
            return res.status(400).json({
                success: false,
                error: 'template_type must be KOT, BILL, or REPORT'
            });
        }

        // Get default config for the type
        const defaultConfig = template_type === 'KOT' ? DEFAULT_KOT_CONFIG : DEFAULT_BILL_CONFIG;

        // Merge with provided config (allow partial updates)
        const mergedConfig = template_config
            ? { ...defaultConfig, ...template_config }
            : defaultConfig;

        const { data, error } = await supabase
            .from('print_templates')
            .insert({
                restaurant_id: restaurantId,
                template_type,
                name: name.trim(),
                description: description?.trim() || null,
                template_config: mergedConfig,
                paper_width: paper_width || 80,
                is_default: is_default || false,
                is_active: is_active !== undefined ? is_active : true
            })
            .select()
            .single();

        if (error) throw error;

        res.status(201).json({
            success: true,
            message: 'Print template created successfully',
            data
        });
    } catch (error: any) {
        console.error('Error creating print template:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to create print template'
        });
    }
};

/**
 * Update print template
 */
export const updatePrintTemplate = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const {
            name,
            description,
            template_config,
            paper_width,
            is_default,
            is_active
        } = req.body;

        const updateData: any = {};

        if (name !== undefined) updateData.name = name.trim();
        if (description !== undefined) updateData.description = description?.trim() || null;
        if (template_config !== undefined) updateData.template_config = template_config;
        if (paper_width !== undefined) updateData.paper_width = paper_width;
        if (is_default !== undefined) updateData.is_default = is_default;
        if (is_active !== undefined) updateData.is_active = is_active;

        const { data, error } = await supabase
            .from('print_templates')
            .update(updateData)
            .eq('id', id)
            .eq('is_deleted', false)
            .select()
            .single();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                error: 'Print template not found'
            });
        }

        res.json({
            success: true,
            message: 'Print template updated successfully',
            data
        });
    } catch (error: any) {
        console.error('Error updating print template:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to update print template'
        });
    }
};

/**
 * Delete print template (soft delete)
 */
export const deletePrintTemplate = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        // Check if it's a default template
        const { data: existing } = await supabase
            .from('print_templates')
            .select('is_default, template_type')
            .eq('id', id)
            .single();

        if (existing?.is_default) {
            return res.status(400).json({
                success: false,
                error: 'Cannot delete default template. Please set another template as default first.'
            });
        }

        const { data, error } = await supabase
            .from('print_templates')
            .update({ is_deleted: true, is_active: false })
            .eq('id', id)
            .select()
            .single();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                error: 'Print template not found'
            });
        }

        res.json({
            success: true,
            message: 'Print template deleted successfully'
        });
    } catch (error: any) {
        console.error('Error deleting print template:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to delete print template'
        });
    }
};

/**
 * Set template as default
 */
export const setDefaultTemplate = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        // The trigger will handle unsetting other defaults
        const { data, error } = await supabase
            .from('print_templates')
            .update({ is_default: true })
            .eq('id', id)
            .eq('is_deleted', false)
            .select()
            .single();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                error: 'Print template not found'
            });
        }

        res.json({
            success: true,
            message: `Template "${data.name}" set as default ${data.template_type} template`,
            data
        });
    } catch (error: any) {
        console.error('Error setting default template:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to set default template'
        });
    }
};

/**
 * Duplicate template
 */
export const duplicateTemplate = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const { name } = req.body;

        // Get original template
        const { data: original, error: fetchError } = await supabase
            .from('print_templates')
            .select('*')
            .eq('id', id)
            .eq('is_deleted', false)
            .single();

        if (fetchError || !original) {
            return res.status(404).json({
                success: false,
                error: 'Original template not found'
            });
        }

        // Create duplicate
        const { data, error } = await supabase
            .from('print_templates')
            .insert({
                restaurant_id: original.restaurant_id,
                template_type: original.template_type,
                name: name?.trim() || `${original.name} (Copy)`,
                description: original.description,
                template_config: original.template_config,
                paper_width: original.paper_width,
                is_default: false, // Never duplicate as default
                is_active: true
            })
            .select()
            .single();

        if (error) throw error;

        res.status(201).json({
            success: true,
            message: 'Template duplicated successfully',
            data
        });
    } catch (error: any) {
        console.error('Error duplicating template:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to duplicate template'
        });
    }
};

// Export controller object for easy use
export const printTemplateController = {
    getPrintTemplates,
    getPrintTemplateById,
    getDefaultTemplate,
    createPrintTemplate,
    updatePrintTemplate,
    deletePrintTemplate,
    setDefaultTemplate,
    duplicateTemplate
};
