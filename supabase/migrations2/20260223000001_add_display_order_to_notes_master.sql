-- Add display_order support to notes master for deterministic ordering in POS
ALTER TABLE IF EXISTS public.notes_master
ADD COLUMN IF NOT EXISTS display_order INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_notes_master_restaurant_display_order
ON public.notes_master (restaurant_id, display_order, created_at DESC);
