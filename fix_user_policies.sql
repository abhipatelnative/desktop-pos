-- Fix RLS policies for users table to allow proper viewing and management

-- Drop existing policies
DROP POLICY IF EXISTS "Users can view their own data" ON public.users;
DROP POLICY IF EXISTS "Admins can manage all users" ON public.users;

-- Create new policies that allow authenticated users to view all users
-- but restrict modifications to admins only

-- Allow all authenticated users to view users (for user lists, dropdowns, etc.)
CREATE POLICY "Authenticated users can view all users" 
ON public.users 
FOR SELECT 
USING (auth.role() = 'authenticated');

-- Allow users to view their own profile
CREATE POLICY "Users can view own profile" 
ON public.users 
FOR SELECT 
USING (auth.uid() = auth_user_id);

-- Allow admins to insert new users
CREATE POLICY "Admins can insert users" 
ON public.users 
FOR INSERT 
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.users u 
    JOIN public.roles r ON u.role_id = r.id 
    WHERE u.auth_user_id = auth.uid() 
    AND r.name IN ('admin', 'Admin', 'Super Admin')
  )
);

-- Allow admins to update users
CREATE POLICY "Admins can update users" 
ON public.users 
FOR UPDATE 
USING (
  EXISTS (
    SELECT 1 FROM public.users u 
    JOIN public.roles r ON u.role_id = r.id 
    WHERE u.auth_user_id = auth.uid() 
    AND r.name IN ('admin', 'Admin', 'Super Admin')
  )
);

-- Allow users to update their own profile
CREATE POLICY "Users can update own profile" 
ON public.users 
FOR UPDATE 
USING (auth.uid() = auth_user_id);

-- Allow admins to delete users
CREATE POLICY "Admins can delete users" 
ON public.users 
FOR DELETE 
USING (
  EXISTS (
    SELECT 1 FROM public.users u 
    JOIN public.roles r ON u.role_id = r.id 
    WHERE u.auth_user_id = auth.uid() 
    AND r.name IN ('admin', 'Admin', 'Super Admin')
  )
);

-- Also fix policies for roles table to allow viewing
DROP POLICY IF EXISTS "Enable read access for all users" ON public.roles;
CREATE POLICY "Authenticated users can view roles" 
ON public.roles 
FOR SELECT 
USING (auth.role() = 'authenticated');

-- Allow admins to manage roles
CREATE POLICY "Admins can manage roles" 
ON public.roles 
FOR ALL 
USING (
  EXISTS (
    SELECT 1 FROM public.users u 
    JOIN public.roles r ON u.role_id = r.id 
    WHERE u.auth_user_id = auth.uid() 
    AND r.name IN ('admin', 'Admin', 'Super Admin')
  )
);