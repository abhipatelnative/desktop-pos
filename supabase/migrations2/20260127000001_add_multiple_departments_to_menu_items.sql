-- =====================================================
-- Migration: Add support for multiple departments per menu item
-- Created: 2025-01-27
-- Description: Allows menu items to belong to multiple kitchen departments
--              Items will print KOTs to all assigned departments
-- =====================================================

-- Create junction table for many-to-many relationship
CREATE TABLE public.menu_item_departments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    menu_item_id UUID NOT NULL REFERENCES public.menu_items(id) ON DELETE CASCADE,
    department_id UUID NOT NULL REFERENCES public.kitchen_departments(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT menu_item_departments_unique UNIQUE(menu_item_id, department_id)
);

-- Create indexes for performance
CREATE INDEX idx_menu_item_departments_menu_item_id ON public.menu_item_departments(menu_item_id);
CREATE INDEX idx_menu_item_departments_department_id ON public.menu_item_departments(department_id);

-- Enable RLS
ALTER TABLE public.menu_item_departments ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY "Authenticated users can manage menu_item_departments" 
ON public.menu_item_departments FOR ALL 
USING (auth.role() = 'authenticated');

COMMENT ON TABLE public.menu_item_departments IS 'Junction table for many-to-many relationship between menu items and kitchen departments. Items can belong to multiple departments and will print KOTs to all assigned departments.';

-- Migrate existing data: Copy department_id from menu_items to the new junction table
INSERT INTO public.menu_item_departments (menu_item_id, department_id)
SELECT id, department_id
FROM public.menu_items
WHERE department_id IS NOT NULL
ON CONFLICT (menu_item_id, department_id) DO NOTHING;

-- Note: We keep the department_id column in menu_items for backward compatibility
-- but the new junction table is the source of truth for multiple departments


