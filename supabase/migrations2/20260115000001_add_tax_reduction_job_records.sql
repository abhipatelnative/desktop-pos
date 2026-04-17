-- =====================================================
-- Migration: Add Batch Processing Support to Tax Reduction
-- Created: 2026-01-15
-- Description: Add columns for batch processing with resume capability (simplified approach)
-- =====================================================

-- Make month and year nullable (for date range support)
ALTER TABLE public.tax_reduction_sessions 
ALTER COLUMN month DROP NOT NULL,
ALTER COLUMN year DROP NOT NULL;

-- Add date range columns (for date range selection)
ALTER TABLE public.tax_reduction_sessions 
ADD COLUMN IF NOT EXISTS start_date DATE,
ADD COLUMN IF NOT EXISTS end_date DATE;

-- Add batch tracking columns to sessions table (if not exists)
ALTER TABLE public.tax_reduction_sessions 
ADD COLUMN IF NOT EXISTS last_processed_order_id UUID REFERENCES public.pos_orders(id),
ADD COLUMN IF NOT EXISTS current_batch INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS batch_size INTEGER DEFAULT 50,
ADD COLUMN IF NOT EXISTS total_orders_processed INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS failed_orders_count INTEGER DEFAULT 0;

-- Add index for faster resume queries
CREATE INDEX IF NOT EXISTS idx_tax_reduction_sessions_last_order ON public.tax_reduction_sessions(last_processed_order_id);

-- Add comments
COMMENT ON COLUMN public.tax_reduction_sessions.start_date IS 'Start date for date range selection (alternative to month/year)';
COMMENT ON COLUMN public.tax_reduction_sessions.end_date IS 'End date for date range selection (alternative to month/year)';
COMMENT ON COLUMN public.tax_reduction_sessions.last_processed_order_id IS 'Last successfully processed order ID - used for resume capability';
COMMENT ON COLUMN public.tax_reduction_sessions.current_batch IS 'Current batch number being processed';
COMMENT ON COLUMN public.tax_reduction_sessions.batch_size IS 'Number of orders per batch';
COMMENT ON COLUMN public.tax_reduction_sessions.total_orders_processed IS 'Total orders successfully processed';
COMMENT ON COLUMN public.tax_reduction_sessions.failed_orders_count IS 'Count of failed orders';
