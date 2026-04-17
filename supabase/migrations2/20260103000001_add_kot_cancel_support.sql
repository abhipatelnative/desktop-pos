-- =====================================================
-- Migration: Add KOT Cancel Support
-- Created: 2026-01-03
-- Description: Add fields to support KOT item cancellation and tracking
-- =====================================================

-- =====================================================
-- 1. Add ticket_type to kot_tickets for cancel KOTs
-- =====================================================

ALTER TABLE public.kot_tickets 
ADD COLUMN IF NOT EXISTS ticket_type VARCHAR(20) DEFAULT 'NEW' 
    CHECK (ticket_type IN ('NEW', 'CANCEL', 'REPEAT', 'MODIFY'));

ALTER TABLE public.kot_tickets 
ADD COLUMN IF NOT EXISTS cancel_reason VARCHAR(200);

ALTER TABLE public.kot_tickets 
ADD COLUMN IF NOT EXISTS cancel_notes TEXT;

ALTER TABLE public.kot_tickets 
ADD COLUMN IF NOT EXISTS cancelled_by UUID REFERENCES public.users(id);

ALTER TABLE public.kot_tickets 
ADD COLUMN IF NOT EXISTS original_kot_id UUID REFERENCES public.kot_tickets(id);

-- Index for ticket_type
CREATE INDEX IF NOT EXISTS idx_kot_tickets_ticket_type ON public.kot_tickets(restaurant_id, ticket_type);

COMMENT ON COLUMN public.kot_tickets.ticket_type IS 'Type of KOT: NEW (regular), CANCEL (cancellation), REPEAT (reprint), MODIFY (modification)';
COMMENT ON COLUMN public.kot_tickets.cancel_reason IS 'Reason for cancellation (required for CANCEL type)';

-- =====================================================
-- 2. Add cancellation tracking to pos_order_items
-- =====================================================

ALTER TABLE public.pos_order_items 
ADD COLUMN IF NOT EXISTS cancelled_quantity INTEGER DEFAULT 0;

ALTER TABLE public.pos_order_items 
ADD COLUMN IF NOT EXISTS is_cancelled BOOLEAN DEFAULT FALSE;

ALTER TABLE public.pos_order_items 
ADD COLUMN IF NOT EXISTS cancel_reason VARCHAR(200);

ALTER TABLE public.pos_order_items 
ADD COLUMN IF NOT EXISTS cancel_notes TEXT;

ALTER TABLE public.pos_order_items 
ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMP WITH TIME ZONE;

ALTER TABLE public.pos_order_items 
ADD COLUMN IF NOT EXISTS cancelled_by UUID REFERENCES public.users(id);

-- Index for cancelled items
CREATE INDEX IF NOT EXISTS idx_pos_order_items_cancelled ON public.pos_order_items(order_id, is_cancelled);

COMMENT ON COLUMN public.pos_order_items.cancelled_quantity IS 'Number of items cancelled after being sent to kitchen';
COMMENT ON COLUMN public.pos_order_items.is_cancelled IS 'Whether this item is fully cancelled';
COMMENT ON COLUMN public.pos_order_items.cancel_reason IS 'Reason for cancellation';

-- =====================================================
-- 3. Create cancel_reasons lookup table
-- =====================================================

CREATE TABLE IF NOT EXISTS public.cancel_reasons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
    reason_text VARCHAR(200) NOT NULL,
    reason_type VARCHAR(50) DEFAULT 'GENERAL' CHECK (reason_type IN ('GENERAL', 'CUSTOMER', 'KITCHEN', 'SYSTEM')),
    is_active BOOLEAN DEFAULT TRUE,
    display_order INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Enable RLS
ALTER TABLE public.cancel_reasons ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY "Authenticated users can manage cancel_reasons" 
ON public.cancel_reasons FOR ALL 
USING (auth.role() = 'authenticated');

-- Create trigger for updated_at
CREATE TRIGGER update_cancel_reasons_updated_at
    BEFORE UPDATE ON public.cancel_reasons
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();

COMMENT ON TABLE public.cancel_reasons IS 'Lookup table for predefined cancellation reasons';

-- =====================================================
-- 4. Insert default cancel reasons
-- =====================================================

-- Note: We'll insert these per restaurant, or use a function to add defaults
-- For now, create a function to add default reasons for any restaurant

CREATE OR REPLACE FUNCTION add_default_cancel_reasons(p_restaurant_id UUID)
RETURNS VOID AS $$
BEGIN
    INSERT INTO public.cancel_reasons (restaurant_id, reason_text, reason_type, display_order)
    VALUES
        (p_restaurant_id, 'Customer changed mind', 'CUSTOMER', 1),
        (p_restaurant_id, 'Item not available', 'KITCHEN', 2),
        (p_restaurant_id, 'Wrong item ordered', 'CUSTOMER', 3),
        (p_restaurant_id, 'Long wait time', 'CUSTOMER', 4),
        (p_restaurant_id, 'Quality issue', 'KITCHEN', 5),
        (p_restaurant_id, 'Duplicate order', 'SYSTEM', 6),
        (p_restaurant_id, 'Customer left', 'CUSTOMER', 7),
        (p_restaurant_id, 'Other', 'GENERAL', 99)
    ON CONFLICT DO NOTHING;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- 5. Function to generate Cancel KOT number
-- =====================================================

CREATE OR REPLACE FUNCTION generate_cancel_kot_number(p_restaurant_id UUID)
RETURNS VARCHAR(30) AS $$
DECLARE
    v_prefix VARCHAR(10);
    v_date_part VARCHAR(8);
    v_seq INTEGER;
    v_kot_number VARCHAR(30);
BEGIN
    -- Get restaurant prefix
    SELECT COALESCE(kot_prefix, 'CAN') INTO v_prefix
    FROM public.restaurants
    WHERE id = p_restaurant_id;
    
    v_prefix := 'CAN'; -- Always use CAN for cancel KOTs
    
    -- Date part
    v_date_part := TO_CHAR(CURRENT_DATE, 'YYYYMMDD');
    
    -- Get next sequence for today (cancel KOTs)
    SELECT COALESCE(MAX(
        CAST(
            NULLIF(REGEXP_REPLACE(kot_number, '[^0-9]', '', 'g'), '')
            AS INTEGER
        )
    ), 0) + 1 INTO v_seq
    FROM public.kot_tickets
    WHERE restaurant_id = p_restaurant_id
    AND ticket_type = 'CANCEL'
    AND DATE(created_at) = CURRENT_DATE;
    
    -- Format: CAN-20260103-001
    v_kot_number := v_prefix || '-' || v_date_part || '-' || LPAD(v_seq::TEXT, 3, '0');
    
    RETURN v_kot_number;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION generate_cancel_kot_number IS 'Generates unique cancellation KOT number for the day';
