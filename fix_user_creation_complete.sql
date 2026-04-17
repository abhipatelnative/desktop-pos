-- Complete fix for user creation and visibility issues
-- Run this in Supabase SQL Editor

-- 1. First, ensure the roles table has the correct data
INSERT INTO public.roles (name, description, is_active) VALUES
('Admin', 'System Administrator', true),
('Guest', 'Default guest role', true),
('Manager', 'Hotel Manager', true),
('Staff', 'Hotel Staff', true)
ON CONFLICT (name) DO UPDATE SET
  description = EXCLUDED.description,
  is_active = EXCLUDED.is_active;

-- 2. Drop and recreate RLS policies for users table
DROP POLICY IF EXISTS "Users can view their own data" ON public.users;
DROP POLICY IF EXISTS "Admins can manage all users" ON public.users;
DROP POLICY IF EXISTS "Authenticated users can view all users" ON public.users;
DROP POLICY IF EXISTS "Users can view own profile" ON public.users;
DROP POLICY IF EXISTS "Admins can insert users" ON public.users;
DROP POLICY IF EXISTS "Admins can update users" ON public.users;
DROP POLICY IF EXISTS "Users can update own profile" ON public.users;
DROP POLICY IF EXISTS "Admins can delete users" ON public.users;

-- Create comprehensive policies
CREATE POLICY "Allow authenticated users to view all users" 
ON public.users 
FOR SELECT 
USING (auth.role() = 'authenticated');

CREATE POLICY "Allow authenticated users to insert users" 
ON public.users 
FOR INSERT 
WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "Allow authenticated users to update users" 
ON public.users 
FOR UPDATE 
USING (auth.role() = 'authenticated');

CREATE POLICY "Allow authenticated users to delete users" 
ON public.users 
FOR DELETE 
USING (auth.role() = 'authenticated');

-- 3. Fix roles table policies
DROP POLICY IF EXISTS "Enable read access for all users" ON public.roles;
DROP POLICY IF EXISTS "Authenticated users can view roles" ON public.roles;
DROP POLICY IF EXISTS "Admins can manage roles" ON public.roles;

CREATE POLICY "Allow authenticated users to view roles" 
ON public.roles 
FOR SELECT 
USING (auth.role() = 'authenticated');

CREATE POLICY "Allow authenticated users to manage roles" 
ON public.roles 
FOR ALL 
USING (auth.role() = 'authenticated');

-- 4. Ensure the trigger function exists and works correctly
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
    default_role_id UUID;
BEGIN
    -- Get default role ID (Guest)
    SELECT id INTO default_role_id FROM public.roles WHERE name = 'Guest' LIMIT 1;
    
    -- If no Guest role found, get any active role
    IF default_role_id IS NULL THEN
        SELECT id INTO default_role_id FROM public.roles WHERE is_active = true LIMIT 1;
    END IF;
    
    -- Insert into users table
    INSERT INTO public.users (
        auth_user_id, 
        email, 
        first_name,
        last_name,
        role_id, 
        is_active,
        created_at, 
        updated_at
    )
    VALUES (
        NEW.id,
        NEW.email, 
        COALESCE(NEW.raw_user_meta_data->>'first_name', ''),
        COALESCE(NEW.raw_user_meta_data->>'last_name', ''),
        default_role_id,
        true,
        now(), 
        now()
    )
    ON CONFLICT (auth_user_id) DO UPDATE SET
        email = EXCLUDED.email,
        updated_at = now();
    
    RETURN NEW;
EXCEPTION
    WHEN OTHERS THEN
        -- Log error but don't fail the auth user creation
        RAISE WARNING 'Failed to create user record: %', SQLERRM;
        RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 5. Recreate the trigger
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 6. Create a function to handle updated_at if it doesn't exist
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 7. Ensure updated_at trigger exists for users table
DROP TRIGGER IF EXISTS handle_updated_at_users ON public.users;
CREATE TRIGGER handle_updated_at_users
    BEFORE UPDATE ON public.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 8. Grant necessary permissions
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT ALL ON public.users TO authenticated;
GRANT ALL ON public.roles TO authenticated;
GRANT ALL ON public.permissions TO authenticated;
GRANT ALL ON public.role_permissions TO authenticated;