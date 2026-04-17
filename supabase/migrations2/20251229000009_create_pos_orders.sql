-- =====================================================
-- Migration: Create pos_orders and pos_order_items tables
-- Created: 2025-12-29
-- Description: Order management for POS system
-- =====================================================

-- =====================================================
-- POS_ORDERS TABLE
-- =====================================================

CREATE TABLE public.pos_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
    
    -- Order Identity
    order_number VARCHAR(50) NOT NULL,
    token_number INTEGER,  -- Token for quick service
    
    -- Order Type
    order_type VARCHAR(30) CHECK (order_type IN ('DINE_IN', 'TAKEAWAY', 'DELIVERY', 'ROOM_SERVICE', 'ONLINE')),
    order_source VARCHAR(30) DEFAULT 'POS' CHECK (order_source IN ('POS', 'WEBSITE', 'ZOMATO', 'SWIGGY', 'OTHER')),
    
    -- Table/Location (for dine-in)
    table_id UUID REFERENCES public.restaurant_tables(id) ON DELETE SET NULL,
    room_number VARCHAR(20),  -- For hotel room service
    
    -- Customer Info
    customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
    customer_name VARCHAR(200),
    customer_phone VARCHAR(20),
    customer_email VARCHAR(255),
    
    -- Delivery Address (for delivery orders)
    delivery_address TEXT,
    delivery_instructions TEXT,
    
    -- Number of guests
    covers INTEGER DEFAULT 1,
    
    -- Order Status
    status VARCHAR(30) DEFAULT 'PENDING' CHECK (status IN (
        'PENDING',      -- Just created
        'CONFIRMED',    -- Confirmed by staff
        'PREPARING',    -- In kitchen
        'READY',        -- Ready to serve/pickup
        'SERVED',       -- Served to guest
        'COMPLETED',    -- Paid and done
        'CANCELLED',    -- Cancelled
        'VOID'          -- Voided
    )),
    
    -- Timing
    order_time TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    confirmed_at TIMESTAMP WITH TIME ZONE,
    estimated_ready_time TIMESTAMP WITH TIME ZONE,
    actual_ready_time TIMESTAMP WITH TIME ZONE,
    served_time TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    
    -- Amounts (calculated)
    subtotal DECIMAL(12,2) DEFAULT 0.00,
    discount_amount DECIMAL(12,2) DEFAULT 0.00,
    discount_percentage DECIMAL(5,2) DEFAULT 0.00,
    discount_reason VARCHAR(200),
    discount_code VARCHAR(50),
    tax_amount DECIMAL(12,2) DEFAULT 0.00,
    cgst_amount DECIMAL(12,2) DEFAULT 0.00,
    sgst_amount DECIMAL(12,2) DEFAULT 0.00,
    service_charge DECIMAL(12,2) DEFAULT 0.00,
    service_charge_percentage DECIMAL(5,2) DEFAULT 0.00,
    round_off DECIMAL(10,2) DEFAULT 0.00,
    total_amount DECIMAL(12,2) DEFAULT 0.00,
    
    -- KOT Tracking
    kot_printed BOOLEAN DEFAULT false,
    kot_print_count INTEGER DEFAULT 0,
    last_kot_time TIMESTAMP WITH TIME ZONE,
    
    -- Staff
    created_by UUID REFERENCES public.users(id),
    confirmed_by UUID REFERENCES public.users(id),
    served_by UUID REFERENCES public.users(id),
    captain_id UUID REFERENCES public.users(id),
    
    -- Cancellation/Void
    cancelled_reason VARCHAR(200),
    cancelled_by UUID REFERENCES public.users(id),
    cancelled_at TIMESTAMP WITH TIME ZONE,
    
    -- Metadata
    notes TEXT,
    is_priority BOOLEAN DEFAULT false,
    is_deleted BOOLEAN DEFAULT false,
    
    -- Audit
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT pos_orders_number_unique UNIQUE(restaurant_id, order_number)
);

-- Create indexes
CREATE INDEX idx_pos_orders_restaurant_id ON public.pos_orders(restaurant_id);
CREATE INDEX idx_pos_orders_table_id ON public.pos_orders(table_id);
CREATE INDEX idx_pos_orders_customer_id ON public.pos_orders(customer_id);
CREATE INDEX idx_pos_orders_status ON public.pos_orders(restaurant_id, status);
CREATE INDEX idx_pos_orders_order_time ON public.pos_orders(restaurant_id, order_time DESC);
CREATE INDEX idx_pos_orders_created_by ON public.pos_orders(created_by);

-- Enable RLS
ALTER TABLE public.pos_orders ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY "Authenticated users can manage pos_orders" 
ON public.pos_orders FOR ALL 
USING (auth.role() = 'authenticated');

-- Create trigger for updated_at
CREATE TRIGGER update_pos_orders_updated_at
    BEFORE UPDATE ON public.pos_orders
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();

COMMENT ON TABLE public.pos_orders IS 'Orders in POS system';
COMMENT ON COLUMN public.pos_orders.token_number IS 'Token number for quick service restaurants';
COMMENT ON COLUMN public.pos_orders.covers IS 'Number of guests at the table';

-- =====================================================
-- POS_ORDER_ITEMS TABLE
-- =====================================================

