import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  UtensilsCrossed,
  Loader2,
  ChevronRight,
  LogOut,
  MapPin,
  Store,
  Clock,
  Building2,
  AlertTriangle
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { getUserRestaurants } from "@/services/posApi";
import { useSocket } from "@/contexts/SocketContext";


// --- Interfaces remain the same ---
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

const RestaurantSelect = () => {
  const [restaurants, setRestaurants] = useState<POSUserRestaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [selecting, setSelecting] = useState<string | null>(null);
  const navigate = useNavigate();
  const { toast } = useToast();

  useEffect(() => {
    fetchUserRestaurants();
  }, []);

  const fetchUserRestaurants = async () => {
    try {
      setLoading(true);

      // Check localStorage first for pos_user (set during login)
      const storedPosUser = localStorage.getItem("pos_user");
      if (!storedPosUser) {
        navigate("/pos/login");
        return;
      }

      const { data: { user }, error: userError } = await supabase.auth.getUser();

      if (userError || !user) {
        // Clear invalid session
        localStorage.removeItem("pos_user");
        localStorage.removeItem("pos_restaurants");
        navigate("/pos/login");
        return;
      }

      // Try localStorage first
      const storedRestaurants = localStorage.getItem("pos_restaurants");
      if (storedRestaurants) {
        try {
          const restaurantsList = JSON.parse(storedRestaurants);
          // Transform structure if needed (handling potential data shape differences)
          const transformed: POSUserRestaurant[] = restaurantsList.map((r: any) => ({
            restaurant_id: (r.restaurant_id || r.id) as string, // Fallback
            pos_role: r.pos_role as string,
            restaurant: (r.restaurant || r) as Restaurant, // Fallback
          })).filter((r: any) => r.restaurant);

          setRestaurants(transformed);
          if (transformed.length === 1) handleSelectRestaurant(transformed[0]);
          return;
        } catch (e) {
          console.warn('Error parsing stored restaurants:', e);
        }
      }

      // API Fallback
      const response = await getUserRestaurants(user.id);
      if (!response.success || !response.data) throw new Error(response.error || "Failed to fetch restaurants");

      const restaurantsList = response.data.map(r => ({
        restaurant_id: r.restaurant_id,
        pos_role: r.pos_role,
        restaurant: r.restaurant,
      }));

      setRestaurants(restaurantsList);
      localStorage.setItem("pos_restaurants", JSON.stringify(response.data));

      if (restaurantsList.length === 1) handleSelectRestaurant(restaurantsList[0]);
    } catch (error: any) {
      console.error("Error fetching restaurants:", error);
      toast({
        title: "Error",
        description: error.message || "Failed to load restaurants",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const { switchRestaurant } = useSocket();

  const handleSelectRestaurant = async (userRestaurant: POSUserRestaurant) => {
    setSelecting(userRestaurant.restaurant_id);
    try {
      localStorage.setItem("pos_last_restaurant", userRestaurant.restaurant_id);

      // Use switchRestaurant to inform SocketContext and connect immediately
      switchRestaurant({
        id: userRestaurant.restaurant.id,
        name: userRestaurant.restaurant.name,
        code: userRestaurant.restaurant.code,
        role: userRestaurant.pos_role,
        ...userRestaurant.restaurant
      } as any);

      if (!userRestaurant.restaurant.is_setup_complete) {
        toast({ title: "Setup Required", description: "Please complete restaurant setup first" });
        navigate(`/pos/setup/${userRestaurant.restaurant.id}`);
        return;
      }

      toast({
        title: `Welcome to ${userRestaurant.restaurant.name}`,
        description: `Logged in as ${userRestaurant.pos_role}`,
      });
      navigate("/pos/tables/view");
    } catch (error) {
      toast({ title: "Error", description: "Failed to select restaurant", variant: "destructive" });
    } finally {
      setSelecting(null);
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

  const getTypeBadge = (type: string) => {
    const types: { [key: string]: { color: string; label: string, icon: any } } = {
      'FINE_DINING': { color: 'bg-purple-100 text-purple-700 border-purple-200', label: 'Fine Dining', icon: UtensilsCrossed },
      'QUICK_SERVICE': { color: 'bg-orange-100 text-orange-700 border-orange-200', label: 'Quick Service', icon: Clock },
      'CASUAL_DINING': { color: 'bg-blue-100 text-blue-700 border-blue-200', label: 'Casual Dining', icon: UtensilsCrossed },
      'CAFE': { color: 'bg-amber-100 text-amber-700 border-amber-200', label: 'Cafe', icon: Store },
      'BAR': { color: 'bg-pink-100 text-pink-700 border-pink-200', label: 'Bar', icon: UtensilsCrossed },
    };
    return types[type] || { color: 'bg-slate-100 text-slate-700 border-slate-200', label: type, icon: Store };
  };

  const getRoleBadge = (role: string) => {
    // Simplified role colors for cleaner UI
    const roles: { [key: string]: string } = {
      'POS_ADMIN': 'bg-slate-900 text-white',
      'MANAGER': 'bg-red-500 text-white',
    };
    return roles[role] || 'bg-slate-200 text-slate-700';
  };

  if (loading) {
    return (
      <div className="min-h-screen w-full flex flex-col items-center justify-center bg-slate-50">
        <Loader2 className="w-10 h-10 text-red-600 animate-spin mb-4" />
        <p className="text-slate-500 font-medium animate-pulse">Loading your locations...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 relative overflow-x-hidden">
      {/* Background Ambience (Same as Login) */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-0 left-0 w-full h-full bg-[linear-gradient(to_right,#80808012_1px,transparent_1px),linear-gradient(to_bottom,#80808012_1px,transparent_1px)] bg-[size:24px_24px]"></div>
        <div className="absolute top-[-10%] left-[-10%] w-[40rem] h-[40rem] bg-red-400/10 rounded-full blur-[100px]" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40rem] h-[40rem] bg-orange-300/10 rounded-full blur-[100px]" />
      </div>

      <div className="relative max-w-6xl mx-auto p-6 md:p-10 z-10">

        {/* Header Section */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
          <div className="space-y-2">
            <h1 className="text-4xl md:text-5xl font-bold text-slate-900 tracking-tight" style={{ fontFamily: "'Cormorant Garamond', serif" }}>
              Select <span className="text-red-600">Location</span>
            </h1>
            <p className="text-slate-500 font-medium">Choose a restaurant workspace to continue</p>
          </div>

          <Button
            variant="ghost"
            onClick={handleLogout}
            className="text-slate-500 hover:text-red-600 hover:bg-red-50 gap-2 self-start md:self-auto"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </Button>
        </div>

        {/* Grid Content */}
        {restaurants.length === 0 ? (
          <Card className="border-dashed border-2 border-slate-200 bg-white/50 backdrop-blur-sm shadow-none">
            <CardContent className="flex flex-col items-center justify-center py-20 text-center">
              <div className="w-20 h-20 bg-slate-100 rounded-full flex items-center justify-center mb-6">
                <Store className="w-10 h-10 text-slate-300" />
              </div>
              <h3 className="text-xl font-semibold text-slate-800 mb-2">No Locations Found</h3>
              <p className="text-slate-500 max-w-md">
                You haven't been assigned to any restaurants yet. Please contact your system administrator for access.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {restaurants.map((userRestaurant) => {
              const { restaurant } = userRestaurant;
              const typeInfo = getTypeBadge(restaurant.type);
              const roleClass = getRoleBadge(userRestaurant.pos_role);
              const isSelecting = selecting === restaurant.id;

              return (
                <div
                  key={restaurant.id}
                  className={`group relative bg-white rounded-3xl shadow-sm border border-slate-100 overflow-hidden cursor-pointer transition-all duration-300 hover:shadow-2xl hover:-translate-y-1 ${isSelecting ? "ring-2 ring-red-500 ring-offset-2" : ""
                    }`}
                  onClick={() => !isSelecting && handleSelectRestaurant(userRestaurant)}
                >
                  {/* Setup Warning Overlay */}
                  {!restaurant.is_setup_complete && (
                    <div className="absolute inset-x-0 top-0 h-1.5 bg-amber-400 z-20" />
                  )}

                  {/* Banner Image */}
                  <div className="relative h-40 w-full overflow-hidden bg-slate-100">
                    {restaurant.banner_url ? (
                      <>
                        <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent z-10" />
                        <img
                          src={restaurant.banner_url}
                          alt=""
                          className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                        />
                      </>
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200">
                        <Building2 className="w-12 h-12 text-slate-300" />
                      </div>
                    )}

                    {/* Role Badge (Floating) */}
                    <div className="absolute top-4 right-4 z-20">
                      <Badge className={`${roleClass} border-0 shadow-lg px-3 py-1`}>
                        {userRestaurant.pos_role.replace('_', ' ')}
                      </Badge>
                    </div>
                  </div>

                  {/* Card Body */}
                  <div className="relative px-6 pb-6 pt-12">

                    {/* Logo (Overlapping) */}
                    <div className="absolute -top-10 left-6 z-20">
                      <div className="w-20 h-20 rounded-2xl bg-white p-1 shadow-lg ring-1 ring-slate-100">
                        {restaurant.logo_url ? (
                          <img src={restaurant.logo_url} alt="" className="w-full h-full object-cover rounded-xl" />
                        ) : (
                          <div className="w-full h-full rounded-xl bg-red-50 flex items-center justify-center">
                            <UtensilsCrossed className="w-8 h-8 text-red-500" />
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Content */}
                    <div className="space-y-4">
                      <div>
                        <div className="flex justify-between items-start">
                          <h3 className="text-xl font-bold text-slate-800 line-clamp-1 group-hover:text-red-600 transition-colors">
                            {restaurant.name}
                          </h3>
                        </div>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-xs font-mono text-slate-400 bg-slate-50 px-1.5 py-0.5 rounded">
                            #{restaurant.code}
                          </span>
                          <Badge variant="outline" className={`text-[10px] h-5 ${typeInfo.color}`}>
                            {typeInfo.label}
                          </Badge>
                        </div>
                      </div>

                      <div className="space-y-2 pt-2 border-t border-slate-50">
                        {restaurant.city && (
                          <div className="flex items-center text-sm text-slate-500">
                            <MapPin className="w-3.5 h-3.5 mr-2 text-slate-400" />
                            {restaurant.city}
                          </div>
                        )}
                        {restaurant.opens_at && restaurant.closes_at && (
                          <div className="flex items-center text-sm text-slate-500">
                            <Clock className="w-3.5 h-3.5 mr-2 text-slate-400" />
                            {restaurant.opens_at.slice(0, 5)} - {restaurant.closes_at.slice(0, 5)}
                          </div>
                        )}
                      </div>

                      {/* Setup Alert or Enter Button */}
                      {!restaurant.is_setup_complete ? (
                        <div className="mt-4 flex items-center gap-2 text-amber-600 bg-amber-50 p-3 rounded-xl border border-amber-100">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <span className="text-xs font-semibold">Setup Incomplete</span>
                          <ChevronRight className="w-4 h-4 ml-auto" />
                        </div>
                      ) : (
                        <div className="mt-4 flex items-center justify-end text-red-600 font-medium text-sm opacity-0 group-hover:opacity-100 transition-all duration-300 transform translate-x-[-10px] group-hover:translate-x-0">
                          {isSelecting ? (
                            <span className="flex items-center">
                              <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Entering...
                            </span>
                          ) : (
                            <span className="flex items-center">
                              Enter Terminal <ChevronRight className="w-4 h-4 ml-1" />
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Footer */}
        <div className="text-center mt-12 pb-6">
          <p className="text-xs font-medium text-slate-400">
            {/* Powered by <span className="text-slate-600 font-bold">Meadow de Jalsa</span> */}
          </p>
        </div>
      </div>
    </div>
  );
};

export default RestaurantSelect;