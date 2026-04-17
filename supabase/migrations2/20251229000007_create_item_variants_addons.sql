-- =====================================================
-- Migration: Create item_variants and item_addons tables
-- Created: 2025-12-29
-- Description: Variants (size/portion) and add-ons for menu items
-- =====================================================

-- =====================================================
-- ITEM_VARIANTS TABLE (Size, Portion variations)
-- =====================================================

CREATE TABLE public.item_variants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    item_id UUID NOT NULL REFERENCES public.menu_items(id) ON DELETE CASCADE,
    
    name VARCHAR(100) NOT NULL,  -- 'Half', 'Full', 'Small', 'Medium', 'Large', 'Regular'
    variant_type VARCHAR(50) CHECK (variant_type IN ('SIZE', 'PORTION', 'STYLE', 'QUANTITY', 'OTHER')),
    price DECIMAL(10,2) NOT NULL,
    
    -- Optional cost price for variant
    cost_price DECIMAL(10,2),
    
    display_order INTEGER DEFAULT 0,
    is_default BOOLEAN DEFAULT false,
    is_available BOOLEAN DEFAULT true,
    is_active BOOLEAN DEFAULT true,
    is_deleted BOOLEAN DEFAULT false,
    
    -- Audit
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes
CREATE INDEX idx_item_variants_item_id ON public.item_variants(item_id);
CREATE INDEX idx_item_variants_is_default ON public.item_variants(item_id, is_default) WHERE is_default = true;

-- Enable RLS
ALTER TABLE public.item_variants ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY "Authenticated users can manage item_variants" 
ON public.item_variants FOR ALL 
USING (auth.role() = 'authenticated');

-- Create trigger for updated_at
CREATE TRIGGER update_item_variants_updated_at
    BEFORE UPDATE ON public.item_variants
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();

COMMENT ON TABLE public.item_variants IS 'Variations of menu items (Half/Full, Small/Medium/Large, etc.)';

-- =====================================================
-- ITEM_ADDONS TABLE (Extra toppings, sides, etc.)
-- =====================================================

CREATE TABLE public.item_addons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
    
    name VARCHAR(100) NOT NULL,
    description TEXT,
    price DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    
    -- Which items can use this addon
    applicable_categories UUID[],  -- Array of category IDs (if empty, applies to all)
    applicable_items UUID[],  -- Array of specific item IDs (if empty, uses categories)
    
    -- Addon type
    addon_type VARCHAR(50) CHECK (addon_type IN ('TOPPING', 'SIDE', 'EXTRA', 'UPGRADE', 'OTHER')),
    
    -- Limits
    max_quantity INTEGER DEFAULT 5,
    
    is_available BOOLEAN DEFAULT true,
    is_active BOOLEAN DEFAULT true,
    is_deleted BOOLEAN DEFAULT false,
    
    -- Audit
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes
CREATE INDEX idx_item_addons_restaurant_id ON public.item_addons(restaurant_id);

-- Enable RLS
ALTER TABLE public.item_addons ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY "Authenticated users can manage item_addons" 
ON public.item_addons FOR ALL 
USING (auth.role() = 'authenticated');

-- Create trigger for updated_at
CREATE TRIGGER update_item_addons_updated_at
    BEFORE UPDATE ON public.item_addons
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();

COMMENT ON TABLE public.item_addons IS 'Add-ons/extras that can be added to menu items';
COMMENT ON COLUMN public.item_addons.applicable_categories IS 'Category IDs where this addon can be used (empty = all)';
COMMENT ON COLUMN public.item_addons.applicable_items IS 'Specific item IDs where this addon can be used';

-- =====================================================
-- ITEM_ADDON_MAPPING TABLE (For many-to-many if needed)
-- =====================================================

CREATE TABLE public.item_addon_mapping (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    item_id UUID NOT NULL REFERENCES public.menu_items(id) ON DELETE CASCADE,
    addon_id UUID NOT NULL REFERENCES public.item_addons(id) ON DELETE CASCADE,
    
    is_default BOOLEAN DEFAULT false,  -- Auto-selected addon
    is_required BOOLEAN DEFAULT false,  -- Must select this addon
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT item_addon_mapping_unique UNIQUE(item_id, addon_id)
);

-- Create indexes
CREATE INDEX idx_item_addon_mapping_item_id ON public.item_addon_mapping(item_id);
CREATE INDEX idx_item_addon_mapping_addon_id ON public.item_addon_mapping(addon_id);

-- Enable RLS
ALTER TABLE public.item_addon_mapping ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY "Authenticated users can manage item_addon_mapping" 
ON public.item_addon_mapping FOR ALL 
USING (auth.role() = 'authenticated');

COMMENT ON TABLE public.item_addon_mapping IS 'Maps which addons are available for which items';
