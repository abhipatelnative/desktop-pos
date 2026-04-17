import { supabase } from '@/integrations/supabase/client';

export const setupAdminUser = async (authUserId: string, email: string) => {
  try {
    // Get admin role
    const { data: adminRole } = await supabase
      .from('roles')
      .select('id')
      .eq('name', 'admin')
      .single();

    if (!adminRole) {
      throw new Error('Admin role not found');
    }

    // Create or update user
    const { data: user, error } = await supabase
      .from('users')
      .upsert({
        auth_user_id: authUserId,
        email: email,
        first_name: 'Admin',
        last_name: 'User',
        role_id: adminRole.id
      })
      .select()
      .single();

    if (error) throw error;

    console.log('Admin user setup complete:', user);
    return user;
  } catch (error) {
    console.error('Error setting up admin user:', error);
    throw error;
  }
};

// Helper function to get current user's permissions
export const getCurrentUserPermissions = async () => {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) return [];

    const { data } = await supabase
      .from('users')
      .select(`
        role_id,
        roles!inner(
          id,
          name,
          role_permissions!inner(
            permissions!inner(
              id,
              name,
              module,
              can_view,
              can_add,
              can_edit,
              can_delete
            )
          )
        )
      `)
      .eq('auth_user_id', user.id)
      .single();

    return data?.roles?.role_permissions?.map((rp: any) => rp.permissions) || [];
  } catch (error) {
    console.error('Error fetching user permissions:', error);
    return [];
  }
};