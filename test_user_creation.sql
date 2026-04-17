-- Test script to verify user creation and visibility
-- Run this after running the fix script

-- 1. Check if roles exist
SELECT 'Roles in database:' as info;
SELECT id, name, description, is_active FROM public.roles ORDER BY name;

-- 2. Check current users
SELECT 'Current users in database:' as info;
SELECT 
    u.id,
    u.auth_user_id,
    u.email,
    u.first_name,
    u.last_name,
    r.name as role_name,
    u.is_active,
    u.created_at
FROM public.users u
LEFT JOIN public.roles r ON u.role_id = r.id
ORDER BY u.created_at DESC;

-- 3. Check RLS policies
SELECT 'RLS policies for users table:' as info;
SELECT 
    schemaname,
    tablename,
    policyname,
    permissive,
    roles,
    cmd,
    qual,
    with_check
FROM pg_policies 
WHERE tablename = 'users' AND schemaname = 'public';

-- 4. Test if we can insert a test user (this should work with proper permissions)
-- Note: This is just for testing - don't run in production
/*
DO $$
DECLARE
    test_role_id UUID;
BEGIN
    -- Get a role ID for testing
    SELECT id INTO test_role_id FROM public.roles WHERE name = 'Guest' LIMIT 1;
    
    -- Try to insert a test user
    INSERT INTO public.users (
        email,
        first_name,
        last_name,
        role_id,
        is_active
    ) VALUES (
        'test@example.com',
        'Test',
        'User',
        test_role_id,
        true
    );
    
    RAISE NOTICE 'Test user created successfully';
EXCEPTION
    WHEN OTHERS THEN
        RAISE NOTICE 'Failed to create test user: %', SQLERRM;
END $$;
*/