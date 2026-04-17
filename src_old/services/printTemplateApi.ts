/**
 * Print Template API Service
 * 
 * API calls for managing print templates (KOT, Bill, Report).
 */

import { apiRequest } from './api';

// Types
export interface PrintTemplateConfig {
    header: {
        show_logo: boolean;
        show_restaurant_name: boolean;
        restaurant_name_size: 'small' | 'normal' | 'large';
        show_restaurant_address: boolean;
        show_restaurant_phone: boolean;
        show_gstin: boolean;
        custom_header_lines: string[];
    };
    body: {
        show_template_title: boolean;
        template_title: string;
        show_number: boolean;
        kot_label?: string;
        centered_meta_details?: boolean;
        show_date_time: boolean;
        combined_date_time?: boolean;
        date_format: string;
        time_format: '12h' | '24h';
        show_table_number: boolean;
        show_order_type: boolean;
        show_waiter_name: boolean;
        show_customer_name: boolean;
        show_covers: boolean;
        item_format: 'numbered' | 'bulleted' | 'plain' | 'none';
        show_item_quantity: boolean;
        quantity_position: 'before_name' | 'after_name';
        quantity_style: 'normal' | 'large';
        item_layout?: 'standard' | 'columns';
        column_widths?: number[];
        show_variants: boolean;
        show_addons: boolean;
        show_item_price: boolean;
        show_instructions: boolean;
        instruction_style: 'normal' | 'bold' | 'italic';
        show_item_notes: boolean;
    };
    totals: {
        show_subtotal: boolean;
        show_discount: boolean;
        show_tax_breakdown: boolean;
        show_service_charge: boolean;
        show_round_off: boolean;
        show_grand_total: boolean;
        grand_total_style: 'normal' | 'large' | 'large_bold';
    };
    payment: {
        show_payment_mode: boolean;
        show_amount_paid: boolean;
        show_change: boolean;
        show_qr_code: boolean;
    };
    footer: {
        show_footer: boolean;
        footer_text: string;
        show_preparation_time: boolean;
        show_order_notes: boolean;
        custom_footer_lines: string[];
        show_terms: boolean;
        terms_text: string;
    };
    formatting: {
        font_size: 'small' | 'normal' | 'large';
        bold_item_names: boolean;
        separator_style: 'solid' | 'dashed' | 'dotted' | 'none';
        separator_char: string;
        line_width: number;
        paper_cut: boolean;
        blank_lines_after: number;
    };
}

export interface PrintTemplate {
    id: string;
    restaurant_id: string;
    template_type: 'KOT' | 'BILL' | 'REPORT';
    name: string;
    description?: string;
    template_config: PrintTemplateConfig;
    paper_width: 58 | 80;
    is_default: boolean;
    is_active: boolean;
    is_deleted: boolean;
    created_at: string;
    updated_at: string;
}

export interface CreatePrintTemplateData {
    template_type: 'KOT' | 'BILL' | 'REPORT';
    name: string;
    description?: string;
    template_config?: Partial<PrintTemplateConfig>;
    paper_width?: 58 | 80;
    is_default?: boolean;
    is_active?: boolean;
}

export interface UpdatePrintTemplateData {
    name?: string;
    description?: string;
    template_config?: PrintTemplateConfig;
    paper_width?: 58 | 80;
    is_default?: boolean;
    is_active?: boolean;
}

// API Functions

/**
 * Get all print templates for a restaurant
 */
export const getPrintTemplates = async (
    restaurantId: string,
    templateType?: 'KOT' | 'BILL' | 'REPORT',
    isActive?: boolean
): Promise<{ success: boolean; data?: PrintTemplate[]; error?: string }> => {
    try {
        const params = new URLSearchParams();
        if (templateType) params.append('template_type', templateType);
        if (isActive !== undefined) params.append('is_active', String(isActive));

        const queryString = params.toString();
        const url = `/pos/restaurants/${restaurantId}/print-templates${queryString ? `?${queryString}` : ''}`;

        return await apiRequest(url);
    } catch (error: any) {
        console.error('Error fetching print templates:', error);
        return {
            success: false,
            error: error.message || 'Failed to fetch print templates'
        };
    }
};

/**
 * Get print template by ID
 */
export const getPrintTemplateById = async (
    templateId: string
): Promise<{ success: boolean; data?: PrintTemplate; error?: string }> => {
    try {
        return await apiRequest(`/pos/print-templates/${templateId}`);
    } catch (error: any) {
        console.error('Error fetching print template:', error);
        return {
            success: false,
            error: error.message || 'Failed to fetch print template'
        };
    }
};

/**
 * Get default template for a restaurant by type
 */
export const getDefaultTemplate = async (
    restaurantId: string,
    templateType: 'KOT' | 'BILL' | 'REPORT'
): Promise<{ success: boolean; data?: PrintTemplate; is_system_default?: boolean; error?: string }> => {
    try {
        return await apiRequest(`/pos/restaurants/${restaurantId}/print-templates/default/${templateType}`);
    } catch (error: any) {
        console.error('Error fetching default template:', error);
        return {
            success: false,
            error: error.message || 'Failed to fetch default template'
        };
    }
};

/**
 * Create print template
 */
