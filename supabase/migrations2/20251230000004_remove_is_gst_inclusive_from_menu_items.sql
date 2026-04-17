-- Migration: Update menu_items table structure
-- 1. Remove GST-related columns (moved to restaurant level)
-- 2. Replace is_veg boolean with food_type enum

-- Drop GST columns (now at restaurant level)
ALTER TABLE public.menu_items
DROP COLUMN IF EXISTS is_gst_inclusive;

ALTER TABLE public.menu_items
DROP COLUMN IF EXISTS gst_percentage;

-- Create food_type enum if not exists
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'food_type_enum') THEN
        CREATE TYPE food_type_enum AS ENUM ('VEG', 'NON_VEG', 'VEGAN', 'EGG');
    END IF;
END$$;

-- Add food_type column if not exists
ALTER TABLE public.menu_items
ADD COLUMN IF NOT EXISTS food_type food_type_enum DEFAULT 'VEG';

-- Migrate existing is_veg data to food_type
UPDATE public.menu_items
SET food_type = CASE 
    WHEN is_veg = true THEN 'VEG'::food_type_enum 
    ELSE 'NON_VEG'::food_type_enum 
END
WHERE food_type IS NULL AND is_veg IS NOT NULL;

-- Drop is_veg column after migration
ALTER TABLE public.menu_items
DROP COLUMN IF EXISTS is_veg;

COMMENT ON TABLE public.menu_items IS 'Menu items table - GST settings at restaurant level, food_type replaces is_veg';

