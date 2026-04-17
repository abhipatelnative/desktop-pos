-- ==============================================
-- IP Verification OTPs Table
-- ==============================================
-- Stores OTPs for IP change verification requests

CREATE TABLE IF NOT EXISTS public.ip_verification_otps (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
    otp_code VARCHAR(10) NOT NULL,
    new_ip VARCHAR(45) NOT NULL,
    requested_by UUID,  -- Stores user ID but no FK to avoid constraint issues
    expires_at TIMESTAMPTZ NOT NULL,
    is_verified BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for faster lookups
CREATE INDEX IF NOT EXISTS idx_ip_verification_otps_restaurant 
ON public.ip_verification_otps(restaurant_id, is_verified, expires_at);

-- ==============================================
-- Add can_update_ip permission to pos_users
-- ==============================================

ALTER TABLE public.pos_users 
ADD COLUMN IF NOT EXISTS can_update_ip BOOLEAN DEFAULT FALSE;

-- Update existing POS_ADMINs to have this permission by default
UPDATE public.pos_users 
SET can_update_ip = TRUE 
WHERE pos_role = 'POS_ADMIN';

COMMENT ON COLUMN public.pos_users.can_update_ip IS 'Permission to request and verify IP change OTPs';
