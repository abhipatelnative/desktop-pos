import React, { useState, memo } from "react";
import { Sidebar } from "./Sidebar";
import { Header } from "./Header";
import { useScrollToTop } from "@/hooks/useScrollToTop";
import ScrollToTop from "@/components/ui/ScrollToTop";
import { motion, AnimatePresence } from "framer-motion";

interface MainLayoutProps {
  children: React.ReactNode;
  userRole: string;
  onLogout: () => void;
}

const MainLayoutComponent: React.FC<MainLayoutProps> = ({
  children,
  userRole,
  onLogout,
}) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  useScrollToTop();

  return (
    <div className="flex h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100 overflow-hidden relative">
      {/* Decorative background pattern */}
      <div
        className="absolute inset-0 opacity-[0.02] pointer-events-none"
        style={{
          backgroundImage: `radial-gradient(circle at 2px 2px, #81928d 1px, transparent 0)`,
          backgroundSize: "32px 32px",
        }}
      ></div>

      {/* Mobile sidebar overlay */}
      <AnimatePresence>
        {sidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3, ease: "easeInOut" }}
            className="fixed inset-0 z-40 bg-[#1e2a23]/70 backdrop-blur-md lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* Sidebar */}
      <motion.div
        className={`${sidebarOpen ? "translate-x-0" : "-translate-x-full"
          } fixed inset-y-0 left-0 z-50 w-72 transition-transform duration-300 ease-in-out lg:translate-x-0 lg:static lg:w-64 xl:w-72`}
        initial={false}
      >
        <Sidebar
          userRole={userRole}
          onLogout={onLogout}
          onClose={() => setSidebarOpen(false)}
        />
      </motion.div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 relative">
        {/* Fixed Header with enhanced styling */}
        <div className="sticky top-0 z-30 bg-white/98 backdrop-blur-xl border-b border-[#81928d]/20 shadow-sm">
          <Header
            userRole={userRole}
            onMenuClick={() => setSidebarOpen(true)}
          />
        </div>

        {/* Scrollable Main Content */}
        <main id="main-content" className="flex-1 overflow-y-auto overflow-x-hidden relative scroll-smooth">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.4, 0, 0.2, 1] }}
            className="p-4 sm:p-6 lg:p-8"
          >
            {children}
          </motion.div>
        </main>
      </div>

      <ScrollToTop />
    </div>
  );
};

export const MainLayout = memo(MainLayoutComponent);
export default MainLayout;
