-- =====================================================
-- Migration: Create restaurant_areas, restaurant_sections, restaurant_tables
-- Created: 2025-12-29
-- Description: Table management with 3-level hierarchy: Areas → Sections → Tables
-- =====================================================

-- =====================================================
-- LEVEL 1: RESTAURANT_AREAS (Ground Floor, Rooftop, Garden, etc.)
-- =====================================================

CREATE TABLE public.restaurant_areas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
    
    name VARCHAR(100) NOT NULL,
    code VARCHAR(20),
    description TEXT,
    display_order INTEGER DEFAULT 0,
    
    -- Floor/Level info
    floor_number INTEGER DEFAULT 0,
    
    is_active BOOLEAN DEFAULT true,
    is_deleted BOOLEAN DEFAULT false,
    
    -- Audit
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT restaurant_areas_code_unique UNIQUE(restaurant_id, code)
);

-- Create indexes
CREATE INDEX idx_restaurant_areas_restaurant_id ON public.restaurant_areas(restaurant_id);
CREATE INDEX idx_restaurant_areas_display_order ON public.restaurant_areas(restaurant_id, display_order);

-- Enable RLS
ALTER TABLE public.restaurant_areas ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY "Authenticated users can manage restaurant_areas" 
ON public.restaurant_areas FOR ALL 
USING (auth.role() = 'authenticated');

-- Create trigger for updated_at
CREATE TRIGGER update_restaurant_areas_updated_at
    BEFORE UPDATE ON public.restaurant_areas
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();

COMMENT ON TABLE public.restaurant_areas IS 'Areas in a restaurant (Ground Floor, Rooftop, Garden, etc.)';

-- =====================================================
-- LEVEL 2: RESTAURANT_SECTIONS (AC Section, Non-AC, VIP, Bar Counter)
-- =====================================================

CREATE TABLE public.restaurant_sections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
    area_id UUID NOT NULL REFERENCES public.restaurant_areas(id) ON DELETE CASCADE,
    
    name VARCHAR(100) NOT NULL,
    code VARCHAR(20),
    description TEXT,
    display_order INTEGER DEFAULT 0,
    
    -- Section Settings
    is_smoking_allowed BOOLEAN DEFAULT false,
    is_ac BOOLEAN DEFAULT true,
    is_outdoor BOOLEAN DEFAULT false,
    
    -- Different pricing per section
    price_markup_percentage DECIMAL(5,2) DEFAULT 0.00,
    
    -- Capacity
    total_tables INTEGER DEFAULT 0,
    total_capacity INTEGER DEFAULT 0,
    
    is_active BOOLEAN DEFAULT true,
    is_deleted BOOLEAN DEFAULT false,
    
    -- Audit
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT restaurant_sections_code_unique UNIQUE(area_id, code)
);

-- Create indexes
CREATE INDEX idx_restaurant_sections_restaurant_id ON public.restaurant_sections(restaurant_id);
CREATE INDEX idx_restaurant_sections_area_id ON public.restaurant_sections(area_id);
CREATE INDEX idx_restaurant_sections_display_order ON public.restaurant_sections(area_id, display_order);

-- Enable RLS
ALTER TABLE public.restaurant_sections ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY "Authenticated users can manage restaurant_sections" 
ON public.restaurant_sections FOR ALL 
USING (auth.role() = 'authenticated');

-- Create trigger for updated_at
CREATE TRIGGER update_restaurant_sections_updated_at
    BEFORE UPDATE ON public.restaurant_sections
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();

COMMENT ON TABLE public.restaurant_sections IS 'Sections within an area (AC/Non-AC, VIP, Bar Counter, etc.)';

-- =====================================================
-- LEVEL 3: RESTAURANT_TABLES
-- =====================================================

