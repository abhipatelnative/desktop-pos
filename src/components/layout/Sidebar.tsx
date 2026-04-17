import React, { useState, useEffect } from "react";
import { useRoomMasterFlag } from "@/hooks/useRoomMasterFlag";
import { usePermissions } from "@/hooks/usePermissions";
import { NavLink, useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard,
  Users,
  Home,
  Receipt,
  Calendar,
  BarChart3,
  Mail,
  Globe,
  Database,
  Settings,
  User,
  LogOut,
  ChevronRight,
  X,
  MapPin,
  Building,
  HelpCircle,
  UtensilsCrossed,
  TrendingUp,
} from "lucide-react";

// Helper for cn (classnames utility)
const cn = (...classes) => {
  return classes.filter(Boolean).join(" ");
};

import { supabase } from "@/integrations/supabase/client";

interface SidebarProps {
  userRole: string;
  onLogout: () => void;
  onClose?: () => void;
}

const navigationSections = [
  {
    title: "Overview",
    items: [{ icon: LayoutDashboard, label: "Dashboard", path: "/dashboard", module: "dashboard" }],
  },
  {
    title: "Property Management",
    items: [
      {
        icon: Users,
        label: "Leads",
        path: "/leads",
        module: "Lead_management",
      },
      {
        icon: Home,
        label: "Property Bookings",
        path: "/property-bookings",
        module: "property_booking",
      },
      {
        icon: Building,
        label: "Property Availability",
        path: "/property-availability",
        module: "Properties",
      },
      {
        icon: MapPin,
        label: "Room Availability",
        path: "/room-booking",
        module: "room_booking",
        requiresRoomMaster: true,
      },
      {
        icon: Receipt,
        label: "Room Bookings",
        path: "/room-bookings-list",
        module: "room_booking",
        requiresRoomMaster: true,
      },
      {
        icon: Calendar,
        label: "Booking Calendar",
        path: "/booking-calendar",
        module: "booking_calender",
      },
    ],
  },
  {
    title: "Customer Relations",
    items: [
      {
        icon: Users,
        label: "Customers",
        path: "/customers",
        module: "customer_management",
      },
      {
        icon: Mail,
        label: "Contact Messages",
        path: "/contact-messages",
        module: "contact_message",
      },
    ],
  },
  {
    title: "Analytics & Reports",
    items: [
      {
        icon: BarChart3,
        label: "Reports & Analytics",
        path: "/reports",
        module: "view_reports",
      },
    ],
  },
  {
    title: "POS System",
    items: [
      {
        icon: UtensilsCrossed,
        label: "Restaurants",
        path: "/pos/restaurants",
        module: "pos",
      },
      {
        icon: TrendingUp,
        label: "Restaurant Analytics",
        path: "/restaurant-analytics",
        module: "restaurant_analytics",
      },
    ],
  },
  {
    title: "System Configuration",
    items: [
      {
        icon: Database,
        label: "Properties & Room Data",
        path: "/master",
        id: "master-tables",
        hasDropdown: true,
        subItems: [
          {
            label: "Master Groups",
            path: "/master/master-properties",
            module: "Properties",
          },
          {
            label: "Properties",
            path: "/master/properties",
            module: "Properties",
          },
          {
            label: "Room Type Master",
            path: "/master/room-type-master",
            module: "Room_type",
            requiresRoomMaster: true,
          },
          {
            label: "Room Types",
            path: "/master/room-types",
            module: "Room_type",
            requiresRoomMaster: true,
          },
          {
            label: "Daily Rates",
            path: "/master/daily-rates",
            module: "Room_type",
            requiresRoomMaster: true,
          },
          { label: "Amenities", path: "/master/amenities", module: "amenties" },
          {
            label: "Rooms",
            path: "/master/rooms",
            module: "rooms_master",
            requiresRoomMaster: true,
          },
          { label: "Roles", path: "/master/roles", module: "roles" },
          {
            label: "Permissions",
            path: "/master/permissions",
            module: "permission",
          },
        ],
      },
      {
        icon: Users,
        label: "Users",
        path: "/users",
        module: "user_management",
      },
      {
        icon: Globe,
        label: "Website Management",
        path: "/website-management",
        module: "content_manage",
      },
      {
        icon: Settings,
        label: "Company Settings",
        path: "/company-settings",
        module: "comapany_setting",
      },
    ],
  },
  {
    title: "Support",
    items: [{ icon: HelpCircle, label: "Help Desk", path: "/help", module: "help_desk" }],
  },
  {
    title: "Account",
    items: [{ icon: User, label: "Profile", path: "/profile", module: "profile" }],
  },
];

