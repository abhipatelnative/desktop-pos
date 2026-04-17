import React, { useState, useEffect, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Menu, X, Phone, Mail, ShoppingCart, User, LogIn, LogOut, Calendar } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useFeatureFlags } from "@/hooks/useFeatureFlags";
import { FEATURE_FLAGS } from "@/utils/featureFlags";
import { getCartItemCount } from "@/modules/online-booking/utils/cart";
import { useScrollToTop } from "@/hooks/useScrollToTop";
import ScrollToTop from "@/components/ui/ScrollToTop";
import { motion, AnimatePresence } from "framer-motion";

interface CompanySetting {
  setting_key: string;
  setting_value: string;
  setting_type: string;
  category: string;
}

interface Service {
  id: string;
  title: string;
  description: string;
  icon: string;
  display_order: number;
  is_active: boolean;
}

interface WebsiteLayoutProps {
  children: React.ReactNode;
}

interface Customer {
  id: string;
  name: string;
  email: string;
  contact: string;
}

export const WebsiteLayout: React.FC<WebsiteLayoutProps> = ({ children }) => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [settings, setSettings] = useState<CompanySetting[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [cartCount, setCartCount] = useState(0);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const { isEnabled } = useFeatureFlags();
  useScrollToTop();

  useEffect(() => {
    fetchSettings();
    fetchServices();
    loadCustomerSession();
    updateCartCount();

    // Set up interval to check for session/cart updates
    const interval = setInterval(() => {
      loadCustomerSession();
      updateCartCount();
    }, 1000);

    // Listen for custom login event
    const handleLoginEvent = () => {
      loadCustomerSession();
      updateCartCount();
      navigate("/");
    };
    window.addEventListener("customer-login", handleLoginEvent);

    // Click outside listener for profile menu
    const handleClickOutside = (event: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target as Node)) {
        setIsProfileMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      clearInterval(interval);
      window.removeEventListener("customer-login", handleLoginEvent);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [location.pathname]);

  const updateCartCount = async () => {
    try {
      const count = await getCartItemCount();
      setCartCount(count);
    } catch (error) {
      console.error("Error updating cart count:", error);
    }
  };

  const loadCustomerSession = () => {
    const sessionStr = localStorage.getItem("customer_session");
    if (sessionStr) {
      try {
        setCustomer(JSON.parse(sessionStr));
      } catch (e) {
        setCustomer(null);
      }
    } else {
      setCustomer(null);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("customer_session");
    // Also clear cart if needed, though getCartItemCount handles missing session
    localStorage.removeItem("property_cart");
    setCustomer(null);
    setCartCount(0);
    setIsProfileMenuOpen(false);
    navigate("/");
  };

  const fetchSettings = async () => {
    try {
      const { data, error } = await supabase
        .from("company_settings")
        .select("setting_key, setting_value, setting_type, category")
        .eq("is_active", true)
        .eq("is_deleted", false);

      if (error) throw error;
      setSettings(data || []);
    } catch (error) {
      console.error("Error fetching settings:", error);
    }
  };

  const fetchServices = async () => {
    try {
      const { data } = await supabase
        .from("services")
        .select("*")
        .eq("is_active", true)
        .order("display_order");

      setServices(data || []);
    } catch (error) {
      console.error("Error fetching services:", error);
    }
  };

  const getSetting = (key: string, defaultValue: string = "") => {
    const setting = settings.find((s) => s.setting_key === key);
    return setting?.setting_value || defaultValue;
  };

  const navigation = [
    { name: "Home", href: "/" },
    {
      name: "About Us",
      href: "/about",
      flag: FEATURE_FLAGS.PAGE_ABOUT_VISIBLE,
    },
    {
      name: "Services",
      href: "/services",
      flag: FEATURE_FLAGS.PAGE_SERVICES_VISIBLE,
    },
    {
      name: "Properties",
      href: "/properties",
      flag: FEATURE_FLAGS.PAGE_PROPERTIES_VISIBLE,
    },
    {
      name: "Events & Venues",
      href: "/events",
      flag: FEATURE_FLAGS.PAGE_EVENTS_VISIBLE,
    },
    {
      name: "FAQS",
      href: "/faq",
      flag: FEATURE_FLAGS.PAGE_EVENTS_VISIBLE,
    },
    { name: "Contact", href: "/contact" },
  ].filter((item) => !item.flag || isEnabled(item.flag));

  const isActive = (path: string) => location.pathname === path;

  return (
    <div className="min-h-screen bg-background overflow-hidden">
      {/* Modern Floating Navbar */}
      <motion.nav
        initial={{ y: -100, opacity: 0, x: "-50%" }}
        animate={{ y: 0, opacity: 1, x: "-50%" }}
        transition={{ duration: 0.6, ease: [0.25, 0.46, 0.45, 0.94] }}
        className="fixed top-1 sm:top-2 left-1/2 z-50 transition-all duration-500 w-[96%] xs:w-[94%] sm:w-[90%] md:w-[85%] laptop-sm:w-[75%] laptop:w-[70%] xl:w-[60%]"
        style={{ transform: "translateX(-50%)" }}
      >
        <motion.div
          whileHover={{ scale: 1.01 }}
          transition={{ duration: 0.2, ease: "easeInOut" }}
          className="relative bg-[#1e2a23] backdrop-blur-xl border border-white/20 rounded-2xl shadow-2xl"
        >
          {/* Gradient Border Effect */}
          <div className="absolute inset-0 bg-gradient-to-r from-[#81928d]/20 via-[#81928d]/10 to-[#81928d]/20 rounded-2xl blur-sm opacity-50"></div>

          <div className="relative px-3 sm:px-4 md:px-6 py-2.5 sm:py-3 md:py-1">
            <div className="flex items-center justify-between gap-2 sm:gap-4">
              {/* Logo */}
              <Link
                to="/"
                className="flex items-center space-x-2 sm:space-x-3 flex-shrink-0"
              >
                <div className="flex items-center justify-center h-14 sm:h-14 md:h-14 laptop:h-18">
                  <img
                    src="/logo1.png"
                    alt="Meadow De Jalsa"
                    className="h-full w-auto rounded-full object-contain"
                  />
                </div>
              </Link>
              {/* Desktop Navigation */}
              <div className="hidden laptop-sm:flex items-center space-x-1 flex-1 justify-center">
                {navigation.map((item, index) => (
                  <motion.div
                    key={item.name}
                    initial={{ y: -10, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{
                      delay: index * 0.05,
                      duration: 0.3,
                      ease: "easeOut",
                    }}
                  >
                    <Link
                      to={item.href}
                      className="relative px-3 laptop:px-4 py-2 text-xs laptop:text-sm font-medium text-white hover:text-[#81928d] transition-all duration-300 rounded-xl group overflow-hidden"
                    >
                      <span className="relative z-10">{item.name}</span>
                      <div className="absolute inset-0 bg-gradient-to-r from-[#81928d]/10 to-[#81928d]/10 opacity-0 group-hover:opacity-100 transition-opacity duration-300 rounded-xl"></div>
                      <div className="absolute bottom-0 left-0 w-0 h-0.5 bg-gradient-to-r from-[#81928d] to-[#81928d] group-hover:w-full transition-all duration-300"></div>
                    </Link>
                  </motion.div>
                ))}
              </div>

              {/* Online Reservations Icons */}
              {isEnabled(FEATURE_FLAGS.ONLINE_RESERVATIONS) && (
                <div className="hidden laptop-sm:flex items-center space-x-2 mr-2">
                  {/* Cart Icon */}
                  <motion.button
                    whileHover={{ scale: 1.1 }}
                    whileTap={{ scale: 0.9 }}
                    onClick={() => navigate("/cart")}
                    className="relative p-2 rounded-full bg-white/10 hover:bg-[#81928d]/20 text-white hover:text-[#81928d] transition-all duration-300 group"
                    title="View Cart"
                  >
                    <ShoppingCart size={18} className="transition-colors" />
                    {cartCount > 0 && (
                      <span className="absolute -top-1 -right-1 bg-emerald-500 text-white text-[10px] font-bold h-4 w-4 rounded-full flex items-center justify-center border-2 border-[#1e2a23]">
                        {cartCount}
                      </span>
                    )}
                  </motion.button>

                  {/* Profile/Login Icon */}
                  <div className="relative" ref={profileMenuRef}>
                    {customer ? (
                      <motion.button
                        whileHover={{ scale: 1.1 }}
                        whileTap={{ scale: 0.9 }}
                        onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
                        className="p-2 rounded-full bg-white/10 hover:bg-[#81928d]/20 text-white hover:text-[#81928d] transition-all duration-300 group flex items-center gap-2"
                        title="My Account"
                      >
                        <User size={18} className="transition-colors" />
                      </motion.button>
                    ) : (
                      <motion.button
                        whileHover={{ scale: 1.1 }}
                        whileTap={{ scale: 0.9 }}
                        onClick={() => navigate("/customer-login")}
                        className="p-2 rounded-full bg-white/10 hover:bg-[#81928d]/20 text-white hover:text-[#81928d] transition-all duration-300 group"
                        title="Login"
                      >
                        <LogIn size={18} className="transition-colors" />
                      </motion.button>
                    )}

                    {/* Desktop Profile Dropdown */}
                    <AnimatePresence>
                      {isProfileMenuOpen && customer && (
                        <motion.div
                          initial={{ opacity: 0, y: 10, scale: 0.95 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 10, scale: 0.95 }}
                          transition={{ duration: 0.2 }}
                          className="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-2xl border border-gray-100 py-2 z-[60] overflow-hidden"
                        >
                          <div className="px-4 py-3 border-b border-gray-50 bg-gray-50/50">
                            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Welcome</p>
                            <p className="text-sm font-bold text-gray-900 truncate">{customer.name}</p>
                            <p className="text-[11px] text-gray-500 truncate">{customer.email}</p>
                          </div>
                          <div className="p-1">
                            <button
                              onClick={() => { navigate("/customer-profile"); setIsProfileMenuOpen(false); }}
                              className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-700 hover:bg-emerald-50 hover:text-emerald-700 transition-colors rounded-lg"
                            >
                              <User size={16} />
                              My Profile
                            </button>
                            <button
                              onClick={() => { navigate("/my-bookings"); setIsProfileMenuOpen(false); }}
                              className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-700 hover:bg-emerald-50 hover:text-emerald-700 transition-colors rounded-lg"
                            >
                              <Calendar size={16} />
                              My Bookings
                            </button>
                            <div className="h-px bg-gray-100 my-1 mx-2" />
                            <button
                              onClick={handleLogout}
                              className="w-full flex items-center gap-3 px-3 py-2 text-sm text-red-600 hover:bg-red-50 transition-colors rounded-lg"
                            >
                              <LogOut size={16} />
                              Logout
                            </button>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              )}

              {/* Contact Icons */}
              <motion.div
                initial={{ x: 20, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ delay: 0.3, duration: 0.3, ease: "easeOut" }}
                className="hidden laptop-sm:flex items-center space-x-2"
              >
                {getSetting("phone_primary") && (
                  <motion.button
                    whileHover={{ scale: 1.1 }}
                    whileTap={{ scale: 0.9 }}
                    onClick={() => window.open(`tel:${getSetting("phone_primary")}`, '_self')}
                    className="p-2 rounded-full bg-white/10 hover:bg-[#81928d]/20 text-white hover:text-[#81928d] transition-all duration-300 group"
                    title={`Call ${getSetting("phone_primary")}`}
                  >
                    <Phone size={16} className="transition-colors" />
                  </motion.button>
                )}
                {getSetting("email_primary") && (
                  <motion.button
                    whileHover={{ scale: 1.1 }}
                    whileTap={{ scale: 0.9 }}
                    onClick={() => window.open(`mailto:${getSetting("email_primary")}`, '_self')}
                    className="p-2 rounded-full bg-white/10 hover:bg-[#81928d]/20 text-white hover:text-[#81928d] transition-all duration-300 group"
                    title={`Email ${getSetting("email_primary")}`}
                  >
                    <Mail size={16} className="transition-colors" />
                  </motion.button>
                )}
              </motion.div>



              {/* Mobile Menu Button */}
              <motion.button
                whileTap={{ scale: 0.9 }}
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                className="laptop-sm:hidden p-2 rounded-xl hover:bg-white/10 transition-all duration-300 group flex-shrink-0 min-w-[40px] min-h-[40px] flex items-center justify-center"
              >
                <AnimatePresence mode="wait">
                  {isMobileMenuOpen ? (
                    <motion.div
                      key="close"
                      initial={{ rotate: -90, opacity: 0 }}
                      animate={{ rotate: 0, opacity: 1 }}
                      exit={{ rotate: 90, opacity: 0 }}
                      transition={{ duration: 0.2 }}
                    >
                      <X
                        size={18}
                        className="text-white group-hover:text-[#81928d] transition-colors"
                      />
                    </motion.div>
                  ) : (
                    <motion.div
                      key="menu"
                      initial={{ rotate: 90, opacity: 0 }}
                      animate={{ rotate: 0, opacity: 1 }}
                      exit={{ rotate: -90, opacity: 0 }}
                      transition={{ duration: 0.2 }}
                    >
                      <Menu
                        size={18}
                        className="text-white group-hover:text-[#81928d] transition-colors"
                      />
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.button>
            </div>
          </div>
        </motion.div>

        {/* Mobile Menu */}
        <AnimatePresence>
          {isMobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, y: -10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.98 }}
              transition={{ duration: 0.2, ease: "easeInOut" }}
              className="laptop-sm:hidden absolute top-full left-0 right-0 mt-1 sm:mt-2 bg-white/95 backdrop-blur-xl border border-white/20 rounded-2xl shadow-2xl overflow-hidden z-50"
            >
              <div className="p-3 sm:p-4 md:p-6">
                <div className="flex flex-col space-y-1 sm:space-y-2">
                  {navigation.map((item, index) => (
                    <motion.div
                      key={item.name}
                      initial={{ x: -10, opacity: 0 }}
                      animate={{ x: 0, opacity: 1 }}
                      transition={{
                        delay: index * 0.03,
                        duration: 0.2,
                        ease: "easeOut",
                      }}
                    >
                      <Link
                        to={item.href}
                        onClick={() => setIsMobileMenuOpen(false)}
                        className="text-left text-gray-700 hover:text-[#81928d] hover:bg-gradient-to-r hover:from-[#81928d]/5 hover:to-[#81928d]/5 transition-all duration-300 py-2.5 sm:py-3 px-3 sm:px-4 rounded-xl font-medium group block text-sm sm:text-base"
                      >
                        <span className="relative z-10">{item.name}</span>
                      </Link>
                    </motion.div>
                  ))}

                  {/* Mobile Online Reservations Section */}
                  {isEnabled(FEATURE_FLAGS.ONLINE_RESERVATIONS) && (
                    <motion.div
                      initial={{ x: -10, opacity: 0 }}
                      animate={{ x: 0, opacity: 1 }}
                      transition={{ delay: navigation.length * 0.03, duration: 0.2 }}
                      className="pt-2"
                    >
                      <div className="px-3 sm:px-4 py-2 mb-2 bg-gray-50 rounded-xl">
                        {customer ? (
                          <>
                            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">My Account</p>
                            <p className="text-sm font-bold text-gray-900 truncate">{customer.name}</p>
                          </>
                        ) : (
                          <p className="text-sm font-medium text-gray-600">Discover more features</p>
                        )}
                      </div>

                      <div className="flex flex-col space-y-1">
                        <button
                          onClick={() => { navigate("/cart"); setIsMobileMenuOpen(false); }}
                          className="flex items-center gap-3 px-3 sm:px-4 py-2.5 sm:py-3 text-sm font-medium text-gray-700 hover:text-[#81928d] hover:bg-emerald-50 rounded-xl transition-all"
                        >
                          <div className="relative">
                            <ShoppingCart size={18} />
                            {cartCount > 0 && (
                              <span className="absolute -top-1 -right-1 bg-emerald-500 text-white text-[9px] font-bold h-3.5 w-3.5 rounded-full flex items-center justify-center">
                                {cartCount}
                              </span>
                            )}
                          </div>
                          My Cart
                        </button>

                        {customer ? (
                          <>
                            <button
                              onClick={() => { navigate("/customer-profile"); setIsMobileMenuOpen(false); }}
                              className="flex items-center gap-3 px-3 sm:px-4 py-2.5 sm:py-3 text-sm font-medium text-gray-700 hover:text-[#81928d] hover:bg-emerald-50 rounded-xl transition-all"
                            >
                              <User size={18} />
                              My Profile
                            </button>
                            <button
                              onClick={() => { navigate("/my-bookings"); setIsMobileMenuOpen(false); }}
                              className="flex items-center gap-3 px-3 sm:px-4 py-2.5 sm:py-3 text-sm font-medium text-gray-700 hover:text-[#81928d] hover:bg-emerald-50 rounded-xl transition-all"
                            >
                              <Calendar size={18} />
                              My Bookings
                            </button>
                            <button
                              onClick={handleLogout}
                              className="flex items-center gap-3 px-3 sm:px-4 py-2.5 sm:py-3 text-sm font-medium text-red-600 hover:bg-red-50 rounded-xl transition-all"
                            >
                              <LogOut size={18} />
                              Logout
                            </button>
                          </>
                        ) : (
                          <button
                            onClick={() => { navigate("/customer-login"); setIsMobileMenuOpen(false); }}
                            className="flex items-center gap-3 px-3 sm:px-4 py-2.5 sm:py-3 text-sm font-medium text-gray-700 hover:text-[#81928d] hover:bg-emerald-50 rounded-xl transition-all"
                          >
                            <LogIn size={18} />
                            Sign in to Book
                          </button>
                        )}
                      </div>
                    </motion.div>
                  )}
                  <motion.div
                    initial={{ x: -10, opacity: 0 }}
                    animate={{ x: 0, opacity: 1 }}
                    transition={{
                      delay: navigation.length * 0.03,
                      duration: 0.2,
                      ease: "easeOut",
                    }}
                    className="pt-3 sm:pt-4 border-t border-gray-200/50"
                  >
                    <div className="flex gap-3">
                      {getSetting("phone_primary") && (
                        <motion.button
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          onClick={() => window.open(`tel:${getSetting("phone_primary")}`, '_self')}
                          className="flex-1 flex items-center justify-center gap-2 bg-[#81928d] hover:bg-[#6d7d78] text-white px-4 py-2 rounded-full font-medium shadow-lg hover:shadow-xl transition-all duration-300"
                        >
                          <Phone size={16} />
                          Call
                        </motion.button>
                      )}
                      {getSetting("email_primary") && (
                        <motion.button
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          onClick={() => window.open(`mailto:${getSetting("email_primary")}`, '_self')}
                          className="flex-1 flex items-center justify-center gap-2 bg-[#81928d] hover:bg-[#6d7d78] text-white px-4 py-2 rounded-full font-medium shadow-lg hover:shadow-xl transition-all duration-300"
                        >
                          <Mail size={16} />
                          Email
                        </motion.button>
                      )}
                    </div>
                  </motion.div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.nav>

      {/* Add top padding to account for floating navbar */}
      <div className="">
        {/* Main Content */}
        <main className="flex-1">{children}</main>
      </div>

      {/* Footer */}
      <motion.footer
        initial={{ opacity: 0, y: 50 }}
        whileInView={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, ease: "easeOut" }}
        viewport={{ once: true, margin: "-100px" }}
        className="bg-secondary text-secondary-foreground"
      >
        <div className="container mx-auto px-4 py-12">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            {/* Brand Info */}
            <div className="space-y-4">
              <div className="flex items-center space-x-3">
                <img
                  src="/kogo.jpeg"
                  alt={getSetting("company_name", "Meadow De Jalsa")}
                  className="h-12 w-12 object-contain rounded-full"
                />
                <div>
                  <h3 className="text-lg font-bold">
                    {getSetting("company_name", "Meadow De Jalsa")}
                  </h3>
                  <p className="text-xs opacity-80">
                    {getSetting("company_tagline", "Luxury Stay & Events")}
                  </p>
                </div>
              </div>
              <p className="text-sm opacity-80">
                {getSetting(
                  "company_description",
                  "Experience luxury hospitality with our premium accommodations, world-class event venues, and exceptional service."
                )}
              </p>
            </div>

            {/* Quick Links */}
            <div>
              <h4 className="font-semibold mb-4">Quick Links</h4>
              <ul className="space-y-2 text-sm">
                {navigation.map((item) => (
                  <li key={item.name}>
                    <Link
                      to={item.href}
                      className="opacity-80 hover:opacity-100 transition-opacity"
                    >
                      {item.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            {/* Services */}
            <div>
              <h4 className="font-semibold mb-4">Our Services</h4>
              <ul className="space-y-2 text-sm opacity-80">
                {services.slice(0, 6).map((service) => (
                  <li key={service.id}>{service.title}</li>
                ))}
              </ul>
            </div>

            {/* Contact Info */}
            <div>
              <h4 className="font-semibold mb-4">Contact Info</h4>
              <div className="space-y-3 text-sm">
                {getSetting("address_full") && (
                  <div className="flex items-start space-x-3">
                    <svg
                      className="h-6 w-6 mt-0.5 opacity-80 flex-shrink-0"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                      strokeWidth={2}
                      style={{
                        filter: "none",
                        transform: "none",
                        backfaceVisibility: "hidden",
                      }}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"
                      />
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"
                      />
                    </svg>
                    <span className="opacity-80">
                      {getSetting(
                        "address_full",
                        "Bardoli–Vyara Highway, Bardoli"
                      )}
                    </span>
                  </div>
                )}
                {getSetting("phone_primary") && (
                  <div className="flex items-center space-x-3">
                    <svg
                      className="h-6 w-6 opacity-80 flex-shrink-0"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                      strokeWidth={2}
                      style={{
                        filter: "none",
                        transform: "none",
                        backfaceVisibility: "hidden",
                      }}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"
                      />
                    </svg>
                    <span className="opacity-80">
                      {getSetting("phone_primary")}
                    </span>
                  </div>
                )}
                {getSetting("email_primary") && (
                  <div className="flex items-center space-x-3">
                    <svg
                      className="h-6 w-6 opacity-80 flex-shrink-0"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                      strokeWidth={2}
                      style={{
                        filter: "none",
                        transform: "none",
                        backfaceVisibility: "hidden",
                      }}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M3 8l7.89 4.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
                      />
                    </svg>
                    <span className="opacity-80">
                      {getSetting("email_primary")}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="border-t border-secondary-foreground/20 mt-8 pt-8 text-center">
            <div className="flex flex-col md:flex-row justify-between items-center space-y-4 md:space-y-0">
              <p className="text-sm opacity-80">
                © {new Date().getFullYear()}{" "}
                {getSetting("company_name", "Meadow De Jalsa")}. All rights
                reserved.
              </p>
              <div className="flex space-x-6 text-sm">
                <Link
                  to="/privacy-policy"
                  className="opacity-80 hover:opacity-100 transition-opacity"
                >
                  Privacy Policy
                </Link>
                <Link
                  to="/terms-conditions"
                  className="opacity-80 hover:opacity-100 transition-opacity"
                >
                  Terms & Conditions
                </Link>
                <Link
                  to="/cancellation-policy"
                  className="opacity-80 hover:opacity-100 transition-opacity"
                >
                  Cancellation Policy
                </Link>
              </div>
            </div>
          </div>
        </div>
      </motion.footer>

      <ScrollToTop />
    </div>
  );
};
