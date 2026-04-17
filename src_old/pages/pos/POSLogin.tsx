import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  UtensilsCrossed,
  Loader2,
  User,
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  LayoutDashboard,
} from "lucide-react";
import RedchiliesLogo from "@/assets/Redchilies.png";
import DineLogo from "@/assets/dine-logo.png";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { posLogin } from "@/services/posApi";

const POSLogin = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { toast } = useToast();

  // Check if user is already logged in on mount
  useEffect(() => {
    const checkExistingSession = async () => {
      const storedPosUser = localStorage.getItem("pos_user");
      const storedRestaurants = localStorage.getItem("pos_restaurants");
      const storedCurrentRestaurant = localStorage.getItem("pos_current_restaurant");
      
      if (storedPosUser && storedRestaurants) {
        const { data: { session } } = await supabase.auth.getSession();
        
        if (session) {
          // User is already logged in, redirect appropriately
          if (storedCurrentRestaurant) {
            navigate("/pos/tables/view");
          } else {
            navigate("/pos/select-restaurant");
          }
        }
      }
    };
    
    checkExistingSession();
  }, [navigate]);

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) {
      toast({
        title: "Validation Error",
        description: "Please enter email and password",
        variant: "destructive",
      });
      return;
    }
    setLoading(true);
    try {
      // STEP 1: Authenticate with Supabase (frontend-only)
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password: password.trim(),
      });

      if (authError || !authData.session) {
        throw new Error(authError?.message || "Authentication failed");
      }

      // STEP 2: Call backend to load user context (roles, restaurants, permissions)
      const response = await posLogin(email.trim(), password.trim());
      if (!response.success || !response.data) {
        // If context loading fails, sign out from Supabase
        await supabase.auth.signOut();
        throw new Error(response.error || "Failed to load user context");
      }

      const { user, restaurants } = response.data;

      // Check if user is POS_ADMIN (needs sync code verification before full access)
      const isPosAdmin = !user.is_admin && restaurants.some(
        (r: { pos_role: string }) => r.pos_role === 'POS_ADMIN'
      );

      if (isPosAdmin) {
        // TOKEN GATING: For POS_ADMIN, store context in sessionStorage (temporary)
        // Supabase session is already set, but we don't commit to localStorage yet
        sessionStorage.setItem("pos_pending_session", JSON.stringify({
          user: {
            user_id: user.id,
            email: user.email,
            first_name: user.first_name,
            last_name: user.last_name,
            role: user.role,
            is_admin: user.is_admin,
          },
          restaurants,
        }));

        // Clear localStorage to prevent bypass (but keep Supabase session for API calls)
        localStorage.removeItem("pos_user");
        localStorage.removeItem("pos_restaurants");
        localStorage.removeItem("pos_current_restaurant");

        toast({
          title: "Verification Required",
          description: `Welcome ${user.first_name}! Please enter your sync code.`,
        });

        navigate("/pos/sync-code");
        return;
      }

      // For non-POS_ADMIN users (is_admin=true or CAPTAIN), session is already set by Supabase

      localStorage.setItem("pos_user", JSON.stringify({
        user_id: user.id,
        email: user.email,
        first_name: user.first_name,
        last_name: user.last_name,
        role: user.role,
        is_admin: user.is_admin,
      }));
      localStorage.setItem("pos_restaurants", JSON.stringify(restaurants));

      toast({
        title: "Login Successful",
        description: `Welcome ${user.first_name}! Redirecting...`,
      });

      if (user.is_admin || restaurants.length > 1) {
        // Admin users (is_admin=true) go to restaurant select
        // Small delay to ensure session is fully established
        setTimeout(() => navigate("/pos/select-restaurant"), 100);
      } else if (restaurants.length === 1) {
        const restaurant = restaurants[0];

        // Non-admin users with single restaurant can proceed directly
        localStorage.setItem("pos_current_restaurant", JSON.stringify({
          id: (restaurant as any).restaurant.id,
          name: (restaurant as any).restaurant.name,
          code: (restaurant as any).restaurant.code,
          role: (restaurant as any).pos_role,
          ...(restaurant as any).restaurant
        }));

        if (!(restaurant as any).restaurant.is_setup_complete) {
          navigate(`/pos/setup/${(restaurant as any).restaurant.id}`);
        } else {
          navigate("/pos/tables/view");
        }
      } else {
        navigate("/pos/select-restaurant");
      }
    } catch (error: any) {
      console.error("Login failure details:", {
        message: error.message,
        stack: error.stack,
        error: error
      });
      toast({
        title: "Login Failed",
        description: `Error: ${error.message}${error.message.includes('fetch') ? ' (Check if backend is running at localhost:3002)' : ''}`,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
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
        <div className="text-center mb-4 space-y-2  w-42 h-24 flex item-center justify-center">
          {/* <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-red-600 to-red-500 rounded-2xl */}
          <div className="w-42 h-24 flex item-center justify-center">
            <img src={RedchiliesLogo} className="w-full h-full" />
          </div>
          {/* </div> */}

          {/* <p className="text-slate-500 text-sm font-medium uppercase tracking-wider">System Access</p> */}
        </div>

        {/* Main Card */}
        <Card className="border-0 shadow-2xl bg-white/80 backdrop-blur-xl rounded-3xl overflow-hidden ring-1 ring-slate-200/50">
          <CardContent className="p-6">
            {/* Email Form */}
            <form onSubmit={handleEmailLogin} className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="email" className="text-slate-600 font-medium ml-1">Email Address</Label>
                  <div className="relative group">
                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 group-focus-within:text-red-500 transition-colors" />
                    <Input
                      id="email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="user@restaurant.com"
                      className="pl-12 h-12 bg-slate-50 border-slate-200 focus:bg-white focus:border-red-500 focus:ring-red-500/20 rounded-xl transition-all"
                      disabled={loading}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="password" className="text-slate-600 font-medium ml-1">Password</Label>
                  <div className="relative group">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 group-focus-within:text-red-500 transition-colors" />
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="pl-12 pr-12 h-12 bg-slate-50 border-slate-200 focus:bg-white focus:border-red-500 focus:ring-red-500/20 rounded-xl transition-all"
                      disabled={loading}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 rounded-md hover:bg-slate-100 transition-all"
                    >
                      {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                </div>
              </div>

              <Button
                type="submit"
                className="w-full h-12 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-xl shadow-lg shadow-red-500/20 transition-all active:scale-[0.98]"
                disabled={loading}
              >
                {loading ? (
                  <><Loader2 className="w-5 h-5 mr-2 animate-spin" /> Authenticating...</>
                ) : (
                  <><span className="mr-2">Access Dashboard</span> <ArrowRight className="w-5 h-5" /></>
                )}
              </Button>
            </form>

            {/* Admin Footer Link */}
            {/* <div className="mt-8 pt-6 border-t border-slate-100 text-center">
              <p className="text-xs text-slate-400">
                Authorized Personnel Only •{" "}
                <a href="/login" className="text-red-500 hover:text-red-700 font-medium hover:underline transition-all">
                  Admin Login
                </a>
              </p>
            </div> */}
          </CardContent>
        </Card>

        {/* Branding Footer */}
        <div className="text-center mt-6 w-42 h-16 flex item-center  justify-center " >
          <div className="w-42 h-16 flex item-center justify-center">

            <img src={DineLogo} className="" />
          </div>
        </div>
      </div>
    </div>
  );
};

export default POSLogin;