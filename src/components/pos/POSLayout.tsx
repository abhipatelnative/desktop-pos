import React, { useState, useEffect, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
    LayoutDashboard,
    ChefHat,
    ShoppingCart,
    Receipt,
    Settings,
    LogOut,
    Menu,
    Users,
    BarChart3,
    Printer,
    Table,
    X,
    Store,
    ChevronDown,
    UtensilsCrossed,
    FileText,
    DollarSign,
    StickyNote,
    Upload,
    Eye,
    Download,
    Ticket,
    QrCode,
    TrendingUp,
    Package,
    Truck,
    Ruler,
    PackagePlus,
    Share2,
    AlertTriangle,
} from "lucide-react";
import { QRCodeSVG } from 'qrcode.react';
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { getUserRestaurants } from "@/services/posApi";
import { useSocket } from "@/contexts/SocketContext";
import { usePWAInstall } from "@/hooks/usePWAInstall";
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip";


interface POSLayoutProps {
    children: React.ReactNode;
}


interface MenuItem {
    id: string;
    label: string;
    icon: React.ElementType;
    path: string;
    badge?: number;
    module?: string; // Permission module name from database
}


interface Restaurant {
    id: string;
    name: string;
    code: string;
    type: string;
    city?: string;
    logo_url?: string;
    banner_url?: string;
    opens_at?: string;
    closes_at?: string;
    is_setup_complete: boolean;
}


interface POSUserRestaurant {
    restaurant_id: string;
    pos_role: string;
    restaurant: Restaurant;
}


