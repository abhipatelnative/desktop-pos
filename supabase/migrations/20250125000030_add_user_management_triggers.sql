-- Add updated_at triggers for user management tables
CREATE TRIGGER handle_updated_at_roles
  BEFORE UPDATE ON public.roles
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER handle_updated_at_permissions
  BEFORE UPDATE ON public.permissions
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER handle_updated_at_role_permissions
  BEFORE UPDATE ON public.role_permissions
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER handle_updated_at_users
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Insert admin user if not exists (you'll need to update this with actual auth_user_id)
-- This is just a placeholder - you'll need to get the actual UUID from Supabase Auth
DO $$
DECLARE
    admin_role_id UUID;
BEGIN
    -- Get admin role ID
    SELECT id INTO admin_role_id FROM public.roles WHERE name = 'admin';
    
    -- Insert admin user if not exists (replace with actual auth_user_id)
    INSERT INTO public.users (auth_user_id, email, first_name, last_name, role_id)
    VALUES (
        '00000000-0000-0000-0000-000000000000', -- Replace with actual auth_user_id
        'admin@meadowdejalsa.com',
        'Admin',
        'User',
        admin_role_id
    )
    ON CONFLICT (email) DO NOTHING;
END $$;

-- Assign content_manage permission to admin role
DO $$
DECLARE
    admin_role_id UUID;
    content_permission_id UUID;
BEGIN
    -- Get admin role ID
    SELECT id INTO admin_role_id FROM public.roles WHERE name = 'admin';
    
    -- Get or create content_manage permission
    INSERT INTO public.permissions (name, module, can_view, can_add, can_edit, can_delete, description)
    VALUES ('content_manage (Full)', 'content_manage', true, true, true, true, 'Full access to content management')
    ON CONFLICT (name) DO UPDATE SET
        can_view = EXCLUDED.can_view,
        can_add = EXCLUDED.can_add,
        can_edit = EXCLUDED.can_edit,
        can_delete = EXCLUDED.can_delete
    RETURNING id INTO content_permission_id;
    
    -- If permission already existed, get its ID
    IF content_permission_id IS NULL THEN
        SELECT id INTO content_permission_id FROM public.permissions WHERE name = 'content_manage (Full)';
    END IF;
    
    -- Assign permission to admin role
    INSERT INTO public.role_permissions (role_id, permission_id)
    VALUES (admin_role_id, content_permission_id)
    ON CONFLICT (role_id, permission_id) DO NOTHING;
END $$;