CREATE TABLE public.pos_order_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES public.pos_orders(id) ON DELETE CASCADE,
    item_id UUID NOT NULL REFERENCES public.menu_items(id),
    variant_id UUID REFERENCES public.item_variants(id),
    
    -- Item Details (snapshot at order time)
    item_name VARCHAR(200) NOT NULL,
    item_short_name VARCHAR(50),
    variant_name VARCHAR(100),
    item_code VARCHAR(20),
    
    quantity DECIMAL(10,2) NOT NULL DEFAULT 1,
    unit_price DECIMAL(10,2) NOT NULL,
    
    -- Add-ons (JSON array with id, name, price, quantity)
    addons JSONB DEFAULT '[]',
    addons_total DECIMAL(10,2) DEFAULT 0.00,
    
    -- Discount at item level
    discount_amount DECIMAL(10,2) DEFAULT 0.00,
    discount_percentage DECIMAL(5,2) DEFAULT 0.00,
    
    -- Tax
    gst_percentage DECIMAL(5,2),
    cgst_amount DECIMAL(10,2) DEFAULT 0.00,
    sgst_amount DECIMAL(10,2) DEFAULT 0.00,
    tax_amount DECIMAL(10,2) DEFAULT 0.00,
    
    -- Calculated
    line_total DECIMAL(10,2) NOT NULL,  -- quantity * unit_price
    total_amount DECIMAL(10,2) NOT NULL,  -- After discount and tax
    
    -- Kitchen Status
    status VARCHAR(30) DEFAULT 'PENDING' CHECK (status IN (
        'PENDING',          -- Added to order
        'SENT_TO_KITCHEN',  -- KOT printed
        'ACKNOWLEDGED',     -- Kitchen acknowledged
        'PREPARING',        -- Being prepared
        'READY',            -- Ready to serve
        'SERVED',           -- Served to guest
        'CANCELLED',        -- Cancelled before preparation
        'VOID'              -- Voided after preparation
    )),
    department_id UUID REFERENCES public.kitchen_departments(id),
    
    -- KOT
    kot_number VARCHAR(30),
    kot_printed_at TIMESTAMP WITH TIME ZONE,
    ready_at TIMESTAMP WITH TIME ZONE,
    served_at TIMESTAMP WITH TIME ZONE,
    
    -- Special Instructions
    instructions TEXT,
    is_spicy BOOLEAN DEFAULT false,
    is_urgent BOOLEAN DEFAULT false,
    
    -- Void/Cancel
    is_voided BOOLEAN DEFAULT false,
    void_reason VARCHAR(200),
    voided_by UUID REFERENCES public.users(id),
    voided_at TIMESTAMP WITH TIME ZONE,
    
    -- Sequence for display order
    sequence_number INTEGER DEFAULT 0,
    
    -- Audit
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes
CREATE INDEX idx_pos_order_items_order_id ON public.pos_order_items(order_id);
CREATE INDEX idx_pos_order_items_item_id ON public.pos_order_items(item_id);
CREATE INDEX idx_pos_order_items_department_id ON public.pos_order_items(department_id);
CREATE INDEX idx_pos_order_items_status ON public.pos_order_items(status);
CREATE INDEX idx_pos_order_items_kot_number ON public.pos_order_items(kot_number);

-- Enable RLS
ALTER TABLE public.pos_order_items ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY "Authenticated users can manage pos_order_items" 
ON public.pos_order_items FOR ALL 
USING (auth.role() = 'authenticated');

-- Create trigger for updated_at
CREATE TRIGGER update_pos_order_items_updated_at
    BEFORE UPDATE ON public.pos_order_items
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();

COMMENT ON TABLE public.pos_order_items IS 'Individual items in an order';
COMMENT ON COLUMN public.pos_order_items.addons IS 'JSON array of addons: [{id, name, price, quantity}]';

-- =====================================================
-- Add foreign key from restaurant_tables to pos_orders
-- =====================================================

ALTER TABLE public.restaurant_tables 
ADD CONSTRAINT fk_restaurant_tables_current_order 
FOREIGN KEY (current_order_id) REFERENCES public.pos_orders(id) ON DELETE SET NULL;

-- =====================================================
-- Trigger: Update table status when order is created
-- =====================================================

CREATE OR REPLACE FUNCTION update_table_on_order_create()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.table_id IS NOT NULL AND NEW.order_type = 'DINE_IN' THEN
        UPDATE public.restaurant_tables 
        SET 
            status = 'OCCUPIED',
            current_order_id = NEW.id,
            current_covers = COALESCE(NEW.covers, 1),
            occupied_at = CURRENT_TIMESTAMP,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = NEW.table_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_table_occupied_on_order
    AFTER INSERT ON public.pos_orders
    FOR EACH ROW
    EXECUTE FUNCTION update_table_on_order_create();

-- =====================================================
-- Trigger: Update order totals when items change
-- =====================================================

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
    
    -- Calculate totals
    SELECT 
        COALESCE(SUM(line_total + addons_total - discount_amount), 0),
        COALESCE(SUM(tax_amount), 0),
        COALESCE(SUM(cgst_amount), 0),
        COALESCE(SUM(sgst_amount), 0)
    INTO v_subtotal, v_tax_amount, v_cgst, v_sgst
    FROM public.pos_order_items
    WHERE order_id = v_order_id
    AND is_voided = false;
    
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

CREATE TRIGGER trg_update_order_totals
    AFTER INSERT OR UPDATE OR DELETE ON public.pos_order_items
    FOR EACH ROW
    EXECUTE FUNCTION update_order_totals();
