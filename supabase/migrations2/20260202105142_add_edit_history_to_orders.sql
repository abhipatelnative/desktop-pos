-- Add edit_history column to pos_orders table
-- Run this in Supabase SQL Editor

ALTER TABLE pos_orders 
ADD COLUMN IF NOT EXISTS edit_history JSONB DEFAULT '[]'::jsonb;

-- Add comment to describe the column
COMMENT ON COLUMN pos_orders.edit_history IS 'Timestamp-based JSON array tracking all important order modifications (cancellations, quantity changes, payment edits, table moves, etc.)';
