import React from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Bell, Search, Settings, User, Moon, Sun, Menu } from "lucide-react";
import { Input } from "@/components/ui/input";
import { NotificationStatus } from "@/components/NotificationStatus";
import { motion } from "framer-motion";

interface HeaderProps {
  userRole: string;
  onMenuClick?: () => void;
}

export const Header: React.FC<HeaderProps> = ({ userRole, onMenuClick }) => {
  const getRoleDisplayName = () => {
    const roleNames = {
      "super-admin": "Super Administrator",
      "hotel-manager": "Hotel Manager",
      receptionist: "Receptionist",
      housekeeping: "Housekeeping Staff",
      guest: "Guest",
    };
    return roleNames[userRole as keyof typeof roleNames] || "User";
  };

  return (
    <header className="relative bg-gradient-to-r from-white via-white to-slate-50 border-b border-[#81928d]/20 shadow-sm px-3 sm:px-6 py-3">
      {/* Subtle decorative gradient */}
      <div className="absolute inset-0 bg-gradient-to-r from-[#81928d]/5 via-transparent to-[#81928d]/5 pointer-events-none"></div>

      <div className="relative flex items-center justify-between">
        {/* Mobile menu button */}
        {onMenuClick && (
          <motion.button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              onMenuClick();
            }}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            className="p-2.5 rounded-xl bg-gradient-to-br from-[#81928d]/10 to-[#81928d]/5 hover:from-[#81928d]/20 hover:to-[#81928d]/10 lg:hidden mr-3 transition-all duration-300 ring-1 ring-[#81928d]/20"
          >
            <Menu className="h-5 w-5 text-[#1e2a23]" />
          </motion.button>
        )}

        {/* Search - Placeholder for future */}
        <div className="flex-1 max-w-md">
          {/* Search functionality can be added here */}
        </div>

        {/* Right side */}
        <div className="flex items-center space-x-2 sm:space-x-4">
          {/* Notification Status */}
          {/* <NotificationStatus /> */}

          {/* User Info with elegant styling */}
          <motion.div
            className="flex items-center space-x-3 pl-2 sm:pl-4 border-l border-[#81928d]/30"
            whileHover={{ scale: 1.02 }}
            transition={{ duration: 0.2 }}
          >
            <div className="flex items-center space-x-3">
              {/* <motion.div
                className="p-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-xl ring-1 ring-[#81928d]/30"
                whileHover={{ rotate: 360 }}
                transition={{ duration: 0.5 }}
              >
                <User className="h-4 w-4 text-[#1e2a23]" />
              </motion.div> */}
              <div className="text-right hidden sm:block">
                <p
                  className="text-sm font-semibold text-[#1e2a23]"
                  style={{ fontFamily: "'Cormorant Garamond', serif" }}
                >
                  Admin
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </header>
  );
};

export default Header;
