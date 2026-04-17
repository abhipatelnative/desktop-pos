import React, { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Calendar,
  Clock,
  User,
  Mail,
  Phone,
  MessageCircle,
  MapPin,
  Plus,
  Trash2,
  ArrowLeft,
  AlertTriangle,
  IndianRupee,
} from "lucide-react";
import CustomerDropdown, {
  createCustomerInline,
} from "@/components/CustomerDropdown";
import { formatDateToIndian } from "@/utils/dateFormat";

interface Lead {
  id: string;
  name: string;
  email: string;
  contact: string;
  whatsapp_number?: string;
  address?: string;
  properties: Array<{
    name: string;
    checkInDate: string;
  }>;
}

interface PropertyItem {
  property_id: string;
  property_name: string;
  check_in_date: string;
  check_out_date: string;
  check_in_time: string;
  check_out_time: string;
  rate: string | number;
  warning?: string;
  isCheckOutDisabled?: boolean;
}

interface MasterGroup {
  id: string;
  name: string;
}

interface Property {
  id: string;
  name: string;
  master_property_id: string | null;
}

const CreateBooking = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const lead = location.state?.lead as Lead | undefined;
  const restoredFormData = location.state?.formData;

  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newCustomerData, setNewCustomerData] = useState({
    name: "",
    email: "",
    contact: "",
    whatsapp: "",
    address: "",
    id_proof_type: "",
    id_proof_image_url: "",
    company_name: "",
    gst_no: "",
  });
  const [customerData, setCustomerData] = useState({
    customer_name: "",
    customer_email: "",
    customer_contact: "",
    customer_whatsapp: "",
    customer_address: "",
    company_name: "",
    gst_no: "",
    status: "booked",
  });

  const [properties, setProperties] = useState<PropertyItem[]>([
    {
      property_id: "",
      property_name: "",
      check_in_date: "",
      check_out_date: "",
      check_in_time: "14:00",
      check_out_time: "11:00",
      rate: "",
      warning: "",
      isCheckOutDisabled: false,
    },
  ]);

  const [availableProperties, setAvailableProperties] = useState<Property[]>(
    []
  );
  const [masterGroups, setMasterGroups] = useState<MasterGroup[]>([]);
  const [selectedMasterGroup, setSelectedMasterGroup] = useState<string>("all");
  const [bookedProperties, setBookedProperties] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [customerValidationError, setCustomerValidationError] = useState("");

  useEffect(() => {
    fetchMasterGroups();
    fetchProperties();
    if (lead?.id) {
      fetchBookedProperties();
    }
  }, [lead]);

  const fetchMasterGroups = async () => {
    try {
      const { data, error } = await supabase
        .from("master_properties")
        .select("id, name")
        .eq("is_active", true)
        .eq("is_deleted", false)
        .order("name", { ascending: true });

      if (error) throw error;
      setMasterGroups(data || []);
    } catch (error) {
      console.error("Error fetching master groups:", error);
    }
  };

  const filteredAvailableProperties = selectedMasterGroup === "all"
    ? availableProperties
    : availableProperties.filter((p) => p.master_property_id === selectedMasterGroup);

  const fetchBookedProperties = async () => {
    if (!lead?.id) return;

    try {
      const { data, error } = await supabase
        .from("property_bookings")
        .select("property_id")
        .eq("lead_id", lead.id)
        .in("status", ["booked", "checked_in", "checked_out"]);

      if (error) throw error;
      setBookedProperties(data?.map((booking) => booking.property_id).filter(Boolean) || []);
    } catch (error) {
      console.error("Error fetching booked properties:", error);
    }
  };

  const fetchProperties = async () => {
    try {
      // First get all active, non-deleted properties
      const { data: properties, error: propError } = await supabase
        .from("properties_admin")
        .select("id, name, master_property_id")
        .eq("is_active", true)
        .eq("is_deleted", false)
        .order("name");

      if (propError) throw propError;

      if (!properties || properties.length === 0) {
        setAvailableProperties([]);
        return;
      }

      // Get properties that have rooms
      const { data: propertiesWithRooms, error: roomError } = await supabase
        .from("rooms")
        .select("property_id")
        .in(
          "property_id",
          properties.map((p) => p.id)
        )
        .eq("is_active", true)
        .eq("is_deleted", false);

      if (roomError) throw roomError;

      // Filter out properties that have rooms
      const propertyIdsWithRooms = new Set(
        propertiesWithRooms?.map((r) => r.property_id) || []
      );
      const propertiesWithoutRooms = properties.filter(
        (property) => !propertyIdsWithRooms.has(property.id)
      );

      setAvailableProperties(propertiesWithoutRooms);
    } catch (error) {
      console.error("Error fetching properties:", error);
    }
  };

  const checkAndUpdateLeadStatus = async (leadId: string) => {
    try {
      const { data: leadData } = await supabase
        .from("leads")
        .select("properties")
        .eq("id", leadId)
        .single();

      if (!leadData) return;

      const { data: bookings } = await supabase
        .from("property_bookings")
        .select("property_name")
        .eq("lead_id", leadId);

      const bookedPropertyNames = bookings?.map((b) => b.property_name) || [];
      const leadPropertyNames =
        leadData.properties?.map((p: any) => p.name) || [];

      const allPropertiesBooked = leadPropertyNames.every((name: string) =>
        bookedPropertyNames.includes(name)
      );

      if (allPropertiesBooked && leadPropertyNames.length > 0) {
        await supabase
          .from("leads")
          .update({ status: "converted" })
          .eq("id", leadId);
      }
    } catch (error) {
      console.error("Error updating lead status:", error);
    }
  };

  const findMatchingCustomer = async (leadData: Lead) => {
    try {
      if (leadData.email) {
        const { data: emailMatch } = await supabase
          .from("customers")
          .select("id")
          .eq("email", leadData.email)
          .maybeSingle();

        if (emailMatch) return emailMatch.id;
      }

      if (leadData.contact) {
        const { data: contactMatch } = await supabase
          .from("customers")
          .select("id")
          .eq("contact", leadData.contact)
          .maybeSingle();

        if (contactMatch) return contactMatch.id;
      }

      return null;
    } catch (error) {
      console.error("Error finding matching customer:", error);
      return null;
    }
  };

  useEffect(() => {
    const initializeForm = async () => {
      if (restoredFormData) {
        setSelectedCustomerId(restoredFormData.selectedCustomerId || "");
        setCustomerData(restoredFormData.customerData);
        setProperties(restoredFormData.properties);
      } else if (lead) {
        const matchingCustomerId = await findMatchingCustomer(lead);
        if (matchingCustomerId) {
          setSelectedCustomerId(matchingCustomerId);
          setShowCreateForm(false);
        } else {
          setNewCustomerData({
            name: lead.name || "",
            email: lead.email || "",
            contact: lead.contact || "",
            whatsapp: lead.whatsapp_number || "",
            address: lead.address || "",
            id_proof_type: "",
            id_proof_image_url: "",
            company_name: "",
            gst_no: "",
          });
          setShowCreateForm(true);
        }

        setCustomerData({
          customer_name: lead.name || "",
          customer_email: lead.email || "",
          customer_contact: lead.contact || "",
          customer_whatsapp: lead.whatsapp_number || "",
          customer_address: lead.address || "",
          company_name: "",
          gst_no: "",
          status: "booked",
        });

        if (lead.properties && lead.properties.length > 0) {
          const unbookedProperties = lead.properties.filter(
            (prop) => !bookedProperties.includes(prop.name)
          );

          if (unbookedProperties.length > 0) {
            const initialProperties = unbookedProperties.map((prop) => ({
              property_id: "",
              property_name: prop.name || "",
              check_in_date: prop.checkInDate || "",
              check_out_date: "",
              check_in_time: "14:00",
              check_out_time: "11:00",
              rate: "",
              warning: "",
              isCheckOutDisabled: false,
            }));
            setProperties(initialProperties);

            setTimeout(async () => {
              for (let i = 0; i < initialProperties.length; i++) {
                const property = initialProperties[i];
                if (property.property_name && property.check_in_date) {
                  await validateBooking(i, property);
                }
              }
            }, 100);
          }
        }
      } else {
        setSelectedCustomerId("");
        setShowCreateForm(false);
        setNewCustomerData({
          name: "",
          email: "",
          contact: "",
          whatsapp: "",
          address: "",
          id_proof_type: "",
          id_proof_image_url: "",
          company_name: "",
          gst_no: "",
        });
      }
    };

    initializeForm();
  }, [lead, bookedProperties, restoredFormData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setCustomerValidationError("");

    try {
      // Check if customer is selected
      if (!isCustomerSelected()) {
        setCustomerValidationError(
          "Please select a customer or create a new one"
        );
        setLoading(false);
        return;
      }

      const missingCheckOutDates = properties.filter(
        (property) => !property.check_out_date
      );
      if (missingCheckOutDates.length > 0) {
        alert(
          "Please select check-out date for all properties before proceeding."
        );
        setLoading(false);
        return;
      }

      // Validate mobile number for new customers
      if (showCreateForm && newCustomerData.contact && newCustomerData.name) {
        const isValidMobile = await validateMobileNumber(
          newCustomerData.contact,
          newCustomerData.name
        );
        if (!isValidMobile) {
          setLoading(false);
          return;
        }
      }

      let customerId: string;
      let finalCustomerData = { ...customerData };

      if (selectedCustomerId) {
        customerId = selectedCustomerId;

        const { data: customerInfo, error: fetchError } = await supabase
          .from("customers")
          .select("name, email, contact, whatsapp, address, company_name, gst_no")
          .eq("id", selectedCustomerId)
          .single();

        if (fetchError) throw fetchError;

        finalCustomerData = {
          customer_name: customerInfo.name,
          customer_email: customerInfo.email || "",
          customer_contact: customerInfo.contact || "",
          customer_whatsapp: customerInfo.whatsapp || "",
          customer_address: customerInfo.address || "",
          company_name: (customerInfo as any).company_name || "",
          gst_no: (customerInfo as any).gst_no || "",
          status: customerData.status,
        };
      } else if (showCreateForm) {
        customerId = await createCustomerInline(newCustomerData);

        finalCustomerData = {
          customer_name: newCustomerData.name,
          customer_email: newCustomerData.email,
          customer_contact: newCustomerData.contact,
          customer_whatsapp: newCustomerData.whatsapp,
          customer_address: newCustomerData.address,
          company_name: newCustomerData.company_name,
          gst_no: newCustomerData.gst_no,
          status: customerData.status,
        };
      } else {
        throw new Error("Please select a customer or create a new one");
      }

      const bookingsData = properties.map((property) => {
        const { warning, isCheckOutDisabled, ...propertyData } = property;
        return {
          ...finalCustomerData,
          ...propertyData,
          check_out_date: property.check_out_date || null,
          customer_id: customerId,
          lead_id: lead?.id || null,
          property_json: properties.map((p) => ({
            name: p.property_name,
            checkInDate: p.check_in_date,
          })),
          rate: parseFloat(property.rate.toString()) || 0,
        };
      });

      navigate("/create-invoice", {
        state: {
          bookingData: bookingsData[0],
          allBookingsData: bookingsData,
          leadId: lead?.id,
        },
      });
    } catch (error) {
      console.error("Error preparing booking data:", error);
    } finally {
      setLoading(false);
    }
  };

  const validateMobileNumber = async (contact: string, name: string) => {
    if (!contact || !name) return true;

    try {
      const { data, error } = await supabase
        .from("customers")
        .select("name, contact")
        .eq("contact", contact)
        .neq("name", name)
        .limit(1);

      if (error) throw error;

      if (data && data.length > 0) {
        alert(
          `This mobile number is already registered with ${data[0].name}. Please use a different mobile number or select the existing customer.`
        );
        return false;
      }

      return true;
    } catch (error) {
      console.error("Error validating mobile number:", error);
      return true;
    }
  };

  const handleCustomerChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    >
  ) => {
    setCustomerData((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  const checkCheckInConflict = async (
    property: PropertyItem
  ): Promise<boolean> => {
    if (
      !property.property_id ||
      !property.check_in_date ||
      !property.check_in_time
    ) {
      return false;
    }

    try {
      const { data: existingBookings } = await supabase
        .from("property_bookings")
        .select("check_in_date, check_out_date, check_in_time, check_out_time")
        .eq("property_id", property.property_id)
        .in("status", ["booked", "checked_in", "checked_out"]);

      if (!existingBookings || existingBookings.length === 0) {
        return false;
      }

      const checkInDateTime = new Date(
        `${property.check_in_date}T${property.check_in_time}`
      );

      for (const booking of existingBookings) {
        const existingCheckIn = new Date(
          `${booking.check_in_date}T${booking.check_in_time || "00:00"}`
        );
        const existingCheckOut = booking.check_out_date
          ? new Date(
            `${booking.check_out_date}T${booking.check_out_time || "23:59"}`
          )
          : new Date(
            `${booking.check_in_date}T${booking.check_out_time || "23:59"}`
          );

        if (
          checkInDateTime >= existingCheckIn &&
          checkInDateTime < existingCheckOut
        ) {
          return true;
        }
      }
      return false;
    } catch (error) {
      console.error("Error checking check-in conflict:", error);
      return false;
    }
  };

  const handlePropertyChange = async (
    index: number,
    field: keyof PropertyItem,
    value: string | number
  ) => {
    const updatedProperties = properties.map((prop, i) =>
      i === index
        ? {
          ...prop,
          [field]: value,
          warning: "",
          // Clear check-out date if check-in date is cleared
          ...(field === "check_in_date" && !value && { check_out_date: "" }),
        }
        : prop
    );
    setProperties(updatedProperties);

    if (
      field === "property_name" ||
      field === "check_in_date" ||
      field === "check_in_time"
    ) {
      const property = updatedProperties[index];
      const hasConflict = await checkCheckInConflict(property);

      setProperties((prev) =>
        prev.map((prop, i) =>
          i === index ? { ...prop, isCheckOutDisabled: hasConflict } : prop
        )
      );
    }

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

  const validateBooking = async (index: number, property: PropertyItem) => {
    try {
      let warnings: string[] = [];

      if (property.check_out_date && property.check_in_date) {
        const checkInDate = new Date(property.check_in_date);
        const checkOutDate = new Date(property.check_out_date);
        if (checkOutDate < checkInDate) {
          warnings.push("Check-out date must be after check-in date.");
        }

        // Check if same date and check-out time is before check-in time
        if (property.check_in_date === property.check_out_date) {
          const checkInTime = property.check_in_time || "14:00";
          const checkOutTime = property.check_out_time || "11:00";

          // Convert times to minutes for comparison
          const [inHour, inMin] = checkInTime.split(":").map(Number);
          const [outHour, outMin] = checkOutTime.split(":").map(Number);
          const checkInMinutes = inHour * 60 + inMin;
          const checkOutMinutes = outHour * 60 + outMin;

          if (checkOutMinutes <= checkInMinutes) {
            warnings.push(
              " Check-out time must be after check-in time when booking for the same date. " +
              "If you want to check out the next day at this time, please select tomorrow's date as check-out date."
            );
          }
        }
      }

      const { data: existingBookings } = await supabase
        .from("property_bookings")
        .select("check_in_date, check_out_date, check_in_time, check_out_time")
        .eq("property_id", property.property_id)
        .in("status", ["booked", "checked_in", "checked_out"]);

      if (existingBookings && existingBookings.length > 0) {
        const formatDate = (date: string) => formatDateToIndian(date);
        const formatTime = (time: string) => {
          const [hours, minutes] = time.split(":");
          const hour = parseInt(hours);
          const ampm = hour >= 12 ? "PM" : "AM";
          const displayHour = hour % 12 || 12;
          return `${displayHour}:${minutes} ${ampm}`;
        };

        const conflictingBookings = [];

        // Create datetime objects for the new booking
        const newCheckIn = new Date(
          `${property.check_in_date}T${property.check_in_time || "00:00"}`
        );

        // Handle check-out time logic - if check-out time is earlier than check-in time on same day,
        // it means check-out is next day
        let newCheckOut;
        if (
          property.check_out_date &&
          property.check_out_date !== property.check_in_date
        ) {
          // Different dates - use check_out_date
          newCheckOut = new Date(
            `${property.check_out_date}T${property.check_out_time || "23:59"}`
          );
        } else {
          // Same date - check if check-out time is before check-in time
          const checkOutTime = property.check_out_time || "23:59";
          const checkInTime = property.check_in_time || "00:00";

          if (checkOutTime <= checkInTime) {
            // Check-out is next day
            const nextDay = new Date(property.check_in_date);
            nextDay.setDate(nextDay.getDate() + 1);
            newCheckOut = new Date(
              `${nextDay.toISOString().split("T")[0]}T${checkOutTime}`
            );
          } else {
            // Same day
            newCheckOut = new Date(`${property.check_in_date}T${checkOutTime}`);
          }
        }

        for (const booking of existingBookings) {
          // Create datetime objects for existing booking
          const existingCheckIn = new Date(
            `${booking.check_in_date}T${booking.check_in_time || "00:00"}`
          );

          // Handle existing booking check-out time logic
          let existingCheckOut;
          if (
            booking.check_out_date &&
            booking.check_out_date !== booking.check_in_date
          ) {
            // Different dates - use check_out_date
            existingCheckOut = new Date(
              `${booking.check_out_date}T${booking.check_out_time || "23:59"}`
            );
          } else {
            // Same date - check if check-out time is before check-in time
            const checkOutTime = booking.check_out_time || "23:59";
            const checkInTime = booking.check_in_time || "00:00";

            if (checkOutTime <= checkInTime) {
              // Check-out is next day
              const nextDay = new Date(booking.check_in_date);
              nextDay.setDate(nextDay.getDate() + 1);
              existingCheckOut = new Date(
                `${nextDay.toISOString().split("T")[0]}T${checkOutTime}`
              );
            } else {
              // Same day
              existingCheckOut = new Date(
                `${booking.check_in_date}T${checkOutTime}`
              );
            }
          }

          // Check for actual time period overlap
          // Two time periods overlap if: start1 < end2 AND start2 < end1
          // But we need to be more precise with time comparison
          const hasOverlap =
            newCheckIn < existingCheckOut && existingCheckIn < newCheckOut;

          // Additional check: if new booking starts exactly when existing ends, no overlap
          const exactEndTime =
            newCheckIn.getTime() === existingCheckOut.getTime();
          const finalHasOverlap = hasOverlap && !exactEndTime;

          // Debug logging to see what's happening
          console.log("Booking comparison:", {
            property: property.property_name,
            newBooking: {
              checkIn: newCheckIn.toISOString(),
              checkOut: newCheckOut.toISOString(),
              checkInTime: property.check_in_time,
              checkOutTime: property.check_out_time,
              checkInDate: property.check_in_date,
              checkOutDate: property.check_out_date,
            },
            existingBooking: {
              checkIn: existingCheckIn.toISOString(),
              checkOut: existingCheckOut.toISOString(),
              checkInTime: booking.check_in_time,
              checkOutTime: booking.check_out_time,
              checkInDate: booking.check_in_date,
              checkOutDate: booking.check_out_date,
            },
            hasOverlap,
            finalHasOverlap,
            exactEndTime,
            comparison: {
              condition1: `${newCheckIn.toISOString()} < ${existingCheckOut.toISOString()} = ${newCheckIn < existingCheckOut
                }`,
              condition2: `${existingCheckIn.toISOString()} < ${newCheckOut.toISOString()} = ${existingCheckIn < newCheckOut
                }`,
              exactEndTime: `${newCheckIn.toISOString()} === ${existingCheckOut.toISOString()} = ${exactEndTime}`,
            },
          });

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
        property_id: "",
        property_name: "",
        check_in_date: "",
        check_out_date: "",
        check_in_time: "14:00",
        check_out_time: "11:00",
        rate: "",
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

  // Check if there are any warnings in the properties
  const hasWarnings = () => {
    return properties.some(
      (property) => property.warning && property.warning.trim() !== ""
    );
  };

  // Check if customer is selected
  const isCustomerSelected = () => {
    return selectedCustomerId !== "" || showCreateForm;
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-gray-50 to-slate-100">
      <div className="w-full px-3 sm:px-6 lg:px-8 py-4 sm:py-6">
        <div className="mx-auto">
          {/* Elegant Page Header */}
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#1e2a23] via-[#1e2a23] to-[#172119] p-6 sm:p-8 text-white ring-1 ring-[#81928d]/30 mb-6">
            {/* Decorative gradients */}
            <div className="absolute inset-0 bg-gradient-to-br from-[#81928d]/10 via-transparent to-transparent" />
            <div className="absolute -top-10 -right-10 w-40 h-40 bg-[#81928d]/20 rounded-full blur-3xl" />
            <div className="absolute -bottom-10 -left-10 w-32 h-32 bg-amber-500/10 rounded-full blur-3xl" />

            <div className="relative z-10">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigate(-1)}
                className="mb-4 text-white hover:bg-white/10 border border-white/20"
              >
                <ArrowLeft className="w-4 h-4 mr-2" />
                Back
              </Button>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex-1">
                  <h1
                    className="text-2xl sm:text-3xl lg:text-4xl font-bold mb-2 text-white"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                  >
                    Create <span className="text-[#81928d]">Booking</span>
                  </h1>
                  <p className="text-slate-300 text-sm sm:text-base">
                    Step 1 of 2 • Customer & Property Details
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="px-4 py-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-xl backdrop-blur-sm ring-1 ring-[#81928d]/30">
                    <div className="flex items-center gap-2 text-white">
                      <Calendar className="w-5 h-5 text-[#81928d]" />
                      <span className="text-sm text-slate-300">
                        Property Booking
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Progress Steps */}
          <div className="mb-6">
            <div className="flex items-center justify-center gap-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-gradient-to-r from-[#81928d] to-[#6d7d78] text-white flex items-center justify-center font-bold shadow-lg">
                  1
                </div>
                <span className="text-sm font-medium text-[#1e2a23]">
                  Booking Details
                </span>
              </div>
              <div className="w-16 h-1 bg-gradient-to-r from-[#81928d]/30 to-slate-300 rounded-full"></div>
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-slate-200 text-slate-400 flex items-center justify-center font-bold">
                  2
                </div>
                <span className="text-sm font-medium text-slate-400">
                  Invoice & Payment
                </span>
              </div>
            </div>
          </div>

          {/* Warning Alert */}
          {hasWarnings() && (
            <div className="mb-6 p-4 bg-gradient-to-r from-red-50 via-orange-50 to-red-50 border-2 border-red-300 rounded-xl shadow-lg ring-1 ring-red-200">
              <div className="flex items-start gap-3">
                <div className="p-2 bg-gradient-to-br from-red-500 to-orange-500 rounded-full shadow-md">
                  <AlertTriangle className="w-5 h-5 text-white flex-shrink-0" />
                </div>
                <div className="flex-1">
                  <h3 className="text-sm font-semibold text-red-900 mb-1">
                    Please resolve the following issues before proceeding:
                  </h3>
                  <p className="text-xs text-red-800">
                    Check the property details below and fix any conflicts or
                    validation errors.
                  </p>
                </div>
              </div>
            </div>
          )}

          <Card className="shadow-xl border border-[#81928d]/20 bg-white rounded-2xl overflow-hidden ring-1 ring-[#81928d]/10">
            <CardHeader className="bg-gradient-to-r from-[#1e2a23] to-[#172119] text-white p-4 sm:p-6">
              <CardTitle className="flex items-center gap-2 sm:gap-3 text-lg sm:text-xl">
                <div className="p-1.5 sm:p-2 bg-[#81928d]/20 rounded-lg">
                  <Calendar className="w-5 h-5 sm:w-6 sm:h-6" />
                </div>
                Booking Information
              </CardTitle>
            </CardHeader>
            <CardContent className="p-3 sm:p-6 lg:p-8 bg-gradient-to-br from-white to-slate-50">
              <form onSubmit={handleSubmit} className="space-y-6">
                {/* Customer Information */}
                <div className="space-y-4 sm:space-y-6">
                  <div className="bg-slate-50 rounded-xl p-4 sm:p-6 border border-slate-200">
                    <h3 className="text-lg sm:text-xl font-semibold flex items-center gap-2 sm:gap-3 text-slate-800 mb-3 sm:mb-4">
                      <div className="p-1.5 sm:p-2 bg-slate-200 rounded-lg">
                        <User className="w-4 h-4 sm:w-5 sm:h-5 text-slate-700" />
                      </div>
                      Customer Information
                    </h3>

                    <div>
                      {/* <Label className="text-sm font-medium text-gray-700 mb-2 block">
                        Customer *
                      </Label> */}
                      <CustomerDropdown
                        value={selectedCustomerId}
                        onChange={(value) => {
                          setSelectedCustomerId(value);
                          if (value) {
                            setCustomerValidationError("");
                          }
                        }}
                        showCreateForm={showCreateForm}
                        onCreateFormToggle={(show) => {
                          setShowCreateForm(show);
                          if (show) {
                            setCustomerValidationError("");
                          }
                        }}
                        newCustomerData={newCustomerData}
                        onNewCustomerChange={setNewCustomerData}
                      />
                      {customerValidationError && (
                        <div className="mt-3 p-3 bg-gradient-to-r from-red-50 via-orange-50 to-red-50 border-2 border-red-300 rounded-xl shadow-lg ring-1 ring-red-200">
                          <div className="flex items-start gap-2 sm:gap-3">
                            <div className="p-1.5 bg-gradient-to-br from-red-500 to-orange-500 rounded-full mt-0.5 shadow-md">
                              <AlertTriangle className="w-3 h-3 sm:w-4 sm:h-4 text-white flex-shrink-0" />
                            </div>
                            <div className="text-xs sm:text-sm text-red-900 whitespace-pre-line font-medium leading-relaxed">
                              {customerValidationError}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Properties Information */}
                  <div className="space-y-4 sm:space-y-6">
                    <div className="bg-gradient-to-br from-slate-50 to-gray-50 rounded-xl p-4 sm:p-6 border border-[#81928d]/20 ring-1 ring-[#81928d]/10">
                      <div className="flex flex-col gap-3 sm:gap-4 mb-4 sm:mb-6">
                        <h3 className="text-lg sm:text-xl font-semibold flex items-center gap-2 sm:gap-3 text-[#1e2a23]">
                          <div className="p-1.5 sm:p-2 bg-gradient-to-br from-[#81928d]/20 to-[#81928d]/10 rounded-lg">
                            <MapPin className="w-4 h-4 sm:w-5 sm:h-5 text-[#1e2a23]" />
                          </div>
                          Properties Information
                        </h3>
                        <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 sm:items-end">
                          <div className="w-full sm:w-64">
                            <Label className="text-sm font-medium text-gray-700 mb-2 block">
                              Master Group
                            </Label>
                            <select
                              value={selectedMasterGroup}
                              onChange={(e) => setSelectedMasterGroup(e.target.value)}
                              className="w-full px-3 sm:px-4 py-2.5 sm:py-3 border border-[#81928d]/30 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d] bg-white shadow-sm transition-all duration-200 text-sm sm:text-base hover:border-[#81928d]/50"
                            >
                              <option value="all">All Master Groups</option>
                              {masterGroups.map((group) => (
                                <option key={group.id} value={group.id}>
                                  {group.name}
                                </option>
                              ))}
                            </select>
                          </div>
                          <Button
                            type="button"
                            onClick={addProperty}
                            size="sm"
                            className="bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white shadow-lg hover:shadow-xl transition-all duration-300 rounded-xl font-medium w-full sm:w-auto h-[46px]"
                          >
                            <Plus className="w-4 h-4 mr-2" />
                            Add Property
                          </Button>
                        </div>
                      </div>

                      {properties.map((property, index) => (
                        <Card
                          key={index}
                          className="border-2 border-[#81928d]/30 hover:border-[#81928d] transition-all duration-300 shadow-lg hover:shadow-xl bg-white mb-4 rounded-xl overflow-hidden"
                        >
                          <CardHeader className="pb-3 sm:pb-4 bg-gradient-to-r from-slate-50 to-gray-50 p-3 sm:p-6 border-b border-[#81928d]/20">
                            <div className="flex items-center justify-between gap-3">
                              <h4 className="font-semibold text-base sm:text-lg flex items-center gap-2 text-[#1e2a23]">
                                <div className="w-6 h-6 sm:w-8 sm:h-8 bg-gradient-to-br from-[#81928d] to-[#6d7d78] rounded-full flex items-center justify-center shadow-md">
                                  <span className="text-white font-bold text-xs sm:text-sm">
                                    {index + 1}
                                  </span>
                                </div>
                                <span className="hidden sm:inline">
                                  Property {index + 1}
                                </span>
                                <span className="sm:hidden">Property</span>
                              </h4>
                              {properties.length > 1 && (
                                <Button
                                  type="button"
                                  onClick={() => removeProperty(index)}
                                  size="sm"
                                  variant="outline"
                                  className="text-red-600 hover:text-white hover:bg-red-500 border-red-300 hover:border-red-500 p-2 transition-all duration-300"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                              )}
                            </div>
                          </CardHeader>
                          <CardContent className="space-y-4 sm:space-y-6 p-3 sm:p-6 bg-gradient-to-br from-white to-slate-50">
                            <div>
                              <Label className="text-sm font-medium text-gray-700 mb-2 block">
                                Property Name *
                              </Label>
                              <select
                                value={property.property_id}
                                onChange={(e) => {
                                  const selectedProp = filteredAvailableProperties.find(p => p.id === e.target.value);
                                  const updatedProperties = properties.map((prop, i) =>
                                    i === index
                                      ? { ...prop, property_id: e.target.value, property_name: selectedProp?.name || "", warning: "" }
                                      : prop
                                  );
                                  setProperties(updatedProperties);
                                  const updated = updatedProperties[index];
                                  checkCheckInConflict(updated).then(hasConflict => {
                                    setProperties(prev => prev.map((p, i) => i === index ? { ...p, isCheckOutDisabled: hasConflict } : p));
                                  });
                                  if (updated.property_id && updated.check_in_date) {
                                    validateBooking(index, updated);
                                  }
                                }}
                                className="w-full px-3 sm:px-4 py-2.5 sm:py-3 border border-[#81928d]/30 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d] bg-white shadow-sm transition-all duration-200 text-sm sm:text-base hover:border-[#81928d]/50"
                                required
                              >
                                <option value="">Select Property</option>
                                {filteredAvailableProperties.map((prop) => {
                                  const isBooked = bookedProperties.includes(prop.id);
                                  return (
                                    <option
                                      key={prop.id}
                                      value={prop.id}
                                      disabled={isBooked}
                                      style={{
                                        color: isBooked ? "#999" : "inherit",
                                      }}
                                    >
                                      {prop.name}{" "}
                                      {isBooked ? "(Already Booked)" : ""}
                                    </option>
                                  );
                                })}
                              </select>
                              {property.warning && (
                                <div className="mt-3 p-3 sm:p-4 bg-gradient-to-r from-red-50 via-orange-50 to-red-50 border-2 border-red-300 rounded-xl shadow-lg ring-1 ring-red-200">
                                  <div className="flex items-start gap-2 sm:gap-3">
                                    <div className="p-1.5 bg-gradient-to-br from-red-500 to-orange-500 rounded-full mt-0.5 shadow-md">
                                      <AlertTriangle className="w-3 h-3 sm:w-4 sm:h-4 text-white flex-shrink-0" />
                                    </div>
                                    <div className="text-xs sm:text-sm text-red-900 whitespace-pre-line font-medium leading-relaxed">
                                      {property.warning}
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                              <div className="space-y-2">
                                <Label className="text-sm font-medium text-slate-700 flex items-center gap-2">
                                  <Calendar className="w-4 h-4 text-slate-600" />
                                  Check-in Date *
                                </Label>
                                <Input
                                  type="date"
                                  value={property.check_in_date}
                                  onChange={(e) =>
                                    handlePropertyChange(
                                      index,
                                      "check_in_date",
                                      e.target.value
                                    )
                                  }
                                  className="h-10 sm:h-12 border-[#81928d]/30 focus:border-[#81928d] focus:ring-[#81928d]/50 text-sm sm:text-base rounded-xl"
                                  required
                                />
                              </div>
                              <div className="space-y-2">
                                <Label className="text-sm font-medium text-slate-700 flex items-center gap-2">
                                  <Calendar className="w-4 h-4 text-slate-600" />
                                  Check-out Date *
                                </Label>
                                <Input
                                  type="date"
                                  value={property.check_out_date}
                                  onChange={(e) =>
                                    handlePropertyChange(
                                      index,
                                      "check_out_date",
                                      e.target.value
                                    )
                                  }
                                  min={property.check_in_date}
                                  disabled={
                                    property.isCheckOutDisabled ||
                                    !property.check_in_date
                                  }
                                  className="h-10 sm:h-12 border-[#81928d]/30 focus:border-[#81928d] focus:ring-[#81928d]/50 disabled:bg-slate-100 text-sm sm:text-base rounded-xl"
                                  required
                                />
                                {!property.check_in_date && (
                                  <p className="text-xs text-slate-500 mt-1">
                                    Please select check-in date first
                                  </p>
                                )}
                              </div>
                              <div className="space-y-2">
                                <Label className="text-sm font-medium text-slate-700 flex items-center gap-2">
                                  <Clock className="w-4 h-4 text-slate-600" />
                                  Check-in Time
                                </Label>
                                <Input
                                  type="time"
                                  value={property.check_in_time}
                                  onChange={(e) =>
                                    handlePropertyChange(
                                      index,
                                      "check_in_time",
                                      e.target.value
                                    )
                                  }
                                  className="h-10 sm:h-12 border-[#81928d]/30 focus:border-[#81928d] focus:ring-[#81928d]/50 text-sm sm:text-base rounded-xl"
                                />
                              </div>
                              <div className="space-y-2">
                                <Label className="text-sm font-medium text-slate-700 flex items-center gap-2">
                                  <Clock className="w-4 h-4 text-slate-600" />
                                  Check-out Time
                                </Label>
                                <Input
                                  type="time"
                                  value={property.check_out_time}
                                  onChange={(e) =>
                                    handlePropertyChange(
                                      index,
                                      "check_out_time",
                                      e.target.value
                                    )
                                  }
                                  className="h-10 sm:h-12 border-[#81928d]/30 focus:border-[#81928d] focus:ring-[#81928d]/50 text-sm sm:text-base rounded-xl"
                                />
                              </div>
                            </div>

                            <div className="space-y-2">
                              <Label className="text-sm font-medium text-slate-700 flex items-center gap-2">
                                <IndianRupee className="w-4 h-4 text-slate-600" />
                                Rate (₹)
                              </Label>
                              <Input
                                type="text"
                                value={property.rate || ""}
                                onChange={(e) => {
                                  const value = e.target.value;
                                  if (/^\d*\.?\d*$/.test(value)) {
                                    handlePropertyChange(index, "rate", value);
                                  }
                                }}
                                placeholder="Enter rate"
                                className="h-10 sm:h-12 border-[#81928d]/30 focus:border-[#81928d] focus:ring-[#81928d]/50 text-base sm:text-lg font-semibold rounded-xl"
                              />
                            </div>
                          </CardContent>
                        </Card>
                      ))}

                      <div className="mt-4 sm:mt-6">
                        <Label
                          htmlFor="status"
                          className="text-sm font-medium text-slate-700 mb-2 block"
                        >
                          Booking Status
                        </Label>
                        <select
                          id="status"
                          name="status"
                          value={customerData.status}
                          onChange={handleCustomerChange}
                          className="w-full px-3 sm:px-4 py-2.5 sm:py-3 border border-[#81928d]/30 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#81928d]/50 focus:border-[#81928d] bg-white shadow-sm transition-all duration-200 text-sm sm:text-base hover:border-[#81928d]/50"
                        >
                          <option value="booked">Booked</option>
                          <option value="checked_in">Checked In</option>
                          <option value="checked_out">Checked Out</option>
                          <option value="cancelled">Cancelled</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row justify-end gap-3 sm:gap-4 pt-6 sm:pt-8 border-t border-[#81928d]/20">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => navigate(-1)}
                    className="px-4 sm:px-8 py-2.5 sm:py-3 text-sm sm:text-base hover:bg-slate-50 border-[#81928d]/30 hover:border-[#81928d] w-full sm:w-auto order-2 sm:order-1 rounded-xl transition-all duration-300"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={loading || hasWarnings() || !isCustomerSelected()}
                    className="px-4 sm:px-8 py-2.5 sm:py-3 text-sm sm:text-base bg-gradient-to-r from-[#81928d] to-[#6d7d78] hover:from-[#6d7d78] hover:to-[#81928d] text-white shadow-lg hover:shadow-xl w-full sm:w-auto order-1 sm:order-2 rounded-xl transition-all duration-300 font-medium disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:shadow-lg"
                  >
                    {loading ? (
                      <div className="flex items-center gap-2">
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                        Creating...
                      </div>
                    ) : !isCustomerSelected() ? (
                      <div className="flex items-center gap-2">
                        <User className="w-4 h-4" />
                        Select Customer First
                      </div>
                    ) : hasWarnings() ? (
                      <div className="flex items-center gap-2">
                        {/* <AlertTriangle className="w-4 h-4" /> */}
                        Next
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        Next Step
                        <ArrowLeft className="w-4 h-4 rotate-180" />
                      </div>
                    )}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default CreateBooking;
