-- =====================================================
-- Migration: Set Detailed KOT as Default Template
-- Created: 2026-01-05
-- Description: Updates the "Detailed KOT (Item | Note | Qty)" template
--              to be the default KOT template for all restaurants.
-- =====================================================

-- Step 1: Unset any existing default KOT templates
UPDATE public.print_templates
SET 
    is_default = false,
    updated_at = CURRENT_TIMESTAMP
WHERE 
    template_type = 'KOT' 
    AND is_default = true;

-- Step 2: Set "Detailed KOT" as the new default
-- This template has the 3-column layout (Item | Special Note | Qty) 
-- matching the user's requested format
UPDATE public.print_templates
SET 
    is_default = true,
    updated_at = CURRENT_TIMESTAMP,
    -- Update config to match latest formatting requirements
    template_config = '{
        "header": {
            "show_logo": false,
            "show_restaurant_name": false,
            "restaurant_name_size": "normal",
            "show_restaurant_address": false,
            "show_restaurant_phone": false,
            "show_gstin": false,
            "custom_header_lines": []
        },
        "body": {
            "show_template_title": false,
            "template_title": "", 
            "show_number": true,
            "kot_label": "KOT",
            "centered_meta_details": true,
            "show_date_time": true,
            "combined_date_time": true,
            "date_format": "DD/MM/YY", 
            "time_format": "24h",
            "show_table_number": true,
            "show_order_type": true,
            "show_waiter_name": false,
            "show_customer_name": false,
            "show_covers": false,
            "item_layout": "columns", 
            "column_widths": [14, 12, 4], 
            "item_format": "text", 
            "show_item_quantity": true,
            "quantity_position": "after_name", 
            "quantity_style": "normal",
            "show_variants": true,
            "show_addons": true,
            "show_item_price": false,
            "show_instructions": true, 
            "instruction_style": "bold",
            "show_item_notes": true
        },
        "totals": {
            "show_subtotal": false,
            "show_discount": false,
            "show_tax_breakdown": false,
            "show_service_charge": false,
            "show_round_off": false,
            "show_grand_total": false,
            "grand_total_style": "normal"
        },
        "payment": {
            "show_payment_mode": false,
            "show_amount_paid": false,
            "show_change": false,
            "show_qr_code": false
        },
        "footer": {
            "show_footer": false,
            "footer_text": "",
            "show_preparation_time": false,
            "show_order_notes": false, 
            "custom_footer_lines": [],
            "show_terms": false,
            "terms_text": ""
        },
        "formatting": {
            "font_size": "normal",
            "bold_item_names": true,
            "separator_style": "dashed",
            "separator_char": "-",
            "line_width": 32,
            "paper_cut": true,
            "blank_lines_after": 3
        }
    }'::jsonb
WHERE 
    name = 'Detailed KOT (Item | Note | Qty)' 
    AND template_type = 'KOT';

-- Step 3: For restaurants that don't have the "Detailed KOT" template,
-- insert it as the new default
INSERT INTO public.print_templates (restaurant_id, template_type, name, description, is_default, template_config)
SELECT 
    r.id,
    'KOT',
    'Detailed KOT (Item | Note | Qty)',
    'Three-column format with dedicated note column - DEFAULT',
    true,
    '{
        "header": {
            "show_logo": false,
            "show_restaurant_name": false,
            "restaurant_name_size": "normal",
            "show_restaurant_address": false,
            "show_restaurant_phone": false,
            "show_gstin": false,
            "custom_header_lines": []
        },
        "body": {
            "show_template_title": false,
            "template_title": "", 
            "show_number": true,
            "kot_label": "KOT",
            "centered_meta_details": true,
            "show_date_time": true,
            "combined_date_time": true,
            "date_format": "DD/MM/YY", 
            "time_format": "24h",
            "show_table_number": true,
            "show_order_type": true,
            "show_waiter_name": false,
            "show_customer_name": false,
            "show_covers": false,
            "item_layout": "columns", 
            "column_widths": [14, 12, 4], 
            "item_format": "text", 
            "show_item_quantity": true,
            "quantity_position": "after_name", 
            "quantity_style": "normal",
            "show_variants": true,
            "show_addons": true,
            "show_item_price": false,
            "show_instructions": true, 
            "instruction_style": "bold",
            "show_item_notes": true
        },
        "totals": {
            "show_subtotal": false,
            "show_discount": false,
            "show_tax_breakdown": false,
            "show_service_charge": false,
            "show_round_off": false,
            "show_grand_total": false,
            "grand_total_style": "normal"
        },
        "payment": {
            "show_payment_mode": false,
            "show_amount_paid": false,
            "show_change": false,
            "show_qr_code": false
        },
        "footer": {
            "show_footer": false,
            "footer_text": "",
            "show_preparation_time": false,
            "show_order_notes": false, 
            "custom_footer_lines": [],
            "show_terms": false,
            "terms_text": ""
        },
        "formatting": {
            "font_size": "normal",
            "bold_item_names": true,
            "separator_style": "dashed",
            "separator_char": "-",
            "line_width": 32,
            "paper_cut": true,
            "blank_lines_after": 3
        }
    }'::jsonb
FROM public.restaurants r
WHERE r.id NOT IN (
    SELECT restaurant_id 
    FROM public.print_templates 
    WHERE name = 'Detailed KOT (Item | Note | Qty)' AND template_type = 'KOT'
);