export const Sidebar: React.FC<SidebarProps> = ({
  userRole,
  onLogout,
  onClose,
}) => {
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [companyLogo, setCompanyLogo] = useState("/logo234.png"); // Default logo
  const [isAnimating, setIsAnimating] = useState(false);
  const { hasPermission } = usePermissions();
  const { isRoomMasterEnabled } = useRoomMasterFlag();
  const location = useLocation();
  const navRef = React.useRef<HTMLElement>(null);
  const [companyName, setCompanyName] = useState("Meadow De Jalsa"); // Default name
  useEffect(() => {
    // Check if the current path is a sub-item of a dropdown
    const parent = navigationSections
      .flatMap((section) => section.items)
      .find(
        (item) =>
          "hasDropdown" in item &&
          item.hasDropdown &&
          "subItems" in item &&
          Array.isArray(item.subItems) &&
          item.subItems.some((sub) => location.pathname.startsWith(sub.path))
      );
    if (parent && "id" in parent && typeof parent.id === "string") {
      setOpenDropdown(parent.id);
    }
  }, [location.pathname]);

  // Logic to fetch company logo remains unchanged
  // Fetch company logo and name
  useEffect(() => {
    const fetchCompanyConfig = async () => {
      try {
        const { data, error } = await supabase
          .from("company_configuration")
          .select("setting_key, setting_value")
          .in("setting_key", ["company_logo", "company_name"]);

        if (error) throw error;

        data?.forEach((item) => {
          if (item.setting_key === "company_logo" && item.setting_value) {
            setCompanyLogo(item.setting_value);
          }
          if (item.setting_key === "company_name" && item.setting_value) {
            setCompanyName(item.setting_value);
          }
        });
      } catch (error) {
        console.error("Error fetching company config:", error);
      }
    };

    fetchCompanyConfig();
  }, []);

  const toggleDropdown = (id: string) => {
    setIsAnimating(true);
    setOpenDropdown(openDropdown === id ? null : id);

    // Reset animation state after animation completes
    setTimeout(() => {
      setIsAnimating(false);
    }, 200); // Match the animation duration
  };

  // Animation variants for the dropdown menu
  const dropdownVariants = {
    open: {
      opacity: 1,
      scaleY: 1,
      transition: {
        duration: 0.15,
        ease: [0.4, 0, 0.2, 1] as const,
      },
    },
    closed: {
      opacity: 0,
      scaleY: 0,
      transition: {
        duration: 0.15,
        ease: [0.4, 0, 1, 1] as const,
      },
    },
  } as const;

  return (
    <div className="h-full bg-gradient-to-br from-[#1e2a23] via-[#1e2a23] to-[#172119] text-slate-200 flex flex-col shadow-2xl overflow-hidden relative">
      {/* Decorative gradient overlay */}
      <div className="absolute inset-0 bg-gradient-to-br from-[#81928d]/5 via-transparent to-transparent pointer-events-none"></div>

      {/* Mobile close button with improved styling */}
      {onClose && (
        <motion.button
          type="button"
          onClick={onClose}
          whileHover={{ scale: 1.1, rotate: 90 }}
          whileTap={{ scale: 0.9 }}
          className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-[#81928d]/20 lg:hidden z-10 transition-colors backdrop-blur-sm"
        >
          <X className="h-5 w-5 text-white" />
        </motion.button>
      )}

      {/* Logo Section - Redesigned with website theme */}
      <div className="relative p-6 border-b border-[#81928d]/20 flex items-center justify-center">
        <div className="flex items-center flex-col space-y-3">
          <motion.div
            className="p-2 bg-gradient-to-br from-white/10 to-[#81928d]/10 rounded-xl backdrop-blur-sm ring-1 ring-white/20"
            whileHover={{ scale: 1.05 }}
            transition={{ duration: 0.3 }}
          >
            <img
              src={companyLogo}
              alt="Company Logo"
              className="h-14 w-28 object-contain"
              onError={(e) => {
                e.currentTarget.src = "/logo234.png";
              }}
            />
          </motion.div>
          <div className="text-center">
            <h1
              className="text-xl font-bold text-white tracking-wide"
              style={{ fontFamily: "'Cormorant Garamond', serif" }}
            >
              {companyName}
            </h1>
            <p className="text-xs text-[#81928d] capitalize mt-1 font-medium">
              {userRole.replace("-", " ")} Panel
            </p>
          </div>
        </div>
      </div>

      {/* Navigation - Enhanced with website theme styling */}
      <nav
        ref={navRef}
        className="relative flex-1 overflow-y-auto p-4 space-y-1.5 min-h-0 overflow-x-hidden scrollbar-hide"
        style={{
          scrollbarWidth: "none" /* Firefox */,
          msOverflowStyle: "none" /* Internet Explorer 10+ */,
        }}
      >
        <div className="space-y-6">
          {navigationSections.map((section) => (
            <div key={section.title} className="space-y-2">
              <h3 className="text-xs font-semibold text-[#81928d] uppercase tracking-wider px-4 mb-3">
                {section.title}
              </h3>
              <ul className="space-y-1">
                {section.items.map((item) => {
                  // Permission logic remains unchanged
                  if (item.module && !hasPermission(item.module, "view")) {
                    return null;
                  }

                  // Hide items that require room master when it's disabled
                  if (item.requiresRoomMaster && !isRoomMasterEnabled) {
                    return null;
                  }

                  if (item.hasDropdown && item.subItems) {
                    const hasAnySubItemPermission = item.subItems.some(
                      (subItem) =>
                        !subItem.module || hasPermission(subItem.module, "view")
                    );
                    if (!hasAnySubItemPermission) {
                      return null;
                    }
                  }

                  const isDropdownOpen = openDropdown === item.id;

                  return (
                    <li key={item.path}>
                      {item.hasDropdown ? (
                        <>
                          <motion.button
                            onClick={() => toggleDropdown(item.id)}
                            whileHover={{ x: 4 }}
                            transition={{ duration: 0.2 }}
                            className="flex items-center space-x-3 px-4 py-3 rounded-xl w-full text-left text-slate-200 hover:bg-gradient-to-r hover:from-[#81928d]/20 hover:to-[#81928d]/10 hover:text-white transition-all duration-300 group backdrop-blur-sm"
                          >
                            <item.icon className="h-5 w-5 group-hover:text-[#81928d] transition-colors" />
                            <span className="font-medium text-sm flex-1">
                              {item.label}
                            </span>
                            <motion.div
                              animate={{ rotate: isDropdownOpen ? 90 : 0 }}
                              transition={{ duration: 0.2 }}
                            >
                              <ChevronRight className="h-4 w-4 group-hover:text-[#81928d] transition-colors" />
                            </motion.div>
                          </motion.button>
                          <AnimatePresence>
                            {isDropdownOpen && (
                              <motion.ul
                                className="pl-6 origin-top"
                                variants={dropdownVariants}
                                initial="closed"
                                animate="open"
                                exit="closed"
                              >
                                <div className="border-l-2 border-[#81928d]/30 pl-3 my-2 space-y-1">
                                  {item.subItems?.map((subItem) => {
                                    if (
                                      subItem.module &&
                                      !hasPermission(subItem.module, "view")
                                    ) {
                                      return null;
                                    }

                                    // Hide menu items that require room master when it's disabled
                                    if (
                                      subItem.requiresRoomMaster &&
                                      !isRoomMasterEnabled
                                    ) {
                                      return null;
                                    }

                                    return (
                                      <li key={subItem.path}>
                                        <NavLink
                                          to={subItem.path}
                                          onClick={() => {
                                            if (window.innerWidth < 1024)
                                              onClose?.();
                                          }}
                                          className={({ isActive }) =>
                                            cn(
                                              "flex items-center px-4 py-2.5 rounded-lg text-sm transition-all duration-300 group",
                                              isActive
                                                ? "bg-gradient-to-r from-[#81928d] to-[#6d7d78] text-white font-semibold shadow-lg shadow-[#81928d]/20"
                                                : "text-slate-300 hover:bg-white/5 hover:text-[#81928d] hover:translate-x-1"
                                            )
                                          }
                                        >
                                          <span className="relative">
                                            {subItem.label}
                                            <span className="absolute bottom-0 left-0 w-0 h-0.5 bg-[#81928d] group-hover:w-full transition-all duration-300"></span>
                                          </span>
                                        </NavLink>
                                      </li>
                                    );
                                  })}
                                </div>
                              </motion.ul>
                            )}
                          </AnimatePresence>
                        </>
                      ) : (
                        <NavLink
                          to={item.path}
                          onClick={() => {
                            if (window.innerWidth < 1024) onClose?.();
                          }}
                          className={({ isActive }) =>
                            cn(
                              "flex items-center space-x-3 px-4 py-3 rounded-xl transition-all duration-300 group relative overflow-hidden",
                              isActive
                                ? "bg-gradient-to-r from-[#81928d] to-[#6d7d78] text-white shadow-lg shadow-[#81928d]/20"
                                : "text-slate-200 hover:bg-gradient-to-r hover:from-[#81928d]/20 hover:to-[#81928d]/10 hover:text-white hover:translate-x-1"
                            )
                          }
                        >
                          {({ isActive }) => (
                            <>
                              <item.icon
                                className={cn(
                                  "h-5 w-5 transition-colors duration-300",
                                  isActive
                                    ? "text-white"
                                    : "text-slate-300 group-hover:text-[#81928d]"
                                )}
                              />
                              <span className="font-medium text-sm relative z-10">
                                {item.label}
                              </span>
                              {isActive && (
                                <motion.div
                                  layoutId="activeTab"
                                  className="absolute inset-0 bg-gradient-to-r from-[#81928d] to-[#6d7d78] -z-10"
                                  initial={false}
                                  transition={{
                                    type: "spring",
                                    bounce: 0.2,
                                    duration: 0.6,
                                  }}
                                />
                              )}
                            </>
                          )}
                        </NavLink>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </nav>

      {/* Logout Section - Styled with elegant theme */}
      <div className="relative p-4 border-t border-[#81928d]/20">
        <motion.button
          type="button"
          onClick={onLogout}
          whileHover={{ scale: 1.02, x: 4 }}
          whileTap={{ scale: 0.98 }}
          className="flex items-center space-x-3 px-4 py-3 rounded-xl w-full text-left text-red-300 hover:bg-gradient-to-r hover:from-red-500/20 hover:to-red-600/10 hover:text-red-200 transition-all duration-300 group backdrop-blur-sm ring-1 ring-transparent hover:ring-red-400/30"
        >
          <LogOut className="h-5 w-5 group-hover:rotate-12 transition-transform duration-300" />
          <span className="font-medium text-sm">Logout</span>
        </motion.button>
      </div>
    </div>
  );
};

export default Sidebar;
