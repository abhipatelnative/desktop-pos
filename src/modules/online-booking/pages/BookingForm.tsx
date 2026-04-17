import React, { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Calendar,
  Clock,
  User,
  MapPin,
  IndianRupee,
  CreditCard,
  ArrowLeft,
  Check,
  Star,
  Users,
  Bed,
  Wifi,
  Car,
  Coffee,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  AlertTriangle,
  ShoppingCart,
} from "lucide-react";
import { addToCart } from "../utils/cart";
import { resolveTaxPercentage, GstRule } from "@/utils/taxUtils";

interface Property {
  id: string;
  name: string;
  description?: string;
  images?: string[];
  city: string;
  state: string;
  type: string;
  category: string;
  star_rating: number;
  original_price?: number;
  discount?: number;
  final_price?: number;
  check_in_time: string;
  check_out_time: string;
  master_property_id?: string;
  master_properties?: {
    id: string;
    razorpay_key_id?: string;
    gst_rules?: any;
    is_gst_inclusive?: boolean;
  };
}

interface Customer {
  id: string;
  name: string;
  email: string;
  contact: string;
}

const BookingForm = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { propertyId, propertyName, customer } = location.state || {};

  const [property, setProperty] = useState<Property | null>(null);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [properties, setProperties] = useState([
    {
      property_name: "",
      check_in_date: "",
      check_out_date: "",
      check_in_time: "14:00",
      check_out_time: "11:00",
      rate: 0,
      special_requests: "",
      warning: "",
      isCheckOutDisabled: false,
    },
  ]);
  const [availableProperties, setAvailableProperties] = useState([]);
  const [companyTaxSlabs, setCompanyTaxSlabs] = useState<GstRule[]>([]);
  const [galleryIndexByProp, setGalleryIndexByProp] = useState<
    Record<string, number>
  >({});

  const getGalleryIndex = (key: string) => galleryIndexByProp[key] || 0;
  const setGalleryIndexFor = (key: string, value: number) => {
    setGalleryIndexByProp((prev) => ({ ...prev, [key]: value }));
  };

  useEffect(() => {
    if (!customer) {
      navigate("/customer-login");
      return;
    }
    fetchProperty();
    fetchAvailableProperties();
    fetchCompanyTaxSlabs();
  }, [propertyId, customer]);

  const fetchCompanyTaxSlabs = async () => {
    try {
      const { data, error } = await supabase
        .from("company_configuration")
        .select("setting_value")
        .eq("setting_category", "tax_settings")
        .eq("setting_key", "property_tax_slabs")
        .single();

      if (error) throw error;
      if (data?.setting_value) {
        setCompanyTaxSlabs(JSON.parse(data.setting_value));
      }
    } catch (error) {
      console.error("Error fetching company tax slabs:", error);
    }
  };

  const fetchProperty = async () => {
    try {
      const { data, error } = await supabase
        .from("properties_admin")
        .select("*, master_properties(*)")
        .eq("id", propertyId)
        .eq("is_active", true)
        .eq("is_deleted", false)
        .single();

      if (error) throw error;
      setProperty(data);

      // Update first property with fetched data
      setProperties((prev) =>
        prev.map((prop, index) =>
          index === 0
            ? {
              ...prop,
              property_name: data.name,
              check_in_time: data.check_in_time || "14:00",
              check_out_time: data.check_out_time || "11:00",
              rate: data.final_price || data.original_price || 0,
            }
            : prop
        )
      );
    } catch (error) {
      console.error("Error fetching property:", error);
      alert("Property not found");
      navigate("/properties");
    } finally {
      setLoading(false);
    }
  };

  const fetchAvailableProperties = async () => {
    try {
      const { data, error } = await supabase
        .from("properties_admin")
        .select("*, master_properties(*)")
        .eq("is_active", true)
        .eq("is_deleted", false)
        .order("name");

      if (error) throw error;
      setAvailableProperties(data || []);
    } catch (error) {
      console.error("Error fetching properties:", error);
    }
  };

  const handlePropertyChange = async (
    index: number,
    field: string,
    value: string | number
  ) => {
    let updatedProperties = properties.map((prop, i) =>
      i === index
        ? {
          ...prop,
          [field]: value,
          warning: "",
          ...(field === "check_in_date" && !value && { check_out_date: "" }),
        }
        : prop
    );

    // If property name changed, update the rate and times from available properties
    if (field === "property_name" && value) {
      const selectedProperty = availableProperties.find(
        (p) => p.name === value
      );
      if (selectedProperty) {
        updatedProperties = updatedProperties.map((prop, i) =>
          i === index
            ? {
              ...prop,
              rate:
                selectedProperty.final_price ||
                selectedProperty.original_price ||
                0,
              check_in_time: selectedProperty.check_in_time || "14:00",
              check_out_time: selectedProperty.check_out_time || "11:00",
            }
            : prop
        );
      }
    }

    setProperties(updatedProperties);

    if (
      field === "property_name" ||
      field === "check_in_date" ||
      field === "check_out_date" ||
      field === "check_in_time" ||
      field === "check_out_time"
    ) {
      const property = updatedProperties[index];
      if (property.property_name && property.check_in_date) {
        await validateBooking(index, property);
      }
    }
  };

  const validateBooking = async (index: number, property: any) => {
    try {
      let warnings = [];

      if (property.check_out_date && property.check_in_date) {
        const checkInDate = new Date(property.check_in_date);
        const checkOutDate = new Date(property.check_out_date);
        if (checkOutDate < checkInDate) {
          warnings.push("Check-out date must be after check-in date.");
        }

        if (property.check_in_date === property.check_out_date) {
          const checkInTime = property.check_in_time || "14:00";
          const checkOutTime = property.check_out_time || "11:00";
          const [inHour, inMin] = checkInTime.split(":").map(Number);
          const [outHour, outMin] = checkOutTime.split(":").map(Number);
          const checkInMinutes = inHour * 60 + inMin;
          const checkOutMinutes = outHour * 60 + outMin;

          if (checkOutMinutes <= checkInMinutes) {
            warnings.push(
              "Check-out time must be after check-in time when booking for the same date. If you want to check out the next day at this time, please select tomorrow's date as check-out date."
            );
          }
        }
      }

      if (property.property_name) {
        const taxDetails = getPropertyTaxDetails(property);
        if (taxDetails?.warning) {
          warnings.push(taxDetails.warning);
        }
      }

      const { data: existingBookings } = await supabase
        .from("property_bookings")
        .select("check_in_date, check_out_date, check_in_time, check_out_time")
        .eq("property_name", property.property_name)
        .in("status", ["booked", "checked_in", "checked_out"]);

      if (existingBookings && existingBookings.length > 0) {
        const formatDate = (date: string) =>
          new Date(date).toLocaleDateString("en-GB", {
            day: "2-digit",
            month: "short",
          });
        const formatTime = (time: string) => {
          const [hours, minutes] = time.split(":");
          const hour = parseInt(hours);
          const ampm = hour >= 12 ? "PM" : "AM";
          const displayHour = hour % 12 || 12;
          return `${displayHour}:${minutes} ${ampm}`;
        };

        const conflictingBookings = [];
        const newCheckIn = new Date(
          `${property.check_in_date}T${property.check_in_time || "00:00"}`
        );

        let newCheckOut;
        if (
          property.check_out_date &&
          property.check_out_date !== property.check_in_date
        ) {
          newCheckOut = new Date(
            `${property.check_out_date}T${property.check_out_time || "23:59"}`
          );
        } else {
          const checkOutTime = property.check_out_time || "23:59";
          const checkInTime = property.check_in_time || "00:00";
          if (checkOutTime <= checkInTime) {
            const nextDay = new Date(property.check_in_date);
            nextDay.setDate(nextDay.getDate() + 1);
            newCheckOut = new Date(
              `${nextDay.toISOString().split("T")[0]}T${checkOutTime}`
            );
          } else {
            newCheckOut = new Date(`${property.check_in_date}T${checkOutTime}`);
          }
        }

        for (const booking of existingBookings) {
          const existingCheckIn = new Date(
            `${booking.check_in_date}T${booking.check_in_time || "00:00"}`
          );
          let existingCheckOut;
          if (
            booking.check_out_date &&
            booking.check_out_date !== booking.check_in_date
          ) {
            existingCheckOut = new Date(
              `${booking.check_out_date}T${booking.check_out_time || "23:59"}`
            );
          } else {
            const checkOutTime = booking.check_out_time || "23:59";
            const checkInTime = booking.check_in_time || "00:00";
            if (checkOutTime <= checkInTime) {
              const nextDay = new Date(booking.check_in_date);
              nextDay.setDate(nextDay.getDate() + 1);
              existingCheckOut = new Date(
                `${nextDay.toISOString().split("T")[0]}T${checkOutTime}`
              );
            } else {
              existingCheckOut = new Date(
                `${booking.check_in_date}T${checkOutTime}`
              );
            }
          }

          const hasOverlap =
            newCheckIn < existingCheckOut && existingCheckIn < newCheckOut;
          const exactEndTime =
            newCheckIn.getTime() === existingCheckOut.getTime();
          const finalHasOverlap = hasOverlap && !exactEndTime;

          if (finalHasOverlap) {
            const conflictDate = formatDate(booking.check_in_date);
            const conflictStartTime = formatTime(
              booking.check_in_time || "00:00"
            );
            const conflictEndTime =
              booking.check_out_date &&
                booking.check_out_date !== booking.check_in_date
                ? `${formatDate(booking.check_out_date)} ${formatTime(
                  booking.check_out_time || "23:59"
                )}`
                : formatTime(booking.check_out_time || "23:59");

            conflictingBookings.push(
              `${conflictDate} from ${conflictStartTime} to ${conflictEndTime}`
            );
          }
        }

        if (conflictingBookings.length > 0) {
          warnings.push(
            `This property is already booked on:\n${conflictingBookings
              .map((booking) => `• ${booking}`)
              .join("\n")}`
          );
        }
      }

      setProperties((prev) =>
        prev.map((prop, i) =>
          i === index
            ? {
              ...prop,
              warning: warnings.length > 0 ? warnings.join(" ") : "",
            }
            : prop
        )
      );
    } catch (error) {
      console.error("Error validating booking:", error);
    }
  };

  const addProperty = () => {
    setProperties((prev) => [
      ...prev,
      {
        property_name: "",
        check_in_date: "",
        check_out_date: "",
        check_in_time: "14:00",
        check_out_time: "11:00",
        rate: 0,
        special_requests: "",
        warning: "",
        isCheckOutDisabled: false,
      },
    ]);
  };

  const removeProperty = (index: number) => {
    if (properties.length > 1) {
      setProperties((prev) => prev.filter((_, i) => i !== index));
    }
  };

  const getPropertyTaxDetails = (prop: any) => {
    const selectedProperty = availableProperties.find(
      (p: any) => p.name === prop.property_name
    ) as Property | undefined;

    if (!selectedProperty) return null;

    // If GST is inclusive, we don't calculate tax on top
    if (selectedProperty.master_properties?.is_gst_inclusive) {
      return { taxPercentage: 0, source: 'none' };
    }

    return resolveTaxPercentage(
      prop.rate || 0,
      selectedProperty.master_properties?.gst_rules,
      companyTaxSlabs
    );
  };

  const calculateSubtotal = () => {
    return properties.reduce((total, prop) => {
      if (!prop.check_in_date || !prop.check_out_date || !prop.property_name)
        return total;
      const checkIn = new Date(prop.check_in_date);
      const checkOut = new Date(prop.check_out_date);
      const nights = Math.max(
        1,
        Math.ceil(
          (checkOut.getTime() - checkIn.getTime()) / (1000 * 60 * 60 * 24)
        )
      );
      const propTotal = (prop.rate || 0) * nights;
      return total + propTotal;
    }, 0);
  };

  const calculateTotalTax = () => {
    return properties.reduce((totalTax, prop) => {
      if (!prop.check_in_date || !prop.check_out_date || !prop.property_name)
        return totalTax;

      const taxDetails = getPropertyTaxDetails(prop);
      if (!taxDetails || taxDetails.source === 'none') return totalTax;

      const checkIn = new Date(prop.check_in_date);
      const checkOut = new Date(prop.check_out_date);
      const nights = Math.max(
        1,
        Math.ceil(
          (checkOut.getTime() - checkIn.getTime()) / (1000 * 60 * 60 * 24)
        )
      );

      const subtotal = (prop.rate || 0) * nights;
      return totalTax + (subtotal * taxDetails.taxPercentage) / 100;
    }, 0);
  };

  const calculateTotal = () => {
    return calculateSubtotal() + calculateTotalTax();
  };

  const hasWarnings = () => {
    return properties.some(
      (property) => property.warning && property.warning.trim() !== ""
    );
  };

  const handleAddToCart = async () => {
    try {
      // Validate all properties have required dates
      const missingDates = properties.filter(
        (prop) => !prop.check_in_date || !prop.check_out_date
      );
      if (missingDates.length > 0) {
        alert("Please select check-in and check-out dates for all properties.");
        return;
      }

      // Check for warnings
      if (hasWarnings()) {
        alert("Please resolve all booking conflicts before adding to cart.");
        return;
      }

      // Add each property to cart
      await Promise.all(
        properties.map(async (prop) => {
          const selectedProperty = availableProperties.find(
            (p) => p.name === prop.property_name
          );
          if (selectedProperty) {
            const checkIn = new Date(prop.check_in_date);
            const checkOut = new Date(prop.check_out_date);
            const nights = Math.max(
              1,
              Math.ceil(
                (checkOut.getTime() - checkIn.getTime()) / (1000 * 60 * 60 * 24)
              )
            );
            const rate =
              prop.rate ||
              selectedProperty.final_price ||
              selectedProperty.original_price ||
              0;

            return addToCart({
              propertyId: selectedProperty.id,
              propertyName: prop.property_name,
              property: selectedProperty,
              checkInDate: prop.check_in_date,
              checkOutDate: prop.check_out_date,
              checkInTime: prop.check_in_time,
              checkOutTime: prop.check_out_time,
              rate: rate,
              nights: nights,
              total: rate * nights,
              guests: 2,
              specialRequests: prop.special_requests,
            });
          }
        })
      );

      alert("Properties added to cart!");
      navigate("/cart");
    } catch (error) {
      console.error("Error adding to cart:", error);
      alert(
        error instanceof Error
          ? error.message
          : "Failed to add to cart. Please try again."
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);

    try {
      // Validate all properties have required dates
      const missingDates = properties.filter(
        (prop) => !prop.check_in_date || !prop.check_out_date
      );
      if (missingDates.length > 0) {
        alert("Please select check-in and check-out dates for all properties.");
        setSubmitting(false);
        return;
      }

      // Check for warnings
      if (hasWarnings()) {
        alert("Please resolve all booking conflicts before proceeding.");
        setSubmitting(false);
        return;
      }

      // Add to cart first, then navigate to cart with payment intent
      await Promise.all(
        properties.map(async (prop) => {
          const selectedProperty = availableProperties.find(
            (p) => p.name === prop.property_name
          );
          if (selectedProperty) {
            const checkIn = new Date(prop.check_in_date);
            const checkOut = new Date(prop.check_out_date);
            const nights = Math.max(
              1,
              Math.ceil(
                (checkOut.getTime() - checkIn.getTime()) / (1000 * 60 * 60 * 24)
              )
            );
            const rate =
              prop.rate ||
              selectedProperty.final_price ||
              selectedProperty.original_price ||
              0;

            return addToCart({
              propertyId: selectedProperty.id,
              propertyName: prop.property_name,
              property: selectedProperty,
              checkInDate: prop.check_in_date,
              checkOutDate: prop.check_out_date,
              checkInTime: prop.check_in_time,
              checkOutTime: prop.check_out_time,
              rate: rate,
              nights: nights,
              total: rate * nights,
              guests: 2,
              specialRequests: prop.special_requests,
            });
          }
        })
      );

      // Navigate to cart with payment intent
      navigate("/cart", { state: { proceedToPayment: true } });
    } catch (error) {
      console.error("Booking error:", error);
      alert("Booking failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const getImages = () => {
    if (!property) return [];

    if (
      property.images &&
      Array.isArray(property.images) &&
      property.images.length > 0
    ) {
      return property.images.filter((img) => img && img.trim() !== "");
    }

    // Default image based on property type
    const defaultImages = {
      hotel:
        "https://images.unsplash.com/photo-1562790351-d273a961e0e9?q=80&w=1600&auto=format&fit=crop",
      resort:
        "https://images.unsplash.com/photo-1571896349842-33c89424de2d?q=80&w=1600&auto=format&fit=crop",
      villa:
        "https://images.unsplash.com/photo-1613490493576-7fde63acd811?q=80&w=1600&auto=format&fit=crop",
    };

    return [
      defaultImages[
      property.type?.toLowerCase() as keyof typeof defaultImages
      ] || defaultImages.hotel,
    ];
  };

  const images = getImages();
  const hasMultipleImages = images.length > 1;

  const nextImage = () => {
    setCurrentImageIndex((prev) => (prev + 1) % images.length);
  };

  const prevImage = () => {
    setCurrentImageIndex((prev) => (prev - 1 + images.length) % images.length);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-white to-emerald-50 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-emerald-200 border-t-emerald-600 rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-emerald-700">Loading property details...</p>
        </div>
      </div>
    );
  }

  if (!property) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-white to-emerald-50 flex items-center justify-center">
        <div className="text-center">
          <p className="text-emerald-700 mb-4">Property not found</p>
          <Button
            onClick={() => navigate("/properties")}
            className="bg-emerald-900 hover:bg-emerald-800"
          >
            Back to Properties
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-white to-emerald-50">
      <div className="container mx-auto px-4 py-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-6xl mx-auto"
        >
          {/* Header */}
          <div className="mb-8">
            <Button
              variant="ghost"
              onClick={() => navigate("/properties")}
              className="mb-4 text-emerald-700 hover:text-emerald-900"
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Properties
            </Button>
            <h1 className="text-3xl font-bold text-emerald-950 mb-2">
              Complete Your Booking
            </h1>
            <p className="text-emerald-700">
              Review property details and confirm your reservation
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Selected Properties Overview (Left) */}
            <div className="space-y-6">
              {properties.filter((p) => p.property_name).length === 0 ? (
                <Card className="shadow-xl border-0 bg-white/80 backdrop-blur-sm">
                  <CardHeader>
                    <CardTitle className="text-2xl text-emerald-950">
                      Selected Properties
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-emerald-700 text-sm">
                      Choose properties on the right to see their details here.
                    </p>
                  </CardContent>
                </Card>
              ) : (
                properties
                  .filter((p) => p.property_name)
                  .map((prop, idx) => {
                    const selectedProperty = availableProperties.find(
                      (ap: any) => ap.name === prop.property_name
                    );
                    if (!selectedProperty) return null;

                    const propertyImages: string[] =
                      Array.isArray(selectedProperty.images) &&
                        selectedProperty.images.length > 0
                        ? selectedProperty.images.filter(
                          (img: string) => img && img.trim() !== ""
                        )
                        : [];
                    const defaultImages: Record<string, string> = {
                      hotel:
                        "https://images.unsplash.com/photo-1562790351-d273a961e0e9?q=80&w=1600&auto=format&fit=crop",
                      resort:
                        "https://images.unsplash.com/photo-1571896349842-33c89424de2d?q=80&w=1600&auto=format&fit=crop",
                      villa:
                        "https://images.unsplash.com/photo-1613490493576-7fde63acd811?q=80&w=1600&auto=format&fit=crop",
                    };
                    const firstImage =
                      propertyImages[0] ||
                      defaultImages[
                      (selectedProperty.type || "hotel").toLowerCase()
                      ] ||
                      defaultImages.hotel;

                    const hasDates = prop.check_in_date && prop.check_out_date;
                    let nights = 0;
                    if (hasDates) {
                      const checkIn = new Date(prop.check_in_date);
                      const checkOut = new Date(prop.check_out_date);
                      nights = Math.max(
                        1,
                        Math.ceil(
                          (checkOut.getTime() - checkIn.getTime()) /
                          (1000 * 60 * 60 * 24)
                        )
                      );
                    }
                    const perNight =
                      prop.rate ||
                      selectedProperty.final_price ||
                      selectedProperty.original_price ||
                      0;
                    const subtotal = hasDates ? perNight * nights : 0;

                    return (
                      <Card
                        key={`${prop.property_name}-${idx}`}
                        className="shadow-xl border-0 bg-white/80 backdrop-blur-sm"
                      >
                        <CardHeader>
                          <CardTitle className="text-2xl text-emerald-950">
                            {selectedProperty.name}
                          </CardTitle>
                          <div className="flex items-center gap-2 text-emerald-700">
                            <MapPin className="w-4 h-4" />
                            <span>
                              {selectedProperty.city}, {selectedProperty.state}
                            </span>
                          </div>
                          <div className="flex items-center gap-1">
                            {[...Array(selectedProperty.star_rating || 0)].map(
                              (_, i) => (
                                <Star
                                  key={i}
                                  className="w-4 h-4 fill-yellow-400 text-yellow-400"
                                />
                              )
                            )}
                            <span className="ml-2 text-sm text-emerald-600">
                              {selectedProperty.star_rating} Star{" "}
                              {selectedProperty.category}
                            </span>
                          </div>
                        </CardHeader>

                        <CardContent className="space-y-6">
                          {/* Image Carousel */}
                          {propertyImages.length > 0 ? (
                            (() => {
                              const galleryKey = `${selectedProperty.id || selectedProperty.name
                                }-${idx}`;
                              const currentIdx =
                                getGalleryIndex(galleryKey) %
                                propertyImages.length;
                              const next = () =>
                                setGalleryIndexFor(
                                  galleryKey,
                                  (currentIdx + 1) % propertyImages.length
                                );
                              const prev = () =>
                                setGalleryIndexFor(
                                  galleryKey,
                                  (currentIdx - 1 + propertyImages.length) %
                                  propertyImages.length
                                );
                              return (
                                <div className="relative h-64 overflow-hidden rounded-lg">
                                  <motion.img
                                    key={`${galleryKey}-${currentIdx}`}
                                    initial={{ opacity: 0 }}
                                    animate={{ opacity: 1 }}
                                    transition={{ duration: 0.3 }}
                                    src={propertyImages[currentIdx]}
                                    alt={`${selectedProperty.name} image ${currentIdx + 1
                                      }`}
                                    className="w-full h-full object-cover"
                                  />
                                  {propertyImages.length > 1 && (
                                    <>
                                      <button
                                        onClick={prev}
                                        type="button"
                                        className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 bg-white/80 hover:bg-white rounded-full flex items-center justify-center shadow-md transition-all duration-200"
                                      >
                                        <ChevronLeft className="w-4 h-4 text-slate-700" />
                                      </button>
                                      <button
                                        onClick={next}
                                        type="button"
                                        className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 bg-white/80 hover:bg-white rounded-full flex items-center justify-center shadow-md transition-all duration-200"
                                      >
                                        <ChevronRight className="w-4 h-4 text-slate-700" />
                                      </button>
                                      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-1">
                                        {propertyImages.map((_, dotIdx) => (
                                          <button
                                            key={`${galleryKey}-dot-${dotIdx}`}
                                            type="button"
                                            onClick={() =>
                                              setGalleryIndexFor(
                                                galleryKey,
                                                dotIdx
                                              )
                                            }
                                            className={`w-2 h-2 rounded-full transition-all duration-200 ${dotIdx === currentIdx
                                              ? "bg-white"
                                              : "bg-white/50"
                                              }`}
                                          />
                                        ))}
                                      </div>
                                    </>
                                  )}
                                </div>
                              );
                            })()
                          ) : (
                            <div className="relative h-64 overflow-hidden rounded-lg">
                              <motion.img
                                key={firstImage}
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                transition={{ duration: 0.3 }}
                                src={firstImage}
                                alt={selectedProperty.name}
                                className="w-full h-full object-cover"
                              />
                            </div>
                          )}

                          {/* Description */}
                          {selectedProperty.description && (
                            <div>
                              <h3 className="font-semibold text-emerald-950 mb-2">
                                About this property
                              </h3>
                              <p className="text-emerald-700 text-sm leading-relaxed">
                                {selectedProperty.description}
                              </p>
                            </div>
                          )}

                          {/* Pricing and subtotal */}
                          <div className="bg-emerald-50 p-4 rounded-lg space-y-2">
                            <div className="flex items-center justify-between">
                              <div>
                                <p className="text-sm text-emerald-600">
                                  Price per night
                                </p>
                                <div className="flex items-center gap-2">
                                  {selectedProperty.discount &&
                                    selectedProperty.discount > 0 && (
                                      <span className="text-lg text-gray-500 line-through">
                                        ₹
                                        {selectedProperty.original_price?.toLocaleString()}
                                      </span>
                                    )}
                                  <span className="text-2xl font-bold text-emerald-950">
                                    ₹
                                    {(
                                      selectedProperty.final_price ||
                                      selectedProperty.original_price ||
                                      perNight
                                    ).toLocaleString()}
                                  </span>
                                </div>
                              </div>
                              {selectedProperty.discount &&
                                selectedProperty.discount > 0 && (
                                  <div className="bg-emerald-600 text-white px-2 py-1 rounded text-sm font-medium">
                                    {selectedProperty.discount}% OFF
                                  </div>
                                )}
                            </div>
                            {hasDates && (
                              <div className="flex items-center justify-between text-sm text-emerald-700">
                                <span>
                                  Subtotal ({nights} night
                                  {nights > 1 ? "s" : ""})
                                </span>
                                <span className="font-semibold">
                                  ₹{subtotal.toLocaleString()}
                                </span>
                              </div>
                            )}
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })
              )}
            </div>

            {/* Booking Form */}
            <Card className="shadow-xl border-0 bg-white/80 backdrop-blur-sm">
              <CardHeader>
                <CardTitle className="text-xl text-emerald-950">
                  Booking Details
                </CardTitle>
                <div className="flex items-center gap-2 text-emerald-700">
                  <User className="w-4 h-4" />
                  <span>Booking for: {customer.name}</span>
                </div>
              </CardHeader>

              <CardContent>
                <form onSubmit={handleSubmit} className="space-y-6">
                  {/* Warning Alert */}
                  {hasWarnings() && (
                    <div className="p-4 bg-gradient-to-r from-red-50 via-orange-50 to-red-50 border-2 border-red-300 rounded-xl shadow-lg ring-1 ring-red-200">
                      <div className="flex items-start gap-3">
                        <div className="p-2 bg-gradient-to-br from-red-500 to-orange-500 rounded-full shadow-md">
                          <AlertTriangle className="w-5 h-5 text-white flex-shrink-0" />
                        </div>
                        <div className="flex-1">
                          <h3 className="text-sm font-semibold text-red-900 mb-1">
                            Please resolve the following issues before
                            proceeding:
                          </h3>
                          <p className="text-xs text-red-800">
                            Check the property details below and fix any
                            conflicts or validation errors.
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Add Property Button */}
                  <div className="flex justify-between items-center">
                    <h3 className="text-lg font-semibold text-emerald-950">
                      Properties
                    </h3>
                    <Button
                      type="button"
                      onClick={addProperty}
                      size="sm"
                      className="bg-emerald-700 hover:bg-emerald-800 text-white"
                    >
                      <Plus className="w-4 h-4 mr-2" />
                      Add Property
                    </Button>
                  </div>

                  {/* Properties */}
                  {properties.map((prop, index) => (
                    <div
                      key={index}
                      className="border border-emerald-200 rounded-lg p-4 space-y-4"
                    >
                      <div className="flex justify-between items-center">
                        <h4 className="font-semibold text-emerald-950">
                          Property {index + 1}
                        </h4>
                        {properties.length > 1 && (
                          <Button
                            type="button"
                            onClick={() => removeProperty(index)}
                            size="sm"
                            variant="outline"
                            className="text-red-600 hover:text-white hover:bg-red-500"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        )}
                      </div>

                      {/* Property Selection */}
                      <div>
                        <Label className="text-emerald-900">
                          Property Name *
                        </Label>
                        <select
                          value={prop.property_name}
                          onChange={(e) =>
                            handlePropertyChange(
                              index,
                              "property_name",
                              e.target.value
                            )
                          }
                          className="w-full px-3 py-2 border border-emerald-200 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                          required
                        >
                          <option value="">Select Property</option>
                          {availableProperties.map((availableProp) => (
                            <option
                              key={availableProp.id}
                              value={availableProp.name}
                            >
                              {availableProp.name} - ₹
                              {(
                                availableProp.final_price ||
                                availableProp.original_price ||
                                0
                              ).toLocaleString()}
                              /night
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Property Details Display */}
                      {prop.property_name &&
                        (() => {
                          const selectedProperty = availableProperties.find(
                            (p) => p.name === prop.property_name
                          );
                          if (!selectedProperty) return null;

                          return (
                            <div className="bg-emerald-50 p-4 rounded-lg border border-emerald-200">
                              <h5 className="font-semibold text-emerald-950 mb-3">
                                Property Details
                              </h5>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                                <div>
                                  <span className="text-emerald-700 font-medium">
                                    Location:
                                  </span>
                                  <div className="text-emerald-600">
                                    {selectedProperty.city},{" "}
                                    {selectedProperty.state}
                                  </div>
                                </div>
                                <div>
                                  <span className="text-emerald-700 font-medium">
                                    Category:
                                  </span>
                                  <div className="text-emerald-600">
                                    {selectedProperty.star_rating} Star{" "}
                                    {selectedProperty.category}
                                  </div>
                                </div>
                                <div>
                                  <span className="text-emerald-700 font-medium">
                                    Type:
                                  </span>
                                  <div className="text-emerald-600 capitalize">
                                    {selectedProperty.type}
                                  </div>
                                </div>
                                <div>
                                  <span className="text-emerald-700 font-medium">
                                    Price:
                                  </span>
                                  <div className="text-emerald-600">
                                    {selectedProperty.discount &&
                                      selectedProperty.discount > 0 ? (
                                      <>
                                        <span className="line-through text-gray-500">
                                          ₹
                                          {selectedProperty.original_price?.toLocaleString()}
                                        </span>
                                        <span className="ml-2 font-semibold">
                                          ₹
                                          {selectedProperty.final_price?.toLocaleString()}
                                        </span>
                                        <span className="ml-2 bg-emerald-600 text-white px-1 py-0.5 rounded text-xs">
                                          {selectedProperty.discount}% OFF
                                        </span>
                                      </>
                                    ) : (
                                      <span className="font-semibold">
                                        ₹
                                        {(
                                          selectedProperty.final_price ||
                                          selectedProperty.original_price ||
                                          0
                                        ).toLocaleString()}
                                      </span>
                                    )}
                                    <span className="text-xs text-emerald-500 ml-1">
                                      /night
                                    </span>
                                  </div>
                                </div>
                                <div>
                                  <span className="text-emerald-700 font-medium">
                                    Check-in Time:
                                  </span>
                                  <div className="text-emerald-600">
                                    {selectedProperty.check_in_time || "14:00"}
                                  </div>
                                </div>
                                <div>
                                  <span className="text-emerald-700 font-medium">
                                    Check-out Time:
                                  </span>
                                  <div className="text-emerald-600">
                                    {selectedProperty.check_out_time || "11:00"}
                                  </div>
                                </div>
                              </div>
                              {selectedProperty.description && (
                                <div className="mt-3">
                                  <span className="text-emerald-700 font-medium">
                                    Description:
                                  </span>
                                  <div className="text-emerald-600 text-sm mt-1 leading-relaxed">
                                    {selectedProperty.description}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })()}

                      {/* Check-in/Check-out Dates */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <Label className="text-emerald-900">
                            Check-in Date *
                          </Label>
                          <div className="relative">
                            <Calendar className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-emerald-600" />
                            <Input
                              type="date"
                              required
                              min={new Date().toISOString().split("T")[0]}
                              value={prop.check_in_date}
                              onChange={(e) =>
                                handlePropertyChange(
                                  index,
                                  "check_in_date",
                                  e.target.value
                                )
                              }
                              className="pl-10 border-emerald-200 focus:border-emerald-500"
                            />
                          </div>
                        </div>

                        <div>
                          <Label className="text-emerald-900">
                            Check-out Date *
                          </Label>
                          <div className="relative">
                            <Calendar className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-emerald-600" />
                            <Input
                              type="date"
                              required
                              min={
                                prop.check_in_date ||
                                new Date().toISOString().split("T")[0]
                              }
                              value={prop.check_out_date}
                              onChange={(e) =>
                                handlePropertyChange(
                                  index,
                                  "check_out_date",
                                  e.target.value
                                )
                              }
                              className="pl-10 border-emerald-200 focus:border-emerald-500"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Check-in/Check-out Times */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <Label className="text-emerald-900">
                            Check-in Time
                          </Label>
                          <div className="relative">
                            <Clock className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-emerald-600" />
                            <Input
                              type="time"
                              value={prop.check_in_time}
                              onChange={(e) =>
                                handlePropertyChange(
                                  index,
                                  "check_in_time",
                                  e.target.value
                                )
                              }
                              className="pl-10 border-emerald-200 focus:border-emerald-500"
                            />
                          </div>
                        </div>

                        <div>
                          <Label className="text-emerald-900">
                            Check-out Time
                          </Label>
                          <div className="relative">
                            <Clock className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-emerald-600" />
                            <Input
                              type="time"
                              value={prop.check_out_time}
                              onChange={(e) =>
                                handlePropertyChange(
                                  index,
                                  "check_out_time",
                                  e.target.value
                                )
                              }
                              className="pl-10 border-emerald-200 focus:border-emerald-500"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Rate Display */}
                      <div>
                        <Label className="text-emerald-900">
                          Rate per Night (₹)
                        </Label>
                        <div className="relative">
                          <IndianRupee className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-emerald-600" />
                          <Input
                            type="number"
                            value={prop.rate}
                            onChange={(e) =>
                              handlePropertyChange(
                                index,
                                "rate",
                                parseFloat(e.target.value) || 0
                              )
                            }
                            className="pl-10 border-emerald-200 focus:border-emerald-500"
                            placeholder="Enter rate per night"
                          />
                        </div>
                        {prop.check_in_date && prop.check_out_date && (
                          <div className="text-xs text-emerald-600 mt-1">
                            {(() => {
                              const checkIn = new Date(prop.check_in_date);
                              const checkOut = new Date(prop.check_out_date);
                              const nights = Math.max(
                                1,
                                Math.ceil(
                                  (checkOut.getTime() - checkIn.getTime()) /
                                  (1000 * 60 * 60 * 24)
                                )
                              );
                              return `${nights} night${nights > 1 ? "s" : ""
                                } × ₹${prop.rate} = ₹${(
                                  (prop.rate || 0) * nights
                                ).toLocaleString()}`;
                            })()}
                          </div>
                        )}
                      </div>

                      {/* Special Requests */}
                      <div>
                        <Label className="text-emerald-900">
                          Special Requests
                        </Label>
                        <textarea
                          value={prop.special_requests}
                          onChange={(e) =>
                            handlePropertyChange(
                              index,
                              "special_requests",
                              e.target.value
                            )
                          }
                          className="w-full px-3 py-2 border border-emerald-200 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                          placeholder="Any special requests or requirements..."
                          rows={3}
                        />
                      </div>

                      {/* Warning Display */}
                      {prop.warning && (
                        <div className="p-3 bg-gradient-to-r from-red-50 via-orange-50 to-red-50 border-2 border-red-300 rounded-xl shadow-lg ring-1 ring-red-200">
                          <div className="flex items-start gap-2">
                            <div className="p-1.5 bg-gradient-to-br from-red-500 to-orange-500 rounded-full mt-0.5 shadow-md">
                              <AlertTriangle className="w-3 h-3 text-white flex-shrink-0" />
                            </div>
                            <div className="text-xs text-red-900 whitespace-pre-line font-medium leading-relaxed">
                              {prop.warning}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}

                  {/* Total Amount */}
                  {calculateTotal() > 0 && (
                    <div className="bg-emerald-50 p-4 rounded-lg">
                      <div className="space-y-2 mb-3">
                        {properties.map((prop, index) => {
                          if (
                            !prop.check_in_date ||
                            !prop.check_out_date ||
                            !prop.property_name
                          )
                            return null;
                          const checkIn = new Date(prop.check_in_date);
                          const checkOut = new Date(prop.check_out_date);
                          const nights = Math.max(
                            1,
                            Math.ceil(
                              (checkOut.getTime() - checkIn.getTime()) /
                              (1000 * 60 * 60 * 24)
                            )
                          );
                          const propTotal = (prop.rate || 0) * nights;
                          return (
                            <div
                              key={index}
                              className="flex justify-between text-sm text-emerald-700"
                            >
                              <span>
                                {prop.property_name} ({nights} night
                                {nights > 1 ? "s" : ""})
                              </span>
                              <span>₹{propTotal.toLocaleString()}</span>
                            </div>
                          );
                        })}
                      </div>
                      <div className="border-t border-emerald-200 pt-2 space-y-1">
                        <div className="flex justify-between text-sm text-emerald-700">
                          <span>Subtotal:</span>
                          <span>₹{calculateSubtotal().toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between text-sm text-emerald-700">
                          <span>GST:</span>
                          <span>₹{calculateTotalTax().toLocaleString()}</span>
                        </div>
                        <div className="border-t border-emerald-200 pt-2 flex items-center justify-between">
                          <span className="text-emerald-700 font-medium">
                            Total Amount:
                          </span>
                          <span className="text-2xl font-bold text-emerald-950">
                            ₹{calculateTotal().toLocaleString()}
                          </span>
                        </div>
                      </div>
                      <p className="text-sm text-emerald-600 mt-2">
                        {
                          properties.filter(
                            (p) =>
                              p.property_name &&
                              p.check_in_date &&
                              p.check_out_date
                          ).length
                        }{" "}
                        propert
                        {properties.filter(
                          (p) =>
                            p.property_name &&
                            p.check_in_date &&
                            p.check_out_date
                        ).length > 1
                          ? "ies"
                          : "y"}{" "}
                        selected
                      </p>
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="space-y-3">
                    <Button
                      type="submit"
                      disabled={
                        submitting ||
                        hasWarnings() ||
                        properties.some(
                          (p) =>
                            !p.check_in_date ||
                            !p.check_out_date ||
                            !p.property_name
                        ) ||
                        calculateTotal() === 0
                      }
                      className="w-full bg-emerald-900 hover:bg-emerald-800 text-white py-3"
                    >
                      {submitting ? (
                        <div className="flex items-center gap-2">
                          <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          Processing...
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <CreditCard className="w-4 h-4" />
                          Proceed to Payment
                        </div>
                      )}
                    </Button>
                    <Button
                      type="button"
                      onClick={handleAddToCart}
                      disabled={
                        submitting ||
                        hasWarnings() ||
                        properties.some(
                          (p) =>
                            !p.check_in_date ||
                            !p.check_out_date ||
                            !p.property_name
                        ) ||
                        calculateTotal() === 0
                      }
                      variant="outline"
                      className="w-full border-emerald-600 text-emerald-700 hover:bg-emerald-50 py-3"
                    >
                      <ShoppingCart className="w-4 h-4 mr-2" />
                      Add to Cart
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>
        </motion.div>
      </div>
    </div>
  );
};

export default BookingForm;
