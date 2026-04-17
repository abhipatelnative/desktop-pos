-- ============================================
-- ADD POS PAGE PERMISSIONS
-- ============================================
-- This migration adds permissions for POS pages
-- so that they can be assigned to POS roles (POS_ADMIN, MANAGER, CAPTAIN, CASHIER, CHEF, WAITER)

-- Insert POS page permissions
INSERT INTO public.permissions (name, module, can_view, can_add, can_edit, can_delete, description, is_active) VALUES

-- POS Core Pages (Everyone can access)
('pos_dashboard', 'pos_dashboard', true, false, false, false, 'POS Dashboard/Terminal access', true),
('pos_orders', 'pos_orders', true, true, true, true, 'POS Orders management', true),
('pos_tables', 'pos_tables', true, true, true, false, 'POS Tables view and management', true),

-- POS Kitchen (Admin, Manager, Chef)
('pos_kitchen', 'pos_kitchen', true, true, true, false, 'POS Kitchen display access', true),

-- POS Menu Management (Admin, Manager only)
('pos_menu', 'pos_menu', true, true, true, true, 'POS Menu management', true),

-- POS Billing (Admin, Manager, Cashier)
('pos_billing', 'pos_billing', true, true, true, false, 'POS Billing and settlements', true),

-- POS Reports (Admin, Manager only)
('pos_reports', 'pos_reports', true, false, false, false, 'POS Reports and analytics', true),

-- POS User Management (Admin, Manager only)
('pos_users', 'pos_users', true, true, true, true, 'POS User management', true),

-- POS Printers (Admin, Manager only)
('pos_printers', 'pos_printers', true, true, true, true, 'POS Printer configuration', true),

-- POS Settings (Admin, Manager only)
('pos_settings', 'pos_settings', true, true, true, false, 'POS System settings', true)

ON CONFLICT (name) DO UPDATE SET
  module = EXCLUDED.module,
  can_view = EXCLUDED.can_view,
  can_add = EXCLUDED.can_add,
  can_edit = EXCLUDED.can_edit,
  can_delete = EXCLUDED.can_delete,
  description = EXCLUDED.description,
  is_active = EXCLUDED.is_active;

-- ============================================
-- CREATE POS ROLES IF NOT EXISTS
-- ============================================
INSERT INTO public.roles (name, description, is_active) VALUES
('POS_ADMIN', 'POS Administrator with full access to all POS features', true),
('MANAGER', 'Restaurant Manager with management access', true),
('CAPTAIN', 'Captain/Senior Waiter with order management', true),
('CASHIER', 'Cashier with billing access', true),
('CHEF', 'Chef with kitchen display access', true),
('WAITER', 'Waiter with basic order taking', true)
ON CONFLICT (name) DO NOTHING;

-- ============================================
-- ASSIGN PERMISSIONS TO POS ROLES
-- ============================================

-- Helper function to assign permission to role
DO $$
DECLARE
    pos_admin_role_id UUID;
    manager_role_id UUID;
    captain_role_id UUID;
    cashier_role_id UUID;
    chef_role_id UUID;
    waiter_role_id UUID;
    perm_id UUID;
BEGIN
    -- Get role IDs
    SELECT id INTO pos_admin_role_id FROM public.roles WHERE name = 'POS_ADMIN';
    SELECT id INTO manager_role_id FROM public.roles WHERE name = 'MANAGER';
    SELECT id INTO captain_role_id FROM public.roles WHERE name = 'CAPTAIN';
    SELECT id INTO cashier_role_id FROM public.roles WHERE name = 'CASHIER';
    SELECT id INTO chef_role_id FROM public.roles WHERE name = 'CHEF';
    SELECT id INTO waiter_role_id FROM public.roles WHERE name = 'WAITER';

    -- POS_ADMIN gets ALL permissions
    IF pos_admin_role_id IS NOT NULL THEN
        FOR perm_id IN SELECT id FROM public.permissions WHERE module LIKE 'pos_%' AND is_deleted = false
        LOOP
            INSERT INTO public.role_permissions (role_id, permission_id, is_active, is_deleted)
            VALUES (pos_admin_role_id, perm_id, true, false)
            ON CONFLICT (role_id, permission_id) DO NOTHING;
        END LOOP;
    END IF;

    -- MANAGER gets ALL permissions
    IF manager_role_id IS NOT NULL THEN
        FOR perm_id IN SELECT id FROM public.permissions WHERE module LIKE 'pos_%' AND is_deleted = false
        LOOP
            INSERT INTO public.role_permissions (role_id, permission_id, is_active, is_deleted)
            VALUES (manager_role_id, perm_id, true, false)
            ON CONFLICT (role_id, permission_id) DO NOTHING;
        END LOOP;
    END IF;

    -- CAPTAIN gets: dashboard, orders, tables
    IF captain_role_id IS NOT NULL THEN
        FOR perm_id IN SELECT id FROM public.permissions WHERE module IN ('pos_dashboard', 'pos_orders', 'pos_tables') AND is_deleted = false
        LOOP
            INSERT INTO public.role_permissions (role_id, permission_id, is_active, is_deleted)
            VALUES (captain_role_id, perm_id, true, false)
            ON CONFLICT (role_id, permission_id) DO NOTHING;
        END LOOP;
    END IF;

    -- CASHIER gets: dashboard, orders, tables, billing
    IF cashier_role_id IS NOT NULL THEN
        FOR perm_id IN SELECT id FROM public.permissions WHERE module IN ('pos_dashboard', 'pos_orders', 'pos_tables', 'pos_billing') AND is_deleted = false
        LOOP
            INSERT INTO public.role_permissions (role_id, permission_id, is_active, is_deleted)
            VALUES (cashier_role_id, perm_id, true, false)
            ON CONFLICT (role_id, permission_id) DO NOTHING;
        END LOOP;
    END IF;

    -- CHEF gets: dashboard, orders, kitchen
    IF chef_role_id IS NOT NULL THEN
        FOR perm_id IN SELECT id FROM public.permissions WHERE module IN ('pos_dashboard', 'pos_orders', 'pos_kitchen') AND is_deleted = false
        LOOP
            INSERT INTO public.role_permissions (role_id, permission_id, is_active, is_deleted)
            VALUES (chef_role_id, perm_id, true, false)
            ON CONFLICT (role_id, permission_id) DO NOTHING;
        END LOOP;
    END IF;

    -- WAITER gets: dashboard, orders, tables
    IF waiter_role_id IS NOT NULL THEN
        FOR perm_id IN SELECT id FROM public.permissions WHERE module IN ('pos_dashboard', 'pos_orders', 'pos_tables') AND is_deleted = false
        LOOP
            INSERT INTO public.role_permissions (role_id, permission_id, is_active, is_deleted)
            VALUES (waiter_role_id, perm_id, true, false)
            ON CONFLICT (role_id, permission_id) DO NOTHING;
        END LOOP;
    END IF;

END $$;
