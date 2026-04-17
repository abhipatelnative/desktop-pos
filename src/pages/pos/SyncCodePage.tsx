/**
 * Sync Code Page
 * 
 * Page for POS_ADMIN users to enter sync code before accessing a restaurant.
 * This page is shown after login for users with POS_ADMIN role.
 * 
 * TOKEN GATING: This page receives a pending session from sessionStorage.
 * The session is only committed to localStorage after successful sync code verification.
 */

import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { validateSyncCode } from "@/services/posApi";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, Key, LogOut } from "lucide-react";
import { IPRecoveryModal } from "@/components/pos/IPRecoveryModal";

interface POSUserRestaurant {
    pos_user_id: string;
    restaurant_id: string;
    pos_role: string;
    restaurant: {
        id: string;
        name: string;
        code: string;
        is_active: boolean;
        is_setup_complete: boolean;
        sync_code?: string;
        [key: string]: unknown;
    };
}

interface PendingSession {
    access_token: string;
    refresh_token: string;
    user: {
        user_id: string;
        email: string;
        first_name: string;
        last_name: string;
        role: string;
        is_admin: boolean;
    };
    restaurants: POSUserRestaurant[];
}

export default function SyncCodePage() {
    const navigate = useNavigate();
    const { toast } = useToast();
    const [syncCode, setSyncCode] = useState("");
    const [loading, setLoading] = useState(false);
    const [pendingSession, setPendingSession] = useState<PendingSession | null>(null);
    const [pendingRestaurants, setPendingRestaurants] = useState<POSUserRestaurant[]>([]);

    useEffect(() => {
        // TOKEN GATING: Check for pending session in sessionStorage
        const storedPendingSession = sessionStorage.getItem("pos_pending_session");

        if (storedPendingSession) {
            try {
                const session = JSON.parse(storedPendingSession) as PendingSession;
                setPendingSession(session);
                setPendingRestaurants(session.restaurants);
            } catch (e) {
                console.error("Failed to parse pending session:", e);
                navigate("/pos/login");
            }
        } else {
            // No pending session - redirect to login
            navigate("/pos/login");
        }
    }, [navigate]);

    const handleValidateSyncCode = async () => {
        if (!syncCode.trim()) {
            toast({
                title: "Error",
                description: "Please enter a sync code",
                variant: "destructive",
            });
            return;
        }

        if (!pendingSession) {
            toast({
                title: "Session Expired",
                description: "Please login again",
                variant: "destructive",
            });
            navigate("/pos/login");
            return;
        }

        setLoading(true);
        try {
            // TOKEN GATING: Use the temporary token from pendingSession
            const response = await validateSyncCode(syncCode.trim(), pendingSession.access_token);

            if (response.success && response.data?.restaurant) {
                const restaurant = response.data.restaurant;

                // Find matching restaurant from pending restaurants to get pos_user_id
                const matchingRestaurant = pendingRestaurants.find(
                    pr => pr.restaurant_id === restaurant.id || pr.restaurant.id === restaurant.id
                );

                if (!matchingRestaurant) {
                    toast({
                        title: "Access Denied",
                        description: "You don't have access to this restaurant",
                        variant: "destructive",
                    });
                    return;
                }

                // ============================================
                // TOKEN GATING: COMMIT SESSION ON SUCCESS
                // Now that sync code and IP are verified, commit the session
                // ============================================

                // 1. Set Supabase session (makes it persistent)
                await supabase.auth.setSession({
                    access_token: pendingSession.access_token,
                    refresh_token: pendingSession.refresh_token,
                });

                // 2. Commit user and restaurants to localStorage
                localStorage.setItem("pos_user", JSON.stringify(pendingSession.user));
                localStorage.setItem("pos_restaurants", JSON.stringify(pendingSession.restaurants));

                // 3. Store current restaurant
                localStorage.setItem("pos_current_restaurant", JSON.stringify({
                    id: restaurant.id,
                    name: restaurant.name,
                    code: restaurant.code,
                    role: matchingRestaurant.pos_role,
                    ...restaurant
                }));

                // 4. Clear pending session from sessionStorage
                sessionStorage.removeItem("pos_pending_session");

                toast({
                    title: "Sync Successful",
                    description: `Connected to ${restaurant.name}`,
                });

                // Navigate based on setup status
                if (!restaurant.is_setup_complete) {
                    navigate(`/pos/setup/${restaurant.id}`);
                } else {
                    navigate("/pos/tables/view");
                }
            } else {
                // Check for IP mismatch recovery
                if (response.code === 'IP_MISMATCH_RECOVERY') {
                    // Global IPLockdownWrapper will handle this via event
                    toast({
                        title: "Network Verification Required",
                        description: "Please verify your network to continue.",
                    });
                } else if (response.code === 'IP_MISMATCH') {
                    toast({
                        title: "Access Restricted",
                        description: "Unauthorized network. Please contact your administrator to update the server IP.",
                        variant: "destructive",
                    });
                } else {
                    toast({
                        title: "Invalid Sync Code",
                        description: response.error || "Please check the sync code and try again",
                        variant: "destructive",
                    });
                }
            }
        } catch (error: unknown) {
            console.error("Sync code validation error:", error);
            // Check if error response contains IP_MISMATCH code
            const errorMessage = error instanceof Error ? error.message : "Failed to validate sync code";
            if (errorMessage.includes("Unauthorized network") || errorMessage.includes("IP")) {
                toast({
                    title: "Access Restricted",
                    description: "Unauthorized network. Please contact your administrator to update the server IP.",
                    variant: "destructive",
                });
            } else {
                toast({
                    title: "Error",
                    description: errorMessage,
                    variant: "destructive",
                });
            }
        } finally {
            setLoading(false);
        }
    };

    const handleLogout = async () => {
        try {
            // Use comprehensive logout utility
            const { performPOSLogout } = await import('@/utils/posLogout');
            await performPOSLogout();

            // Navigate to login page
            navigate("/pos/login");
        } catch (error) {
            console.error("Logout error:", error);
            // Force navigation even if there was an error
            navigate("/pos/login");
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === "Enter" && !loading) {
            handleValidateSyncCode();
        }
    };

    return (
        <div className="min-h-screen w-full flex items-center justify-center bg-slate-50 relative overflow-hidden">
            {/* Background Ambience */}
            <div className="absolute inset-0 pointer-events-none">
                <div className="absolute top-0 left-0 w-full h-full bg-[linear-gradient(to_right,#80808012_1px,transparent_1px),linear-gradient(to_bottom,#80808012_1px,transparent_1px)] bg-[size:24px_24px]"></div>
                <div className="absolute top-[-10%] left-[-10%] w-[40rem] h-[40rem] bg-red-400/20 rounded-full blur-[100px] animate-pulse" />
                <div className="absolute bottom-[-10%] right-[-10%] w-[40rem] h-[40rem] bg-orange-300/20 rounded-full blur-[100px]" />
            </div>

            <div className="relative w-full max-w-md px-4 z-10">
                {/* Brand Header */}
                {/* <div className="text-center mb-8 space-y-2">
                    <img src="/dine-logo.png" alt="Dine Logo" className="mx-auto" />
                </div> */}

                {/* Main Card */}
                <Card className="border-0 shadow-2xl bg-white/80 backdrop-blur-xl rounded-3xl overflow-hidden ring-1 ring-slate-200/50">
                    <CardHeader className="text-center pb-2 pt-6">
                        <div className="mx-auto w-12 h-12 bg-red-100 rounded-2xl flex items-center justify-center mb-4 text-red-600">
                            <Key className="w-6 h-6" />
                        </div>
                        <CardTitle className="text-2xl font-bold text-slate-800">
                            Sync Code Required
                        </CardTitle>
                        <CardDescription className="text-slate-500">
                            Enter the 6-character sync code for your restaurant
                        </CardDescription>
                    </CardHeader>

                    <CardContent className="p-6 pt-2 space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                        <div className="space-y-4">
                            <div className="space-y-2 text-left">
                                <Label className="text-slate-600 font-medium ml-1">Sync Code</Label>
                                <div className="relative group">
                                    <Key className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 group-focus-within:text-red-500 transition-colors" />
                                    <Input
                                        type="text"
                                        placeholder="••••••"
                                        id="sync-code"
                                        value={syncCode}
                                        onChange={(e) => setSyncCode(e.target.value.toUpperCase())}
                                        onKeyDown={handleKeyDown}
                                        maxLength={10}
                                        className="pl-12 h-14 bg-slate-50 border-slate-200 focus:bg-white focus:border-red-500 focus:ring-red-500/20 rounded-xl transition-all text-center text-2xl font-mono tracking-[0.3em] font-bold placeholder:tracking-normal placeholder:text-slate-300"
                                        autoFocus
                                        disabled={loading}
                                    />
                                </div>
                            </div>
                        </div>

                        <Button
                            onClick={handleValidateSyncCode}
                            disabled={loading || !syncCode.trim()}
                            className="w-full h-12 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-xl shadow-lg shadow-red-500/20 transition-all active:scale-[0.98]"
                        >
                            {loading ? (
                                <>
                                    <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                                    Validating...
                                </>
                            ) : (
                                "Synchronize Device"
                            )}
                        </Button>

                        <div className="pt-4 border-t border-slate-100">
                            <Button
                                variant="ghost"
                                onClick={handleLogout}
                                className="w-full h-12 text-slate-400 hover:text-red-600 hover:bg-red-50 transition-all rounded-xl"
                            >
                                <LogOut className="mr-2 h-4 w-4" />
                                Sign Out
                            </Button>
                        </div>
                    </CardContent>
                </Card>

                {/* Branding Footer */}
                <div className="text-center mt-8">

                </div>
            </div>
        </div>
    );
}
