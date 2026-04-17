-- =====================================================
-- Migration: Create print_templates table
-- Created: 2026-01-02
-- Description: Customizable print templates for KOT and Bill printing
-- =====================================================

-- =====================================================
-- PRINT_TEMPLATES TABLE
-- =====================================================

CREATE TABLE public.print_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
    
    -- Template Type
    template_type VARCHAR(30) NOT NULL CHECK (template_type IN ('KOT', 'BILL', 'REPORT')),
    name VARCHAR(100) NOT NULL,
    description TEXT,
    
    -- Template Content (JSON structure for dynamic rendering)
    template_config JSONB NOT NULL DEFAULT '{
        "header": {
            "show_logo": false,
            "show_restaurant_name": true,
            "restaurant_name_size": "large",
            "show_restaurant_address": false,
            "show_restaurant_phone": false,
            "show_gstin": false,
            "custom_header_lines": []
        },
        "body": {
            "show_template_title": true,
            "template_title": "KOT",
            "show_number": true,
            "show_date_time": true,
            "date_format": "DD/MM/YYYY",
            "time_format": "12h",
            "show_table_number": true,
            "show_order_type": true,
            "show_waiter_name": false,
            "show_customer_name": false,
            "show_covers": false,
            "item_format": "numbered",
            "show_item_quantity": true,
            "quantity_position": "before_name",
            "quantity_style": "large",
            "show_variants": true,
            "show_addons": true,
            "show_item_price": false,
            "show_instructions": true,
            "instruction_style": "bold",
            "show_item_notes": true
        },
        "totals": {
            "show_subtotal": true,
            "show_discount": true,
            "show_tax_breakdown": true,
            "show_service_charge": true,
            "show_round_off": true,
            "show_grand_total": true,
            "grand_total_style": "large_bold"
        },
        "payment": {
            "show_payment_mode": true,
            "show_amount_paid": true,
            "show_change": true,
            "show_qr_code": false
        },
        "footer": {
            "show_footer": true,
            "footer_text": "Thank you for your order!",
            "show_preparation_time": false,
            "show_order_notes": true,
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
    }',
    
    -- Settings
    paper_width INTEGER DEFAULT 80 CHECK (paper_width IN (58, 80)),
    is_default BOOLEAN DEFAULT false,
    is_active BOOLEAN DEFAULT true,
    is_deleted BOOLEAN DEFAULT false,
    
    -- Audit
    created_by UUID REFERENCES public.users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes
CREATE INDEX idx_print_templates_restaurant_id ON public.print_templates(restaurant_id);
CREATE INDEX idx_print_templates_type ON public.print_templates(restaurant_id, template_type);
CREATE INDEX idx_print_templates_default ON public.print_templates(restaurant_id, template_type, is_default) 
    WHERE is_default = true AND is_deleted = false;

-- Enable RLS
ALTER TABLE public.print_templates ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY "Authenticated users can manage print_templates" 
ON public.print_templates FOR ALL 
USING (auth.role() = 'authenticated');

-- Create trigger for updated_at
CREATE TRIGGER update_print_templates_updated_at
    BEFORE UPDATE ON public.print_templates
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();

COMMENT ON TABLE public.print_templates IS 'Customizable print templates for KOT, Bill, and Report printing';
COMMENT ON COLUMN public.print_templates.template_config IS 'JSON configuration for template layout and options';
COMMENT ON COLUMN public.print_templates.paper_width IS 'Paper width in mm (58 or 80 are common thermal paper sizes)';

-- =====================================================
-- Function to ensure only one default template per type
-- =====================================================

CREATE OR REPLACE FUNCTION ensure_single_default_template()
RETURNS TRIGGER AS $$
BEGIN
    -- If setting a template as default, unset other defaults of same type for same restaurant
    IF NEW.is_default = true THEN
        UPDATE public.print_templates
        SET is_default = false, updated_at = CURRENT_TIMESTAMP
        WHERE restaurant_id = NEW.restaurant_id
        AND template_type = NEW.template_type
        AND id != NEW.id
        AND is_default = true;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_ensure_single_default_template
    BEFORE INSERT OR UPDATE OF is_default ON public.print_templates
    FOR EACH ROW
    WHEN (NEW.is_default = true)
    EXECUTE FUNCTION ensure_single_default_template();

-- =====================================================
-- Function to get default template for a restaurant
-- =====================================================

