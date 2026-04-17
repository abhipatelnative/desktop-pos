-- =====================================================
-- Migration: Create restaurants table
-- Created: 2025-12-29
-- Description: Main restaurant entity for POS system
-- =====================================================

CREATE TABLE public.restaurants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    property_id UUID REFERENCES public.properties_admin(id) ON DELETE CASCADE,
    
    -- Restaurant Details
    name VARCHAR(255) NOT NULL,
    code VARCHAR(50) NOT NULL,
    type VARCHAR(50) CHECK (type IN ('FINE_DINING', 'QUICK_SERVICE', 'CASUAL_DINING', 'CAFE', 'BAR', 'CLOUD_KITCHEN')),
    description TEXT,
    
    -- Contact
    phone VARCHAR(20),
    email VARCHAR(255),
    
    -- Address (if different from property)
    address TEXT,
    city VARCHAR(100),
    state VARCHAR(100),
    pincode VARCHAR(20),
    
    -- GST & Tax Settings
    gstin VARCHAR(50),
    fssai_number VARCHAR(50),
    gst_percentage DECIMAL(5,2) DEFAULT 5.00,
    service_charge_percentage DECIMAL(5,2) DEFAULT 0.00,
    is_gst_inclusive BOOLEAN DEFAULT false,
    
    -- Operational Settings
    currency VARCHAR(3) DEFAULT 'INR',
    print_kot_on_save BOOLEAN DEFAULT true,
    print_bill_on_settle BOOLEAN DEFAULT true,
    kot_print_copies INTEGER DEFAULT 1,
    bill_print_copies INTEGER DEFAULT 1,
    
    -- Invoice Settings
    invoice_prefix VARCHAR(10) DEFAULT 'INV',
    kot_prefix VARCHAR(10) DEFAULT 'KOT',
    order_prefix VARCHAR(10) DEFAULT 'ORD',
    
    -- Operating Hours
    opens_at TIME DEFAULT '09:00:00',
    closes_at TIME DEFAULT '23:00:00',
    
    -- Images
    logo_url TEXT,
    banner_url TEXT,
    
    -- Status
    is_active BOOLEAN DEFAULT true,
    is_deleted BOOLEAN DEFAULT false,
    is_setup_complete BOOLEAN DEFAULT false,
    
    -- Audit
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    created_by UUID REFERENCES auth.users(id),
    updated_by UUID REFERENCES auth.users(id),
    
    CONSTRAINT restaurants_code_unique UNIQUE(code)
);

-- Create indexes
CREATE INDEX idx_restaurants_property_id ON public.restaurants(property_id);
CREATE INDEX idx_restaurants_code ON public.restaurants(code);
CREATE INDEX idx_restaurants_is_active ON public.restaurants(is_active) WHERE is_active = true;

-- Enable RLS
ALTER TABLE public.restaurants ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY "Authenticated users can view restaurants" 
ON public.restaurants FOR SELECT 
USING (auth.role() = 'authenticated');

CREATE POLICY "Authenticated users can manage restaurants" 
ON public.restaurants FOR ALL 
USING (auth.role() = 'authenticated');

-- Create trigger for updated_at
CREATE TRIGGER update_restaurants_updated_at
    BEFORE UPDATE ON public.restaurants
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();

COMMENT ON TABLE public.restaurants IS 'Restaurant entities for POS system, linked to properties_admin';
COMMENT ON COLUMN public.restaurants.code IS 'Unique restaurant code used in invoice/order numbering';
COMMENT ON COLUMN public.restaurants.is_setup_complete IS 'True when restaurant setup wizard is completed';
