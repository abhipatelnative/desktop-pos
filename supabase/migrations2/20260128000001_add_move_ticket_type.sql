-- =====================================================
-- Migration: Add MOVE Ticket Type for Table Moves
-- Created: 2026-01-28
-- Description: Add 'MOVE' to ticket_type CHECK constraint to support table move KOTs (print-only, no DB storage)
-- =====================================================

-- Drop existing constraint if it exists
ALTER TABLE public.kot_tickets 
DROP CONSTRAINT IF EXISTS kot_tickets_ticket_type_check;

-- Add new constraint with MOVE included
ALTER TABLE public.kot_tickets 
ADD CONSTRAINT kot_tickets_ticket_type_check 
CHECK (ticket_type IN ('NEW', 'CANCEL', 'REPEAT', 'MODIFY', 'MOVE'));

-- Update comment to include MOVE
COMMENT ON COLUMN public.kot_tickets.ticket_type IS 'Type of KOT: NEW (regular), CANCEL (cancellation), REPEAT (reprint), MODIFY (modification), MOVE (table move notification - print-only, not stored in DB)';
