import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HashRouter, Routes, Route, Navigate, Outlet, useLocation } from "react-router-dom";
import { IPLockdownWrapper } from "./components/pos/IPLockdownWrapper";
import { useState, useEffect } from "react";
import { useAuth } from "./hooks/useAuth";
import { useUserRole } from "./hooks/useUserRole";
import LoginForm from "./components/auth/LoginForm";
import ResetPassword from "./components/auth/ResetPassword";
import MainLayout from "./components/layout/MainLayout";
import { WebsiteLayout } from "./components/website/WebsiteLayout";
import Homepage from "./pages/website/Homepage";
import AboutUs from "./pages/website/AboutUs";
import Services from "./pages/website/Services";
import WebsiteProperties from "./pages/website/Properties";
import Events from "./pages/website/Events";
import Contact from "./pages/website/Contact";
import FAQ from "./pages/website/FAQ";
import PrivacyPolicy from "./pages/website/PrivacyPolicy";
import PrivacyPolicyTest from "./pages/website/PrivacyPolicyTest";
import TermsConditions from "./pages/website/TermsConditions";
import CancellationPolicy from "./pages/website/CancellationPolicy";
import PreviewDesign from "./pages/website/PreviewDesign";
import Dashboard from "./pages/Dashboard";
import AdminDashboard from "./pages/AdminDashboard";
import AdminPanelLogin from "./pages/AdminPanelLogin";
import GuestDashboard from "./pages/GuestDashboard";
import ReceptionistDashboard from "./pages/ReceptionistDashboard";
import HousekeepingDashboard from "./pages/HousekeepingDashboard";
import Rooms from "./pages/Rooms";
import Bookings from "./pages/Bookings";
import Guests from "./pages/Guests";
import Housekeeping from "./pages/Housekeeping";
import Staff from "./pages/Staff";
import Restaurant from "./pages/Restaurant";
import Payments from "./pages/Payments";
import Reports from "./pages/Reports";
import Tasks from "./pages/Tasks";
import Profile from "./pages/Profile";
import Maintenance from "./pages/Maintenance";
import GuestCRM from "./pages/GuestCRM";
import MultiProperty from "./pages/MultiProperty";
import OTAManager from "./pages/OTAManager";
import ContactMessages from "./pages/ContactMessages";
import NotFound from "./pages/NotFound";
import ContentManager from "./components/admin/ContentManager";
import { ProtectedPage } from "./components/ProtectedPage";
import { PermissionGuard } from "./components/PermissionGuard";
import { FEATURE_FLAGS } from "./utils/featureFlags";
import { ModalProvider } from "./contexts/ModalContext";
import POSLayout from "./components/pos/POSLayout";
import AdminOnlyRoute from "./components/admin/AdminOnlyRoute";
import AdminLayout from "./components/admin/AdminLayout";
// import { useSessionPersistence } from "./hooks/useSessionPersistence";
import { NotificationProvider } from "./components/NotificationProvider";
import { ImportProgressProvider } from "./contexts/ImportProgressContext";

// Master Tables
import Properties from "./pages/master/Properties";
import MasterProperties from "./pages/master/MasterProperties";
import RoomTypes from "./pages/master/RoomTypes";
import Amenities from "./pages/master/Amenities";
import MasterRooms from "./pages/master/Rooms";
import CelebrationEvents from "./pages/master/CelebrationEvents";
import DailyRoomRates from "./pages/master/DailyRoomRates";
import RoomTypeMaster from "./pages/master/RoomTypeMaster";
import MasterTablesView from "./pages/master/MasterTablesView";
import Roles from "./pages/master/Roles";
import Permissions from "./pages/master/Permissions";
import NotesMaster from "./pages/pos/NotesMaster";
import Users from "./pages/master/Users";
import CompanySettings from "./pages/CompanySettings";
// import SocketDebug from "./pages/debug/SocketDebug";


