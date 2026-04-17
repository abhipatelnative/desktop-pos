-- =====================================================
-- Migration: Create POS Coupon Codes Table
-- Created: 2026-01-28
-- Description: Stores coupon codes for restaurant discounts
-- =====================================================

CREATE TABLE IF NOT EXISTS public.pos_coupon_codes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
    
    -- Coupon Details
    code VARCHAR(50) NOT NULL,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    
    -- Discount Type
    discount_type VARCHAR(20) NOT NULL CHECK (discount_type IN ('PERCENTAGE', 'FIXED')),
    discount_value DECIMAL(12,2) NOT NULL,
    max_discount_amount DECIMAL(12,2), -- Cap for percentage discounts
    min_order_amount DECIMAL(12,2) DEFAULT 0,
    
    -- Usage Limits
    max_uses INTEGER, -- NULL = unlimited
    used_count INTEGER DEFAULT 0,
    max_uses_per_customer INTEGER, -- NULL = unlimited
    
    -- Validity
    valid_from TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    valid_until TIMESTAMP WITH TIME ZONE,
    
    -- Order Types
    applicable_order_types JSONB DEFAULT '["DINE_IN", "TAKEAWAY", "DELIVERY"]',
    
    -- Status
    is_active BOOLEAN DEFAULT true,
    
    -- Audit
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    created_by UUID REFERENCES public.users(id),
    
    CONSTRAINT coupon_code_unique_per_restaurant UNIQUE(restaurant_id, code)
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_coupons_restaurant ON public.pos_coupon_codes(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_coupons_code ON public.pos_coupon_codes(code);
CREATE INDEX IF NOT EXISTS idx_coupons_active ON public.pos_coupon_codes(is_active) WHERE is_active = true;

-- Enable RLS
ALTER TABLE public.pos_coupon_codes ENABLE ROW LEVEL SECURITY;

-- Create RLS policy
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'pos_coupon_codes' 
        AND policyname = 'Authenticated users can manage coupon codes'
    ) THEN
        CREATE POLICY "Authenticated users can manage coupon codes"
        ON public.pos_coupon_codes FOR ALL
        USING (auth.role() = 'authenticated');
    END IF;
END $$;

-- Create trigger for updated_at
DROP TRIGGER IF EXISTS update_pos_coupon_codes_updated_at ON public.pos_coupon_codes;
CREATE TRIGGER update_pos_coupon_codes_updated_at
    BEFORE UPDATE ON public.pos_coupon_codes
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();

COMMENT ON TABLE public.pos_coupon_codes IS 'Coupon codes for restaurant discounts';
COMMENT ON COLUMN public.pos_coupon_codes.code IS 'Unique coupon code per restaurant';
COMMENT ON COLUMN public.pos_coupon_codes.discount_type IS 'PERCENTAGE or FIXED amount discount';
COMMENT ON COLUMN public.pos_coupon_codes.max_discount_amount IS 'Maximum discount cap for percentage discounts';
COMMENT ON COLUMN public.pos_coupon_codes.applicable_order_types IS 'Array of order types where coupon is valid';
