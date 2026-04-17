-- =====================================================
-- Migration: Add Sync Code to Restaurants
-- Created: 2026-01-29
-- Description: Add sync_code column for POS device authentication
-- =====================================================

-- Add sync_code column to restaurants table
ALTER TABLE public.restaurants 
ADD COLUMN IF NOT EXISTS sync_code VARCHAR(20) UNIQUE;

-- Generate sync codes for existing restaurants (6 character alphanumeric)
UPDATE public.restaurants 
SET sync_code = UPPER(SUBSTRING(MD5(id::TEXT || NOW()::TEXT) FROM 1 FOR 6))
WHERE sync_code IS NULL;

-- Add NOT NULL constraint after populating existing records
ALTER TABLE public.restaurants 
ALTER COLUMN sync_code SET NOT NULL;

-- Add comment
COMMENT ON COLUMN public.restaurants.sync_code IS 'Unique sync code per restaurant for POS device authentication';

-- Create index for faster lookup
CREATE INDEX IF NOT EXISTS idx_restaurants_sync_code ON public.restaurants(sync_code);
