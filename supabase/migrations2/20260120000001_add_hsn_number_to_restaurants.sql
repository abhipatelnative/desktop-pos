-- =====================================================
-- Migration: Add HSN Number to restaurants table
-- Created: 2026-01-20
-- Description: Add hsn_number field for bill printing
-- =====================================================

-- Add hsn_number column to restaurants table
ALTER TABLE public.restaurants
ADD COLUMN IF NOT EXISTS hsn_number VARCHAR(20) DEFAULT '996331';

COMMENT ON COLUMN public.restaurants.hsn_number IS 'HSN (Harmonized System of Nomenclature) code for restaurant services, default 996331';
