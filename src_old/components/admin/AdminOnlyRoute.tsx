import React, { useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useUserRole } from '@/hooks/useUserRole';

interface AdminOnlyRouteProps {
  children: React.ReactNode;
}

export const AdminOnlyRoute: React.FC<AdminOnlyRouteProps> = ({ children }) => {
  const { user, loading: authLoading, signOut } = useAuth();
  const { roleName, loading: roleLoading, error } = useUserRole();

  useEffect(() => {
    const enforce = async () => {
      if (!user || roleLoading) return;

      if (error || (roleName && roleName !== 'admin')) {
        await signOut();
        localStorage.removeItem('hotel-role');
      }
    };

    enforce();
  }, [user, roleName, roleLoading, error, signOut]);

  if (authLoading || roleLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-10 h-10 border-4 border-[#81928d]/30 border-t-[#81928d] rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/admin-panel/login" replace />;
  }

  if (!roleName) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-10 h-10 border-4 border-[#81928d]/30 border-t-[#81928d] rounded-full animate-spin" />
      </div>
    );
  }

  if (roleName !== 'admin') {
    return <Navigate to="/admin-panel/login" replace />;
  }

  return <>{children}</>;
};

export default AdminOnlyRoute;
