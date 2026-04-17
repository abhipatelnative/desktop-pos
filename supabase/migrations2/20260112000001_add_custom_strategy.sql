-- =====================================================
-- Migration: Add CUSTOM strategy to tax_reduction_sessions
-- Created: 2026-01-12
-- Description: Update check constraint to allow CUSTOM strategy
-- =====================================================

-- Drop the existing check constraint
ALTER TABLE public.tax_reduction_sessions 
DROP CONSTRAINT IF EXISTS tax_reduction_sessions_strategy_check;

-- Add new check constraint with CUSTOM option
ALTER TABLE public.tax_reduction_sessions 
ADD CONSTRAINT tax_reduction_sessions_strategy_check 
CHECK (strategy IN ('ITEM_REMOVAL', 'DISCOUNT', 'COMBINED', 'CUSTOM'));

-- Add comment
COMMENT ON COLUMN public.tax_reduction_sessions.strategy IS 'Strategy used for tax reduction: ITEM_REMOVAL, DISCOUNT, COMBINED, or CUSTOM with user-defined split percentages';