// POS Pages
import {
  Restaurants,
  POSLogin,
  SyncCodePage,
  RestaurantSelect,
  SetupWizard,
  POSTerminal,
  POSOrders,
  POSKOTs,
  POSKitchen,
  KitchenDepartments,
  POSBilling,
  POSReports,
  POSUsers,
  POSPrinters,
  POSSettings,
  POSCoupons,
  TablesManagement,
  TablesQuickSetup,
  TablesView,
  MenuManagement,
  PrintTemplates,
  POSLiveView,
  PrinterAgentDownload,
} from "./pages/pos";
import RestaurantAnalytics from "./pages/pos/RestaurantAnalytics";
import RestaurantAnalyticsDashboard from "./pages/RestaurantAnalyticsDashboard";
import DepartmentAssignment from "./pages/pos/DepartmentAssignment";
import TableAssignmentPage from "./pages/pos/TableAssignmentPage";
// import BulkBillImport from "./pages/pos/BulkBillImport";
import LeadsManagement from "./pages/LeadsManagement";
import PropertyBookings from "./pages/PropertyBookings";
import CreateBooking from "./pages/CreateBooking";
import CreateInvoice from "./pages/CreateInvoice";
import BookingCalendar from "./pages/BookingCalendar";
import CustomBookingCalendar from "./components/CustomBookingCalendar";
import Billing from "./pages/Billing";
import Customers from "./pages/Customers";
import CustomerView from "./pages/CustomerView";
import RoomBooking from "./pages/RoomBooking";
import RoomBookings from "./pages/RoomBookings";
import RoomBookingsList from "./pages/RoomBookingsList";
import CreateRoomBooking from "./pages/CreateRoomBooking";
import CreateRoomInvoice from "./pages/CreateRoomInvoice";
import UpdatePayment from "./pages/UpdatePayment";
import PropertyAvailability from "./pages/PropertyAvailability";
import BookingView from "./pages/BookingView";
import RoomBookingView from "./pages/RoomBookingView";
import HelpDesk from "./pages/HelpDesk";
import {
  InventoryDashboard,
  StockPurchase,
  RawMaterialEntry,
  UnitMaster,
  ItemRecipesMaster,
  SupplierMaster,
  AddStock,
  AssignStock,
  LowStockList,
  InventoryReports,
  LowStockReport,
  CurrentStockReport,
  PurchaseReport,
  StockAssignmentReport,
  RawMaterialWiseReport,
  RunningStockStatementReport,
} from "./pages/pos/inventory";

// Online Booking Module Pages
import CustomerLogin from "./modules/online-booking/pages/CustomerLogin";
import PropertyDetails from "./modules/online-booking/pages/PropertyDetails";
import BookingForm from "./modules/online-booking/pages/BookingForm";
import Cart from "./modules/online-booking/pages/Cart";
import Payment from "./modules/online-booking/pages/Payment";
import BookingSuccess from "./modules/online-booking/pages/BookingSuccess";
import MyBookings from "./modules/online-booking/pages/MyBookings";
import CustomerProfile from "./modules/online-booking/pages/CustomerProfile";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      refetchOnMount: false,
      refetchOnReconnect: false,
      staleTime: 5 * 60 * 1000, // 5 minutes
      gcTime: 10 * 60 * 1000, // 10 minutes
    },
  },
});

import { useKeyboardShortcuts } from "./hooks/useKeyboardShortcuts";

// Helper component to use the navigation hook within BrowserRouter
const KeyboardShortcutsHandler = () => {
  useKeyboardShortcuts();
  return null;
};

