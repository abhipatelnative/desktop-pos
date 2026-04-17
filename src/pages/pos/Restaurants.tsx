import React, { useCallback, useEffect, useState } from "react";
import { Plus, Edit, Trash2, Search, Eye, X, ChevronLeft, ChevronRight, UtensilsCrossed, MapPin, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import RestaurantsForm from "@/components/pos/RestaurantsForm";
import { PermissionGuard } from "@/components/PermissionGuard";
import { getRestaurants as fetchRestaurantsApi, deleteRestaurant as deleteRestaurantApi, Restaurant } from "@/services/posApi";

// Using Restaurant type from posApi service

const Restaurants = () => {
    return (
        <PermissionGuard module="pos" action="view">
            <RestaurantsContent />
        </PermissionGuard>
    );
};

const RestaurantsContent = () => {
    const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState("");
    const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
    const [showForm, setShowForm] = useState(false);
    const [editingRestaurant, setEditingRestaurant] = useState<Restaurant | null>(null);
    const [viewingRestaurant, setViewingRestaurant] = useState<Restaurant | null>(null);
    const [deletingRestaurant, setDeletingRestaurant] = useState<Restaurant | null>(null);
    const [currentPage, setCurrentPage] = useState(1);
    const [totalCount, setTotalCount] = useState(0);
    const [itemsPerPage] = useState(12);
    const { toast } = useToast();

    // Debounce search term
    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearchTerm(searchTerm);
        }, 500);
        return () => clearTimeout(timer);
    }, [searchTerm]);

    const fetchRestaurants = useCallback(async () => {
        try {
            setLoading(true);

            const response = await fetchRestaurantsApi({
                search: debouncedSearchTerm.trim() || undefined,
                page: currentPage,
                limit: itemsPerPage,
            });

            if (!response.success) {
                throw new Error(response.error || 'Failed to fetch restaurants');
            }

            setRestaurants(response.data || []);
            setTotalCount(response.pagination?.total || 0);
        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : "Failed to fetch restaurants";
            console.error('Error fetching restaurants:', error);
            toast({
                title: "Error",
                description: message,
                variant: "destructive",
            });
            setRestaurants([]);
            setTotalCount(0);
        } finally {
            setLoading(false);
        }
    }, [currentPage, debouncedSearchTerm, itemsPerPage, toast]);

    useEffect(() => {
        fetchRestaurants();
    }, [fetchRestaurants]);

    useEffect(() => {
        setCurrentPage(1);
    }, [debouncedSearchTerm]);

    const handleDelete = async () => {
        if (!deletingRestaurant) return;

        try {
            const response = await deleteRestaurantApi(deletingRestaurant.id);

            if (!response.success) {
                throw new Error(response.error || 'Failed to delete restaurant');
            }

            toast({
                title: "Success",
                description: "Restaurant deleted successfully",
            });
            fetchRestaurants();
            setDeletingRestaurant(null);
        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : "Failed to delete restaurant";
            toast({
                title: "Error",
                description: message,
                variant: "destructive",
            });
        }
    };

    const getRestaurantTypeBadge = (type: string) => {
        const types: { [key: string]: { color: string; label: string } } = {
            'FINE_DINING': { color: 'bg-purple-100 text-purple-800', label: 'Fine Dining' },
            'QUICK_SERVICE': { color: 'bg-orange-100 text-orange-800', label: 'Quick Service' },
            'CASUAL_DINING': { color: 'bg-blue-100 text-blue-800', label: 'Casual Dining' },
            'CAFE': { color: 'bg-amber-100 text-amber-800', label: 'Cafe' },
            'BAR': { color: 'bg-red-100 text-red-800', label: 'Bar' },
            'CLOUD_KITCHEN': { color: 'bg-emerald-100 text-emerald-800', label: 'Cloud Kitchen' },
        };
        return types[type] || { color: 'bg-slate-100 text-slate-800', label: type };
    };

    const totalPages = Math.ceil(totalCount / itemsPerPage);

    return (
        <div className="mx-auto space-y-6">
            <Card className="overflow-hidden rounded-2xl border border-[#81928d]/20 bg-white shadow-xl ring-1 ring-[#81928d]/10">
                <CardHeader className="bg-gradient-to-r from-[#1e2a23] to-[#172119] px-6 py-5 text-white">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                        <div className="flex items-start gap-3">
                            <div className="rounded-xl bg-[#81928d]/20 p-2.5">
                                <UtensilsCrossed className="h-7 w-7 text-white" />
                            </div>
                            <div>
                                <CardTitle className="text-2xl font-semibold text-white sm:text-3xl">
                                    Restaurant Management
                                </CardTitle>
                                <p className="mt-1 text-sm text-slate-200 sm:text-base">
                                    Manage your restaurants with the same dashboard experience.
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                            <div className="rounded-xl border border-white/10 bg-white/10 px-4 py-2 backdrop-blur-sm">
                                <div className="flex items-center gap-2 text-white">
                                    <UtensilsCrossed className="h-4 w-4 text-[#d8e0dd]" />
                                    <span className="text-lg font-semibold">{totalCount}</span>
                                    <span className="text-sm text-slate-200">restaurants</span>
                                </div>
                            </div>
                            <PermissionGuard module="pos" action="add" fallback={null}>
                                <Button
                                    onClick={() => setShowForm(true)}
                                    className="rounded-xl bg-white text-[#1e2a23] shadow-lg transition-all duration-300 hover:bg-slate-100 hover:shadow-xl"
                                >
                                    <Plus className="mr-1 h-4 w-4" />
                                    Add Restaurant
                                </Button>
                            </PermissionGuard>
                        </div>
                    </div>
                </CardHeader>

                <CardContent className="p-5 sm:p-6">
                    <div className="relative max-w-xl">
                        <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <Input
                            type="text"
                            placeholder="Search by name, code, or city..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="h-11 rounded-xl border-slate-200 pl-11 focus-visible:ring-[#81928d]/30"
                        />
                    </div>
                </CardContent>
            </Card>

            {/* Restaurants Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 mb-6">
                {loading ? (
                    <div className="col-span-full p-12 text-center">
                        <div className="animate-pulse">
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                                {Array.from({ length: 8 }).map((_, i) => (
                                    <div key={i} className="h-72 rounded-2xl border border-slate-200 bg-slate-100/80"></div>
                                ))}
                            </div>
                        </div>
                    </div>
                ) : restaurants.length === 0 ? (
                    <div className="col-span-full p-12 text-center">
                        <div className="mb-4 inline-flex rounded-2xl bg-slate-100 p-4">
                            <UtensilsCrossed className="h-12 w-12 text-slate-500" />
                        </div>
                        <h3 className="mb-2 text-xl font-semibold text-slate-800">
                            No restaurants found
                        </h3>
                        <p className="text-slate-600 max-w-md mx-auto">
                            {debouncedSearchTerm
                                ? 'Try adjusting your search criteria.'
                                : 'Click "Add Restaurant" to create your first restaurant.'}
                        </p>
                    </div>
                ) : (
                    restaurants.map((restaurant) => {
                        const typeInfo = getRestaurantTypeBadge(restaurant.type);

                        return (
                            <Card key={restaurant.id} className="group h-full overflow-hidden rounded-2xl border border-[#81928d]/15 bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:ring-1 hover:ring-[#81928d]/20">
                                {/* Image Section */}
                                <div className="relative aspect-[16/9] overflow-hidden bg-gradient-to-br from-slate-100 to-slate-50">
                                    {restaurant.banner_url ? (
                                        <img
                                            src={restaurant.banner_url}
                                            alt={restaurant.name}
                                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                        />
                                    ) : (
                                        <div className="w-full h-full flex items-center justify-center">
                                            <UtensilsCrossed className="h-16 w-16 text-slate-300" />
                                        </div>
                                    )}

                                    {/* Status Badges */}
                                    <div className="absolute top-2 right-2 flex flex-col gap-1">
                                        <Badge
                                            variant={restaurant.is_active ? "default" : "secondary"}
                                            className={`text-xs font-medium bg-white/90 backdrop-blur-sm ${restaurant.is_active
                                                ? "text-green-800 border-green-200"
                                                : "text-slate-600 border-slate-200"
                                                }`}
                                        >
                                            {restaurant.is_active ? "✓ Active" : "✕ Inactive"}
                                        </Badge>
                                        {!restaurant.is_setup_complete && (
                                            <Badge className="text-xs bg-amber-100 text-amber-800 border-amber-200">
                                                ⚠ Setup Pending
                                            </Badge>
                                        )}
                                    </div>

                                    {/* Logo overlay */}
                                    {restaurant.logo_url && (
                                        <div className="absolute bottom-2 left-2">
                                            <div className="w-12 h-12 rounded-xl bg-white shadow-lg overflow-hidden">
                                                <img src={restaurant.logo_url} alt="" className="w-full h-full object-cover" />
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {/* Content Section */}
                                <CardContent className="flex flex-1 flex-col p-5">
                                    <div className="flex-1">
                                        <CardTitle className="text-lg text-slate-900 mb-1 line-clamp-1">
                                            {restaurant.name}
                                        </CardTitle>
                                        <div className="flex items-center gap-2 mb-2">
                                            <span className="text-sm text-slate-500">Code: {restaurant.code}</span>
                                            <Badge className={`text-xs ${typeInfo.color}`}>
                                                {typeInfo.label}
                                            </Badge>
                                        </div>

                                        {/* Restaurant Details */}
                                        <div className="space-y-1 mb-3">
                                            {restaurant.city && (
                                                <div className="flex items-center gap-2 text-sm text-slate-600">
                                                    <MapPin className="w-3 h-3" />
                                                    <span>{restaurant.city}, {restaurant.state}</span>
                                                </div>
                                            )}
                                            {restaurant.phone && (
                                                <div className="flex items-center gap-2 text-sm text-slate-600">
                                                    <Phone className="w-3 h-3" />
                                                    <span>{restaurant.phone}</span>
                                                </div>
                                            )}
                                        </div>

                                        {/* GST Info */}
                                        <div className="flex gap-2 mb-3">
                                            <div className="bg-slate-50 rounded-lg px-2 py-1">
                                                <span className="text-xs text-slate-500">GST: </span>
                                                <span className="text-xs font-medium text-slate-700">{restaurant.gst_percentage}%</span>
                                            </div>
                                            {restaurant.service_charge_percentage > 0 && (
                                                <div className="bg-slate-50 rounded-lg px-2 py-1">
                                                    <span className="text-xs text-slate-500">SC: </span>
                                                    <span className="text-xs font-medium text-slate-700">{restaurant.service_charge_percentage}%</span>
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* Action Buttons */}
                                    <div className="flex gap-2 mt-auto">
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => setViewingRestaurant(restaurant)}
                                            className="flex-1 border-[#81928d]/30 text-slate-700 transition-colors hover:border-[#1e2a23] hover:bg-[#1e2a23] hover:text-white"
                                        >
                                            <Eye className="h-4 w-4 mr-1" />
                                            View
                                        </Button>
                                        <PermissionGuard module="pos" action="edit" fallback={null}>
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() => {
                                                    setEditingRestaurant(restaurant);
                                                    setShowForm(true);
                                                }}
                                                className="border-amber-200 text-amber-700 transition-colors hover:border-amber-500 hover:bg-amber-500 hover:text-white"
                                            >
                                                <Edit className="h-4 w-4" />
                                            </Button>
                                        </PermissionGuard>
                                        <PermissionGuard module="pos" action="delete" fallback={null}>
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() => setDeletingRestaurant(restaurant)}
                                                className="border-red-200 text-red-700 transition-colors hover:border-red-500 hover:bg-red-500 hover:text-white"
                                            >
                                                <Trash2 className="h-4 w-4" />
                                            </Button>
                                        </PermissionGuard>
                                    </div>
                                </CardContent>
                            </Card>
                        );
                    })
                )}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="flex items-center justify-between p-4">
                        <div className="text-sm text-slate-700">
                            Showing {totalCount === 0 ? 0 : ((currentPage - 1) * itemsPerPage) + 1} to {Math.min(currentPage * itemsPerPage, totalCount)} of {totalCount} restaurants
                        </div>
                        <div className="flex items-center gap-2">
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                                disabled={currentPage === 1}
                                className="h-8 rounded-lg border-slate-200 px-3 transition-all duration-300 hover:border-[#81928d] hover:bg-slate-50"
                            >
                                <ChevronLeft className="w-4 h-4" />
                                <span className="hidden sm:inline ml-1">Previous</span>
                            </Button>

                            <div className="flex items-center gap-1">
                                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                                    const pageNum = i + 1;
                                    return (
                                        <Button
                                            key={pageNum}
                                            variant={currentPage === pageNum ? "default" : "outline"}
                                            size="sm"
                                            onClick={() => setCurrentPage(pageNum)}
                                            className={`h-8 w-8 p-0 rounded-lg transition-all duration-300 ${currentPage === pageNum
                                                ? "bg-[#1e2a23] text-white shadow-md hover:bg-[#172119]"
                                                : "border-slate-200 hover:border-[#81928d] hover:bg-slate-50"
                                                }`}
                                        >
                                            {pageNum}
                                        </Button>
                                    );
                                })}
                            </div>

                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                                disabled={currentPage === totalPages}
                                className="h-8 rounded-lg border-slate-200 px-3 transition-all duration-300 hover:border-[#81928d] hover:bg-slate-50"
                            >
                                <span className="hidden sm:inline mr-1">Next</span>
                                <ChevronRight className="w-4 h-4" />
                            </Button>
                        </div>
                    </div>
                </div>
            )}

            {/* Add/Edit Form Modal */}
            {showForm && (
                <Dialog
                    open={showForm}
                    onOpenChange={(open) => {
                        if (!open) {
                            setShowForm(false);
                            setEditingRestaurant(null);
                        }
                    }}
                >
                    <DialogContent
                        className="max-w-4xl max-h-[95vh] bg-white p-0 flex flex-col [&>button]:hidden"
                        onPointerDownOutside={(e) => e.preventDefault()}
                        onEscapeKeyDown={(e) => e.preventDefault()}
                    >
                        <div className="flex-shrink-0 p-6 border-b border-slate-200">
                            <DialogHeader>
                                <div className="flex justify-between items-center">
                                    <DialogTitle className="text-2xl font-semibold text-slate-900 flex items-center gap-2">
                                        <UtensilsCrossed className="w-6 h-6 text-orange-500" />
                                        {editingRestaurant ? 'Edit Restaurant' : 'Add New Restaurant'}
                                    </DialogTitle>
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => {
                                            setShowForm(false);
                                            setEditingRestaurant(null);
                                        }}
                                        className="h-8 w-8 p-0 hover:bg-slate-100"
                                    >
                                        <X className="h-4 w-4" />
                                    </Button>
                                </div>
                            </DialogHeader>
                        </div>

                        <div className="flex-1 overflow-y-auto p-6">
                            <RestaurantsForm
                                restaurant={editingRestaurant}
                                onClose={() => {
                                    setShowForm(false);
                                    setEditingRestaurant(null);
                                }}
                                onSuccess={() => {
                                    fetchRestaurants();
                                    setShowForm(false);
                                    setEditingRestaurant(null);
                                }}
                            />
                        </div>
                    </DialogContent>
                </Dialog>
            )}

            {/* View Restaurant Modal */}
            {viewingRestaurant && (
                <Dialog open={!!viewingRestaurant} onOpenChange={() => setViewingRestaurant(null)}>
                    <DialogContent className="max-w-2xl bg-white">
                        <DialogHeader>
                            <DialogTitle className="text-xl font-semibold flex items-center gap-2">
                                <UtensilsCrossed className="w-5 h-5 text-[#81928d]" />
                                {viewingRestaurant.name}
                            </DialogTitle>
                        </DialogHeader>
                        <div className="space-y-4">
                            {viewingRestaurant.banner_url && (
                                <div className="aspect-video rounded-xl overflow-hidden">
                                    <img src={viewingRestaurant.banner_url} alt="" className="w-full h-full object-cover" />
                                </div>
                            )}

                            <div className="grid grid-cols-2 gap-4">
                                <div className="bg-slate-50 rounded-lg p-3">
                                    <span className="text-xs text-slate-500 block">Code</span>
                                    <span className="font-medium">{viewingRestaurant.code}</span>
                                </div>
                                <div className="bg-slate-50 rounded-lg p-3">
                                    <span className="text-xs text-slate-500 block">Type</span>
                                    <span className="font-medium">{getRestaurantTypeBadge(viewingRestaurant.type).label}</span>
                                </div>
                                {viewingRestaurant.phone && (
                                    <div className="bg-slate-50 rounded-lg p-3">
                                        <span className="text-xs text-slate-500 block">Phone</span>
                                        <span className="font-medium">{viewingRestaurant.phone}</span>
                                    </div>
                                )}
                                {viewingRestaurant.email && (
                                    <div className="bg-slate-50 rounded-lg p-3">
                                        <span className="text-xs text-slate-500 block">Email</span>
                                        <span className="font-medium">{viewingRestaurant.email}</span>
                                    </div>
                                )}
                                <div className="bg-slate-50 rounded-lg p-3">
                                    <span className="text-xs text-slate-500 block">GST %</span>
                                    <span className="font-medium">{viewingRestaurant.gst_percentage}%</span>
                                </div>
                                <div className="bg-slate-50 rounded-lg p-3">
                                    <span className="text-xs text-slate-500 block">Service Charge</span>
                                    <span className="font-medium">{viewingRestaurant.service_charge_percentage}%</span>
                                </div>
                                {viewingRestaurant.gstin && (
                                    <div className="bg-slate-50 rounded-lg p-3 col-span-2">
                                        <span className="text-xs text-slate-500 block">GSTIN</span>
                                        <span className="font-medium">{viewingRestaurant.gstin}</span>
                                    </div>
                                )}
                                {viewingRestaurant.address && (
                                    <div className="bg-slate-50 rounded-lg p-3 col-span-2">
                                        <span className="text-xs text-slate-500 block">Address</span>
                                        <span className="font-medium">{viewingRestaurant.address}, {viewingRestaurant.city}, {viewingRestaurant.state} - {viewingRestaurant.pincode}</span>
                                    </div>
                                )}
                            </div>
                            <div className="pt-4">
                                <Button
                                    variant="outline"
                                    onClick={() => setViewingRestaurant(null)}
                                    className="w-full border-slate-200 hover:border-[#81928d] hover:bg-slate-50"
                                >
                                    Close
                                </Button>
                            </div>
                        </div>
                    </DialogContent>
                </Dialog>
            )}

            {/* Delete Confirmation */}
            <AlertDialog open={!!deletingRestaurant} onOpenChange={() => setDeletingRestaurant(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete Restaurant</AlertDialogTitle>
                        <AlertDialogDescription>
                            Are you sure you want to delete "{deletingRestaurant?.name}"? This action cannot be undone and will remove all associated data.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={handleDelete}
                            className="bg-red-500 hover:bg-red-600"
                        >
                            Delete
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
};

export default Restaurants;
