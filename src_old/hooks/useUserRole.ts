import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';

const roleCache = new Map<string, { roleName: string | null; timestamp: number }>();
const CACHE_MS = 5 * 60 * 1000;

export const getUserRoleName = async (authUserId: string): Promise<string | null> => {
  const cached = roleCache.get(authUserId);
  if (cached && Date.now() - cached.timestamp < CACHE_MS) {
    return cached.roleName;
  }

  const { data, error } = await supabase
    .from('users')
    .select('roles(name)')
    .eq('auth_user_id', authUserId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  const roleName = (data as any)?.roles?.name ?? null;
  roleCache.set(authUserId, { roleName, timestamp: Date.now() });
  return roleName;
};

export const useUserRole = () => {
  const { user } = useAuth();
  const [roleName, setRoleName] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const lastUserId = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const loadRole = async () => {
      if (!user?.id) {
        setRoleName(null);
        setLoading(false);
        setError(null);
        lastUserId.current = null;
        return;
      }

      if (lastUserId.current === user.id) {
        setLoading(false);
        return;
      }

      lastUserId.current = user.id;
      setLoading(true);
      setError(null);

      try {
        const role = await getUserRoleName(user.id);
        if (!cancelled) {
          setRoleName(role);
        }
      } catch (err: any) {
        if (!cancelled) {
          setError(err?.message || 'Failed to fetch user role');
          setRoleName(null);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadRole();

    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  return { roleName, loading, error };
};