const App = () => {

  const { user, loading, signOut } = useAuth();
  const { roleName, loading: roleLoading } = useUserRole();
  const [userRole, setUserRole] = useState<string>(() => {
    // Initialize from localStorage or sessionStorage
    return localStorage.getItem("hotel-role") || "";
  });

  // useSessionPersistence(userRole);

  // Set default role for authenticated users
  useEffect(() => {
    if (user?.email && !userRole) {
      const role = roleName || "hotel-manager";
      setUserRole(role);
      localStorage.setItem("hotel-role", role);
    } else if (!user?.email) {
      setUserRole("");
      localStorage.removeItem("hotel-role");
      sessionStorage.removeItem("app-state");
    }
  }, [user, userRole, roleName]);

  const handleLogin = (email: string, role: string) => {
    // Authentication is handled by Supabase, just set the role
    setUserRole(role);
    localStorage.setItem("hotel-role", role);
  };

  const handleLogout = async () => {
    await signOut();
    setUserRole("");
    localStorage.removeItem("hotel-role");
  };

  const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
    const location = useLocation();
    if (loading) {
      return (
        <div className="flex items-center justify-center min-h-screen">
          Loading...
        </div>
      );
    }
    return user ? children : <Navigate to="/admin" replace />;
  };

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <ImportProgressProvider>
          <ModalProvider>
            <NotificationProvider isAdminPanel={!!user}>
              <Toaster />
              <Sonner />
              <HashRouter>
                <KeyboardShortcutsHandler />
                <Routes>
                  {/* Public Website Routes */}
                  <Route
                    path="/"
                    element={<Navigate to="/pos/login" replace />}
                  />
                  <Route
                    path="/about"
                    element={
                      <ProtectedPage flagKey={FEATURE_FLAGS.PAGE_ABOUT_VISIBLE}>
                        <WebsiteLayout>
                          <AboutUs />
                        </WebsiteLayout>
                      </ProtectedPage>
                    }
                  />
                  <Route
                    path="/services"
                    element={
                      <ProtectedPage
                        flagKey={FEATURE_FLAGS.PAGE_SERVICES_VISIBLE}
                      >
                        <WebsiteLayout>
                          <Services />
                        </WebsiteLayout>
                      </ProtectedPage>
                    }
                  />
                  <Route
                    path="/properties"
                    element={
                      <ProtectedPage
                        flagKey={FEATURE_FLAGS.PAGE_PROPERTIES_VISIBLE}
                      >
                        <WebsiteLayout>
                          <WebsiteProperties />
                        </WebsiteLayout>
                      </ProtectedPage>
                    }
                  />
                  <Route
                    path="/events"
                    element={
                      <ProtectedPage flagKey={FEATURE_FLAGS.PAGE_EVENTS_VISIBLE}>
                        <WebsiteLayout>
                          <Events />
                        </WebsiteLayout>
                      </ProtectedPage>
                    }
                  />
                  <Route
                    path="/contact"
                    element={
                      <WebsiteLayout>
                        <Contact />
                      </WebsiteLayout>
                    }
                  />
                  <Route
                    path="/faq"
                    element={
                      <WebsiteLayout>
                        <FAQ />
                      </WebsiteLayout>
                    }
                  />
                  <Route
                    path="/privacy-policy"
                    element={
                      <WebsiteLayout>
                        <PrivacyPolicy />
                      </WebsiteLayout>
                    }
                  />
                  <Route
                    path="/terms-conditions"
                    element={
                      <WebsiteLayout>
                        <TermsConditions />
                      </WebsiteLayout>
                    }
                  />
                  <Route
                    path="/cancellation-policy"
                    element={
                      <WebsiteLayout>
                        <CancellationPolicy />
                      </WebsiteLayout>
                    }
                  />
                  <Route path="/privacy-test" element={<PrivacyPolicyTest />} />
                  <Route path="/preview" element={<PreviewDesign />} />

                  {/* Online Booking Module Routes */}
                  <Route path="/customer-login" element={<WebsiteLayout><CustomerLogin /></WebsiteLayout>} />
                  <Route path="/property/:id" element={<WebsiteLayout><PropertyDetails /></WebsiteLayout>} />
                  <Route path="/booking-form" element={<WebsiteLayout><BookingForm /></WebsiteLayout>} />
                  <Route path="/cart" element={<WebsiteLayout><Cart /></WebsiteLayout>} />
                  <Route path="/payment" element={<WebsiteLayout><Payment /></WebsiteLayout>} />
                  <Route path="/booking-success" element={<WebsiteLayout><BookingSuccess /></WebsiteLayout>} />
                  <Route path="/my-bookings" element={<WebsiteLayout><MyBookings /></WebsiteLayout>} />
                  <Route path="/customer-profile" element={<WebsiteLayout><CustomerProfile /></WebsiteLayout>} />

                  {/* Admin Login Route */}
                  <Route
                    path="/admin"
                    element={
                      loading ? (
                        <div className="flex items-center justify-center min-h-screen">
                          Loading...
                        </div>
                      ) : user ? (
                        <Navigate to="/dashboard" replace />
                      ) : (
                        <LoginForm onLogin={handleLogin} disallowAdmin />
                      )
                    }
                  />
                  <Route
                    path="/admin-panel/login"
                    element={
                      loading || roleLoading ? (
                        <div className="flex items-center justify-center min-h-screen">
                          Loading...
                        </div>
                      ) : user && !roleName ? (
                        <div className="flex items-center justify-center min-h-screen">
                          Loading...
                        </div>
                      ) : user && roleName === "admin" ? (
                        <Navigate to="/admin/dashboard" replace />
                      ) : (
                        <AdminPanelLogin onLogin={handleLogin} />
                      )
                    }
                  />

                  {/* Reset Password Route */}
                  <Route path="/reset-password" element={<ResetPassword />} />

                  {/* Protected Admin Routes */}
                  <Route
                    path="/dashboard"
                    element={
                      <ProtectedRoute>
                          <MainLayout userRole={userRole} onLogout={handleLogout}>
                            {userRole === "guest" ? (
                              <GuestDashboard />
                            ) : userRole === "receptionist" ? (
                              <ReceptionistDashboard />
                            ) : userRole === "housekeeping" ? (
                              <HousekeepingDashboard />
                            ) : (
                              <Dashboard userRole={userRole} />
                            )}
                          </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/admin/dashboard"
                    element={
                      <AdminOnlyRoute>
                        <AdminLayout onLogout={handleLogout}>
                          <AdminDashboard />
                        </AdminLayout>
                      </AdminOnlyRoute>
                    }
                  />
                  <Route
                    path="/admin/reports"
                    element={
                      <AdminOnlyRoute>
                        <AdminLayout onLogout={handleLogout}>
                          <Reports />
                        </AdminLayout>
                      </AdminOnlyRoute>
                    }
                  />
                  <Route
                    path="/admin/restaurant-analytics"
                    element={
                      <AdminOnlyRoute>
                        <AdminLayout onLogout={handleLogout}>
                          <RestaurantAnalyticsDashboard />
                        </AdminLayout>
                      </AdminOnlyRoute>
                    }
                  />
                  <Route
                    path="/restaurant-analytics"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <RestaurantAnalyticsDashboard />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/rooms"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <Rooms />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/bookings"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <Bookings />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/guests"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <Guests />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/housekeeping"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <Housekeeping />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/tasks"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <Tasks />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/staff"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <Staff />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/maintenance"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <Maintenance />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/guest-crm"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <GuestCRM />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/multi-property"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <MultiProperty />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/ota-manager"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <OTAManager />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/restaurant"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <Restaurant />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/reports"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <Reports />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/payments"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <Payments />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/leads"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <LeadsManagement />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/property-bookings"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <PropertyBookings />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/property-availability"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <PropertyAvailability />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/create-booking"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <CreateBooking />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/booking-view/:id"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <BookingView />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/room-booking"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <RoomBooking />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/room-bookings"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <RoomBookings />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/room-bookings-list"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <RoomBookingsList />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/room-booking-view/:id"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <RoomBookingView />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/create-room-booking"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <CreateRoomBooking />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/create-room-invoice"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <CreateRoomInvoice />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/create-invoice"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <CreateInvoice />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/update-payment"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <UpdatePayment />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/booking-calendar"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <CustomBookingCalendar />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  {/* <Route
                path="/billing"
                element={
                  <ProtectedRoute>
                    <MainLayout userRole={userRole} onLogout={handleLogout}>
                      <Billing />
                    </MainLayout>
                  </ProtectedRoute>
                }
              /> */}
                  <Route
                    path="/customers"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <Customers />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/customers/:id"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <CustomerView />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/contact-messages"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <ContactMessages />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/profile"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <Profile />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/website-management"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <ContentManager />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />

                  {/* Master Tables Routes */}
                  <Route
                    path="/master"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <MasterTablesView />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/master/properties"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <Properties />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/master/master-properties"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <MasterProperties />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/master/room-type-master"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <RoomTypeMaster />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/master/room-types"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <RoomTypes />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/master/daily-rates"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <DailyRoomRates />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/master/amenities"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <Amenities />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/master/rooms"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <MasterRooms />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/master/celebration-events"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <CelebrationEvents />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/master/roles"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <Roles />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/master/permissions"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <Permissions />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />

                  <Route
                    path="/users"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <Users />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/company-settings"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <CompanySettings />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/help"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <HelpDesk />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />

                  {/* POS Routes - Separate Login System */}
                  <Route path="/pos/login" element={<POSLogin />} />

                  {/* Protected POS Routes with Global IP Check */}
                  <Route element={<IPLockdownWrapper><Outlet /></IPLockdownWrapper>}>
                    {/* Pages WITHOUT POSLayout */}
                    <Route path="/pos/sync-code" element={<SyncCodePage />} />
                    <Route path="/pos/select-restaurant" element={<RestaurantSelect />} />
                    <Route path="/pos/setup/:id" element={<SetupWizard />} />

                    {/* Pages WITH shared POSLayout (stays mounted across navigation) */}
                    <Route element={<POSLayout><Outlet /></POSLayout>}>
                      <Route path="/pos/terminal" element={<POSTerminal />} />
                      <Route path="/pos/orders" element={<POSOrders />} />
                      <Route path="/pos/kots" element={<POSKOTs />} />
                      <Route path="/pos/kitchen" element={<POSKitchen />} />
                      <Route path="/pos/kitchen/departments" element={<KitchenDepartments />} />
                      <Route path="/pos/tables" element={<TablesManagement />} />
                      <Route path="/pos/tables/view" element={<TablesView />} />
                      <Route path="/pos/tables/quick-setup" element={<TablesQuickSetup />} />
                      <Route path="/pos/tables/quick-setup/:areaId" element={<TablesQuickSetup />} />
                      <Route path="/pos/restaurant-analytics" element={<RestaurantAnalytics />} />
                      <Route path="/pos/menu" element={<MenuManagement />} />
                      <Route path="/pos/department-assignment" element={<DepartmentAssignment />} />
                      <Route path="/pos/billing" element={<POSBilling />} />
                      <Route path="/pos/reports" element={<POSReports />} />
                      <Route path="/pos/users" element={<POSUsers />} />
                      <Route path="/pos/printers" element={<POSPrinters />} />
                      <Route path="/pos/table-assignment" element={<TableAssignmentPage />} />
                      <Route path="/pos/printer-agent-download" element={<PrinterAgentDownload />} />
                      <Route path="/pos/print-templates" element={<PrintTemplates />} />
                      <Route path="/pos/settings" element={<POSSettings />} />
                      <Route path="/pos/coupons" element={<POSCoupons />} />
                      <Route path="/pos/live-view" element={<POSLiveView />} />
                      <Route path="/pos/notes" element={<NotesMaster />} />
                      <Route path="/pos/inventory" element={<InventoryDashboard />} />
                      <Route path="/pos/inventory/purchase" element={<StockPurchase />} />
                      <Route path="/pos/inventory/raw-materials" element={<RawMaterialEntry />} />
                      <Route path="/pos/inventory/units" element={<UnitMaster />} />
                      <Route path="/pos/inventory/recipes" element={<ItemRecipesMaster />} />
                      <Route path="/pos/inventory/suppliers" element={<SupplierMaster />} />
                      <Route path="/pos/inventory/stock/add" element={<AddStock />} />
                      <Route path="/pos/inventory/stock/assign" element={<AssignStock />} />
                      <Route path="/pos/inventory/stock/low" element={<LowStockList />} />
                      <Route path="/pos/inventory/reports" element={<InventoryReports />} />
                      <Route path="/pos/inventory/reports/low-stock" element={<LowStockReport />} />
                      <Route path="/pos/inventory/reports/current-stock" element={<CurrentStockReport />} />
                      <Route path="/pos/inventory/reports/purchase" element={<PurchaseReport />} />
                      <Route path="/pos/inventory/reports/stock-assignments" element={<StockAssignmentReport />} />
                      <Route path="/pos/inventory/reports/raw-materials" element={<RawMaterialWiseReport />} />
                      <Route path="/pos/inventory/reports/running-stock-statement" element={<RunningStockStatementReport />} />
                    </Route>
                  </Route>
                  {/* <Route path="/socket-debug" element={<SocketDebug />} /> */}
                  {/* <Route path="/pos/bulk-import" element={<BulkBillImport />} /> */}



                  <Route
                    path="/pos/restaurants"
                    element={
                      <ProtectedRoute>
                        <MainLayout userRole={userRole} onLogout={handleLogout}>
                          <Restaurants />
                        </MainLayout>
                      </ProtectedRoute>
                    }
                  />

                  <Route path="*" element={<NotFound />} />
                </Routes>
              </HashRouter>
            </NotificationProvider>
          </ModalProvider>
        </ImportProgressProvider>
      </TooltipProvider>
    </QueryClientProvider>
  );
};

export default App;
