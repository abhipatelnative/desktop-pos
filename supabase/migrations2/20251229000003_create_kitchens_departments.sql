-- =====================================================
-- Migration: Create kitchens and kitchen_departments tables
-- Created: 2025-12-29
-- Description: Kitchen hierarchy - Restaurant → Kitchen → Departments
-- =====================================================

-- =====================================================
-- KITCHENS TABLE (1 Restaurant → 1 Kitchen)
-- =====================================================

CREATE TABLE public.kitchens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
    
    name VARCHAR(100) NOT NULL DEFAULT 'Main Kitchen',
    code VARCHAR(20),
    description TEXT,
    
    -- Kitchen Settings
    auto_accept_orders BOOLEAN DEFAULT false,
    default_prep_time_minutes INTEGER DEFAULT 15,
    
    -- Operating Hours
    opens_at TIME DEFAULT '09:00:00',
    closes_at TIME DEFAULT '23:00:00',
    
    -- Status
    is_active BOOLEAN DEFAULT true,
    is_deleted BOOLEAN DEFAULT false,
    
    -- Audit
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    created_by UUID REFERENCES auth.users(id),
    updated_by UUID REFERENCES auth.users(id),
    
    -- One kitchen per restaurant
    CONSTRAINT kitchens_restaurant_unique UNIQUE(restaurant_id)
);

-- Create indexes
CREATE INDEX idx_kitchens_restaurant_id ON public.kitchens(restaurant_id);

-- Enable RLS
ALTER TABLE public.kitchens ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY "Authenticated users can manage kitchens" 
ON public.kitchens FOR ALL 
USING (auth.role() = 'authenticated');

-- Create trigger for updated_at
CREATE TRIGGER update_kitchens_updated_at
    BEFORE UPDATE ON public.kitchens
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();

COMMENT ON TABLE public.kitchens IS 'Each restaurant has ONE kitchen. Departments are added under the kitchen.';

-- =====================================================
-- KITCHEN_DEPARTMENTS TABLE (1 Kitchen → N Departments)
-- =====================================================

CREATE TABLE public.kitchen_departments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    kitchen_id UUID NOT NULL REFERENCES public.kitchens(id) ON DELETE CASCADE,
    restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
    
    name VARCHAR(100) NOT NULL,
    code VARCHAR(20) NOT NULL,
    description TEXT,
    display_order INTEGER DEFAULT 0,
    
    -- Color coding for KDS (Kitchen Display System)
    color VARCHAR(7) DEFAULT '#3B82F6',
    
    -- Department Settings
    auto_print_kot BOOLEAN DEFAULT true,
    default_prep_time_minutes INTEGER DEFAULT 15,
    
    -- Status
    is_active BOOLEAN DEFAULT true,
    is_deleted BOOLEAN DEFAULT false,
    
    -- Audit
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    -- Unique code per kitchen
    CONSTRAINT kitchen_departments_code_unique UNIQUE(kitchen_id, code)
);

-- Create indexes
CREATE INDEX idx_kitchen_departments_kitchen_id ON public.kitchen_departments(kitchen_id);
CREATE INDEX idx_kitchen_departments_restaurant_id ON public.kitchen_departments(restaurant_id);

-- Enable RLS
ALTER TABLE public.kitchen_departments ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY "Authenticated users can manage kitchen_departments" 
ON public.kitchen_departments FOR ALL 
USING (auth.role() = 'authenticated');

-- Create trigger for updated_at
CREATE TRIGGER update_kitchen_departments_updated_at
    BEFORE UPDATE ON public.kitchen_departments
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();

COMMENT ON TABLE public.kitchen_departments IS 'Departments within a kitchen (Hot Kitchen, Cold Kitchen, Bar, Bakery, etc.)';

-- =====================================================
-- Insert default departments for new kitchens (optional trigger)
-- =====================================================

CREATE OR REPLACE FUNCTION create_default_kitchen_departments()
RETURNS TRIGGER AS $$
BEGIN
    -- Insert default departments
    INSERT INTO public.kitchen_departments (kitchen_id, restaurant_id, name, code, color, display_order)
    VALUES 
        (NEW.id, NEW.restaurant_id, 'Hot Kitchen', 'HOT', '#EF4444', 1),
        (NEW.id, NEW.restaurant_id, 'Cold Kitchen', 'COLD', '#3B82F6', 2),
        (NEW.id, NEW.restaurant_id, 'Beverages', 'BEV', '#10B981', 3);
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Optionally enable this trigger to auto-create default departments
-- CREATE TRIGGER trg_create_default_departments
--     AFTER INSERT ON public.kitchens
--     FOR EACH ROW
--     EXECUTE FUNCTION create_default_kitchen_departments();
