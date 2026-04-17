-- =====================================================
-- Migration: Modify existing tables for POS integration
-- Created: 2025-12-29
-- Description: Updates to properties_admin type, adds POS roles and permissions
-- =====================================================

-- =====================================================
-- STEP 1: Modify properties_admin table - Add RESTAURANT type
-- =====================================================

-- First drop the existing constraint
ALTER TABLE public.properties_admin 
DROP CONSTRAINT IF EXISTS properties_admin_type_check;

-- Add new constraint with RESTAURANT type included
ALTER TABLE public.properties_admin 
ADD CONSTRAINT properties_admin_type_check 
CHECK (type IN ('HOTEL', 'RESORT', 'VILLA', 'APARTMENT', 'HOSTEL', 'BED_AND_BREAKFAST', 'RESTAURANT'));

COMMENT ON COLUMN public.properties_admin.type IS 'Property type including RESTAURANT for POS module';

-- =====================================================
-- STEP 2: Add POS-specific roles
-- =====================================================

INSERT INTO public.roles (name, description, is_active) VALUES
('pos-admin', 'POS Administrator with full restaurant access', true),
('pos-manager', 'Restaurant Manager with management access', true),
('pos-captain', 'Floor Captain - manages tables and orders', true),
('pos-cashier', 'Cashier - handles billing and payments', true),
('pos-chef', 'Kitchen Chef - manages KOT and food preparation', true),
('pos-waiter', 'Waiter - takes orders and serves guests', true)
ON CONFLICT (name) DO NOTHING;

-- =====================================================
-- STEP 3: Add POS-specific permissions
-- =====================================================

INSERT INTO public.permissions (name, module, can_view, can_add, can_edit, can_delete, description) VALUES
-- Restaurant Management
('manage_restaurants', 'pos', true, true, true, true, 'Manage restaurants and settings'),
('view_restaurants', 'pos', true, false, false, false, 'View restaurant details'),

-- Kitchen & Printer
('manage_kitchen', 'pos', true, true, true, true, 'Manage kitchen departments and printers'),
('view_kitchen', 'pos', true, false, false, false, 'View kitchen status'),

-- Menu Management
('manage_menu_categories', 'pos', true, true, true, true, 'Manage menu categories'),
('manage_menu_items', 'pos', true, true, true, true, 'Manage menu items and pricing'),
('view_menu', 'pos', true, false, false, false, 'View menu'),

-- Table Management
('manage_tables', 'pos', true, true, true, true, 'Manage areas, sections, and tables'),
('view_tables', 'pos', true, false, false, false, 'View table layout and status'),

-- Order Management
('create_orders', 'pos', true, true, false, false, 'Create new orders'),
('edit_orders', 'pos', true, true, true, false, 'Edit existing orders'),
('cancel_orders', 'pos', false, false, false, true, 'Cancel orders'),
('void_order_items', 'pos', false, false, false, true, 'Void individual order items'),

-- KOT Management
('manage_kot', 'pos', true, true, true, true, 'Manage KOT - print, reprint, acknowledge'),
('view_kot', 'pos', true, false, false, false, 'View KOT in kitchen display'),

-- Billing
('generate_bills', 'pos', true, true, false, false, 'Generate customer bills'),
('settle_bills', 'pos', true, true, true, false, 'Settle bills and record payments'),
('void_bills', 'pos', false, false, false, true, 'Void bills'),

-- Discounts
('apply_discounts', 'pos', false, true, false, false, 'Apply discounts to orders'),
('manage_discount_limits', 'pos', true, true, true, true, 'Manage discount percentage limits'),

-- Reports
('view_pos_reports', 'pos', true, false, false, false, 'View POS sales and analytics reports'),
('export_pos_reports', 'pos', true, false, false, false, 'Export POS reports')
ON CONFLICT (name) DO NOTHING;

-- =====================================================
-- STEP 4: Assign permissions to POS roles
-- =====================================================

-- EXISTING ADMIN - Full access to ALL modules including POS
-- This ensures your current admin role can access all POS features
INSERT INTO public.role_permissions (role_id, permission_id, is_active)
SELECT r.id, p.id, true
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.name = 'admin' 
AND p.module = 'pos'
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- POS Admin - Full POS access (for dedicated POS administrators)
INSERT INTO public.role_permissions (role_id, permission_id, is_active)
SELECT r.id, p.id, true
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.name = 'pos-admin' 
AND p.module = 'pos'
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- POS Manager - Management access (no void)
INSERT INTO public.role_permissions (role_id, permission_id, is_active)
SELECT r.id, p.id, true
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.name = 'pos-manager' 
AND p.module = 'pos'
AND p.name NOT IN ('void_bills', 'void_order_items')
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- POS Captain - Orders, tables, KOT
INSERT INTO public.role_permissions (role_id, permission_id, is_active)
SELECT r.id, p.id, true
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.name = 'pos-captain' 
AND p.name IN ('view_restaurants', 'view_kitchen', 'view_menu', 'manage_tables', 
               'create_orders', 'edit_orders', 'manage_kot', 'generate_bills', 
               'settle_bills', 'apply_discounts')
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- POS Cashier - Billing focused
INSERT INTO public.role_permissions (role_id, permission_id, is_active)
SELECT r.id, p.id, true
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.name = 'pos-cashier' 
AND p.name IN ('view_restaurants', 'view_menu', 'view_tables', 'view_kot',
               'generate_bills', 'settle_bills', 'apply_discounts', 'view_pos_reports')
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- POS Chef - Kitchen focused
INSERT INTO public.role_permissions (role_id, permission_id, is_active)
SELECT r.id, p.id, true
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.name = 'pos-chef' 
AND p.name IN ('view_restaurants', 'view_kitchen', 'view_menu', 'view_kot', 'manage_kot')
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- POS Waiter - Order taking
INSERT INTO public.role_permissions (role_id, permission_id, is_active)
SELECT r.id, p.id, true
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.name = 'pos-waiter' 
AND p.name IN ('view_restaurants', 'view_menu', 'view_tables', 'create_orders', 'view_kot')
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- =====================================================
-- STEP 5: Add phone column to users if not exists
-- =====================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' 
        AND table_name = 'users' 
        AND column_name = 'phone'
    ) THEN
        ALTER TABLE public.users ADD COLUMN phone VARCHAR(20);
    END IF;
END $$;

COMMENT ON TABLE public.roles IS 'User roles including POS-specific roles (pos-admin, pos-manager, pos-captain, pos-cashier, pos-chef, pos-waiter)';
COMMENT ON TABLE public.permissions IS 'Permissions including POS module permissions';