CREATE OR REPLACE FUNCTION get_default_print_template(
    p_restaurant_id UUID,
    p_template_type VARCHAR(30)
)
RETURNS UUID AS $$
DECLARE
    v_template_id UUID;
BEGIN
    SELECT id INTO v_template_id
    FROM public.print_templates
    WHERE restaurant_id = p_restaurant_id
    AND template_type = p_template_type
    AND is_default = true
    AND is_active = true
    AND is_deleted = false
    LIMIT 1;
    
    RETURN v_template_id;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- Insert default templates for existing restaurants
-- =====================================================

-- Default KOT Template
INSERT INTO public.print_templates (restaurant_id, template_type, name, description, is_default, template_config)
SELECT 
    id,
    'KOT',
    'Default KOT Template',
    'Standard kitchen order ticket format',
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
            "show_template_title": true,
            "template_title": "*** KOT ***",
            "show_number": true,
            "show_date_time": true,
            "date_format": "DD/MM/YYYY",
            "time_format": "12h",
            "show_table_number": true,
            "show_order_type": true,
            "show_waiter_name": false,
            "show_customer_name": false,
            "show_covers": false,
            "item_format": "numbered",
            "show_item_quantity": true,
            "quantity_position": "after_name",
            "quantity_style": "large",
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
            "show_footer": true,
            "footer_text": "Please prepare this order",
            "show_preparation_time": false,
            "show_order_notes": true,
            "custom_footer_lines": [],
            "show_terms": false,
            "terms_text": ""
        },
        "formatting": {
            "font_size": "normal",
            "bold_item_names": true,
            "separator_style": "dashed",
            "separator_char": "=",
            "line_width": 32,
            "paper_cut": true,
            "blank_lines_after": 3
        }
    }'::jsonb
FROM public.restaurants
WHERE id NOT IN (
    SELECT restaurant_id FROM public.print_templates WHERE template_type = 'KOT' AND is_default = true
);

-- "Detailed KOT" Template (User Requested 3-Column Format)
INSERT INTO public.print_templates (restaurant_id, template_type, name, description, is_default, template_config)
SELECT 
    id,
    'KOT',
    'Detailed KOT (Item | Note | Qty)',
    'Three-column format with dedicated note column',
    false, -- Not default initially, let user choose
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
            "item_format": "none", 
            "show_item_quantity": true,
            "quantity_position": "after_name", 
            "quantity_style": "normal",
            "show_variants": true,
            "show_addons": true,
            "show_item_price": false,
            "show_instructions": true, 
            "instruction_style": "normal",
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
FROM public.restaurants;

-- Default Bill Template
INSERT INTO public.print_templates (restaurant_id, template_type, name, description, is_default, template_config)
SELECT 
    id,
    'BILL',
    'Default Bill Template',
    'Standard bill/invoice format with all charges',
    true,
    '{
        "header": {
            "show_logo": true,
            "show_restaurant_name": true,
            "restaurant_name_size": "large",
            "show_restaurant_address": true,
            "show_restaurant_phone": true,
            "show_gstin": true,
            "custom_header_lines": []
        },
        "body": {
            "show_template_title": true,
            "template_title": "TAX INVOICE",
            "show_number": true,
            "show_date_time": true,
            "date_format": "DD/MM/YYYY",
            "time_format": "12h",
            "show_table_number": true,
            "show_order_type": true,
            "show_waiter_name": true,
            "show_customer_name": true,
            "show_covers": true,
            "item_format": "numbered",
            "show_item_quantity": true,
            "quantity_position": "before_name",
            "quantity_style": "normal",
            "show_variants": true,
            "show_addons": true,
            "show_item_price": true,
            "show_instructions": false,
            "instruction_style": "normal",
            "show_item_notes": false
        },
        "totals": {
            "show_subtotal": true,
            "show_discount": true,
            "show_tax_breakdown": true,
            "show_service_charge": true,
            "show_round_off": true,
            "show_grand_total": true,
            "grand_total_style": "large_bold"
        },
        "payment": {
            "show_payment_mode": true,
            "show_amount_paid": true,
            "show_change": true,
            "show_qr_code": false
        },
        "footer": {
            "show_footer": true,
            "footer_text": "Thank you for dining with us!",
            "show_preparation_time": false,
            "show_order_notes": false,
            "custom_footer_lines": ["Visit Again!"],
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
FROM public.restaurants
WHERE id NOT IN (
    SELECT restaurant_id FROM public.print_templates WHERE template_type = 'BILL' AND is_default = true
);