const POSLayout: React.FC<POSLayoutProps> = ({ children }) => {
    const navigate = useNavigate();
    const location = useLocation();
    const { toast } = useToast();

    // Initialize all state from localStorage synchronously to prevent flash on remount
    const [restaurant, setRestaurant] = useState<any>(() => {
        try { return JSON.parse(localStorage.getItem("pos_current_restaurant") || "null"); } catch { return null; }
    });
    const [user, setUser] = useState<any>(() => {
        try { return JSON.parse(localStorage.getItem("pos_user") || "null"); } catch { return null; }
    });
    const [availableRestaurants, setAvailableRestaurants] = useState<POSUserRestaurant[]>(() => {
        try {
            const stored = localStorage.getItem("pos_restaurants");
            if (stored) {
                return JSON.parse(stored).map((r: any) => ({
                    restaurant_id: r.restaurant_id,
                    pos_role: r.pos_role,
                    restaurant: r.restaurant,
                })).filter((r: any) => r.restaurant);
            }
        } catch { }
        return [];
    });
    const [loadingRestaurants, setLoadingRestaurants] = useState(false);
    const [isMobile, setIsMobile] = useState(false);
    const [qrModalOpen, setQrModalOpen] = useState(false);
    const [userPermissions, setUserPermissions] = useState<string[]>(() => {
        try {
            const cached = JSON.parse(localStorage.getItem("pos_user_permissions") || "null");
            if (cached?.modules && cached.timestamp && Date.now() - cached.timestamp < 10 * 60 * 1000) {
                return cached.modules;
            }
        } catch { }
        return [];
    });
    const [canUpdateIp, setCanUpdateIp] = useState(false);
    const [inventoryOpen, setInventoryOpen] = useState(true);

    // Ref for smooth content fade-in on page transitions
    const contentRef = useRef<HTMLDivElement>(null);
    const prevPathRef = useRef(location.pathname);

    // Initialize sidebar state from localStorage or default based on screen size
    const getInitialSidebarState = () => {
        // Check if we have a stored preference
        const stored = localStorage.getItem('pos_sidebar_open');
        if (stored !== null) {
            return JSON.parse(stored);
        }
        // Default: open on desktop, closed on mobile
        return typeof window !== 'undefined' ? window.innerWidth >= 1024 : true;
    };

    const [sidebarOpen, setSidebarOpen] = useState(getInitialSidebarState);


    // Save sidebar state to localStorage when it changes
    React.useEffect(() => {
        localStorage.setItem('pos_sidebar_open', JSON.stringify(sidebarOpen));
    }, [sidebarOpen]);


    // Detect screen size and adjust sidebar state only on resize
    React.useEffect(() => {
        const checkScreenSize = () => {
            const mobile = window.innerWidth < 1024; // lg breakpoint
            const wasMobile = isMobile;
            setIsMobile(mobile);

            // Only auto-close on mobile if switching from desktop to mobile
            // Don't force open/close if already on same device type
            if (mobile && !wasMobile && sidebarOpen) {
                setSidebarOpen(false);
            }
        };


        // Set initial mobile state
        setIsMobile(window.innerWidth < 1024);

        window.addEventListener('resize', checkScreenSize);

        return () => window.removeEventListener('resize', checkScreenSize);
    }, []); // Remove sidebarOpen dependency to avoid infinite loops


    // Close sidebar on mobile when route changes (but keep desktop state)
    React.useEffect(() => {
        if (isMobile && sidebarOpen) {
            setSidebarOpen(false);
        }
    }, [location.pathname, isMobile]); // Add isMobile back but with proper dependency


    React.useEffect(() => {
        // Restaurant/user state already initialized from localStorage — no need to load again
        loadAvailableRestaurants();
        loadUserPermissions();
        loadIpUpdatePermission();

        // Prevent body scrolling when POS layout is active
        document.body.style.overflow = 'hidden';
        document.documentElement.style.overflow = 'hidden';

        return () => {
            // Restore body scrolling when component unmounts
            document.body.style.overflow = '';
            document.documentElement.style.overflow = '';
        };
    }, []);

    // Smooth content fade-in on route changes
    React.useEffect(() => {
        if (location.pathname !== prevPathRef.current) {
            prevPathRef.current = location.pathname;
            if (contentRef.current) {
                contentRef.current.style.opacity = '0';
                requestAnimationFrame(() => {
                    if (contentRef.current) {
                        contentRef.current.style.opacity = '1';
                    }
                });
            }
        }
    }, [location.pathname]);

    // Load can_update_ip permission from pos_users table
    const loadIpUpdatePermission = async () => {
        try {
            const storedRestaurants = localStorage.getItem("pos_restaurants");
            const currentRestaurant = localStorage.getItem("pos_current_restaurant");
            const storedPosUser = localStorage.getItem("pos_user");

            if (!storedRestaurants || !currentRestaurant || !storedPosUser) {
                console.log('🔐 IP Permission: Missing data, defaulting to false');
                setCanUpdateIp(false);
                return;
            }

            const current = JSON.parse(currentRestaurant);
            const posUser = JSON.parse(storedPosUser);
            const userId = posUser?.user_id || posUser?.id;

            if (!current?.id || !userId) {
                console.log('🔐 IP Permission: Incomplete session data', { currentId: current?.id, userId });
                setCanUpdateIp(false);
                return;
            }

            console.log('🔐 IP Permission: Checking database for:', { restaurantId: current.id, userId });

            // Get current user's pos_users record for this restaurant
            const { data: posUserData, error } = await supabase
                .from('pos_users')
                .select('can_update_ip, pos_role')
                .eq('restaurant_id', current.id)
                .eq('user_id', userId)
                .eq('is_deleted', false)
                .maybeSingle();

            if (error) {
                console.error('❌ Error loading IP permission:', error);
                setCanUpdateIp(false);
                return;
            }

            // Check can_update_ip OR if user is POS_ADMIN (always allowed)
            const hasPermission = posUserData?.can_update_ip === true ||
                posUserData?.pos_role === 'POS_ADMIN' ||
                posUserData?.pos_role === 'pos-admin';

            console.log('🔐 IP Permission:', hasPermission, { posUserData });
            setCanUpdateIp(hasPermission);

        } catch (error) {
            console.error('❌ Error loading IP permission:', error);
            setCanUpdateIp(false);
        }
    };

    // Load user permissions from database based on their POS role
    const loadUserPermissions = async () => {
        try {
            const storedRestaurants = localStorage.getItem("pos_restaurants");
            const currentRestaurant = localStorage.getItem("pos_current_restaurant");

            console.log('🔐 Loading POS Permissions...');

            // Check if we have cached permissions first
            const cachedPermissions = localStorage.getItem("pos_user_permissions");
            if (cachedPermissions) {
                const cached = JSON.parse(cachedPermissions);
                // Check if cache is still valid (10 minutes)
                if (cached.timestamp && Date.now() - cached.timestamp < 10 * 60 * 1000) {
                    console.log('   ✅ Using cached permissions:', cached.modules);
                    setUserPermissions(cached.modules);
                    return;
                }
            }

            if (!storedRestaurants || !currentRestaurant) {
                console.log('   ⚠️ No restaurant data found');
                setUserPermissions([]);
                localStorage.removeItem("pos_user_permissions");
                return;
            }

            const restaurants = JSON.parse(storedRestaurants);
            const current = JSON.parse(currentRestaurant);
            const userRestaurant = restaurants.find((r: any) => r.restaurant_id === current.id);
            let posRole = userRestaurant?.pos_role || "";

            console.log('   POS Role from user data:', posRole);

            // Handle different role name formats
            if (posRole === 'pos-admin') {
                posRole = 'POS_ADMIN';
            }

            if (!posRole) {
                console.log('   ⚠️ No POS role found');
                setUserPermissions([]);
                localStorage.removeItem("pos_user_permissions");
                return;
            }

            // Fetch role ID from database
            const { data: roleData, error: roleError } = await supabase
                .from('roles')
                .select('id')
                .eq('name', posRole)
                .maybeSingle();

            console.log('   Role lookup result:', roleData, roleError);

            if (roleError || !roleData) {
                console.log('   ⚠️ Role not found in database:', posRole);
                setUserPermissions([]);
                localStorage.removeItem("pos_user_permissions");
                return;
            }

            // Get permissions for this role from role_permissions table
            const { data: permData, error: permError } = await supabase
                .from('role_permissions')
                .select(`
                    permissions (
                        id,
                        name,
                        module,
                        can_view
                    )
                `)
                .eq('role_id', roleData.id)
                .eq('is_active', true)
                .eq('is_deleted', false);

            console.log('   Permissions from DB:', permData);

            if (permError) {
                console.log('   ❌ Error fetching permissions:', permError);
                setUserPermissions([]);
                localStorage.removeItem("pos_user_permissions");
                return;
            }

            if (!permData || permData.length === 0) {
                console.log('   ⚠️ No permissions assigned to role:', posRole);
                setUserPermissions([]);
                localStorage.removeItem("pos_user_permissions");
                return;
            }

            // Extract module names where can_view is true and module starts with 'pos_'
            let modules = permData
                .filter((rp: any) => rp.permissions?.can_view && rp.permissions?.module?.startsWith('pos_'))
                .map((rp: any) => rp.permissions.module);

            console.log('   ✅ Extracted POS modules:', modules);

            // If user is main app admin, also merge permissions from the "admin" role so pages assigned to admin show in POS
            try {
                const storedUser = localStorage.getItem("pos_user");
                if (storedUser) {
                    const parsed = JSON.parse(storedUser);
                    const isMainAppAdmin = parsed?.role === 'admin' || parsed?.is_admin === true;
                    if (isMainAppAdmin) {
                        const { data: adminRoleData } = await supabase.from('roles').select('id').eq('name', 'admin').maybeSingle();
                        if (adminRoleData?.id) {
                            const { data: adminPermData } = await supabase
                                .from('role_permissions')
                                .select(`permissions ( module, can_view )`)
                                .eq('role_id', adminRoleData.id)
                                .eq('is_active', true)
                                .eq('is_deleted', false);
                            const adminModules = (adminPermData || [])
                                .filter((rp: any) => rp.permissions?.can_view && rp.permissions?.module?.startsWith('pos_'))
                                .map((rp: any) => rp.permissions.module);
                            if (adminModules.length > 0) {
                                modules = [...new Set([...modules, ...adminModules])];
                                console.log('   ✅ Merged admin role POS modules:', adminModules);
                            }
                        }
                    }
                }
            } catch (_) { /* ignore */ }

            // Save to state
            setUserPermissions(modules);

            // Cache permissions in localStorage
            localStorage.setItem("pos_user_permissions", JSON.stringify({
                modules: modules,
                role: posRole,
                timestamp: Date.now()
            }));
            console.log('   💾 Permissions cached in localStorage');

        } catch (error) {
            console.error('❌ Error loading permissions:', error);
            setUserPermissions([]);
            localStorage.removeItem("pos_user_permissions");
        }
    };


    const loadRestaurantAndUser = () => {
        try {
            const storedRestaurant = localStorage.getItem("pos_current_restaurant");
            const storedUser = localStorage.getItem("pos_user");

            if (storedRestaurant) {
                setRestaurant(JSON.parse(storedRestaurant));
            }
            if (storedUser) {
                setUser(JSON.parse(storedUser));
            }
        } catch (error) {
            console.error("Error loading restaurant/user:", error);
        }
    };


    const loadAvailableRestaurants = async () => {
        try {
            setLoadingRestaurants(true);

            // Get current user
            const { data: { user }, error: userError } = await supabase.auth.getUser();

            if (userError || !user) {
                return;
            }


            // Try to get restaurants from localStorage first
            const storedRestaurants = localStorage.getItem("pos_restaurants");
            if (storedRestaurants) {
                try {
                    const restaurantsList = JSON.parse(storedRestaurants);
                    const transformed: POSUserRestaurant[] = restaurantsList.map((r: any) => ({
                        restaurant_id: r.restaurant_id,
                        pos_role: r.pos_role,
                        restaurant: r.restaurant,
                    })).filter((r: any) => r.restaurant);

                    setAvailableRestaurants(transformed);
                    return;
                } catch (e) {
                    console.warn('Error parsing stored restaurants:', e);
                }
            }


            // Fallback to API call
            const response = await getUserRestaurants(user.id);


            if (response.success && response.data) {
                const restaurantsList: POSUserRestaurant[] = response.data.map((r: any) => ({
                    restaurant_id: r.restaurant_id,
                    pos_role: r.pos_role,
                    restaurant: r.restaurant,
                }));

                setAvailableRestaurants(restaurantsList);
                localStorage.setItem("pos_restaurants", JSON.stringify(response.data));
            }
        } catch (error) {
            console.error("Error loading available restaurants:", error);
        } finally {
            setLoadingRestaurants(false);
        }
    };


    const { switchRestaurant } = useSocket();
    const { showInstallButton, showIOSHint, triggerInstall } = usePWAInstall();

    const handleRestaurantChange = async (restaurantId: string) => {
        try {
            const selectedRestaurant = availableRestaurants.find(
                r => r.restaurant_id === restaurantId
            );


            if (!selectedRestaurant) {
                toast({
                    title: "Error",
                    description: "Restaurant not found",
                    variant: "destructive",
                });
                return;
            }


            // Use switchRestaurant to inform SocketContext and connect immediately
            switchRestaurant(selectedRestaurant.restaurant as any);
            setRestaurant(selectedRestaurant.restaurant);

            // Clear permissions cache and reload (role might be different per restaurant)
            localStorage.removeItem("pos_user_permissions");
            loadUserPermissions();


            toast({
                title: "Restaurant Changed",
                description: `Switched to ${selectedRestaurant.restaurant.name}`,
            });


            // Navigate to dashboard (Tables View) to refresh context without full reload
            navigate("/pos/tables/view");
        } catch (error) {
            console.error("Error changing restaurant:", error);
            toast({
                title: "Error",
                description: "Failed to change restaurant",
                variant: "destructive",
            });
        }
    };


    // Define menu items with permission module names
    // Module names match the 'module' field in permissions table
    const menuItems: MenuItem[] = [
        { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, path: "/pos/tables/view", module: "pos_dashboard" },
        { id: "restaurant_analytics", label: "Restaurant Analytics", icon: TrendingUp, path: "/pos/restaurant-analytics", module: "pos_reports" },
        { id: "orders", label: "Orders", icon: ShoppingCart, path: "/pos/orders", module: "pos_orders" },
        { id: "live_view", label: "Live View", icon: Eye, path: "/pos/live-view", module: "pos_orders" },
        { id: "kots", label: "KOTs", icon: Receipt, path: "/pos/kots", module: "pos_orders" },
        { id: "kitchen", label: "Kitchen", icon: ChefHat, path: "/pos/kitchen", module: "pos_kitchen" },
        { id: "menu", label: "Menu", icon: UtensilsCrossed, path: "/pos/menu", module: "pos_menu" },
        { id: "department_assignment", label: "Department Assignment", icon: ChefHat, path: "/pos/department-assignment", module: "pos_menu" },
        { id: "tables", label: "Tables", icon: Table, path: "/pos/tables", module: "pos_tables" },
        // { id: "billing", label: "Billing", icon: Receipt, path: "/pos/billing", module: "pos_billing" },
        { id: "reports", label: "Reports", icon: BarChart3, path: "/pos/reports", module: "pos_reports" },
        { id: "users", label: "Users", icon: Users, path: "/pos/users", module: "pos_users" },
        { id: "printers", label: "Printers", icon: Printer, path: "/pos/printers", module: "pos_printers" },
        // { id: "printer_agent", label: "Download Agent", icon: Download, path: "/pos/printer-agent-download", module: "pos_printers" },
        { id: "print_templates", label: "Print Templates", icon: FileText, path: "/pos/print-templates", module: "pos_printers" },
        { id: "settings", label: "Settings", icon: Settings, path: "/pos/settings", module: "pos_settings" },
        { id: "coupons", label: "Coupons", icon: Ticket, path: "/pos/coupons", module: "pos_coupons" },
        { id: "notes", label: "Notes Master", icon: StickyNote, path: "/pos/notes", module: "pos_menu" },
        // { id: "bulk_import", label: "Bulk Import", icon: Upload, path: "/pos/bulk-import", module: "pos_settings" },
        // Inventory group
        { id: "inventory", label: "Inventory", icon: Package, path: "/pos/inventory", module: "pos_inventory" },
        { id: "inventory_dashboard", label: "Dashboard", icon: LayoutDashboard, path: "/pos/inventory", module: "pos_inventory" },
        { id: "inventory_purchase", label: "Stock Purchase", icon: Truck, path: "/pos/inventory/purchase", module: "pos_inventory_purchase" },
        { id: "inventory_raw_materials", label: "Raw Materials", icon: Package, path: "/pos/inventory/raw-materials", module: "pos_inventory_masters" },
        { id: "inventory_units", label: "Unit Master", icon: Ruler, path: "/pos/inventory/units", module: "pos_inventory_masters" },
        { id: "inventory_recipes", label: "Item Recipes", icon: UtensilsCrossed, path: "/pos/inventory/recipes", module: "pos_inventory_masters" },
        { id: "inventory_suppliers", label: "Suppliers", icon: Users, path: "/pos/inventory/suppliers", module: "pos_inventory_masters" },
        { id: "inventory_stock_assign", label: "Assign Stock", icon: Share2, path: "/pos/inventory/stock/assign", module: "pos_inventory_stock" },
        { id: "inventory_stock_low", label: "Low Stock", icon: AlertTriangle, path: "/pos/inventory/stock/low", module: "pos_inventory_stock" },
        { id: "inventory_reports", label: "Inventory Reports", icon: BarChart3, path: "/pos/inventory/reports", module: "pos_inventory_reports" },
    ];

    // Filter menu items based on user's permissions from database (no admin override; POS uses role-based permissions)
    const filteredMenuItems = menuItems.filter(item => {
        // If no module specified, everyone can access
        if (!item.module) return true;
        // Check if user has permission for this module (from POS role, not system admin)
        return userPermissions.includes(item.module);
    });


    const handleLogout = async () => {
        try {
            // Use comprehensive logout utility
            const { performPOSLogout } = await import('@/utils/posLogout');
            await performPOSLogout();

            toast({
                title: "Logged Out",
                description: "You have been logged out successfully",
            });
            
            // Navigate to login page
            navigate("/pos/login");
        } catch (error) {
            console.error("Logout error:", error);
            toast({
                title: "Logout Error",
                description: "There was an issue logging out, but your session has been cleared.",
                variant: "destructive",
            });
            // Force navigation even if there was an error
            navigate("/pos/login");
        }
    };


    const isActive = (path: string) => {
        const currentPath = location.pathname;

        // Dashboard should be active when on tables/view or terminal
        if (path === "/pos/tables/view") {
            return currentPath === "/pos/tables/view" ||
                currentPath.startsWith("/pos/terminal");
        }

        // Tables management should be active for /pos/tables but not /pos/tables/view
        if (path === "/pos/tables") {
            return currentPath === "/pos/tables" ||
                (currentPath.startsWith("/pos/tables/") && currentPath !== "/pos/tables/view");
        }

        // Inventory dashboard active for exact match only
        if (path === "/pos/inventory") {
            return currentPath === "/pos/inventory";
        }

        return currentPath === path || currentPath.startsWith(path + "/");
    };


    return (
        <div className="flex h-screen bg-white overflow-hidden fixed inset-0 w-full">
            {/* Sidebar */}
            <div
                className={`${sidebarOpen ? "translate-x-0 w-72" : "-translate-x-full lg:-translate-x-full w-0"
                    } fixed lg:fixed inset-y-0 left-0 z-[150] bg-white border-r border-red-200 transition-all duration-300 ease-in-out flex flex-col shadow-lg overflow-hidden`}
            >
                {/* Sidebar Header */}
                <div className="p-4 border-b border-red-200 bg-gradient-to-br from-red-50 to-red-100">
                    <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-3">
                            {/* <img src="/favicon.png" className="w-10 h-10" alt="" /> */}
                            <div>
                                <h2 className="text-lg font-bold text-slate-800">POS System</h2>
                                <p className="text-xs text-slate-600">{restaurant?.name || "Restaurant"}</p>
                            </div>
                        </div>
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setSidebarOpen(false)}
                            className="text-slate-600 hover:text-slate-800"
                        >
                            <X className="w-5 h-5 transition-transform hover:rotate-90" />
                        </Button>
                    </div>
                    {user && (
                        <div className="mt-4 p-3 bg-white rounded-lg border border-red-200 shadow-sm">
                            <p className="text-sm text-slate-800 font-medium">
                                {user.first_name} {user.last_name}
                            </p>
                            <p className="text-xs text-slate-600">{user.email}</p>
                        </div>
                    )}
                </div>


                {/* Navigation Menu */}
                <nav className="flex-1 overflow-y-auto overflow-x-hidden p-2 space-y-1">
                    {(() => {
                        // Split menu into main items and inventory group
                        const inventoryChildren = filteredMenuItems.filter(
                            (item) => item.id.startsWith("inventory_") && item.id !== "inventory"
                        );
                        const nonInventoryItems = filteredMenuItems.filter(
                            (item) => !item.id.startsWith("inventory_") || item.id === "inventory"
                        );
                        const inventoryParent = menuItems.find((item) => item.id === "inventory") || null;
                        const otherItems = nonInventoryItems.filter((item) => item.id !== "inventory");
                        const inventoryActive = location.pathname.startsWith("/pos/inventory");
                        const canSeeInventoryGroup =
                            filteredMenuItems.some((item) => item.id === "inventory") ||
                            inventoryChildren.length > 0;

                        return (
                            <>
                                {/* Main (non-inventory) items */}
                                {otherItems.map((item) => {
                                    const Icon = item.icon;
                                    const active = isActive(item.path);

                                    return (
                                        <button
                                            key={item.id}
                                            onClick={() => {
                                                if (!active) {
                                                    navigate(item.path, { replace: false });
                                                }
                                                if (isMobile) setSidebarOpen(false);
                                            }}
                                            className={`w-full flex items-center gap-3 px-3 py-3 rounded-lg transition-all duration-200 ${active
                                                ? "bg-red-500 text-white shadow-lg shadow-red-500/20"
                                                : "text-slate-700 hover:bg-red-50 hover:text-red-600"
                                                }`}
                                        >
                                            <Icon className="w-5 h-5 flex-shrink-0" />
                                            <span className="font-medium">{item.label}</span>
                                            {item.badge && (
                                                <Badge className="ml-auto bg-red-600 text-white">
                                                    {item.badge}
                                                </Badge>
                                            )}
                                        </button>
                                    );
                                })}

                                {/* Inventory dropdown group */}
                                {inventoryParent && canSeeInventoryGroup && (
                                    <div className="mt-1 space-y-1">
                                        <button
                                            type="button"
                                            onClick={() => setInventoryOpen((prev) => !prev)}
                                            className={`w-full flex items-center gap-3 px-3 py-3 rounded-lg transition-all duration-200 ${inventoryActive
                                                ? "bg-red-500 text-white shadow-lg shadow-red-500/20"
                                                : "text-slate-700 hover:bg-red-50 hover:text-red-600"
                                                }`}
                                        >
                                            {(() => {
                                                const Icon = inventoryParent.icon;
                                                return <Icon className="w-5 h-5 flex-shrink-0" />;
                                            })()}
                                            <span className="font-medium flex-1 text-left">Inventory</span>
                                            <ChevronDown
                                                className={`w-4 h-4 transition-transform ${inventoryOpen ? "rotate-180" : ""}`}
                                            />
                                        </button>

                                        {/* Children as simple indented links */}
                                        {inventoryOpen && (
                                            <div className="space-y-1 pl-6">
                                                {inventoryChildren.map((item) => {
                                                    const Icon = item.icon;
                                                    const active = isActive(item.path);
                                                    return (
                                                        <button
                                                            key={item.id}
                                                            onClick={() => {
                                                                if (!active) {
                                                                    navigate(item.path, { replace: false });
                                                                }
                                                                if (isMobile) setSidebarOpen(false);
                                                            }}
                                                            className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-all duration-200 ${active
                                                                ? "bg-red-100 text-red-700"
                                                                : "text-slate-700 hover:bg-red-50 hover:text-red-600"
                                                                }`}
                                                        >
                                                            <Icon className="w-4 h-4 flex-shrink-0" />
                                                            <span className="font-medium">{item.label}</span>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </>
                        );
                    })()}
                </nav>


                {/* Sidebar Footer */}
                <div className="p-2 border-t border-red-200">
                    <Button
                        onClick={handleLogout}
                        variant="ghost"
                        className="w-full text-red-600 hover:text-red-700 hover:bg-red-50 justify-start"
                    >
                        <LogOut className="w-5 h-5 flex-shrink-0" />
                        <span className="ml-3">Logout</span>
                    </Button>
                </div>
            </div>


            {/* Sidebar Overlay (Mobile only, transparent) */}
            {sidebarOpen && (
                <div
                    className="fixed inset-0 z-[140] lg:hidden"
                    onClick={() => setSidebarOpen(false)}
                />
            )}


            {/* Main Content */}
            <div className={`flex-1 flex flex-col min-w-0 overflow-hidden transition-all duration-300 ${sidebarOpen ? "lg:ml-72" : "ml-0"}`}>
                {/* Top Header - Mobile Responsive */}
                <header className="bg-white border-b border-red-200 px-2 sm:px-6 py-2 sm:py-4 shadow-sm flex-shrink-0">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 sm:gap-4">
                        <div className="flex items-center gap-1 sm:gap-4 flex-1 min-w-0">
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setSidebarOpen(!sidebarOpen)}
                                className="text-slate-700 hover:text-slate-900 flex-shrink-0"
                            >
                                <Menu className="w-5 h-5 sm:w-6 sm:h-6" />
                            </Button>

                            <div className="flex-1 min-w-0">
                                <h1 className="text-base sm:text-xl font-bold text-slate-800 truncate">
                                    {restaurant?.name || "POS Terminal"}
                                </h1>
                                <p className="text-[10px] sm:text-sm text-slate-600 hidden xs:block sm:hidden">POS</p>
                                <p className="text-sm text-slate-600 hidden sm:block">Point of Sale System</p>
                            </div>
                        </div>

                        <div className="flex items-center gap-1.5 sm:gap-4 w-full sm:w-auto mt-2 sm:mt-0">
                            {/* New Order Button */}
                            <Button
                                onClick={() => navigate("/pos/tables/view")}
                                className="bg-red-500 hover:bg-red-600 text-white shadow-md hover:shadow-lg transition-all flex-1 sm:flex-none h-8 sm:h-10 text-xs sm:text-sm px-2 sm:px-4"
                            >
                                <ShoppingCart className="w-3.5 h-3.5 sm:w-4 sm:h-4 mr-1 sm:mr-2" />
                                <span className="hidden sm:inline">New Order</span>
                                <span className="sm:hidden">Order</span>
                            </Button>

                            {/* QR Code Sync Button */}
                            <Button
                                onClick={() => setQrModalOpen(true)}
                                variant="outline"
                                className="border-red-200 text-red-600 hover:bg-red-50 hover:border-red-300 transition-all group h-8 sm:h-10 px-2 flex items-center"
                                title="Device Sync QR Code"
                            >
                                <QrCode className="w-4 h-4 sm:w-5 sm:h-5" />
                                <span className="ml-1 sm:ml-2 hidden sm:inline text-sm">Sync Device</span>
                            </Button>

                            {/* PWA Download app */}
                            {(showInstallButton || showIOSHint) && (
                                showIOSHint ? (
                                    <TooltipProvider>
                                        <Tooltip>
                                            <TooltipTrigger asChild>
                                                <Button
                                                    variant="outline"
                                                    className="border-red-200 text-red-600 hover:bg-red-50 hover:border-red-300 h-8 sm:h-10 px-2"
                                                >
                                                    <Download className="w-4 h-4 sm:w-5 sm:h-5" />
                                                    <span className="ml-1 sm:ml-2 hidden sm:inline text-sm">Download app</span>
                                                </Button>
                                            </TooltipTrigger>
                                            <TooltipContent side="bottom" className="max-w-[240px]">
                                                <p>Tap the Share button, then &quot;Add to Home Screen&quot; to install the POS app.</p>
                                            </TooltipContent>
                                        </Tooltip>
                                    </TooltipProvider>
                                ) : (
                                    <Button
                                        onClick={() => triggerInstall()}
                                        variant="outline"
                                        className="border-red-200 text-red-600 hover:bg-red-50 hover:border-red-300 h-8 sm:h-10 px-2"
                                        title="Install app on this device"
                                    >
                                        <Download className="w-4 h-4 sm:w-5 sm:h-5" />
                                        <span className="ml-1 sm:ml-2 hidden sm:inline text-sm">Download app</span>
                                    </Button>
                                )
                            )}

                            {/* Restaurant Selector Dropdown */}
                            {availableRestaurants.length > 1 && (
                                <Select
                                    value={restaurant?.id || ""}
                                    onValueChange={handleRestaurantChange}
                                    disabled={loadingRestaurants}
                                >
                                    <SelectTrigger className="w-[140px] sm:w-[200px] border-red-300 text-red-600 focus:ring-red-500 h-9 sm:h-10 text-sm">
                                        <div className="flex items-center gap-1 sm:gap-2">
                                            <Store className="w-3 h-3 sm:w-4 sm:h-4 flex-shrink-0" />
                                            <SelectValue placeholder="Select Restaurant" className="truncate" />
                                        </div>
                                    </SelectTrigger>
                                    <SelectContent>
                                        {availableRestaurants.map((r) => (
                                            <SelectItem
                                                key={r.restaurant_id}
                                                value={r.restaurant_id}
                                            >
                                                <div>
                                                    <div className="font-medium text-sm">{r.restaurant.name}</div>
                                                    {r.restaurant.code && (
                                                        <div className="text-[10px] text-slate-500">
                                                            {r.restaurant.code}
                                                        </div>
                                                    )}
                                                </div>
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            )}
                        </div>
                    </div>
                </header>


                {/* Page Content */}
                <main ref={contentRef} className="flex-1 overflow-y-auto overflow-x-hidden bg-slate-50 h-0" style={{ transition: 'opacity 150ms ease-in' }}>
                    {children}
                </main>
            </div>

            {/* Device Sync QR Code Modal */}
            <Dialog open={qrModalOpen} onOpenChange={setQrModalOpen}>
                <DialogContent className="sm:max-w-md bg-white rounded-2xl border-0 shadow-2xl overflow-visible p-6 pt-12">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-red-500/10 rounded-full blur-3xl -mr-16 -mt-16 pointer-events-none" />
                    <div className="absolute bottom-0 left-0 w-32 h-32 bg-orange-500/10 rounded-full blur-3xl -ml-16 -mb-16 pointer-events-none" />

                    <DialogHeader className="p-0 pb-2 text-center relative z-20">
                        <div className="mx-auto w-12 h-12 bg-red-100 rounded-2xl flex items-center justify-center mb-4 text-red-600">
                            <QrCode className="w-6 h-6" />
                        </div>
                        <DialogTitle className="text-2xl font-bold text-slate-800">Device Sync QR</DialogTitle>
                        <DialogDescription className="text-slate-500">
                            Scan this code with another device to quickly sync settings
                        </DialogDescription>
                    </DialogHeader>

                    <div className="p-0 flex flex-col items-center justify-center space-y-6 relative z-10 px-6 pb-6">
                        <div className="p-4 bg-white rounded-3xl shadow-inner-xl border border-slate-100 ring-8 ring-slate-50">
                            <QRCodeSVG
                                value={JSON.stringify({
                                    sync_code: restaurant?.sync_code || "",
                                    client_ip: restaurant?.server_ip || "",
                                    name: restaurant?.name || ""
                                })}
                                size={220}
                                level="H"
                                includeMargin={false}
                                className="rounded-xl"
                            />
                        </div>

                        <div className="w-full space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200/60">
                            <div className="flex justify-between items-center text-sm">
                                <span className="text-slate-500">Sync Code:</span>
                                <span className="font-mono font-bold text-red-600 tracking-wider">
                                    {restaurant?.sync_code || "---"}
                                </span>
                            </div>
                            <div className="flex justify-between items-center text-sm">
                                <span className="text-slate-500">Client IP:</span>
                                <span className="font-mono font-semibold text-slate-700">
                                    {restaurant?.server_ip || "---"}
                                </span>
                            </div>
                        </div>

                        <Button
                            onClick={() => setQrModalOpen(false)}
                            className="w-full bg-slate-100 hover:bg-slate-200 text-slate-600 font-semibold border-0 py-6 pointer-events-auto z-10 cursor-pointer"
                        >
                            Close QR Code
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
};


export default POSLayout;