CREATE TABLE public.restaurant_tables (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
    area_id UUID NOT NULL REFERENCES public.restaurant_areas(id) ON DELETE CASCADE,
    section_id UUID NOT NULL REFERENCES public.restaurant_sections(id) ON DELETE CASCADE,
    
    table_number VARCHAR(20) NOT NULL,
    name VARCHAR(100),  -- 'Window Table 1', 'Private Booth'
    capacity INTEGER DEFAULT 4,
    min_capacity INTEGER DEFAULT 1,
    shape VARCHAR(20) CHECK (shape IN ('SQUARE', 'ROUND', 'RECTANGULAR', 'OVAL')),
    
    -- Position for visual layout (for floor plan)
    position_x INTEGER DEFAULT 0,
    position_y INTEGER DEFAULT 0,
    width INTEGER DEFAULT 100,
    height INTEGER DEFAULT 100,
    rotation INTEGER DEFAULT 0,
    
    -- TABLE STATUS MANAGEMENT
    status VARCHAR(20) DEFAULT 'AVAILABLE' CHECK (status IN (
        'AVAILABLE',      -- 🟢 Table is free, can be clicked to start order
        'OCCUPIED',       -- 🔴 Has active order(s)
        'RESERVED',       -- 🔵 Reserved for future
        'BILLING',        -- 🟡 Bill generated, waiting for payment
        'CLEANING',       -- ⚪ Just vacated, needs cleaning
        'BLOCKED'         -- ⬛ Temporarily unavailable
    )),
    
    -- Current order tracking
    current_order_id UUID,  -- Will be linked to pos_orders after that table is created
    current_covers INTEGER DEFAULT 0,  -- Number of guests at table
    occupied_at TIMESTAMP WITH TIME ZONE,  -- When table was occupied
    
    -- Waiter/Captain assignment
    assigned_waiter_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    
    is_active BOOLEAN DEFAULT true,
    is_deleted BOOLEAN DEFAULT false,
    
    -- Audit
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT restaurant_tables_number_unique UNIQUE(restaurant_id, table_number)
);

-- Create indexes
CREATE INDEX idx_restaurant_tables_restaurant_id ON public.restaurant_tables(restaurant_id);
CREATE INDEX idx_restaurant_tables_area_id ON public.restaurant_tables(area_id);
CREATE INDEX idx_restaurant_tables_section_id ON public.restaurant_tables(section_id);
CREATE INDEX idx_restaurant_tables_status ON public.restaurant_tables(restaurant_id, status);
CREATE INDEX idx_restaurant_tables_current_order ON public.restaurant_tables(current_order_id) WHERE current_order_id IS NOT NULL;

-- Enable RLS
ALTER TABLE public.restaurant_tables ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY "Authenticated users can manage restaurant_tables" 
ON public.restaurant_tables FOR ALL 
USING (auth.role() = 'authenticated');

-- Create trigger for updated_at
CREATE TRIGGER update_restaurant_tables_updated_at
    BEFORE UPDATE ON public.restaurant_tables
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();

COMMENT ON TABLE public.restaurant_tables IS 'Individual tables within sections';
COMMENT ON COLUMN public.restaurant_tables.status IS 'Table status: AVAILABLE, OCCUPIED, RESERVED, BILLING, CLEANING, BLOCKED';
COMMENT ON COLUMN public.restaurant_tables.current_order_id IS 'Currently active order on this table';

-- =====================================================
-- Function to update section table counts
-- =====================================================

CREATE OR REPLACE FUNCTION update_section_table_counts()
RETURNS TRIGGER AS $$
BEGIN
    -- Update the section's table count and capacity
    UPDATE public.restaurant_sections
    SET 
        total_tables = (
            SELECT COUNT(*) FROM public.restaurant_tables 
            WHERE section_id = COALESCE(NEW.section_id, OLD.section_id) 
            AND is_deleted = false AND is_active = true
        ),
        total_capacity = (
            SELECT COALESCE(SUM(capacity), 0) FROM public.restaurant_tables 
            WHERE section_id = COALESCE(NEW.section_id, OLD.section_id) 
            AND is_deleted = false AND is_active = true
        ),
        updated_at = CURRENT_TIMESTAMP
    WHERE id = COALESCE(NEW.section_id, OLD.section_id);
    
    RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

-- Create trigger to auto-update section counts
CREATE TRIGGER trg_update_section_counts
    AFTER INSERT OR UPDATE OR DELETE ON public.restaurant_tables
    FOR EACH ROW
    EXECUTE FUNCTION update_section_table_counts();
