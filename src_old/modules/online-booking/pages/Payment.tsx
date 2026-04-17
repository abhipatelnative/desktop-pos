import React, { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  CreditCard,
  Shield,
  CheckCircle,
  ArrowLeft,
  Calendar,
  User,
  MapPin,
  Clock,
  Users,
  AlertCircle,
  Mail,
  Phone,
} from "lucide-react";
import { getCart, clearCart, CartItem } from "../utils/cart";
import { resolveTaxPercentage, GstRule } from "@/utils/taxUtils";

declare global {
  interface Window {
    Razorpay: any;
  }
}

interface Customer {
  id: string;
  name: string;
  email: string;
  contact: string;
}

const Payment = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    cartItems: locationCartItems,
    customer: locationCustomer,
    total: locationTotal,
    directPayment,
  } = location.state || {};

  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadingData, setLoadingData] = useState(true);
  const [razorpayLoaded, setRazorpayLoaded] = useState(false);
  const [scriptError, setScriptError] = useState(false);
  const [masterRazorpayKey, setMasterRazorpayKey] = useState<string | null>(null);
  const [masterPropertyId, setMasterPropertyId] = useState<string | null>(null);
  const [companyTaxSlabs, setCompanyTaxSlabs] = useState<GstRule[]>([]);

  useEffect(() => {
    // Check if Razorpay script is already loaded
    if (window.Razorpay) {
      console.log("✅ Razorpay already loaded");
      setRazorpayLoaded(true);
    } else {
      // Check if script is already being loaded
      const existingScript = document.querySelector(
        'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
      ) as HTMLScriptElement;
      if (existingScript) {
        console.log("⏳ Razorpay script already loading");
        existingScript.onload = () => setRazorpayLoaded(true);
      } else {
        // Load Razorpay script
        const script = document.createElement("script");
        script.src = "https://checkout.razorpay.com/v1/checkout.js";
        script.onload = () => {
          console.log("✅ Razorpay script loaded successfully");
          setRazorpayLoaded(true);
        };
        script.onerror = () => {
          console.error("❌ Failed to load Razorpay script");
          setScriptError(true);
        };
        document.body.appendChild(script);
      }
    }

    // Load customer session and cart
    const loadData = async () => {
      setLoadingData(true);
      try {
        let itemsToProcess: CartItem[] = [];

        // First, try to use location state data if available
        if (
          locationCustomer &&
          locationCartItems &&
          locationCartItems.length > 0
        ) {
          setCustomer(locationCustomer);
          itemsToProcess = locationCartItems;
        } else {
          // Fallback to loading from localStorage and database
          const customerSession = localStorage.getItem("customer_session");
          if (!customerSession) {
            navigate("/customer-login", { state: { redirectTo: "/payment" } });
            return;
          }
          const customerData = JSON.parse(customerSession);
          setCustomer(customerData);

          // Load cart items from database
          itemsToProcess = await getCart();
          if (itemsToProcess.length === 0) {
            navigate("/cart");
            return;
          }
        }

        // Fetch company tax slabs globally for GST calculation
        let taxSlabs: GstRule[] = [];
        try {
          const { data: configData } = await supabase
            .from("company_configuration")
            .select("gst_rules")
            .single();
          if (configData && configData.gst_rules) {
            taxSlabs = configData.gst_rules as any[];
            setCompanyTaxSlabs(taxSlabs);
          }
        } catch (e) {
          console.error("Error fetching tax rules:", e);
        }

        // Calculate total including GST
        let calculatedTotal = 0;
        const updatedItems = await Promise.all(itemsToProcess.map(async (item) => {
          let taxPercentage = 0;
          let taxAmount = 0;
          let subtotal = item.rate * (item.nights || 1) * (item.roomsNeeded || 1);

          try {
            // Need the master property rules to resolve taxes properly
            const { data } = await supabase
                .from("properties_admin")
                .select("master_properties(gst_rules, is_gst_inclusive)")
                .eq("id", item.propertyId)
                .single();

            const isGstInclusive = data?.master_properties?.is_gst_inclusive;

            if (isGstInclusive) {
              taxPercentage = 0;
              taxAmount = 0;
            } else {
              const masterGstRules = data?.master_properties?.gst_rules;
              const taxDetails = resolveTaxPercentage(item.rate || 0, masterGstRules as any, taxSlabs);
              if (taxDetails.source !== 'none') {
                taxPercentage = taxDetails.taxPercentage;
                taxAmount = (subtotal * taxPercentage) / 100;
              }
            }
          } catch (e) {
            console.error("Error calculating item GST:", e);
          }

          calculatedTotal += subtotal + taxAmount;
          return {
            ...item,
            subtotal: subtotal,
            taxPercentage: taxPercentage,
            taxAmount: taxAmount,
            total: subtotal + taxAmount
          };
        }));

        setCartItems(updatedItems);
        // Force the newly calculated total which safely guarantees GST inclusion
        setTotal(calculatedTotal);
      } catch (error) {
        console.error("Error loading payment data:", error);
        navigate("/cart");
      } finally {
        setLoadingData(false);
      }
    };

    loadData();
  }, []);

  // Fetch master property Razorpay key based on cart items
  useEffect(() => {
    const fetchMasterKey = async () => {
      if (cartItems.length === 0) return;
      try {
        // Use the first cart item's property to find its master
        const { data, error } = await supabase
          .from("properties_admin")
          .select("master_property_id, master_properties(razorpay_key_id)")
          .eq("id", cartItems[0].propertyId)
          .single();

        if (!error && data?.master_property_id) {
          setMasterPropertyId(data.master_property_id);
          if (data?.master_properties?.razorpay_key_id) {
            setMasterRazorpayKey(data.master_properties.razorpay_key_id);
          }
        }
      } catch (err) {
        console.error("Error fetching master Razorpay key:", err);
      }
    };
    fetchMasterKey();
  }, [cartItems]);

  const createBookings = async (paymentId: string, orderId: string) => {
    if (!customer || cartItems.length === 0) throw new Error("Invalid data");

    const allRoomBookings = [];
    const propertyBookings = [];

    // Process each cart item
    for (const item of cartItems) {
      if (item.roomType && item.roomsNeeded) {
        // Room-based booking - get available rooms and create bookings
        try {
          // Get available rooms for this room type
          const { data: availableRooms, error: roomsError } = await supabase
            .from("rooms")
            .select("id, room_number, properties_admin(name)")
            .eq("property_id", item.propertyId)
            .eq("room_type_id", item.roomType.id)
            .eq("is_active", true)
            .eq("is_deleted", false)
            .limit(item.roomsNeeded);

          if (roomsError) throw roomsError;

          if (!availableRooms || availableRooms.length < item.roomsNeeded) {
            throw new Error(
              `Only ${availableRooms?.length || 0} ${item.roomType.name
              } rooms available, but ${item.roomsNeeded} requested.`
            );
          }

          // Create room bookings for each room
          for (const room of availableRooms) {
            // Prepare guest details for JSON storage
            const adultGuests = item.guestDetails
              ? item.guestDetails
                .filter((g) => !g.age || g.age >= 18)
                .map((g) => ({
                  title: g.title,
                  firstName: g.firstName,
                  lastName: g.lastName,
                  email: g.email,
                  phone: g.phone,
                  age: g.age,
                  isMainGuest: g.isMainGuest,
                }))
              : [];

            const childGuests = item.guestDetails
              ? item.guestDetails
                .filter((g) => g.age && g.age < 18)
                .map((g) => ({
                  title: g.title,
                  firstName: g.firstName,
                  lastName: g.lastName,
                  age: g.age,
                }))
              : [];

            const roomBookingData = {
              room_id: room.id,
              customer_id: customer.id,
              guest_name: customer.name,
              guest_email: customer.email,
              guest_phone: customer.contact,
              check_in_date: item.checkInDate,
              check_out_date: item.checkOutDate,
              check_in_time: item.checkInTime,
              check_out_time: item.checkOutTime,
              adults:
                adultGuests.length ||
                Math.ceil((item.guests || 2) / item.roomsNeeded),
              children: childGuests.length,
              rate: item.rate,
              advance_amount: item.rate,
              special_requests: item.specialRequests,
              status: "confirmed",
              property_name: room.properties_admin?.name || item.propertyName,
              room_number: room.room_number,
              room_type: item.roomType.name,
              room_type_id: item.roomType.id,
              adult_guests: adultGuests,
              child_guests: childGuests,
              // Jalsa Schema Compatibility
              tax_percentage: item.taxPercentage || 0,
              total_amount: (item.total / (item.roomsNeeded || 1)),
            };

            const { data: roomBooking, error: bookingError } = await supabase
              .from("room_bookings")
              .insert(roomBookingData)
              .select()
              .single();

            if (bookingError) throw bookingError;
            allRoomBookings.push(roomBooking);
          }
        } catch (error) {
          console.error("Room booking creation failed:", error);
          throw new Error(
            `Failed to book ${item.roomsNeeded} ${item.roomType.name} room${item.roomsNeeded > 1 ? "s" : ""
            }. ${error.message}`
          );
        }
      } else {
        // Property-based booking (legacy)
        const bookingData = {
          customer_id: customer.id,
          customer_name: customer.name,
          customer_email: customer.email,
          customer_contact: customer.contact,
          property_name: item.propertyName,
          check_in_date: item.checkInDate,
          check_out_date: item.checkOutDate,
          check_in_time: item.checkInTime,
          check_out_time: item.checkOutTime,
          rate: item.total,
          status: "booked",
        };

        const { data: booking, error: bookingError } = await supabase
          .from("property_bookings")
          .insert(bookingData)
          .select()
          .single();

        if (bookingError) throw bookingError;
        propertyBookings.push(booking);
      }
    }

    // Create transaction record with rate breakdown data
    const transactionMeta = {
      room_bookings: allRoomBookings.map((rb) => rb.id),
      property_bookings: propertyBookings.map((pb) => pb.id),
    };

    // Add rate breakdown data for invoice generation
    const rateBreakdownData = [];
    cartItems.forEach((item) => {
      if (item.roomType && item.roomType.rateBreakdown) {
        rateBreakdownData.push({
          propertyName: item.propertyName,
          roomTypeName: item.roomType.name,
          roomsNeeded: item.roomsNeeded,
          rateBreakdown: item.roomType.rateBreakdown
        });
      }
    });

    if (rateBreakdownData.length > 0) {
      transactionMeta.rate_breakdown_items = rateBreakdownData;
    }

    const { data: transaction, error: transactionError } = await supabase
      .from("transactions")
      .insert({
        customer_id: customer.id,
        provider: "razorpay",
        amount: total,
        currency: "INR",
        status: "completed",
        provider_payment_id: paymentId,
        provider_order_id: orderId,
        meta: transactionMeta,
      })
      .select()
      .single();

    if (transactionError) throw transactionError;

    // Create billing records for property bookings
    if (propertyBookings.length > 0) {
      const billingData = propertyBookings.map((booking) => ({
        booking_id: booking.id,
        transaction_id: transaction.id,
        total_amount: booking.rate,
        advance_amount: booking.rate,
        paid_amount: booking.rate,
        final_amount: booking.rate,
        payment_status: "paid",
      }));

      const { error: billingError } = await supabase
        .from("property_billing")
        .insert(billingData);

      if (billingError) throw billingError;
    }

    // Create billing records for room bookings
    if (allRoomBookings.length > 0) {
      const roomBillingData = allRoomBookings.map((roomBooking) => {
        const amount = roomBooking.rate || 0;

        return {
          booking_id: roomBooking.id,
          transaction_id: transaction.id,
          total_amount: amount,
          advance_amount: amount,
          paid_amount: amount,
          final_amount: amount,
          payment_status: "paid",
        };
      });

      const { error: roomBillingError } = await supabase
        .from("room_billing")
        .insert(roomBillingData);

      if (roomBillingError) throw roomBillingError;
    }

    return {
      roomBookings: allRoomBookings,
      propertyBookings,
      transaction,
    };
  };

  const handleRazorpayPayment = async () => {
    // Prevent multiple simultaneous calls
    if (loading) {
      console.log("⚠️ Payment already in progress");
      return;
    }

    console.log("🚀 Starting Razorpay payment flow");
    console.log("📋 Razorpay loaded:", razorpayLoaded);
    console.log("📋 Customer:", customer);
    console.log("📋 Cart items:", cartItems.length);
    console.log("📋 Razorpay key:", import.meta.env.VITE_RAZORPAY_KEY_ID);

    if (scriptError) {
      alert("Razorpay script failed to load. Please refresh and try again.");
      return;
    }

    if (!razorpayLoaded) {
      alert("Payment gateway is still loading. Please wait and try again.");
      return;
    }

    if (!window.Razorpay) {
      alert("Razorpay is not available. Please refresh and try again.");
      return;
    }

    if (!customer || cartItems.length === 0) {
      alert("Invalid payment data. Please try again.");
      return;
    }

    const razorpayKey = masterRazorpayKey || import.meta.env.VITE_RAZORPAY_KEY_ID;
    if (!razorpayKey || razorpayKey === "YOUR_RAZORPAY_KEY_ID") {
      alert("Payment configuration error. Please contact support.");
      return;
    }

    setLoading(true);

    try {
      // Create order on backend
      const rawBackendUrl = import.meta.env.VITE_BACKEND_URL || "https://hotelapi.nsserver.in";
      const backendUrl = rawBackendUrl.replace(/\/api\/?$/, "").replace(/\/+$/, "");

      console.log("📡 Creating order on backend:", backendUrl);
      const createOrderResponse = await fetch(
        `${backendUrl}/api/razorpay/create-order`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            amount: Math.round(total * 100),
            currency: "INR",
            receipt: `bk_${customer.id.substring(0, 8)}_${Date.now()
              .toString()
              .slice(-8)}`,
            master_property_id: masterPropertyId || undefined,
          }),
        }
      );

      console.log("📦 Order response status:", createOrderResponse.status);

      if (!createOrderResponse.ok) {
        const errorData = await createOrderResponse.json().catch(() => ({}));
        console.error("❌ Order creation failed server-side:", errorData);

        const details = errorData.details || errorData.error || "Unknown server error";
        throw new Error(`Backend Error: ${details}`);
      }

      const orderData = await createOrderResponse.json();
      console.log("✅ Order created:", orderData);
      const orderId = orderData.order?.id || orderData.id;

      if (!orderId) {
        throw new Error("Order ID missing from backend response");
      }

      const options = {
        key: razorpayKey,
        amount: total * 100, // Amount in paise
        currency: "INR",
        name: "Meadow De Jalsa",
        description: `Booking for ${cartItems.length} propert${cartItems.length > 1 ? "ies" : "y"
          }`,
        order_id: orderId,
        prefill: {
          name: customer.name,
          email: customer.email,
          contact: customer.contact,
        },
        theme: {
          color: "#065f46", // emerald-900
        },
        handler: async function (response: any) {
          try {
            // Verify payment with backend
            console.log("🔍 Verifying payment with backend...");
            const verifyResponse = await fetch(
              `${backendUrl}/api/razorpay/verify-payment`,
              {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  razorpay_order_id: response.razorpay_order_id,
                  razorpay_payment_id: response.razorpay_payment_id,
                  razorpay_signature: response.razorpay_signature,
                  master_property_id: masterPropertyId || undefined,
                }),
              }
            );

            const verifyData = await verifyResponse.json();

            if (!verifyData.success || !verifyData.verified) {
              alert("Payment verification failed. Please contact support.");
              setLoading(false);
              return;
            }

            // Payment verified, create bookings
            await createBookings(
              response.razorpay_payment_id,
              response.razorpay_order_id
            );

            // Send email notifications to customer and admin
            let emailSent = false;
            try {
              const emailData = {
                customerName: customer.name,
                customerEmail: customer.email,
                customerContact: customer.contact,
                bookings: cartItems.map((item) => ({
                  propertyName: item.propertyName,
                  roomType: item.roomType
                    ? {
                      name: item.roomType.name,
                      id: item.roomType.id,
                    }
                    : null,
                  roomsNeeded: item.roomsNeeded || 1,
                  checkInDate: item.checkInDate,
                  checkOutDate: item.checkOutDate,
                  checkInTime: item.checkInTime,
                  checkOutTime: item.checkOutTime,
                  nights: item.nights || 1,
                  rate: item.rate,
                  total: item.total,
                  specialRequests: item.specialRequests || null,
                })),
                total: total,
                paymentId: response.razorpay_payment_id,
                orderId: response.razorpay_order_id,
              };

              console.log(
                "Sending payment confirmation emails with data:",
                emailData
              );

              const emailResponse = await fetch(
                `${backendUrl}/api/send-payment-confirmation`,
                {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/json",
                  },
                  body: JSON.stringify(emailData),
                }
              );

              const emailResult = await emailResponse.json();

              if (!emailResponse.ok) {
                console.error("Email API error:", emailResult);
                throw new Error(
                  emailResult.error || "Failed to send email notification"
                );
              }

              console.log(
                "Payment confirmation emails sent successfully:",
                emailResult
              );
              emailSent = true;
            } catch (emailError) {
              console.error(
                "Error sending payment confirmation emails:",
                emailError
              );
              // Don't fail the entire process if email fails - payment was successful
              // The booking is already created, so we just log the error
            }

            // Clear cart only if this wasn't a direct payment
            // (direct payments don't add items to cart, so nothing to clear)
            if (!directPayment) {
              await clearCart();
            }

            // Navigate to success page
            navigate("/booking-success", {
              state: {
                bookings: cartItems,
                customer: customer,
                paymentId: response.razorpay_payment_id,
                orderId: response.razorpay_order_id,
                total: total,
                emailSent: emailSent,
              },
            });
          } catch (error) {
            console.error("Error processing payment:", error);
            const errorMsg = error.message || "Unknown error occurred";
            alert(
              `Payment successful but booking failed: ${errorMsg}. Please contact support with your payment ID: ${response.razorpay_payment_id}`
            );
            setLoading(false);
          }
        },
        modal: {
          ondismiss: function () {
            setLoading(false);
          },
        },
      };

      console.log("💳 Creating Razorpay instance with options:", {
        ...options,
        key: options.key.substring(0, 10) + "...",
      });

      const razorpay = new window.Razorpay(options);
      console.log("💳 Opening Razorpay checkout...");
      razorpay.open();
    } catch (error) {
      console.error("RAZORPAY ERROR:", error);
      console.error("❌ Payment error:", error);
      alert("Payment failed. Please try again.");
      setLoading(false);
    }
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

  // Show loading state while data is being loaded
  if (loadingData) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-white to-emerald-50 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-emerald-200 border-t-emerald-600 rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-emerald-700">Loading payment details...</p>
        </div>
      </div>
    );
  }

  // Show error if data is invalid after loading completes
  if (!customer || cartItems.length === 0) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-white to-emerald-50 flex items-center justify-center">
        <div className="text-center">
          <p className="text-emerald-700 mb-4">
            Invalid payment data. Please add items to your cart first.
          </p>
          <Button
            onClick={() => navigate("/cart")}
            className="bg-emerald-900 hover:bg-emerald-800"
          >
            Back to Cart
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-white to-emerald-50">
      <div className="container mx-auto px-4 py-8 pt-24">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="max-w-5xl mx-auto"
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
              onClick={() => {
                if (directPayment) {
                  // If coming from PropertyDetails, go back to property details
                  navigate(-1);
                } else {
                  // If coming from cart, go to cart
                  navigate("/cart");
                }
              }}
              className="mb-4 text-emerald-700 hover:text-emerald-900 hover:bg-emerald-50 transition-all duration-200"
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              {directPayment ? 'Back' : 'Back to Cart'}
            </Button>
            <h1 className="text-4xl font-bold text-emerald-950 mb-3">
              Complete Payment
            </h1>
            <p className="text-emerald-700 text-lg">
              Confirm your booking payment securely
            </p>
          </motion.div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Booking Summary */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3, duration: 0.5 }}
              className="lg:col-span-2"
            >
              <Card className="shadow-2xl border-0 bg-white/90 backdrop-blur-sm hover:shadow-3xl transition-all duration-500">
                <CardHeader className="bg-gradient-to-r from-emerald-50 to-emerald-100/50">
                  <CardTitle className="text-2xl text-emerald-950 flex items-center gap-2">
                    <div className="w-1 h-6 bg-emerald-600 rounded-full"></div>
                    Booking Summary
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-8 p-6">
                  {/* Properties */}
                  <div className="border-b border-emerald-200 pb-6">
                    <h3 className="font-bold text-emerald-950 mb-4 text-xl">
                      {cartItems.length} Propert
                      {cartItems.length > 1 ? "ies" : "y"}
                    </h3>
                    <div className="space-y-6">
                      {cartItems.map((item, index) => (
                        <motion.div
                          key={item.id}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: 0.1 * index }}
                          className="bg-gradient-to-r from-emerald-50 to-emerald-100/30 border border-emerald-200 rounded-xl p-5 shadow-sm hover:shadow-md transition-all duration-300"
                        >
                          <h5 className="font-bold text-emerald-950 mb-3 text-lg">
                            {item.propertyName}
                            {item.roomType && (
                              <span className="block text-sm font-medium text-emerald-700 mt-1">
                                {item.roomType.name} × {item.roomsNeeded} room
                                {item.roomsNeeded > 1 ? "s" : ""}
                              </span>
                            )}
                          </h5>
                          {item.property && (
                            <div className="flex items-center gap-2 text-emerald-700 mb-4">
                              <MapPin className="w-5 h-5" />
                              <span className="font-medium text-base">
                                {item.property.city}, {item.property.state}
                              </span>
                            </div>
                          )}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                            <div className="bg-white p-3 rounded-lg border border-emerald-100">
                              <span className="text-emerald-700 font-semibold block mb-1">
                                Check-in
                              </span>
                              <span className="text-emerald-600 font-medium">
                                {formatDate(item.checkInDate)}
                              </span>
                              <br />
                              <span className="text-emerald-500 text-sm">
                                {formatTime(item.checkInTime)}
                              </span>
                            </div>
                            <div className="bg-white p-3 rounded-lg border border-emerald-100">
                              <span className="text-emerald-700 font-semibold block mb-1">
                                Check-out
                              </span>
                              <span className="text-emerald-600 font-medium">
                                {formatDate(item.checkOutDate)}
                              </span>
                              <br />
                              <span className="text-emerald-500 text-sm">
                                {formatTime(item.checkOutTime)}
                              </span>
                            </div>
                          </div>
                          <div className="bg-white p-3 rounded-lg border border-emerald-100 mb-3">
                            {item.roomType && item.roomType.rateBreakdown && item.roomType.rateBreakdown.length > 0 ? (
                              <div className="space-y-2">
                                <div className="text-emerald-700 font-semibold">
                                  {item.roomType.name} × {item.roomsNeeded} room{item.roomsNeeded > 1 ? 's' : ''}
                                </div>
                                <div className="text-xs text-emerald-600 space-y-1">
                                  {(() => {
                                    const groupedRates = item.roomType.rateBreakdown.reduce((acc, rateItem) => {
                                      const price = rateItem.basePrice;
                                      if (!acc[price]) acc[price] = [];
                                      acc[price].push(new Date(rateItem.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }));
                                      return acc;
                                    }, {} as Record<number, string[]>);

                                    return Object.entries(groupedRates).map(([price, dates]) => (
                                      <div key={price}>
                                        {dates.join(', ')} – ₹{parseInt(price).toLocaleString()}
                                      </div>
                                    ));
                                  })()}
                                </div>
                                <div className="text-emerald-700 font-semibold">
                                  {item.roomsNeeded} room{item.roomsNeeded > 1 ? 's' : ''} for selected dates =  ₹{item.total.toLocaleString()}
                                </div>
                                <div className="text-emerald-950 font-bold text-lg">

                                </div>
                              </div>
                            ) : (
                              <>
                                <span className="text-emerald-700 font-semibold">
                                  {item.roomsNeeded && item.roomsNeeded > 1
                                    ? `${item.roomsNeeded} rooms × `
                                    : ""}
                                  {item.nights} night{item.nights > 1 ? "s" : ""} ×
                                  ₹{item.rate.toLocaleString()} =
                                </span>
                                <span className="text-emerald-950 font-bold text-lg ml-2">
                                  ₹{item.total.toLocaleString()}
                                </span>
                              </>
                            )}
                          </div>
                          {item.specialRequests && (
                            <div className="bg-amber-50 p-3 rounded-lg border border-amber-200">
                              <span className="font-semibold text-amber-900">
                                Special Requests:{" "}
                              </span>
                              <span className="text-amber-800">
                                {item.specialRequests}
                              </span>
                            </div>
                          )}
                        </motion.div>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>

            {/* Payment Section */}
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.4, duration: 0.5 }}
            >
              <Card className="shadow-2xl border-0 bg-white/95 backdrop-blur-sm sticky top-8 hover:shadow-3xl transition-all duration-500">
                <CardHeader className="bg-gradient-to-r from-emerald-50 to-emerald-100/50">
                  <CardTitle className="text-2xl text-emerald-950 flex items-center gap-2">
                    <div className="w-1 h-6 bg-emerald-600 rounded-full"></div>
                    Payment Details
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-8 p-6">
                  {/* Price Breakdown */}
                  <div className="space-y-4">
                    <div className="space-y-3">
                      {cartItems.map((item, index) => (
                        <motion.div
                          key={item.id}
                          initial={{ opacity: 0, x: -10 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: 0.05 * index }}
                          className="p-3 bg-emerald-50 rounded-lg border border-emerald-200 space-y-2"
                        >
                          <div className="flex justify-between">
                            <div className="truncate">
                              <span className="font-medium block">
                                {item.propertyName}
                              </span>
                              {item.roomType && (
                                <span className="text-sm text-emerald-600">
                                  {item.roomType.name} × {item.roomsNeeded}
                                </span>
                              )}
                            </div>
                            <span className="font-semibold text-emerald-700">
                              ₹{item.total.toLocaleString()}
                            </span>
                          </div>
                          {item.roomType && item.roomType.rateBreakdown && item.roomType.rateBreakdown.length > 0 && (
                            <div className="text-xs text-emerald-600 space-y-1">
                              {(() => {
                                const groupedRates = item.roomType.rateBreakdown.reduce((acc, rateItem) => {
                                  const price = rateItem.basePrice;
                                  if (!acc[price]) acc[price] = [];
                                  acc[price].push(new Date(rateItem.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }));
                                  return acc;
                                }, {} as Record<number, string[]>);

                                return Object.entries(groupedRates).map(([price, dates]) => (
                                  <div key={price}>
                                    {dates.join(', ')} – ₹{parseInt(price).toLocaleString()}
                                  </div>
                                ));
                              })()}
                            </div>
                          )}
                        </motion.div>
                      ))}
                    </div>
                    <div className="bg-gradient-to-r from-emerald-50 to-emerald-100/50 p-4 rounded-xl border border-emerald-200">
                      <div className="flex justify-between font-bold text-emerald-950">
                        <span className="text-xl">Total Amount</span>
                        <span className="text-3xl">
                          ₹{total.toLocaleString()}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Payment Methods */}
                  <div className="space-y-4">
                    <motion.div
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                    >
                      <Button
                        onClick={handleRazorpayPayment}
                        disabled={loading || !razorpayLoaded || scriptError}
                        className="w-full bg-gradient-to-r from-emerald-900 to-emerald-800 hover:from-emerald-800 hover:to-emerald-700 text-white py-4 text-lg font-semibold shadow-lg hover:shadow-xl transition-all duration-300 disabled:opacity-50"
                      >
                        {loading ? (
                          <div className="flex items-center gap-2">
                            <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                            Processing...
                          </div>
                        ) : !razorpayLoaded ? (
                          <div className="flex items-center gap-2">
                            <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                            Loading Payment Gateway...
                          </div>
                        ) : scriptError ? (
                          <div className="flex items-center gap-2">
                            <AlertCircle className="w-5 h-5" />
                            Payment Gateway Error
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <CreditCard className="w-5 h-5" />
                            Pay with Razorpay
                          </div>
                        )}
                      </Button>
                    </motion.div>
                  </div>

                  {scriptError && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="bg-red-50 p-4 rounded-xl border border-red-200 shadow-sm"
                    >
                      <div className="flex items-center gap-3 text-red-700 mb-2">
                        <AlertCircle className="w-5 h-5" />
                        <span className="font-semibold">
                          Payment Gateway Error
                        </span>
                      </div>
                      <p className="text-sm text-red-600">
                        Failed to load Razorpay. Please refresh the page and try
                        again.
                      </p>
                    </motion.div>
                  )}

                  <div className="bg-gradient-to-r from-amber-50 to-yellow-50 p-5 rounded-xl border border-amber-200 shadow-sm">
                    <div className="flex items-center gap-3 text-amber-700 mb-3">
                      <div className="w-8 h-8 bg-amber-600 rounded-full flex items-center justify-center">
                        <Shield className="w-4 h-4 text-white" />
                      </div>
                      <span className="font-semibold text-base">
                        Secure Payment
                      </span>
                    </div>
                    <p className="text-amber-700 leading-relaxed">
                      Your payment is secured by Razorpay with 256-bit SSL
                      encryption. All transactions are protected and secure.
                    </p>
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

export default Payment;
