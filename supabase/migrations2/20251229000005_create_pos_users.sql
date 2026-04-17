    -- =====================================================
    -- Migration: Create POS users table
    -- Created: 2025-12-29
    -- Description: Links users to restaurants with POS-specific settings
    -- =====================================================

    CREATE TABLE public.pos_users (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
        restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
        
        -- POS Role (for quick reference, actual permissions from role_permissions)
        pos_role VARCHAR(50) CHECK (pos_role IN ('POS_ADMIN', 'MANAGER', 'CAPTAIN', 'CASHIER', 'CHEF', 'WAITER')),
        
        -- Quick Access
        pin_code VARCHAR(10),  -- For quick login at POS terminal (4-6 digits)
        
        -- Access Settings
        can_access_reports BOOLEAN DEFAULT false,
        can_modify_orders BOOLEAN DEFAULT false,
        can_apply_discounts BOOLEAN DEFAULT false,
        can_void_items BOOLEAN DEFAULT false,
        can_settle_bills BOOLEAN DEFAULT true,
        can_view_all_orders BOOLEAN DEFAULT false,  -- See orders from all staff
        
        -- Discount Limits
        max_discount_percentage DECIMAL(5,2) DEFAULT 0.00,
        max_discount_amount DECIMAL(10,2) DEFAULT 0.00,
        
        -- Shift Settings
        default_shift VARCHAR(20) CHECK (default_shift IN ('MORNING', 'AFTERNOON', 'EVENING', 'NIGHT', 'FULL_DAY')),
        
        -- Status
        is_active BOOLEAN DEFAULT true,
        is_deleted BOOLEAN DEFAULT false,
        last_login_at TIMESTAMP WITH TIME ZONE,
        
        -- Audit
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        
        -- One user per restaurant (a user can work in multiple restaurants)
        CONSTRAINT pos_users_unique UNIQUE(user_id, restaurant_id)
    );

    -- Create indexes
    CREATE INDEX idx_pos_users_user_id ON public.pos_users(user_id);
    CREATE INDEX idx_pos_users_restaurant_id ON public.pos_users(restaurant_id);
    CREATE INDEX idx_pos_users_pin_code ON public.pos_users(restaurant_id, pin_code);

    -- Enable RLS
    ALTER TABLE public.pos_users ENABLE ROW LEVEL SECURITY;

    -- Create RLS policies
    CREATE POLICY "Authenticated users can manage pos_users" 
    ON public.pos_users FOR ALL 
    USING (auth.role() = 'authenticated');

    -- Create trigger for updated_at
    CREATE TRIGGER update_pos_users_updated_at
        BEFORE UPDATE ON public.pos_users
        FOR EACH ROW
        EXECUTE FUNCTION public.update_updated_at_column();

    COMMENT ON TABLE public.pos_users IS 'Links users to restaurants with POS-specific access settings';
    COMMENT ON COLUMN public.pos_users.pin_code IS 'Quick PIN for POS terminal login (hashed in production)';
    COMMENT ON COLUMN public.pos_users.max_discount_percentage IS 'Maximum discount percentage this user can apply';

    -- =====================================================
    -- Function to validate PIN code
    -- =====================================================

    CREATE OR REPLACE FUNCTION validate_pos_pin(
        p_restaurant_id UUID,
        p_pin_code VARCHAR(10)
    )
    RETURNS TABLE(user_id UUID, pos_role VARCHAR(50), user_name VARCHAR(255)) AS $$
    BEGIN
        RETURN QUERY
        SELECT 
            pu.user_id,
            pu.pos_role,
            CONCAT(u.first_name, ' ', u.last_name)::VARCHAR(255) as user_name
        FROM public.pos_users pu
        JOIN public.users u ON u.id = pu.user_id
        WHERE pu.restaurant_id = p_restaurant_id
        AND pu.pin_code = p_pin_code
        AND pu.is_active = true
        AND pu.is_deleted = false
        LIMIT 1;
    END;
    $$ LANGUAGE plpgsql;
