-- =====================================================
-- Migration: Create menu_categories and menu_items tables
-- Created: 2025-12-29
-- Description: Menu management for POS system
-- =====================================================

-- =====================================================
-- MENU_CATEGORIES TABLE
-- =====================================================

CREATE TABLE public.menu_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
    department_id UUID REFERENCES public.kitchen_departments(id) ON DELETE SET NULL,
    
    name VARCHAR(100) NOT NULL,
    code VARCHAR(20),
    description TEXT,
    image_url TEXT,
    display_order INTEGER DEFAULT 0,
    
    -- Category Settings
    is_food BOOLEAN DEFAULT true,  -- False for beverages
    is_veg BOOLEAN DEFAULT true,
    is_available BOOLEAN DEFAULT true,
    
    -- Time-based availability
    available_from TIME,
    available_until TIME,
    available_days TEXT[],  -- ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']
    
    -- Status
    is_active BOOLEAN DEFAULT true,
    is_deleted BOOLEAN DEFAULT false,
    
    -- Audit
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT menu_categories_code_unique UNIQUE(restaurant_id, code)
);

-- Create indexes
CREATE INDEX idx_menu_categories_restaurant_id ON public.menu_categories(restaurant_id);
CREATE INDEX idx_menu_categories_department_id ON public.menu_categories(department_id);
CREATE INDEX idx_menu_categories_display_order ON public.menu_categories(restaurant_id, display_order);

-- Enable RLS
ALTER TABLE public.menu_categories ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY "Authenticated users can manage menu_categories" 
ON public.menu_categories FOR ALL 
USING (auth.role() = 'authenticated');

-- Create trigger for updated_at
CREATE TRIGGER update_menu_categories_updated_at
    BEFORE UPDATE ON public.menu_categories
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();

COMMENT ON TABLE public.menu_categories IS 'Menu categories for organizing items (Starters, Main Course, Beverages, etc.)';

-- =====================================================
-- MENU_ITEMS TABLE
-- =====================================================

CREATE TABLE public.menu_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
    category_id UUID NOT NULL REFERENCES public.menu_categories(id) ON DELETE CASCADE,
    department_id UUID REFERENCES public.kitchen_departments(id) ON DELETE SET NULL,
    
    name VARCHAR(200) NOT NULL,
    short_name VARCHAR(50),  -- For KOT printing
    code VARCHAR(20),
    description TEXT,
    image_url TEXT,
    
    -- Pricing
    base_price DECIMAL(10,2) NOT NULL,
    cost_price DECIMAL(10,2),  -- For profit calculation
    
    -- GST
    gst_percentage DECIMAL(5,2) DEFAULT 5.00,
    is_gst_inclusive BOOLEAN DEFAULT false,
    hsn_code VARCHAR(20),  -- HSN/SAC code for GST
    
    -- Classification
    is_veg BOOLEAN DEFAULT true,
    is_spicy BOOLEAN DEFAULT false,
    spice_level INTEGER DEFAULT 0 CHECK (spice_level BETWEEN 0 AND 5),
    is_bestseller BOOLEAN DEFAULT false,
    is_new BOOLEAN DEFAULT false,
    is_recommended BOOLEAN DEFAULT false,
    is_available BOOLEAN DEFAULT true,
    
    -- Preparation
    preparation_time_minutes INTEGER DEFAULT 15,
    
    -- Allergen Info (JSON array)
    allergens JSONB DEFAULT '[]',
    
    -- Nutritional Info (optional)
    calories INTEGER,
    
    -- Tags for filtering
    tags TEXT[],
    
    display_order INTEGER DEFAULT 0,
    
    -- Status
    is_active BOOLEAN DEFAULT true,
    is_deleted BOOLEAN DEFAULT false,
    
    -- Audit
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT menu_items_code_unique UNIQUE(restaurant_id, code)
);

-- Create indexes
CREATE INDEX idx_menu_items_restaurant_id ON public.menu_items(restaurant_id);
CREATE INDEX idx_menu_items_category_id ON public.menu_items(category_id);
CREATE INDEX idx_menu_items_department_id ON public.menu_items(department_id);
CREATE INDEX idx_menu_items_is_available ON public.menu_items(restaurant_id, is_available) WHERE is_available = true;
CREATE INDEX idx_menu_items_is_veg ON public.menu_items(restaurant_id, is_veg);

-- Enable RLS
ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY "Authenticated users can manage menu_items" 
ON public.menu_items FOR ALL 
USING (auth.role() = 'authenticated');

-- Create trigger for updated_at
CREATE TRIGGER update_menu_items_updated_at
    BEFORE UPDATE ON public.menu_items
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();

COMMENT ON TABLE public.menu_items IS 'Individual menu items with pricing, availability, and preparation details';
COMMENT ON COLUMN public.menu_items.short_name IS 'Short name for KOT printing (max 50 chars)';
COMMENT ON COLUMN public.menu_items.hsn_code IS 'HSN/SAC code for GST compliance';
