-- =====================================================
-- Migration: Add Comprehensive POS Settings to Restaurants
-- Created: 2025-12-30
-- Description: Add all missing POS settings including payment methods, 
--              tax toggles, rounding, discounts, and operational settings
-- =====================================================

-- Add GST and Service Charge Enable/Disable Toggles
ALTER TABLE public.restaurants 
ADD COLUMN IF NOT EXISTS is_gst_enabled BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS is_service_charge_enabled BOOLEAN DEFAULT false;

-- Add Payment Method Settings
ALTER TABLE public.restaurants
ADD COLUMN IF NOT EXISTS payment_methods_enabled JSONB DEFAULT '{"cash": true, "card": true, "upi": true, "wallet": false, "bank_transfer": false, "credit": false, "food_coupon": false}'::jsonb;

-- Add Rounding Settings
ALTER TABLE public.restaurants
ADD COLUMN IF NOT EXISTS rounding_enabled BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS rounding_method VARCHAR(20) DEFAULT 'NONE' CHECK (rounding_method IN ('NONE', 'ROUND_UP', 'ROUND_DOWN', 'ROUND_NEAREST')),
ADD COLUMN IF NOT EXISTS rounding_to DECIMAL(5,2) DEFAULT 0.50;

-- Add Discount Settings
ALTER TABLE public.restaurants
ADD COLUMN IF NOT EXISTS discount_enabled BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS max_discount_percentage DECIMAL(5,2) DEFAULT 50.00,
ADD COLUMN IF NOT EXISTS max_discount_amount DECIMAL(10,2) DEFAULT 1000.00,
ADD COLUMN IF NOT EXISTS require_discount_approval BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS discount_approval_threshold DECIMAL(5,2) DEFAULT 20.00;

-- Add Order Settings
ALTER TABLE public.restaurants
ADD COLUMN IF NOT EXISTS auto_confirm_orders BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS require_table_selection BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS allow_order_modification BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS allow_order_cancellation BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS cancellation_time_limit_minutes INTEGER DEFAULT 5,
ADD COLUMN IF NOT EXISTS minimum_order_amount DECIMAL(10,2) DEFAULT 0.00,
ADD COLUMN IF NOT EXISTS order_timeout_minutes INTEGER DEFAULT 30;

-- Add Table Management Settings
ALTER TABLE public.restaurants
ADD COLUMN IF NOT EXISTS table_management_enabled BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS allow_table_sharing BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS max_guests_per_table INTEGER DEFAULT 10;

-- Add Receipt/Invoice Settings
ALTER TABLE public.restaurants
ADD COLUMN IF NOT EXISTS receipt_footer_text TEXT,
ADD COLUMN IF NOT EXISTS receipt_terms_conditions TEXT,
ADD COLUMN IF NOT EXISTS receipt_show_qr_code BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS receipt_show_customer_details BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS receipt_show_payment_method BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS receipt_show_tax_breakdown BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS receipt_show_item_wise_tax BOOLEAN DEFAULT false;

-- Add Delivery & Packaging Settings
ALTER TABLE public.restaurants
ADD COLUMN IF NOT EXISTS delivery_enabled BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS delivery_charge DECIMAL(10,2) DEFAULT 0.00,
ADD COLUMN IF NOT EXISTS free_delivery_above_amount DECIMAL(10,2) DEFAULT 0.00,
ADD COLUMN IF NOT EXISTS packaging_charge DECIMAL(10,2) DEFAULT 0.00,
ADD COLUMN IF NOT EXISTS packaging_charge_per_item BOOLEAN DEFAULT false;

-- Add Tip Settings
ALTER TABLE public.restaurants
ADD COLUMN IF NOT EXISTS tip_enabled BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS tip_suggestions JSONB DEFAULT '[5, 10, 15, 20]'::jsonb,
ADD COLUMN IF NOT EXISTS tip_percentage_default DECIMAL(5,2) DEFAULT 10.00,
ADD COLUMN IF NOT EXISTS tip_custom_amount_allowed BOOLEAN DEFAULT true;

