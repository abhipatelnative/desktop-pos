-- =====================================================
-- Migration: Enhanced Open Item support for KOT and Billing
-- Created: 2026-01-07
-- Description: Adds custom_name and custom_price fields to pos_order_items
--              to properly store open item details for KOT and billing
-- =====================================================

-- Add custom fields to pos_order_items for open items
ALTER TABLE public.pos_order_items 
ADD COLUMN IF NOT EXISTS custom_name VARCHAR(200),
ADD COLUMN IF NOT EXISTS custom_price DECIMAL(10,2);

-- Create index for open items lookup
CREATE INDEX IF NOT EXISTS idx_pos_order_items_open_item 
ON public.pos_order_items(order_id, is_open_item) 
WHERE is_open_item = true;

-- Comments
COMMENT ON COLUMN public.pos_order_items.custom_name IS 'Custom name for open items (overrides item_name when present)';
COMMENT ON COLUMN public.pos_order_items.custom_price IS 'Custom price for open items (overrides unit_price when present)';

-- Update the order creation trigger to handle open items properly
CREATE OR REPLACE FUNCTION update_order_totals()
RETURNS TRIGGER AS $$
DECLARE
    v_order_id UUID;
    v_subtotal DECIMAL(12,2);
    v_tax_amount DECIMAL(12,2);
    v_cgst DECIMAL(12,2);
    v_sgst DECIMAL(12,2);
BEGIN
    v_order_id := COALESCE(NEW.order_id, OLD.order_id);
    
    -- Calculate totals (handle custom prices for open items)
    SELECT 
        COALESCE(SUM(
            CASE 
                WHEN is_open_item = true AND custom_price IS NOT NULL 
                THEN custom_price * quantity
                ELSE line_total + addons_total - discount_amount
            END
        ), 0),
        COALESCE(SUM(tax_amount), 0),
        COALESCE(SUM(cgst_amount), 0),
        COALESCE(SUM(sgst_amount), 0)
    INTO v_subtotal, v_tax_amount, v_cgst, v_sgst
    FROM public.pos_order_items
    WHERE order_id = v_order_id
    AND is_voided = false
    AND is_cancelled = false;
    
    -- Update order
    UPDATE public.pos_orders
    SET 
        subtotal = v_subtotal,
        tax_amount = v_tax_amount,
        cgst_amount = v_cgst,
        sgst_amount = v_sgst,
        total_amount = v_subtotal + v_tax_amount + service_charge - discount_amount + round_off,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = v_order_id;
    
    RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;