import React from 'react';
import AdminLoginForm from '@/components/admin/AdminLoginForm';

interface AdminPanelLoginProps {
  onLogin: (email: string, role: string) => void;
}

const AdminPanelLogin: React.FC<AdminPanelLoginProps> = ({ onLogin }) => {
  return (
    <AdminLoginForm onLogin={onLogin} redirectTo="/admin/dashboard" />
  );
};

export default AdminPanelLogin;