-- Add Loyalty/Rewards Settings
ALTER TABLE public.restaurants
ADD COLUMN IF NOT EXISTS loyalty_program_enabled BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS loyalty_points_per_rupee DECIMAL(5,2) DEFAULT 1.00,
ADD COLUMN IF NOT EXISTS loyalty_redeem_enabled BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS loyalty_points_per_rupee_redeem DECIMAL(5,2) DEFAULT 1.00;

-- Add Kitchen Display Settings
ALTER TABLE public.restaurants
ADD COLUMN IF NOT EXISTS kitchen_display_enabled BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS kitchen_auto_refresh_seconds INTEGER DEFAULT 30,
ADD COLUMN IF NOT EXISTS kitchen_show_preparation_time BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS kitchen_show_customer_name BOOLEAN DEFAULT true;

-- Add Multi-Tax Support (for different tax rates)
ALTER TABLE public.restaurants
ADD COLUMN IF NOT EXISTS tax_groups JSONB DEFAULT '[]'::jsonb;

-- Add Notification Settings
ALTER TABLE public.restaurants
ADD COLUMN IF NOT EXISTS notify_on_new_order BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS notify_on_payment_received BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS notify_on_order_cancelled BOOLEAN DEFAULT true;

-- Add Language & Localization
ALTER TABLE public.restaurants
ADD COLUMN IF NOT EXISTS default_language VARCHAR(10) DEFAULT 'en',
ADD COLUMN IF NOT EXISTS date_format VARCHAR(20) DEFAULT 'DD/MM/YYYY',
ADD COLUMN IF NOT EXISTS time_format VARCHAR(10) DEFAULT '24H' CHECK (time_format IN ('12H', '24H'));

-- Add Security Settings
ALTER TABLE public.restaurants
ADD COLUMN IF NOT EXISTS require_pin_for_void BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS require_pin_for_discount BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS require_pin_for_refund BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS session_timeout_minutes INTEGER DEFAULT 30;

-- Add Integration Settings
ALTER TABLE public.restaurants
ADD COLUMN IF NOT EXISTS pos_integration_enabled BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS online_ordering_enabled BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS delivery_partner_integration JSONB DEFAULT '{}'::jsonb;

-- Add Comments
COMMENT ON COLUMN public.restaurants.is_gst_enabled IS 'Enable/disable GST calculation';
COMMENT ON COLUMN public.restaurants.is_service_charge_enabled IS 'Enable/disable service charge';
COMMENT ON COLUMN public.restaurants.payment_methods_enabled IS 'JSON object with enabled payment methods';
COMMENT ON COLUMN public.restaurants.rounding_method IS 'Method for rounding final bill amount';
COMMENT ON COLUMN public.restaurants.discount_enabled IS 'Allow discounts on orders';
COMMENT ON COLUMN public.restaurants.tip_enabled IS 'Allow tips on bills';
COMMENT ON COLUMN public.restaurants.loyalty_program_enabled IS 'Enable loyalty points program';
COMMENT ON COLUMN public.restaurants.kitchen_display_enabled IS 'Enable kitchen display system';
COMMENT ON COLUMN public.restaurants.tax_groups IS 'JSON array of tax groups with different rates';

-- Create index for active restaurants with delivery enabled
CREATE INDEX IF NOT EXISTS idx_restaurants_delivery_enabled 
ON public.restaurants(is_active, delivery_enabled) 
WHERE is_active = true AND delivery_enabled = true;

-- Create index for restaurants with loyalty program
CREATE INDEX IF NOT EXISTS idx_restaurants_loyalty_enabled 
ON public.restaurants(is_active, loyalty_program_enabled) 
WHERE is_active = true AND loyalty_program_enabled = true;

