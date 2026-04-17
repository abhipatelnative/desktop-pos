-- Migration to drop the strict printer_type CHECK constraint
-- This allows any printer type string to be synced without causing 23514 errors.

ALTER TABLE printers DROP CONSTRAINT IF EXISTS printers_printer_type_check;

-- Update the comment to reflect its open nature
COMMENT ON COLUMN printers.printer_type IS 'Type of printer reported by the agent (e.g., THERMAL, LASER, LASER/A4, etc.)';