export const createPrintTemplate = async (
    restaurantId: string,
    data: CreatePrintTemplateData
): Promise<{ success: boolean; data?: PrintTemplate; error?: string }> => {
    try {
        return await apiRequest(`/pos/restaurants/${restaurantId}/print-templates`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
    } catch (error: any) {
        console.error('Error creating print template:', error);
        return {
            success: false,
            error: error.message || 'Failed to create print template'
        };
    }
};

/**
 * Update print template
 */
export const updatePrintTemplate = async (
    templateId: string,
    data: UpdatePrintTemplateData
): Promise<{ success: boolean; data?: PrintTemplate; error?: string }> => {
    try {
        return await apiRequest(`/pos/print-templates/${templateId}`, {
            method: 'PUT',
            body: JSON.stringify(data)
        });
    } catch (error: any) {
        console.error('Error updating print template:', error);
        return {
            success: false,
            error: error.message || 'Failed to update print template'
        };
    }
};

/**
 * Delete print template
 */
export const deletePrintTemplate = async (
    templateId: string
): Promise<{ success: boolean; error?: string }> => {
    try {
        return await apiRequest(`/pos/print-templates/${templateId}`, {
            method: 'DELETE'
        });
    } catch (error: any) {
        console.error('Error deleting print template:', error);
        return {
            success: false,
            error: error.message || 'Failed to delete print template'
        };
    }
};

/**
 * Set template as default
 */
export const setDefaultTemplate = async (
    templateId: string
): Promise<{ success: boolean; data?: PrintTemplate; error?: string }> => {
    try {
        return await apiRequest(`/pos/print-templates/${templateId}/set-default`, {
            method: 'POST'
        });
    } catch (error: any) {
        console.error('Error setting default template:', error);
        return {
            success: false,
            error: error.message || 'Failed to set default template'
        };
    }
};

/**
 * Duplicate template
 */
export const duplicatePrintTemplate = async (
    templateId: string,
    name?: string
): Promise<{ success: boolean; data?: PrintTemplate; error?: string }> => {
    try {
        return await apiRequest(`/pos/print-templates/${templateId}/duplicate`, {
            method: 'POST',
            body: JSON.stringify({ name })
        });
    } catch (error: any) {
        console.error('Error duplicating template:', error);
        return {
            success: false,
            error: error.message || 'Failed to duplicate template'
        };
    }
};

// Default template configurations (for UI defaults)
export const DEFAULT_KOT_CONFIG: PrintTemplateConfig = {
    header: {
        show_logo: false,
        show_restaurant_name: false,
        restaurant_name_size: 'normal',
        show_restaurant_address: false,
        show_restaurant_phone: false,
        show_gstin: false,
        custom_header_lines: []
    },
    body: {
        show_template_title: true,
        template_title: '*** KOT ***',
        show_number: true,
        kot_label: 'KOT',
        centered_meta_details: false,
        show_date_time: true,
        combined_date_time: false,
        date_format: 'DD/MM/YYYY',
        time_format: '12h',
        show_table_number: true,
        show_order_type: true,
        show_waiter_name: false,
        show_customer_name: false,
        show_covers: false,
        item_format: 'numbered',
        show_item_quantity: true,
        quantity_position: 'after_name',
        quantity_style: 'large',
        show_variants: true,
        show_addons: true,
        show_item_price: false,
        show_instructions: true,
        instruction_style: 'bold',
        show_item_notes: true
    },
    totals: {
        show_subtotal: false,
        show_discount: false,
        show_tax_breakdown: false,
        show_service_charge: false,
        show_round_off: false,
        show_grand_total: false,
        grand_total_style: 'normal'
    },
    payment: {
        show_payment_mode: false,
        show_amount_paid: false,
        show_change: false,
        show_qr_code: false
    },
    footer: {
        show_footer: true,
        footer_text: 'Please prepare this order',
        show_preparation_time: false,
        show_order_notes: true,
        custom_footer_lines: [],
        show_terms: false,
        terms_text: ''
    },
    formatting: {
        font_size: 'normal',
        bold_item_names: true,
        separator_style: 'dashed',
        separator_char: '=',
        line_width: 32,
        paper_cut: true,
        blank_lines_after: 3
    }
};

export const DEFAULT_BILL_CONFIG: PrintTemplateConfig = {
    header: {
        show_logo: true,
        show_restaurant_name: true,
        restaurant_name_size: 'large',
        show_restaurant_address: true,
        show_restaurant_phone: true,
        show_gstin: true,
        custom_header_lines: []
    },
    body: {
        show_template_title: true,
        template_title: 'TAX INVOICE',
        show_number: true,
        kot_label: 'Bill',
        centered_meta_details: false,
        show_date_time: true,
        combined_date_time: false,
        date_format: 'DD/MM/YYYY',
        time_format: '12h',
        show_table_number: true,
        show_order_type: true,
        show_waiter_name: true,
        show_customer_name: true,
        show_covers: true,
        item_format: 'numbered',
        show_item_quantity: true,
        quantity_position: 'before_name',
        quantity_style: 'normal',
        show_variants: true,
        show_addons: true,
        show_item_price: true,
        show_instructions: false,
        instruction_style: 'normal',
        show_item_notes: false
    },
    totals: {
        show_subtotal: true,
        show_discount: true,
        show_tax_breakdown: true,
        show_service_charge: true,
        show_round_off: true,
        show_grand_total: true,
        grand_total_style: 'large_bold'
    },
    payment: {
        show_payment_mode: true,
        show_amount_paid: true,
        show_change: true,
        show_qr_code: false
    },
    footer: {
        show_footer: true,
        footer_text: 'Thank you for dining with us!',
        show_preparation_time: false,
        show_order_notes: false,
        custom_footer_lines: ['Visit Again!'],
        show_terms: false,
        terms_text: ''
    },
    formatting: {
        font_size: 'normal',
        bold_item_names: true,
        separator_style: 'dashed',
        separator_char: '-',
        line_width: 32,
        paper_cut: true,
        blank_lines_after: 3
    }
};
