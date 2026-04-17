import React, { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  User,
  Mail,
  Phone,
  MessageCircle,
  MapPin,
  Calendar,
  ArrowLeft,
  Home,
  Clock,
  IndianRupee,
  Star,
  TrendingUp,
  CheckCircle,
  FileText,
  Image,
} from "lucide-react";
import { motion } from "framer-motion";
import { formatDateTimeToIndian, formatDateToIndian } from "@/utils/dateFormat";

interface Customer {
  id: string;
  name: string;
  email?: string;
  contact?: string;
  whatsapp?: string;
  address?: string;
  created_at: string;
  id_proof_type?: string;
  id_proof_image_url?: string;
  gst_no?: string;
}

interface PropertyBooking {
  id: string;
  property_name: string;
  check_in_date: string;
  check_out_date?: string;
  check_in_time?: string;
  check_out_time?: string;
  rate: number;
  status: string;
  created_at: string;
}

interface Property {
  id: string;
  name: string;
  description?: string;
  type: string;
  category: string;
  star_rating?: number;
  address_line1: string;
  city: string;
  state: string;
  images: string[];
  original_price?: number;
  final_price?: number;
}

const CustomerView = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [bookings, setBookings] = useState<PropertyBooking[]>([]);
  const [properties, setProperties] = useState<{ [key: string]: Property }>({});
  const [loading, setLoading] = useState(true);
  const [imageLoading, setImageLoading] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [stats, setStats] = useState({
    totalBookings: 0,
    totalSpent: 0,
    activeBookings: 0,
    completedBookings: 0,
  });

  useEffect(() => {
    if (id) {
      fetchCustomerDetails();
    }
  }, [id]);

  const fetchCustomerDetails = async () => {
    try {
      // Fetch customer info
      const { data: customerData, error: customerError } = await supabase
        .from("customers")
        .select("*")
        .eq("id", id)
        .single();

      if (customerError) throw customerError;
      console.log("Customer data loaded:", customerData);
      console.log("ID proof image URL:", customerData.id_proof_image_url);
      console.log("ID proof type:", customerData.id_proof_type);

      // Test if the image URL is accessible
      if (customerData.id_proof_image_url) {
        try {
          const response = await fetch(customerData.id_proof_image_url, {
            method: "HEAD",
          });
          console.log("Image URL accessibility test:", {
            url: customerData.id_proof_image_url,
            status: response.status,
            accessible: response.ok,
          });
        } catch (error) {
          console.error("Image URL accessibility test failed:", error);
        }
      }

      setCustomer(customerData);

      // Fetch customer bookings
      const { data: bookingsData, error: bookingsError } = await supabase
        .from("property_bookings")
        .select("*")
        .eq("customer_id", id)
        .order("created_at", { ascending: false });

      if (bookingsError) throw bookingsError;
      setBookings(bookingsData || []);

      // Calculate stats
      const totalSpent =
        bookingsData?.reduce((sum, booking) => {
          // Exclude cancelled bookings from total spent calculation
          if (booking.status === "cancelled") {
            return sum;
          }
          return sum + (booking.rate || 0);
        }, 0) || 0;
      const activeBookings =
        bookingsData?.filter((b) => ["booked", "checked_in"].includes(b.status))
          .length || 0;
      const completedBookings =
        bookingsData?.filter((b) => b.status === "checked_out").length || 0;

      setStats({
        totalBookings: bookingsData?.length || 0,
        totalSpent,
        activeBookings,
        completedBookings,
      });

      // Fetch property details for each booking
      const propertyNames = [
        ...new Set(bookingsData?.map((b) => b.property_name) || []),
      ];
      if (propertyNames.length > 0) {
        const { data: propertiesData, error: propertiesError } = await supabase
          .from("properties_admin")
          .select("*")
          .in("name", propertyNames);

        if (propertiesError) throw propertiesError;

        const propertiesMap: { [key: string]: Property } = {};
        propertiesData?.forEach((prop) => {
          propertiesMap[prop.name] = prop;
        });
        setProperties(propertiesMap);
      }
    } catch (error) {
      console.error("Error fetching customer details:", error);
    } finally {
      setLoading(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "booked":
        return "bg-gradient-to-br from-blue-50 to-blue-100 text-blue-800 ring-1 ring-blue-300 font-semibold";
      case "checked_in":
        return "bg-gradient-to-br from-emerald-50 to-emerald-100 text-emerald-800 ring-1 ring-emerald-300 font-semibold";
      case "checked_out":
        return "bg-gradient-to-br from-slate-50 to-slate-100 text-slate-800 ring-1 ring-slate-300 font-semibold";
      case "cancelled":
        return "bg-gradient-to-br from-red-50 to-red-100 text-red-800 ring-1 ring-red-300 font-semibold";
      default:
        return "bg-gradient-to-br from-gray-50 to-gray-100 text-gray-800 ring-1 ring-gray-300 font-semibold";
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-pulse">
          <div className="h-4 bg-gray-200 rounded w-48 mx-auto mb-4"></div>
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-16 bg-gray-100 rounded"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!customer) {
    return (
      <div className="text-center py-12">
        <User className="h-12 w-12 text-gray-400 mx-auto mb-4" />
        <h3 className="text-lg font-medium text-gray-900 mb-2">
          Customer not found
        </h3>
        <p className="text-gray-600 mb-4">
          The customer you're looking for doesn't exist.
        </p>
        <Button onClick={() => navigate("/customers")}>
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to Customers
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto space-y-6">
      {/* Elegant Page Header */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#1e2a23] via-[#1e2a23] to-[#172119] p-6 sm:p-8 text-white ring-1 ring-[#81928d]/30">
        {/* Decorative gradients */}
        <div className="absolute inset-0 bg-gradient-to-br from-[#81928d]/10 via-transparent to-transparent" />
        <div className="absolute -top-10 -right-10 w-40 h-40 bg-[#81928d]/20 rounded-full blur-3xl" />
        <div className="absolute -bottom-10 -left-10 w-32 h-32 bg-amber-500/10 rounded-full blur-3xl" />

        <div className="relative z-10">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex-1">
              <motion.div
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.5 }}
              >
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => navigate("/customers")}
                  className="mb-4 bg-white/10 border-white/20 text-white hover:bg-white/20 hover:text-white backdrop-blur-sm"
                >
                  <ArrowLeft className="w-4 h-4 mr-2" />
                  Back to Customers
                </Button>
              </motion.div>
              <h1
                className="text-2xl sm:text-3xl lg:text-4xl font-bold mb-2 text-white"
                style={{ fontFamily: "'Cormorant Garamond', serif" }}
              >
                {customer.name}
              </h1>
              <p className="text-slate-300 text-sm sm:text-base">
                Customer Details & Booking History
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="px-4 py-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-xl backdrop-blur-sm ring-1 ring-[#81928d]/30">
                <div className="flex items-center gap-2 text-white">
                  <Calendar className="w-5 h-5 text-[#81928d]" />
                  <span className="font-semibold">{stats.totalBookings}</span>
                  <span className="text-sm text-slate-300">bookings</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Statistics Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 xl:gap-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <Card className="cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl hover:ring-2 hover:ring-blue-300 hover:-translate-y-1 border-[#81928d]/20">
            <CardContent className="p-3 xl:p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-600">
                    Total Bookings
                  </p>
                  <p
                    className="text-xl xl:text-2xl font-bold text-blue-700"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    {stats.totalBookings}
                  </p>
                </div>
                <div className="p-1.5 xl:p-2 bg-gradient-to-br from-blue-500/20 to-blue-500/10 rounded-xl">
                  <Calendar className="h-4 w-4 xl:h-6 xl:w-6 text-blue-700" />
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
        >
          <Card className="cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl hover:ring-2 hover:ring-emerald-300 hover:-translate-y-1 border-[#81928d]/20">
            <CardContent className="p-3 xl:p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-600">
                    Total Spent
                  </p>
                  <p
                    className="text-xl xl:text-2xl font-bold text-emerald-700"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    ₹{stats.totalSpent.toLocaleString()}
                  </p>
                </div>
                <div className="p-1.5 xl:p-2 bg-gradient-to-br from-emerald-500/20 to-emerald-500/10 rounded-xl">
                  <IndianRupee className="h-4 w-4 xl:h-6 xl:w-6 text-emerald-700" />
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
        >
          <Card className="cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl hover:ring-2 hover:ring-amber-300 hover:-translate-y-1 border-[#81928d]/20">
            <CardContent className="p-3 xl:p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-600">Active</p>
                  <p
                    className="text-xl xl:text-2xl font-bold text-amber-700"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    {stats.activeBookings}
                  </p>
                </div>
                <div className="p-1.5 xl:p-2 bg-gradient-to-br from-amber-500/20 to-amber-500/10 rounded-xl">
                  <Clock className="h-4 w-4 xl:h-6 xl:w-6 text-amber-700" />
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.3 }}
        >
          <Card className="cursor-pointer transition-all duration-300 hover:shadow-xl rounded-2xl hover:ring-2 hover:ring-purple-300 hover:-translate-y-1 border-[#81928d]/20">
            <CardContent className="p-3 xl:p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-600">
                    Completed
                  </p>
                  <p
                    className="text-xl xl:text-2xl font-bold text-purple-700"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    {stats.completedBookings}
                  </p>
                </div>
                <div className="p-1.5 xl:p-2 bg-gradient-to-br from-purple-500/20 to-purple-500/10 rounded-xl">
                  <CheckCircle className="h-4 w-4 xl:h-6 xl:w-6 text-purple-700" />
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Customer Information */}
        <div className="lg:col-span-1">
          <Card className="border-[#81928d]/20 shadow-sm bg-white rounded-2xl ring-1 ring-[#81928d]/10">
            <CardHeader className="pb-4">
              <CardTitle className="flex items-center gap-3 text-base font-semibold">
                <div className="p-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-lg">
                  <User className="w-5 h-5 text-[#1e2a23]" />
                </div>
                <span
                  className="text-[#1e2a23]"
                  style={{ fontFamily: "'Cormorant Garamond', serif" }}
                >
                  Customer Information
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="bg-gradient-to-br from-slate-50 to-white rounded-xl p-4 border border-[#81928d]/10">
                <div className="flex items-center gap-4 mb-3">
                  {customer.id_proof_image_url ? (
                    <div className="relative">
                      {imageLoading && (
                        <div className="absolute inset-0 w-16 h-16 bg-gray-100 rounded-lg flex items-center justify-center z-10">
                          <div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                        </div>
                      )}
                      <img
                        src={customer.id_proof_image_url}
                        alt="ID Proof"
                        className={`w-16 h-16 rounded-lg object-cover border-2 border-white shadow-sm ${
                          imageLoading ? "opacity-50" : ""
                        }`}
                        onLoadStart={() => {
                          setImageLoading(true);
                          setImageError(false);
                        }}
                        onError={(e) => {
                          console.error(
                            "Failed to load ID proof image:",
                            customer.id_proof_image_url
                          );
                          setImageError(true);
                          setImageLoading(false);
                          (e.currentTarget as HTMLImageElement).style.display =
                            "none";
                          (
                            e.currentTarget.nextElementSibling as HTMLElement
                          ).style.display = "flex";
                        }}
                        onLoad={() => {
                          console.log(
                            "ID proof image loaded successfully:",
                            customer.id_proof_image_url
                          );
                          setImageLoading(false);
                          setImageError(false);
                        }}
                      />
                      {imageError && (
                        <div className="w-16 h-16 bg-red-50 border-2 border-red-200 rounded-lg flex flex-col items-center justify-center">
                          <Image className="w-6 h-6 text-red-400 mb-1" />
                          <span className="text-xs text-red-500 text-center px-1">
                            Failed to load
                          </span>
                          <button
                            onClick={() => {
                              setImageError(false);
                              setImageLoading(true);
                              // Force reload the image
                              const img = document.querySelector(
                                `img[alt="ID Proof"]`
                              ) as HTMLImageElement;
                              if (img && customer.id_proof_image_url) {
                                img.src =
                                  customer.id_proof_image_url +
                                  "?t=" +
                                  Date.now();
                                img.style.display = "block";
                              }
                            }}
                            className="text-xs text-blue-500 hover:text-blue-700 mt-1"
                          >
                            Retry
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="w-16 h-16 bg-gray-200 rounded-lg flex items-center justify-center">
                      <Image className="w-8 h-8 text-gray-400" />
                    </div>
                  )}
                  <div>
                    <h4
                      className="font-semibold text-[#1e2a23] text-lg"
                      style={{ fontFamily: "'Cormorant Garamond', serif" }}
                    >
                      {customer.name}
                    </h4>
                    {customer.id_proof_type && (
                      <div className="flex items-center gap-1 text-sm text-blue-600 mt-1">
                        <FileText className="w-3 h-3" />
                        {customer.id_proof_type.replace("_", " ").toUpperCase()}
                      </div>
                    )}
                    <p className="text-sm text-slate-600 flex items-center gap-1 mt-1">
                      <Calendar className="w-3 h-3 text-[#81928d]" />
                      Member since {formatDateToIndian(customer.created_at)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                {customer.email && (
                  <div className="flex items-center gap-3 p-3 bg-gradient-to-r from-blue-50 to-blue-100/50 rounded-xl border border-blue-200/50">
                    <Mail className="w-4 h-4 text-blue-600" />
                    <span className="text-sm text-slate-700">
                      {customer.email}
                    </span>
                  </div>
                )}
                {customer.contact && (
                  <div className="flex items-center gap-3 p-3 bg-gradient-to-r from-emerald-50 to-emerald-100/50 rounded-xl border border-emerald-200/50">
                    <Phone className="w-4 h-4 text-emerald-600" />
                    <span className="text-sm text-slate-700">
                      {customer.contact}
                    </span>
                  </div>
                )}
                {customer.whatsapp && (
                  <div className="flex items-center gap-3 p-3 bg-gradient-to-r from-green-50 to-green-100/50 rounded-xl border border-green-200/50">
                    <MessageCircle className="w-4 h-4 text-green-600" />
                    <span className="text-sm text-slate-700">
                      {customer.whatsapp}
                    </span>
                  </div>
                )}
                {customer.address && (
                  <div className="flex items-start gap-3 p-3 bg-gradient-to-r from-slate-50 to-slate-100/50 rounded-xl border border-slate-200/50">
                    <MapPin className="w-4 h-4 text-[#81928d] mt-0.5" />
                    <span className="text-sm text-slate-700">
                      {customer.address}
                    </span>
                  </div>
                )}
                {customer.gst_no && (
                  <div className="flex items-center gap-3 p-3 bg-gradient-to-r from-purple-50 to-purple-100/50 rounded-xl border border-purple-200/50">
                    <FileText className="w-4 h-4 text-purple-600" />
                    <span className="text-sm text-slate-700 font-medium">
                      GST: {customer.gst_no}
                    </span>
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-[#81928d]/20">
                <div className="grid grid-cols-2 gap-4">
                  <div className="text-center p-3 bg-gradient-to-br from-blue-50 to-blue-100/50 rounded-xl border border-blue-200/50">
                    <div
                      className="text-2xl font-bold text-blue-700"
                      style={{ fontFamily: "'Cormorant Garamond', serif" }}
                    >
                      {bookings.length}
                    </div>
                    <div className="text-xs text-slate-600 font-medium">
                      Total Bookings
                    </div>
                  </div>
                  <div className="text-center p-3 bg-gradient-to-br from-emerald-50 to-emerald-100/50 rounded-xl border border-emerald-200/50">
                    <div
                      className="text-2xl font-bold text-emerald-700"
                      style={{ fontFamily: "'Cormorant Garamond', serif" }}
                    >
                      ₹{stats.totalSpent.toLocaleString()}
                    </div>
                    <div className="text-xs text-slate-600 font-medium">
                      Total Spent
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Booking History */}
        <div className="lg:col-span-2">
          <Card className="border-[#81928d]/20 shadow-sm bg-white rounded-2xl ring-1 ring-[#81928d]/10">
            <CardHeader className="pb-4">
              <CardTitle className="flex items-center gap-3 text-base font-semibold">
                <div className="p-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-lg">
                  <Calendar className="w-5 h-5 text-[#1e2a23]" />
                </div>
                <span
                  className="text-[#1e2a23]"
                  style={{ fontFamily: "'Cormorant Garamond', serif" }}
                >
                  Booking History
                </span>
              </CardTitle>
              <CardDescription className="text-slate-600">
                All property bookings for this customer ({bookings.length}{" "}
                total)
              </CardDescription>
            </CardHeader>
            <CardContent>
              {bookings.length === 0 ? (
                <div className="text-center py-12 bg-gradient-to-br from-slate-50 to-white rounded-2xl border border-[#81928d]/10">
                  <div className="inline-flex p-4 bg-gradient-to-br from-[#81928d]/10 to-[#81928d]/5 rounded-2xl mb-4">
                    <Home className="h-12 w-12 text-[#81928d]" />
                  </div>
                  <h3
                    className="text-xl font-semibold text-[#1e2a23] mb-2"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    No bookings found
                  </h3>
                  <p className="text-slate-600">
                    This customer hasn't made any bookings yet.
                  </p>
                </div>
              ) : (
                <div className="space-y-6">
                  {bookings.map((booking, index) => {
                    const property = properties[booking.property_name];
                    return (
                      <motion.div
                        key={booking.id}
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: index * 0.1 }}
                      >
                        <Card className="border-[#81928d]/20 shadow-sm hover:shadow-xl hover:ring-2 hover:ring-[#81928d]/30 transition-all duration-300 bg-gradient-to-r from-white to-slate-50 rounded-2xl">
                          <CardContent className="p-6">
                            <div className="flex items-start justify-between mb-4">
                              <div>
                                <h4
                                  className="font-semibold text-xl text-[#1e2a23]"
                                  style={{
                                    fontFamily: "'Cormorant Garamond', serif",
                                  }}
                                >
                                  {booking.property_name}
                                </h4>
                                <p className="text-sm text-slate-600 flex items-center gap-1 mt-1">
                                  <Clock className="w-3 h-3 text-[#81928d]" />
                                  Booked on{" "}
                                  {formatDateTimeToIndian(booking.created_at)}
                                </p>
                              </div>
                              <Badge
                                className={`${getStatusColor(
                                  booking.status
                                )} capitalize px-3 py-1 rounded-lg`}
                              >
                                {booking.status.replace("_", " ")}
                              </Badge>
                            </div>

                            {property && (
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                                {/* Property Image */}
                                {property.images &&
                                  property.images.length > 0 && (
                                    <div className="relative">
                                      <img
                                        src={property.images[0]}
                                        alt={property.name}
                                        className="w-full h-40 object-cover rounded-lg shadow-sm"
                                        onError={(e) => {
                                          e.currentTarget.src =
                                            "/placeholder-property.jpg";
                                        }}
                                      />
                                      {property.star_rating && (
                                        <div className="absolute top-2 right-2 bg-white/90 backdrop-blur-sm rounded-full px-2 py-1 flex items-center gap-1">
                                          <Star className="w-3 h-3 text-yellow-500 fill-current" />
                                          <span className="text-xs font-medium">
                                            {property.star_rating}
                                          </span>
                                        </div>
                                      )}
                                    </div>
                                  )}

                                {/* Property Details */}
                                <div className="space-y-3">
                                  <div className="flex items-center gap-2 text-sm bg-gradient-to-r from-blue-50 to-blue-100/50 p-3 rounded-xl border border-blue-200/50">
                                    <Home className="w-4 h-4 text-blue-600" />
                                    <span className="font-medium text-blue-900">
                                      {property.type} • {property.category}
                                    </span>
                                  </div>
                                  <div className="flex items-start gap-2 text-sm bg-gradient-to-r from-slate-50 to-slate-100/50 p-3 rounded-xl border border-slate-200/50">
                                    <MapPin className="w-4 h-4 text-[#81928d] mt-0.5" />
                                    <span className="text-slate-700">
                                      {property.address_line1}, {property.city},{" "}
                                      {property.state}
                                    </span>
                                  </div>
                                  {property.description && (
                                    <div className="bg-gradient-to-r from-emerald-50 to-emerald-100/50 p-3 rounded-xl border border-emerald-200/50">
                                      <p className="text-sm text-slate-700 line-clamp-3">
                                        {property.description}
                                      </p>
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}

                            {/* Booking Details */}
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                              <div className="bg-gradient-to-br from-blue-50 to-blue-100/50 p-4 rounded-xl border border-blue-200/50">
                                <div className="flex items-center gap-2 text-sm font-medium text-blue-900 mb-2">
                                  <Calendar className="w-4 h-4" />
                                  Check-in
                                </div>
                                <p className="text-sm text-blue-800 font-medium">
                                  {formatDateToIndian(booking.check_in_date)}
                                  {booking.check_in_time && (
                                    <span className="block text-xs text-blue-600">
                                      at {booking.check_in_time}
                                    </span>
                                  )}
                                </p>
                              </div>

                              {booking.check_out_date && (
                                <div className="bg-gradient-to-br from-amber-50 to-amber-100/50 p-4 rounded-xl border border-amber-200/50">
                                  <div className="flex items-center gap-2 text-sm font-medium text-amber-900 mb-2">
                                    <Calendar className="w-4 h-4" />
                                    Check-out
                                  </div>
                                  <p className="text-sm text-amber-800 font-medium">
                                    {formatDateToIndian(booking.check_out_date)}
                                    {booking.check_out_time && (
                                      <span className="block text-xs text-amber-600">
                                        at {booking.check_out_time}
                                      </span>
                                    )}
                                  </p>
                                </div>
                              )}

                              {booking.rate > 0 && (
                                <div className="bg-gradient-to-br from-emerald-50 to-emerald-100/50 p-4 rounded-xl border border-emerald-200/50">
                                  <div className="flex items-center gap-2 text-sm font-medium text-emerald-900 mb-2">
                                    <IndianRupee className="w-4 h-4" />
                                    Rate
                                  </div>
                                  <p
                                    className="text-lg font-bold text-emerald-800"
                                    style={{
                                      fontFamily: "'Cormorant Garamond', serif",
                                    }}
                                  >
                                    ₹{booking.rate.toLocaleString()}
                                  </p>
                                </div>
                              )}
                            </div>
                          </CardContent>
                        </Card>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default CustomerView;
