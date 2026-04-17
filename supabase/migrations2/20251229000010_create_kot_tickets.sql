-- =====================================================
-- Migration: Create kot_tickets table
-- Created: 2025-12-29
-- Description: Kitchen Order Tickets for order routing to kitchen
-- =====================================================

CREATE TABLE public.kot_tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
    order_id UUID NOT NULL REFERENCES public.pos_orders(id) ON DELETE CASCADE,
    department_id UUID NOT NULL REFERENCES public.kitchen_departments(id),
    
    kot_number VARCHAR(30) NOT NULL,
    token_number INTEGER,
    
    -- Table/Location Info (for display)
    table_number VARCHAR(20),
    section_name VARCHAR(100),
    order_type VARCHAR(30),
    
    -- Customer info (for display)
    customer_name VARCHAR(200),
    covers INTEGER DEFAULT 1,
    
    -- Items (JSON array for quick reference and printing)
    -- Format: [{item_id, item_name, quantity, variant_name, instructions, addons: [{name, qty}]}]
    items JSONB NOT NULL,
    total_items INTEGER DEFAULT 0,
    
    -- Status
    status VARCHAR(30) DEFAULT 'PENDING' CHECK (status IN (
        'PENDING',      -- Created, waiting to print
        'PRINTED',      -- Printed to kitchen
        'ACKNOWLEDGED', -- Kitchen acknowledged receipt
        'PREPARING',    -- Kitchen is preparing
        'READY',        -- All items ready
        'SERVED',       -- Served to guest
        'CANCELLED'     -- Cancelled
    )),
    
    -- Timing
    printed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    acknowledged_at TIMESTAMP WITH TIME ZONE,
    started_at TIMESTAMP WITH TIME ZONE,
    ready_at TIMESTAMP WITH TIME ZONE,
    served_at TIMESTAMP WITH TIME ZONE,
    
    -- Expected time
    expected_ready_at TIMESTAMP WITH TIME ZONE,
    
    -- Staff
    created_by UUID REFERENCES public.users(id),
    acknowledged_by UUID REFERENCES public.users(id),
    prepared_by UUID REFERENCES public.users(id),
    
    -- Print info
    printer_id UUID REFERENCES public.printers(id),
    is_reprint BOOLEAN DEFAULT false,
    reprint_count INTEGER DEFAULT 0,
    last_reprint_at TIMESTAMP WITH TIME ZONE,
    
    notes TEXT,
    priority VARCHAR(20) DEFAULT 'NORMAL' CHECK (priority IN ('LOW', 'NORMAL', 'HIGH', 'URGENT')),
    
    -- Audit
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT kot_tickets_number_unique UNIQUE(restaurant_id, kot_number)
);

-- Create indexes
CREATE INDEX idx_kot_tickets_restaurant_id ON public.kot_tickets(restaurant_id);
CREATE INDEX idx_kot_tickets_order_id ON public.kot_tickets(order_id);
CREATE INDEX idx_kot_tickets_department_id ON public.kot_tickets(department_id);
CREATE INDEX idx_kot_tickets_status ON public.kot_tickets(restaurant_id, status);
CREATE INDEX idx_kot_tickets_printed_at ON public.kot_tickets(restaurant_id, printed_at DESC);

-- Enable RLS
ALTER TABLE public.kot_tickets ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY "Authenticated users can manage kot_tickets" 
ON public.kot_tickets FOR ALL 
USING (auth.role() = 'authenticated');

-- Create trigger for updated_at
CREATE TRIGGER update_kot_tickets_updated_at
    BEFORE UPDATE ON public.kot_tickets
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();

COMMENT ON TABLE public.kot_tickets IS 'Kitchen Order Tickets for routing orders to kitchen departments';
COMMENT ON COLUMN public.kot_tickets.items IS 'JSON array of items: [{item_id, item_name, quantity, variant_name, instructions, addons}]';
COMMENT ON COLUMN public.kot_tickets.priority IS 'Priority level: LOW, NORMAL, HIGH, URGENT';

-- =====================================================
-- Sequence for KOT numbers (daily reset)
-- =====================================================

CREATE SEQUENCE IF NOT EXISTS kot_number_seq START 1;

-- =====================================================
-- Function to generate KOT number
-- =====================================================

CREATE OR REPLACE FUNCTION generate_kot_number(p_restaurant_id UUID)
RETURNS VARCHAR(30) AS $$
DECLARE
    v_prefix VARCHAR(10);
    v_date_part VARCHAR(8);
    v_seq INTEGER;
    v_kot_number VARCHAR(30);
BEGIN
    -- Get restaurant prefix
    SELECT COALESCE(kot_prefix, 'KOT') INTO v_prefix
    FROM public.restaurants
    WHERE id = p_restaurant_id;
    
    -- Date part
    v_date_part := TO_CHAR(CURRENT_DATE, 'YYYYMMDD');
    
    -- Get next sequence for today
    SELECT COALESCE(MAX(
        CAST(
            NULLIF(REGEXP_REPLACE(kot_number, '[^0-9]', '', 'g'), '')
            AS INTEGER
        )
    ), 0) + 1 INTO v_seq
    FROM public.kot_tickets
    WHERE restaurant_id = p_restaurant_id
    AND DATE(created_at) = CURRENT_DATE;
    
    -- Format: KOT-20251229-001
    v_kot_number := v_prefix || '-' || v_date_part || '-' || LPAD(v_seq::TEXT, 3, '0');
    
    RETURN v_kot_number;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- Trigger: Update order items when KOT status changes
-- =====================================================

CREATE OR REPLACE FUNCTION update_items_on_kot_status_change()
RETURNS TRIGGER AS $$
DECLARE
    v_item JSONB;
    v_item_ids UUID[];
BEGIN
    -- Extract item IDs from KOT
    SELECT ARRAY_AGG((item->>'item_id')::UUID)
    INTO v_item_ids
    FROM jsonb_array_elements(NEW.items) AS item;
    
    -- Update order items based on KOT status
    IF NEW.status = 'ACKNOWLEDGED' THEN
        UPDATE public.pos_order_items
        SET status = 'ACKNOWLEDGED', updated_at = CURRENT_TIMESTAMP
        WHERE order_id = NEW.order_id
        AND item_id = ANY(v_item_ids)
        AND kot_number = NEW.kot_number;
        
    ELSIF NEW.status = 'PREPARING' THEN
        UPDATE public.pos_order_items
        SET status = 'PREPARING', updated_at = CURRENT_TIMESTAMP
        WHERE order_id = NEW.order_id
        AND item_id = ANY(v_item_ids)
        AND kot_number = NEW.kot_number;
        
    ELSIF NEW.status = 'READY' THEN
        UPDATE public.pos_order_items
        SET status = 'READY', ready_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
        WHERE order_id = NEW.order_id
        AND item_id = ANY(v_item_ids)
        AND kot_number = NEW.kot_number;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_update_items_on_kot_status
    AFTER UPDATE OF status ON public.kot_tickets
    FOR EACH ROW
    WHEN (OLD.status IS DISTINCT FROM NEW.status)
    EXECUTE FUNCTION update_items_on_kot_status_change();
