import React, { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ShoppingCart,
  ArrowLeft,
  Trash2,
  Edit,
  Calendar,
  Clock,
  MapPin,
  IndianRupee,
  CreditCard,
  Plus,
  CheckCircle,
  AlertCircle,
  CheckSquare,
  Square,
} from "lucide-react";
import {
  getCart,
  removeFromCart,
  updateCartItem,
  getCartTotal,
  clearCart,
  CartItem,
} from "../utils/cart";

const Cart = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { proceedToPayment } = location.state || {};

  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set());
  const [editingItem, setEditingItem] = useState<string | null>(null);
  const [editedDates, setEditedDates] = useState<{
    checkInDate: string;
    checkOutDate: string;
  } | null>(null);

  useEffect(() => {
    loadCart();
  }, [location]);

  // Listen for customer login event to reload cart
  useEffect(() => {
    const handleCustomerLogin = () => {
      loadCart();
    };

    window.addEventListener("customer-login", handleCustomerLogin);
    return () =>
      window.removeEventListener("customer-login", handleCustomerLogin);
  }, []);

  useEffect(() => {
    // Only proceed to payment if:
    // 1. proceedToPayment flag is set
    // 2. Cart items are loaded (not loading)
    // 3. Cart has items
    // 4. Loading is complete
    if (proceedToPayment && cartItems.length > 0 && !loading) {
      // Small delay to ensure state is fully updated
      const timer = setTimeout(() => {
        handleProceedToPayment();
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [proceedToPayment, cartItems, loading]);

  const loadCart = async () => {
    setLoading(true);
    try {
      const customerSession = localStorage.getItem("customer_session");
      if (!customerSession) {
        setCartItems([]);
        setLoading(false);
        return;
      }

      const cart = await getCart();
      console.log("Cart loaded:", cart);
      setCartItems(cart);
      // Select all items by default
      setSelectedItems(new Set(cart.map((item) => item.id)));
    } catch (error) {
      console.error("Error loading cart:", error);
      setCartItems([]);
    } finally {
      setLoading(false);
    }
  };

  const handleRemove = async (itemId: string) => {
    if (confirm("Are you sure you want to remove this item from cart?")) {
      try {
        await removeFromCart(itemId);
        // Remove from selected items as well
        setSelectedItems((prev) => {
          const newSet = new Set(prev);
          newSet.delete(itemId);
          return newSet;
        });
        await loadCart();
      } catch (error) {
        console.error("Error removing item:", error);
        alert("Failed to remove item from cart. Please try again.");
      }
    }
  };

  const handleEditDates = (item: CartItem) => {
    setEditingItem(item.id);
    setEditedDates({
      checkInDate: item.checkInDate,
      checkOutDate: item.checkOutDate,
    });
  };

  const handleSaveEdit = async (itemId: string) => {
    if (!editedDates) return;

    const checkIn = new Date(editedDates.checkInDate);
    const checkOut = new Date(editedDates.checkOutDate);
    const nights = Math.max(
      1,
      Math.ceil(
        (checkOut.getTime() - checkIn.getTime()) / (1000 * 60 * 60 * 24)
      )
    );

    const item = cartItems.find((i) => i.id === itemId);
    if (item) {
      try {
        const newTotal = item.rate * nights;
        await updateCartItem(itemId, {
          checkInDate: editedDates.checkInDate,
          checkOutDate: editedDates.checkOutDate,
          nights: nights,
          total: newTotal,
        });
        await loadCart();
        setEditingItem(null);
        setEditedDates(null);
      } catch (error) {
        console.error("Error updating item:", error);
        alert("Failed to update item. Please try again.");
      }
    }
  };

  const handleToggleItem = (itemId: string) => {
    setSelectedItems((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(itemId)) {
        newSet.delete(itemId);
      } else {
        newSet.add(itemId);
      }
      return newSet;
    });
  };

  const handleSelectAll = (select: boolean) => {
    if (select) {
      setSelectedItems(new Set(cartItems.map((item) => item.id)));
    } else {
      setSelectedItems(new Set());
    }
  };

  const handleProceedToPayment = async () => {
    const selectedItemsList = cartItems.filter((item) =>
      selectedItems.has(item.id)
    );

    if (selectedItemsList.length === 0) {
      alert("Please select at least one item to proceed to payment!");
      return;
    }

    if (cartItems.length === 0) {
      alert("Your cart is empty!");
      return;
    }

    const customerSession = localStorage.getItem("customer_session");
    if (!customerSession) {
      navigate("/customer-login", {
        state: { redirectTo: "/cart", proceedToPayment: true },
      });
      return;
    }

    const customer = JSON.parse(customerSession);

    // Calculate total for selected items only
    const selectedTotal = selectedItemsList.reduce(
      (sum, item) => sum + item.total,
      0
    );

    // Navigate to payment page with only selected cart items
    navigate("/payment", {
      state: {
        cartItems: selectedItemsList,
        customer: customer,
        total: selectedTotal,
      },
    });
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-IN", {
      weekday: "short",
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  const formatTime = (timeString: string) => {
    return new Date(`2000-01-01T${timeString}`).toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-white to-emerald-50 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-emerald-200 border-t-emerald-600 rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-emerald-700">Loading cart...</p>
        </div>
      </div>
    );
  }

  // Check if customer is logged in
  const customerSession = localStorage.getItem("customer_session");
  if (!customerSession) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-white to-emerald-50">
        <div className="container mx-auto px-4 py-8">
          <div className="max-w-4xl mx-auto">
            <Button
              variant="ghost"
              onClick={() => navigate("/properties")}
              className="mb-4 text-emerald-700 hover:text-emerald-900"
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Properties
            </Button>

            <Card className="shadow-xl border-0 bg-white/80 backdrop-blur-sm">
              <CardContent className="flex flex-col items-center justify-center py-16">
                <ShoppingCart className="w-16 h-16 text-emerald-400 mb-4" />
                <h2 className="text-2xl font-semibold text-emerald-950 mb-2">
                  Please login to view your cart
                </h2>
                <p className="text-emerald-700 mb-6">
                  You need to be logged in to access your cart
                </p>
                <Button
                  onClick={() => navigate("/customer-login")}
                  className="bg-emerald-900 hover:bg-emerald-800 text-white"
                >
                  Login
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    );
  }

  if (cartItems.length === 0) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-white to-emerald-50">
        <div className="container mx-auto px-4 py-8">
          <div className="max-w-4xl mx-auto">
            <Button
              variant="ghost"
              onClick={() => navigate("/properties")}
              className="mb-4 text-emerald-700 hover:text-emerald-900"
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Properties
            </Button>

            <Card className="shadow-xl border-0 bg-white/80 backdrop-blur-sm">
              <CardContent className="flex flex-col items-center justify-center py-16">
                <ShoppingCart className="w-16 h-16 text-emerald-400 mb-4" />
                <h2 className="text-2xl font-semibold text-emerald-950 mb-2">
                  Your cart is empty
                </h2>
                <p className="text-emerald-700 mb-6">
                  Add properties to your cart to get started
                </p>
                <Button
                  onClick={() => navigate("/properties")}
                  className="bg-emerald-900 hover:bg-emerald-800 text-white"
                >
                  Browse Properties
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    );
  }

  const selectedItemsList = cartItems.filter((item) =>
    selectedItems.has(item.id)
  );
  const total = cartItems.reduce((sum, item) => sum + item.total, 0);
  const selectedTotal = selectedItemsList.reduce(
    (sum, item) => sum + item.total,
    0
  );
  const allSelected =
    cartItems.length > 0 && selectedItems.size === cartItems.length;
  const someSelected =
    selectedItems.size > 0 && selectedItems.size < cartItems.length;

  return (
    <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-white to-emerald-50">
      <div className="container mx-auto px-4 py-8 pt-24">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="max-w-6xl mx-auto"
        >
          {/* Header */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.2 }}
            className="mb-8"
          >
            <Button
              variant="ghost"
              onClick={() => navigate("/properties")}
              className="mb-4 text-emerald-700 hover:text-emerald-900 hover:bg-emerald-50 transition-all duration-200"
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Properties
            </Button>
            <h1 className="text-4xl font-bold text-emerald-950 mb-3">
              Booking Cart
            </h1>
            <p className="text-emerald-700 text-lg">
              {cartItems.length} item{cartItems.length > 1 ? "s" : ""} in your
              cart
            </p>
          </motion.div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Cart Items */}
            <div className="lg:col-span-2 space-y-6">
              {cartItems.map((item, index) => (
                <motion.div
                  key={item.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1 * index, duration: 0.5 }}
                  whileHover={{ y: -2 }}
                >
                  <Card
                    className={`shadow-2xl border-0 bg-white/90 backdrop-blur-sm hover:shadow-3xl transition-all duration-500 ${selectedItems.has(item.id)
                        ? "ring-2 ring-emerald-500 shadow-emerald-200/50"
                        : "ring-1 ring-slate-200"
                      }`}
                  >
                    <CardHeader className="pb-4">
                      <div className="flex justify-between items-start gap-4">
                        <div className="flex items-start gap-4 flex-1">
                          <motion.button
                            whileHover={{ scale: 1.1 }}
                            whileTap={{ scale: 0.9 }}
                            onClick={() => handleToggleItem(item.id)}
                            className="mt-1 flex-shrink-0 p-1 rounded-md hover:bg-emerald-50 transition-colors"
                            aria-label={
                              selectedItems.has(item.id)
                                ? "Deselect item"
                                : "Select item"
                            }
                          >
                            {selectedItems.has(item.id) ? (
                              <CheckSquare className="w-6 h-6 text-emerald-600" />
                            ) : (
                              <Square className="w-6 h-6 text-slate-400 hover:text-emerald-500" />
                            )}
                          </motion.button>
                          <div className="flex-1">
                            <CardTitle className="text-2xl text-emerald-950 mb-3">
                              {item.propertyName}
                            </CardTitle>
                            {item.property && (
                              <div className="flex items-center gap-2 text-emerald-700">
                                <MapPin className="w-5 h-5" />
                                <span className="text-lg">
                                  {item.property.city}, {item.property.state}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                        <motion.div whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }}>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleRemove(item.id)}
                            className="text-red-600 hover:text-red-700 hover:bg-red-50 p-2 rounded-lg transition-all duration-200"
                          >
                            <Trash2 className="w-5 h-5" />
                          </Button>
                        </motion.div>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-6 pt-2">
                      {/* Dates */}
                      {editingItem === item.id ? (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          className="space-y-4 bg-emerald-50 p-4 rounded-lg border border-emerald-200"
                        >
                          <div>
                            <label className="block text-base font-semibold text-emerald-900 mb-2">
                              Check-in Date
                            </label>
                            <input
                              type="date"
                              value={editedDates?.checkInDate || ""}
                              onChange={(e) =>
                                setEditedDates({
                                  ...editedDates!,
                                  checkInDate: e.target.value,
                                })
                              }
                              min={new Date().toISOString().split("T")[0]}
                              className="w-full px-4 py-3 border border-emerald-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all duration-200"
                            />
                          </div>
                          <div>
                            <label className="block text-base font-semibold text-emerald-900 mb-2">
                              Check-out Date
                            </label>
                            <input
                              type="date"
                              value={editedDates?.checkOutDate || ""}
                              onChange={(e) =>
                                setEditedDates({
                                  ...editedDates!,
                                  checkOutDate: e.target.value,
                                })
                              }
                              min={
                                editedDates?.checkInDate ||
                                new Date().toISOString().split("T")[0]
                              }
                              className="w-full px-4 py-3 border border-emerald-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all duration-200"
                            />
                          </div>
                          <div className="flex gap-3">
                            <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
                              <Button
                                size="sm"
                                onClick={() => handleSaveEdit(item.id)}
                                className="bg-emerald-700 hover:bg-emerald-800 text-white px-6 py-2 shadow-md"
                              >
                                Save Changes
                              </Button>
                            </motion.div>
                            <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setEditingItem(null);
                                  setEditedDates(null);
                                }}
                                className="border-emerald-600 text-emerald-700 hover:bg-emerald-50 px-6 py-2"
                              >
                                Cancel
                              </Button>
                            </motion.div>
                          </div>
                        </motion.div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                          <div className="bg-emerald-50 p-4 rounded-lg border border-emerald-200">
                            <div className="flex items-center gap-2 text-emerald-700 mb-2">
                              <Calendar className="w-5 h-5" />
                              <span className="font-semibold text-lg">Check-in</span>
                            </div>
                            <div className="text-emerald-600 font-medium">
                              {formatDate(item.checkInDate)}
                            </div>
                            <div className="text-sm text-emerald-500">
                              {formatTime(item.checkInTime)}
                            </div>
                          </div>
                          <div className="bg-emerald-50 p-4 rounded-lg border border-emerald-200">
                            <div className="flex items-center gap-2 text-emerald-700 mb-2">
                              <Calendar className="w-5 h-5" />
                              <span className="font-semibold text-lg">Check-out</span>
                            </div>
                            <div className="text-emerald-600 font-medium">
                              {formatDate(item.checkOutDate)}
                            </div>
                            <div className="text-sm text-emerald-500">
                              {formatTime(item.checkOutTime)}
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Booking Details */}
                      <div className="bg-white p-4 rounded-lg border border-emerald-100 space-y-3">
                        <div className="text-emerald-700">
                          <span className="font-semibold text-base">Duration:</span>{" "}
                          <span className="text-lg font-medium">{item.nights} night{item.nights > 1 ? "s" : ""}</span>
                        </div>
                        {item.guests && (
                          <div className="text-emerald-700">
                            <span className="font-semibold text-base">Guests:</span>{" "}
                            <span className="text-lg font-medium">{item.guests}</span>
                          </div>
                        )}
                      </div>

                      {/* Special Requests */}
                      {item.specialRequests && (
                        <div className="bg-amber-50 p-4 rounded-lg border border-amber-200">
                          <span className="font-semibold text-amber-900 text-base">
                            Special Requests:
                          </span>
                          <p className="text-amber-800 mt-2 leading-relaxed">
                            {item.specialRequests}
                          </p>
                        </div>
                      )}

                      {/* Price */}
                      <div className="bg-gradient-to-r from-emerald-50 to-emerald-100/50 p-4 rounded-lg border border-emerald-200">
                        <div className="flex justify-between items-center">
                          <div className="text-emerald-700">
                            <div className="text-base font-medium">
                              ₹{item.rate.toLocaleString()} × {item.nights} night
                              {item.nights > 1 ? "s" : ""}
                            </div>
                          </div>
                          <div className="text-2xl font-bold text-emerald-950">
                            ₹{item.total.toLocaleString()}
                          </div>
                        </div>
                      </div>

                      {/* Edit Button */}
                      {editingItem !== item.id && (
                        <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleEditDates(item)}
                            className="w-full border-2 border-emerald-600 text-emerald-700 hover:bg-emerald-50 hover:border-emerald-700 py-3 text-base font-semibold shadow-md hover:shadow-lg transition-all duration-300"
                          >
                            <Edit className="w-5 h-5 mr-2" />
                            Edit Dates
                          </Button>
                        </motion.div>
                      )}
                    </CardContent>
                  </Card>
                </motion.div>
              ))}

              {/* Add More Properties */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 * cartItems.length, duration: 0.5 }}
                whileHover={{ y: -2 }}
              >
                <Card className="shadow-2xl border-2 border-dashed border-emerald-300 bg-white/90 backdrop-blur-sm hover:shadow-3xl hover:border-emerald-400 transition-all duration-500">
                  <CardContent className="flex items-center justify-center py-12">
                    <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
                      <Button
                        variant="outline"
                        onClick={() => navigate("/properties")}
                        className="border-2 border-emerald-600 text-emerald-700 hover:bg-emerald-50 hover:border-emerald-700 px-8 py-4 text-lg font-semibold shadow-md hover:shadow-lg transition-all duration-300"
                      >
                        <Plus className="w-5 h-5 mr-2" />
                        Add More Properties
                      </Button>
                    </motion.div>
                  </CardContent>
                </Card>
              </motion.div>
            </div>

            {/* Summary */}
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.3, duration: 0.5 }}
            >
              <Card className="shadow-2xl border-0 bg-white/95 backdrop-blur-sm sticky top-8 hover:shadow-3xl transition-all duration-500">
                <CardHeader className="bg-gradient-to-r from-emerald-50 to-emerald-100/50">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-2xl text-emerald-950 flex items-center gap-2">
                      <div className="w-1 h-6 bg-emerald-600 rounded-full"></div>
                      Order Summary
                    </CardTitle>
                    <motion.button
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={() => handleSelectAll(!allSelected)}
                      className="flex items-center gap-2 text-emerald-700 hover:text-emerald-900 hover:bg-emerald-100 px-3 py-2 rounded-lg transition-all duration-200"
                    >
                      {allSelected ? (
                        <CheckSquare className="w-5 h-5" />
                      ) : (
                        <Square className="w-5 h-5" />
                      )}
                      <span className="font-medium">{allSelected ? "Deselect All" : "Select All"}</span>
                    </motion.button>
                  </div>
                  <p className="text-emerald-600 mt-2 font-medium">
                    {selectedItems.size} of {cartItems.length} item
                    {cartItems.length !== 1 ? "s" : ""} selected
                  </p>
                </CardHeader>
                <CardContent className="space-y-6 p-6">
                  <div className="space-y-3 max-h-72 overflow-y-auto pr-2">
                    {cartItems.map((item, index) => (
                      <motion.div
                        key={item.id}
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.05 * index }}
                        className={`flex justify-between p-3 rounded-lg border transition-all duration-200 ${selectedItems.has(item.id)
                            ? "bg-emerald-50 text-emerald-900 border-emerald-200 shadow-sm"
                            : "text-emerald-700 opacity-60 border-emerald-100 hover:opacity-80"
                          }`}
                      >
                        <div className="flex items-center gap-3 flex-1 min-w-0">
                          <motion.button
                            whileHover={{ scale: 1.1 }}
                            whileTap={{ scale: 0.9 }}
                            onClick={() => handleToggleItem(item.id)}
                            className="flex-shrink-0 p-1 rounded hover:bg-emerald-100 transition-colors"
                            aria-label={
                              selectedItems.has(item.id)
                                ? "Deselect item"
                                : "Select item"
                            }
                          >
                            {selectedItems.has(item.id) ? (
                              <CheckSquare className="w-5 h-5" />
                            ) : (
                              <Square className="w-5 h-5" />
                            )}
                          </motion.button>
                          <span className="truncate font-medium">{item.propertyName}</span>
                        </div>
                        <span className="ml-3 flex-shrink-0 font-semibold">
                          ₹{item.total.toLocaleString()}
                        </span>
                      </motion.div>
                    ))}
                  </div>
                  <div className="border-t border-emerald-200 pt-6 space-y-4">
                    {someSelected && (
                      <div className="flex justify-between text-emerald-700 bg-emerald-50 p-3 rounded-lg">
                        <span className="font-medium">Selected Items Total:</span>
                        <span className="font-bold text-lg">
                          ₹{selectedTotal.toLocaleString()}
                        </span>
                      </div>
                    )}
                    <div className="bg-gradient-to-r from-emerald-50 to-emerald-100/50 p-4 rounded-lg border border-emerald-200">
                      <div className="flex justify-between items-center">
                        <span className="text-xl font-bold text-emerald-950">
                          {someSelected ? "Selected Total" : "Total Amount"}
                        </span>
                        <span className="text-3xl font-bold text-emerald-950">
                          ₹{selectedTotal.toLocaleString()}
                        </span>
                      </div>
                    </div>
                    <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                      <Button
                        onClick={handleProceedToPayment}
                        disabled={loading || selectedItemsList.length === 0}
                        className="w-full bg-gradient-to-r from-emerald-900 to-emerald-800 hover:from-emerald-800 hover:to-emerald-700 text-white py-4 text-lg font-semibold shadow-lg hover:shadow-xl transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {loading ? (
                          <div className="flex items-center gap-2">
                            <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                            Processing...
                          </div>
                        ) : (
                          <>
                            <CreditCard className="w-5 h-5 mr-2" />
                            Proceed to Payment ({selectedItemsList.length} item
                            {selectedItemsList.length !== 1 ? "s" : ""})
                          </>
                        )}
                      </Button>
                    </motion.div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          </div>
        </motion.div>
      </div>
    </div>
  );
};

export default Cart;
