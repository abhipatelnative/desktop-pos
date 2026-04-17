import { useState, useEffect, useRef, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';

interface Permission {
  id: string;
  name: string;
  module: string;
  can_view: boolean;
  can_add: boolean;
  can_edit: boolean;
  can_delete: boolean;
}

// Cache permissions globally to avoid refetching
const permissionsCache = new Map<string, { permissions: Permission[], timestamp: number }>();
const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes

// Function to clear permissions cache (useful when permissions are updated)
export const clearPermissionsCache = (userId?: string) => {
  if (userId) {
    permissionsCache.delete(userId);
  } else {
    permissionsCache.clear();
  }
};

export const usePermissions = () => {
  const { user } = useAuth();
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [loading, setLoading] = useState(true);
  const lastUserId = useRef<string | null>(null);

  useEffect(() => {
    if (user?.id && user.id !== lastUserId.current) {
      lastUserId.current = user.id;

      // Check cache first
      const cached = permissionsCache.get(user.id);
      if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
        setPermissions(cached.permissions);
        setLoading(false);
        return;
      }

      fetchUserPermissions();
    } else if (!user) {
      lastUserId.current = null;
      setPermissions([]);
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const fetchUserPermissions = async () => {
    if (!user?.id) return;

    try {
      setLoading(true);
      // First check if user exists in users table
      const { data: userData, error } = await supabase
        .from('users')
        .select(`
          role_id,
          roles(
            id,
            name,
            role_permissions(
              permissions(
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
        .maybeSingle();

      if (error) {
        console.error('Error fetching user:', error);
        setLoading(false);
        return;
      }

      if (!userData) {
        console.log('User not found in users table, creating admin user...');
        // Create admin user if not exists
        await createAdminUser();
        return;
      }

      if (userData?.roles) {
        const role = userData.roles as {
          role_permissions?: Array<{
            permissions: Permission;
          }>;
        };

        if (role.role_permissions) {
          const userPermissions = role.role_permissions
            .map((rp) => rp.permissions)
            .filter((p): p is Permission => p !== null && p !== undefined);
          setPermissions(userPermissions);

          // Cache the permissions
          if (user?.id) {
            permissionsCache.set(user.id, {
              permissions: userPermissions,
              timestamp: Date.now()
            });
          }
        }
      }
    } catch (error) {
      console.error('Error fetching permissions:', error);
    } finally {
      setLoading(false);
    }
  };

  const createAdminUser = async () => {
    if (!user?.id) return;

    try {
      // Get admin role
      const { data: adminRole } = await supabase
        .from('roles')
        .select('id')
        .eq('name', 'admin')
        .single();

      if (adminRole) {
        // Create user with admin role
        await supabase
          .from('users')
          .insert({
            auth_user_id: user.id,
            email: user.email || '',
            first_name: 'Admin',
            last_name: 'User',
            role_id: adminRole.id
          });

        // Refetch permissions
        await fetchUserPermissions();
      }
    } catch (error) {
      console.error('Error creating admin user:', error);
      setLoading(false);
    }
  };

  // Memoize permissions by module for better performance
  const permissionsByModule = useMemo(() => {
    const map = new Map<string, Permission[]>();
    permissions.forEach(p => {
      const existing = map.get(p.module) || [];
      map.set(p.module, [...existing, p]);
    });
    return map;
  }, [permissions]);

  const hasPermission = (module: string, action: 'view' | 'add' | 'edit' | 'delete') => {
    if (loading) return false;

    // Get all permissions for this module
    const modulePermissions = permissionsByModule.get(module);
    if (!modulePermissions || modulePermissions.length === 0) return false;

    // Check if ANY permission in this module has the required action enabled
    // This handles cases where there are multiple permissions per module (e.g., 'pos')
    switch (action) {
      case 'view': return modulePermissions.some(p => p.can_view === true);
      case 'add': return modulePermissions.some(p => p.can_add === true);
      case 'edit': return modulePermissions.some(p => p.can_edit === true);
      case 'delete': return modulePermissions.some(p => p.can_delete === true);
      default: return false;
    }
  };

  return {
    permissions,
    loading,
    hasPermission
  };
};