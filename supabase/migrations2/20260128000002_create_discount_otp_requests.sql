-- =====================================================
-- Migration: Create Discount OTP Requests Table
-- Created: 2026-01-28
-- Description: Tracks OTP requests for discount approval
-- =====================================================

CREATE TABLE IF NOT EXISTS public.discount_otp_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
    order_id UUID REFERENCES public.pos_orders(id) ON DELETE SET NULL,
    
    -- OTP Details
    otp_code VARCHAR(6) NOT NULL,
    discount_type VARCHAR(20) NOT NULL CHECK (discount_type IN ('COUPON', 'CUSTOM')),
    
    -- Request Details
    requested_by_user_id UUID REFERENCES public.users(id),
    requested_by_name VARCHAR(255),
    reason TEXT NOT NULL,
    
    -- Discount Details (for validation after approval)
    coupon_code VARCHAR(50),
    discount_amount DECIMAL(12,2),
    discount_percentage DECIMAL(5,2),
    
    -- Status
    status VARCHAR(20) DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'VERIFIED', 'EXPIRED', 'REJECTED')),
    verified_at TIMESTAMP WITH TIME ZONE,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    
    -- Audit
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_discount_otp_restaurant ON public.discount_otp_requests(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_discount_otp_status ON public.discount_otp_requests(status) WHERE status = 'PENDING';
CREATE INDEX IF NOT EXISTS idx_discount_otp_expires ON public.discount_otp_requests(expires_at);

-- Enable RLS
ALTER TABLE public.discount_otp_requests ENABLE ROW LEVEL SECURITY;

-- Create RLS policy
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'discount_otp_requests' 
        AND policyname = 'Authenticated users can manage discount OTP requests'
    ) THEN
        CREATE POLICY "Authenticated users can manage discount OTP requests"
        ON public.discount_otp_requests FOR ALL
        USING (auth.role() = 'authenticated');
    END IF;
END $$;

-- Create trigger for updated_at
DROP TRIGGER IF EXISTS update_discount_otp_requests_updated_at ON public.discount_otp_requests;
CREATE TRIGGER update_discount_otp_requests_updated_at
    BEFORE UPDATE ON public.discount_otp_requests
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();

COMMENT ON TABLE public.discount_otp_requests IS 'Tracks OTP requests for discount approval in POS';
COMMENT ON COLUMN public.discount_otp_requests.otp_code IS '6-digit OTP code sent to admin';
COMMENT ON COLUMN public.discount_otp_requests.expires_at IS 'OTP expiry time (typically 5 minutes after creation)';
