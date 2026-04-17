-- Migration: Add server_ip and is_ip_check_enabled to restaurants table
-- This enables IP-based access restriction for POS users

ALTER TABLE public.restaurants 
ADD COLUMN IF NOT EXISTS server_ip VARCHAR(45),
ADD COLUMN IF NOT EXISTS is_ip_check_enabled BOOLEAN DEFAULT FALSE;

-- Add comment for documentation
COMMENT ON COLUMN public.restaurants.server_ip IS 'Allowed public IP address for POS access';
COMMENT ON COLUMN public.restaurants.is_ip_check_enabled IS 'Enable IP-based access restriction for POS_ADMIN and CAPTAIN roles';
