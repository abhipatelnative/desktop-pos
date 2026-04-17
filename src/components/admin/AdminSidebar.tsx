import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { LayoutDashboard, LogOut, FileText, TrendingUp, X, Menu } from 'lucide-react';

interface AdminSidebarProps {
  onLogout: () => void;
  onClose?: () => void;
}

const AdminSidebar: React.FC<AdminSidebarProps> = ({ onLogout, onClose }) => {
  return (
    <div className="h-full bg-[#0f1c16] text-slate-200 flex flex-col shadow-2xl relative">
      {onClose && (
        <motion.button
          type="button"
          onClick={onClose}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-white/20 lg:hidden"
        >
          <X className="h-5 w-5 text-white" />
        </motion.button>
      )}

      <div className="p-6 border-b border-white/10">
        <div className="flex items-center gap-3">
          <div className="h-12 w-12 rounded-2xl bg-white/10 flex items-center justify-center">
            <LayoutDashboard className="h-6 w-6 text-white" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-white">Admin Panel</h2>
            <p className="text-xs text-slate-400">Dashboard Only</p>
          </div>
        </div>
      </div>

      <nav className="flex-1 p-4">
        <NavLink
          to="/admin/dashboard"
          className={({ isActive }) =>
            `flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all ${
              isActive
                ? 'bg-white text-[#0f1c16]'
                : 'text-slate-200 hover:bg-white/10'
            }`
          }
          onClick={() => {
            if (window.innerWidth < 1024) onClose?.();
          }}
        >
          <LayoutDashboard className="h-5 w-5" />
          Dashboard
        </NavLink>
        <NavLink
          to="/admin/reports"
          className={({ isActive }) =>
            `mt-2 flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all ${
              isActive
                ? 'bg-white text-[#0f1c16]'
                : 'text-slate-200 hover:bg-white/10'
            }`
          }
          onClick={() => {
            if (window.innerWidth < 1024) onClose?.();
          }}
        >
          <FileText className="h-5 w-5" />
          Reports
        </NavLink>
        <NavLink
          to="/admin/restaurant-analytics"
          className={({ isActive }) =>
            `mt-2 flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all ${
              isActive
                ? 'bg-white text-[#0f1c16]'
                : 'text-slate-200 hover:bg-white/10'
            }`
          }
          onClick={() => {
            if (window.innerWidth < 1024) onClose?.();
          }}
        >
          <TrendingUp className="h-5 w-5" />
          Restaurant Analytics
        </NavLink>
      </nav>

      <div className="p-4 border-t border-white/10">
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium text-red-300 hover:bg-red-500/10 transition-all"
        >
          <LogOut className="h-5 w-5" />
          Logout
        </button>
      </div>
    </div>
  );
};

export default AdminSidebar;
