import React, { useState, useEffect } from "react";
import { useNavigate, useLocation, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Calendar,
  Clock,
  ArrowLeft,
  Star,
  MapPin,
  IndianRupee,
  ShoppingCart,
  CreditCard,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  Bed,
  Users,
  Wifi,
  Car,
  Coffee,
  Tv,
  Bath,
  AirVent,
} from "lucide-react";
import { addToCart } from "../utils/cart";
import { useFeatureFlags } from "@/hooks/useFeatureFlags";
import { FEATURE_FLAGS } from "@/utils/featureFlags";
import { useDailyRatesFlag } from "../utils/useDailyRatesFlag";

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
}

interface RoomType {
  id: string;
  name: string;
  code: string;
  description?: string;
  base_occupancy: number;
  max_occupancy: number;
  extra_bed_capacity?: number;
  extra_bed_charge?: number;
  bed_type?: string;
  bed_count?: number;
  image_url?: string;
  price: number;
  amenities?: Amenity[];
  available_rooms?: number;
  rateBreakdown?: RateBreakdownItem[];
  totalCalculatedRate?: number;
}

interface Amenity {
  id: string;
  name: string;
  category?: string;
}

interface Customer {
  id: string;
  name: string;
  email: string;
  contact: string;
}

interface RoomSelection {
  roomType: RoomType;
  quantity: number;
}

interface RateBreakdownItem {
  date: string;
  source: 'room_types' | 'daily_room_rates';
  basePrice: number;
}

interface Guest {
  id: string;
  title: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  age?: number;
  isMainGuest: boolean;
}

interface BookingFormData {
  checkInDate: string;
  checkOutDate: string;
  checkInTime: string;
  checkOutTime: string;
  adults: number;
  children: number;
  specialRequests: string;
  bookingType: "property" | "room";
  selectedRoomTypes: RoomSelection[];
  guests: Guest[];
}

const PropertyDetails = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { id: urlPropertyId } = useParams<{ id: string }>();
  const {
    propertyId: statePropertyId,
    propertyName,
    customer,
    checkInDate: passedCheckInDate,
    checkOutDate: passedCheckOutDate,
  } = location.state || {};

  // Use URL param first (direct navigation), fall back to state (passed navigation)
  const propertyId = urlPropertyId || statePropertyId;

  const [property, setProperty] = useState<Property | null>(null);
  const [roomTypes, setRoomTypes] = useState<RoomType[]>([]);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [formData, setFormData] = useState<BookingFormData>({
    checkInDate: passedCheckInDate || "",
    checkOutDate: passedCheckOutDate || "",
    checkInTime: "14:00",
    checkOutTime: "11:00",
    adults: 2,
    children: 0,
    specialRequests: "",
    bookingType: "property",
    selectedRoomTypes: [],
    guests: [],
  });
  const [warning, setWarning] = useState("");
  const [showGuestModal, setShowGuestModal] = useState(false);
  const [savedGuests, setSavedGuests] = useState<Guest[]>([]);
  const [calculatingRates, setCalculatingRates] = useState<{ [key: string]: boolean }>({});
  const { isDailyRatesEnabled, loading: flagLoading } = useDailyRatesFlag();
  const { isEnabled, loading: flagsLoading } = useFeatureFlags();
  const [newGuest, setNewGuest] = useState<Partial<Guest>>({
    title: "Mr",
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    age: undefined,
    isMainGuest: false,
  });

  useEffect(() => {
    const customerSession = localStorage.getItem("customer_session");
    if (!customerSession) {
      navigate("/customer-login", {
        state: {
          propertyId,
          propertyName,
          checkInDate: passedCheckInDate,
          checkOutDate: passedCheckOutDate,
        },
      });
      return;
    }

    // Initialize main guest with customer data
    const customerData = JSON.parse(customerSession);
    const mainGuest: Guest = {
      id: "main",
      title: "Mr",
      firstName: customerData.name.split(" ")[0] || "",
      lastName: customerData.name.split(" ").slice(1).join(" ") || "",
      email: customerData.email,
      phone: customerData.contact,
      isMainGuest: true,
    };

    setFormData((prev) => ({ ...prev, guests: [mainGuest] }));
    fetchSavedGuests(customerData.id);

    // Wait for flags to load before fetching property details and checking availability
    if (!flagsLoading) {
      fetchProperty();
    }
  }, [propertyId, flagsLoading]);

  const fetchProperty = async () => {
    try {
      const { data, error } = await supabase
        .from("properties_admin")
        .select("*, master_properties(id, is_online_booking_available)")
        .eq("id", propertyId)
        .eq("is_active", true)
        .eq("is_deleted", false)
        .single();

      if (error) throw error;
      
      if (data) {
        // 1. Check global feature flag first (Priority)
        const isGlobalEnabled = isEnabled(FEATURE_FLAGS.ONLINE_RESERVATIONS);
        
        // 2. Check master property toggle if it exists
        const isMasterEnabled = data.master_properties ? data.master_properties.is_online_booking_available : true;
        
        if (!isGlobalEnabled || !isMasterEnabled) {
          // If online booking is disabled, redirect to properties
          navigate("/properties", { 
            state: { 
              openInquiry: true, 
              propertyId: data.id,
              propertyName: data.name 
            } 
          });
          return;
        }

        setProperty(data);
        setFormData((prev) => ({
          ...prev,
          checkInTime: data.check_in_time || "14:00",
          checkOutTime: data.check_out_time || "11:00",
        }));
      }

      await fetchRoomTypes();
    } catch (error) {
      console.error("Error fetching property:", error);
      navigate("/properties");
    } finally {
      setLoading(false);
    }
  };

  const fetchRoomTypes = async () => {
    try {
      // Get all rooms for this property with their room types
      const { data: roomsData } = await supabase
        .from("rooms")
        .select("id, room_type_id")
        .eq("property_id", propertyId)
        .eq("is_active", true)
        .eq("is_deleted", false);

      if (!roomsData || roomsData.length === 0) {
        // No rooms found, set booking type to property only
        setFormData((prev) => ({ ...prev, bookingType: "property" }));
        return;
      }

      // Get unique room type IDs that actually have rooms in this property
      const roomTypeIdsWithRooms = [
        ...new Set(roomsData.map((room) => room.room_type_id)),
      ];

      if (roomTypeIdsWithRooms.length === 0) {
        setFormData((prev) => ({ ...prev, bookingType: "property" }));
        return;
      }

      // Fetch only room types that have actual rooms in this property
      const { data: roomTypesData, error } = await supabase
        .from("room_types")
        .select(
          `
          *,
          room_type_amenities(
            amenities_admin(
              id,
              name,
              category
            )
          )
        `
        )
        .in("id", roomTypeIdsWithRooms)
        .eq("is_active", true)
        .eq("is_deleted", false);

      if (error) throw error;

      const processedRoomTypes =
        roomTypesData?.map((rt) => ({
          ...rt,
          amenities:
            rt.room_type_amenities?.map((rta: any) => rta.amenities_admin) ||
            [],
          available_rooms: 0, // Will be calculated based on availability
        })) || [];

      setRoomTypes(processedRoomTypes);
      if (processedRoomTypes.length > 0) {
        setFormData((prev) => ({ ...prev, bookingType: "room" }));
      }
    } catch (error) {
      console.error("Error fetching room types:", error);
    }
  };

  const checkRoomAvailability = async () => {
    if (
      !formData.checkInDate ||
      !formData.checkOutDate ||
      roomTypes.length === 0
    )
      return;

    try {
      // Get all rooms for this property
      const { data: allRooms } = await supabase
        .from("rooms")
        .select("id, room_type_id, room_number")
        .eq("property_id", propertyId)
        .eq("is_active", true)
        .eq("is_deleted", false);

      if (!allRooms || allRooms.length === 0) {
        console.log("No rooms found for property");
        return;
      }

      const allRoomIds = allRooms.map((r) => r.id);

      // Get occupied rooms for the selected date range
      const { data: occupiedRooms } = await supabase
        .from("room_bookings")
        .select("room_id")
        .in("room_id", allRoomIds)
        .in("status", ["confirmed", "checked_in"])
        .or(
          `and(check_in_date.lte.${formData.checkOutDate},check_out_date.gte.${formData.checkInDate})`
        );

      const occupiedRoomIds = occupiedRooms?.map((or) => or.room_id) || [];

      // Calculate available rooms for each room type
      const updatedRoomTypes = roomTypes.map((rt) => {
        const totalRooms =
          allRooms?.filter((r) => r.room_type_id === rt.id).length || 0;
        const occupiedCount =
          allRooms?.filter(
            (r) => r.room_type_id === rt.id && occupiedRoomIds.includes(r.id)
          ).length || 0;

        return {
          ...rt,
          available_rooms: Math.max(0, totalRooms - occupiedCount),
        };
      });

      console.log(
        "Room availability updated:",
        updatedRoomTypes.map((rt) => ({
          name: rt.name,
          total: allRooms?.filter((r) => r.room_type_id === rt.id).length || 0,
          occupied:
            allRooms?.filter(
              (r) => r.room_type_id === rt.id && occupiedRoomIds.includes(r.id)
            ).length || 0,
          available: rt.available_rooms,
        }))
      );

      setRoomTypes(updatedRoomTypes);
    } catch (error) {
      console.error("Error checking room availability:", error);
    }
  };

  const validateBooking = async () => {
    setWarning("");
    if (!formData.checkInDate || !formData.checkOutDate) return;

    try {
      let warnings = [];

      const checkInDate = new Date(formData.checkInDate);
      const checkOutDate = new Date(formData.checkOutDate);

      // Allow same day bookings for both property and room bookings
      if (checkOutDate < checkInDate) {
        warnings.push("Check-out date cannot be before check-in date.");
      }

      // For same-day bookings, ensure check-out time is after check-in time
      if (formData.checkInDate === formData.checkOutDate) {
        const [inHour, inMin] = formData.checkInTime.split(":").map(Number);
        const [outHour, outMin] = formData.checkOutTime.split(":").map(Number);
        const checkInMinutes = inHour * 60 + inMin;
        const checkOutMinutes = outHour * 60 + outMin;

        if (checkOutMinutes <= checkInMinutes) {
          warnings.push(
            "⚠️ Same-day booking: Check-out time must be after check-in time when booking for the same date."
          );
        }
      }

      if (formData.bookingType === "room") {
        // Check room availability for room bookings
        await checkRoomAvailability();

        // Check availability for each selected room type
        for (const selection of formData.selectedRoomTypes) {
          const roomType = roomTypes.find(
            (rt) => rt.id === selection.roomType.id
          );
          if (roomType && roomType.available_rooms !== undefined) {
            if (roomType.available_rooms < selection.quantity) {
              warnings.push(
                `Only ${roomType.available_rooms} ${roomType.name} rooms available for selected dates.`
              );
            }
          }
        }
      } else {
        // Check property availability for property bookings
        const { data: existingBookings } = await supabase
          .from("property_bookings")
          .select(
            "check_in_date, check_out_date, check_in_time, check_out_time"
          )
          .eq("property_name", property?.name || "")
          .in("status", ["booked", "checked_in", "checked_out"]);

        if (existingBookings && existingBookings.length > 0) {
          const newCheckIn = new Date(
            `${formData.checkInDate}T${formData.checkInTime || "00:00"}`
          );

          let newCheckOut;
          if (
            formData.checkOutDate &&
            formData.checkOutDate !== formData.checkInDate
          ) {
            newCheckOut = new Date(
              `${formData.checkOutDate}T${formData.checkOutTime || "23:59"}`
            );
          } else {
            const checkOutTime = formData.checkOutTime || "23:59";
            const checkInTime = formData.checkInTime || "00:00";
            if (checkOutTime <= checkInTime) {
              const nextDay = new Date(formData.checkInDate);
              nextDay.setDate(nextDay.getDate() + 1);
              newCheckOut = new Date(
                `${nextDay.toISOString().split("T")[0]}T${checkOutTime}`
              );
            } else {
              newCheckOut = new Date(`${formData.checkInDate}T${checkOutTime}`);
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
              warnings.push(
                "This property is already booked for selected dates."
              );
              break;
            }
          }
        }
      }

      if (warnings.length > 0) {
        setWarning(warnings.join(" "));
      }
    } catch (error) {
      console.error("Error validating booking:", error);
    }
  };

  useEffect(() => {
    if (formData.checkInDate && formData.checkOutDate && property) {
      const timeoutId = setTimeout(() => {
        if (formData.bookingType === "room" && roomTypes.length > 0) {
          validateBooking();
          // Auto-calculate rates for all room types when dates change
          roomTypes.forEach(roomType => {
            calculateRoomTypeRate(roomType);
          });

          // Update selected room types with new calculated rates
          setFormData(prev => ({
            ...prev,
            selectedRoomTypes: prev.selectedRoomTypes.map(selection => {
              const updatedRoomType = roomTypes.find(rt => rt.id === selection.roomType.id);
              return updatedRoomType ? { ...selection, roomType: updatedRoomType } : selection;
            })
          }));
        } else if (formData.bookingType === "property") {
          validateBooking();
        }
      }, 500);

      return () => clearTimeout(timeoutId);
    }
  }, [
    formData.checkInDate,
    formData.checkOutDate,
    formData.checkInTime,
    formData.checkOutTime,
    formData.bookingType,
    formData.selectedRoomTypes.length,
    property?.id,
    roomTypes.length,
  ]);

  const calculateNights = () => {
    if (!formData.checkInDate || !formData.checkOutDate) return 1;
    const checkIn = new Date(formData.checkInDate);
    const checkOut = new Date(formData.checkOutDate);
    return Math.max(
      1,
      Math.ceil(
        (checkOut.getTime() - checkIn.getTime()) / (1000 * 60 * 60 * 24)
      )
    );
  };

  const generateDateRange = (startDate: string, endDate: string): string[] => {
    const dates: string[] = [];
    const start = new Date(startDate);
    const end = new Date(endDate);

    for (let d = new Date(start); d < end; d.setDate(d.getDate() + 1)) {
      dates.push(d.toISOString().split('T')[0]);
    }

    return dates;
  };

  const calculateRoomTypeRate = async (roomType: RoomType) => {
    if (!formData.checkInDate || !formData.checkOutDate || !property?.id) {
      return roomType.price;
    }

    setCalculatingRates(prev => ({ ...prev, [roomType.id]: true }));

    try {
      const dateRange = generateDateRange(formData.checkInDate, formData.checkOutDate);

      if (dateRange.length === 0) {
        setCalculatingRates(prev => ({ ...prev, [roomType.id]: false }));
        return roomType.price;
      }

      const basePrice = parseFloat(roomType.price?.toString() || '0');
      let rateBreakdown: RateBreakdownItem[];
      let totalRate: number;

      if (!isDailyRatesEnabled) {
        // Use only room type default price (ignore daily_room_rates)
        rateBreakdown = dateRange.map(date => ({
          date,
          source: 'room_types' as const,
          basePrice,
        }));
        totalRate = basePrice * dateRange.length;
      } else {
        // Fetch daily rates for the date range
        const { data: dailyRates, error: dailyRatesError } = await supabase
          .from('daily_room_rates')
          .select('rate_date, base_price')
          .eq('property_id', property.id)
          .eq('room_type_id', roomType.id)
          .in('rate_date', dateRange)
          .eq('is_active', true);

        if (dailyRatesError) {
          console.error('Error fetching daily rates:', dailyRatesError);
          setCalculatingRates(prev => ({ ...prev, [roomType.id]: false }));
          return roomType.price;
        }

        rateBreakdown = [];
        totalRate = 0;
        dateRange.forEach(date => {
          const dailyRate = dailyRates?.find(rate => rate.rate_date === date);
          if (dailyRate) {
            rateBreakdown.push({
              date,
              source: 'daily_room_rates',
              basePrice: parseFloat(dailyRate.base_price.toString())
            });
            totalRate += parseFloat(dailyRate.base_price.toString());
          } else {
            rateBreakdown.push({
              date,
              source: 'room_types',
              basePrice,
            });
            totalRate += basePrice;
          }
        });
      }

      // Update room type with calculated rates
      setRoomTypes(prev => prev.map(rt =>
        rt.id === roomType.id ? {
          ...rt,
          rateBreakdown,
          totalCalculatedRate: totalRate
        } : rt
      ));

      // Also update selected room types immediately
      setFormData(prev => ({
        ...prev,
        selectedRoomTypes: prev.selectedRoomTypes.map(selection =>
          selection.roomType.id === roomType.id ? {
            ...selection,
            roomType: {
              ...selection.roomType,
              rateBreakdown,
              totalCalculatedRate: totalRate
            }
          } : selection
        )
      }));

      setCalculatingRates(prev => ({ ...prev, [roomType.id]: false }));
      return totalRate;

    } catch (error) {
      console.error('Error calculating room rate:', error);
      setCalculatingRates(prev => ({ ...prev, [roomType.id]: false }));
      return roomType.price;
    }
  };

  const calculateTotal = () => {
    if (formData.bookingType === "property") {
      if (!property) return 0;
      const rate = property.final_price || property.original_price || 0;
      return rate * calculateNights();
    } else {
      if (formData.selectedRoomTypes.length === 0) return 0;
      const nights = calculateNights();
      return formData.selectedRoomTypes.reduce((total, selection) => {
        const roomRate = selection.roomType.totalCalculatedRate || selection.roomType.price;
        return total + roomRate * selection.quantity;
      }, 0);
    }
  };

  const addRoomType = (roomType: RoomType) => {
    const existingIndex = formData.selectedRoomTypes.findIndex(
      (selection) => selection.roomType.id === roomType.id
    );

    if (existingIndex >= 0) {
      // Update quantity if room type already selected
      const updatedSelections = [...formData.selectedRoomTypes];
      const maxAvailable = roomType.available_rooms || 0;
      if (updatedSelections[existingIndex].quantity < maxAvailable) {
        updatedSelections[existingIndex].quantity += 1;
        setFormData((prev) => ({
          ...prev,
          selectedRoomTypes: updatedSelections,
        }));
      }
    } else {
      // Add new room type selection
      const newSelection: RoomSelection = {
        roomType,
        quantity: 1,
      };
      setFormData((prev) => ({
        ...prev,
        selectedRoomTypes: [...prev.selectedRoomTypes, newSelection],
      }));
    }
  };

  const updateRoomQuantity = (roomTypeId: string, quantity: number) => {
    if (quantity <= 0) {
      // Remove room type if quantity is 0
      setFormData((prev) => ({
        ...prev,
        selectedRoomTypes: prev.selectedRoomTypes.filter(
          (selection) => selection.roomType.id !== roomTypeId
        ),
      }));
    } else {
      // Update quantity
      const updatedSelections = formData.selectedRoomTypes.map((selection) =>
        selection.roomType.id === roomTypeId
          ? { ...selection, quantity }
          : selection
      );
      setFormData((prev) => ({
        ...prev,
        selectedRoomTypes: updatedSelections,
      }));
    }
  };

  const getTotalRooms = () => {
    return formData.selectedRoomTypes.reduce(
      (total, selection) => total + selection.quantity,
      0
    );
  };

  const addGuest = async () => {
    if (!newGuest.firstName || !newGuest.age) {
      alert("Please enter guest name and age");
      return;
    }

    const guest: Guest = {
      id: Date.now().toString(),
      title: newGuest.title || "Mr",
      firstName: newGuest.firstName,
      lastName: newGuest.lastName,
      email: newGuest.email || "",
      phone: newGuest.phone || "",
      age: newGuest.age,
      isMainGuest: false,
    };

    setFormData((prev) => ({ ...prev, guests: [...prev.guests, guest] }));
    await saveGuestToCustomer(guest);
    setNewGuest({
      title: "Mr",
      firstName: "",
      lastName: "",
      email: "",
      phone: "",
      age: undefined,
      isMainGuest: false,
    });
    setShowGuestModal(false);
  };

  const removeGuest = (guestId: string) => {
    setFormData((prev) => ({
      ...prev,
      guests: prev.guests.filter((g) => g.id !== guestId && !g.isMainGuest),
    }));
  };

  const updateMainGuest = (field: keyof Guest, value: string) => {
    setFormData((prev) => ({
      ...prev,
      guests: prev.guests.map((g) =>
        g.isMainGuest ? { ...g, [field]: value } : g
      ),
    }));
  };

  const getTotalGuests = () => formData.adults + formData.children;
  const canAddMoreGuests = () => formData.guests.length < getTotalGuests();

  const fetchSavedGuests = async (customerId: string) => {
    try {
      const { data, error } = await supabase
        .from("customers")
        .select("guest_details")
        .eq("id", customerId)
        .single();

      if (error) throw error;
      setSavedGuests(data?.guest_details || []);
    } catch (error) {
      console.error("Error fetching saved guests:", error);
    }
  };

  const saveGuestToCustomer = async (guest: Guest) => {
    try {
      const customerSession = localStorage.getItem("customer_session");
      if (!customerSession) return;

      const customer = JSON.parse(customerSession);
      const updatedGuests = [...savedGuests, guest];

      const { error } = await supabase
        .from("customers")
        .update({ guest_details: updatedGuests })
        .eq("id", customer.id);

      if (error) throw error;
      setSavedGuests(updatedGuests);
    } catch (error) {
      console.error("Error saving guest:", error);
    }
  };

  const addSavedGuest = (guest: Guest) => {
    if (formData.guests.find((g) => g.id === guest.id)) return;
    setFormData((prev) => ({ ...prev, guests: [...prev.guests, guest] }));
  };

  const handleAddToCart = async () => {
    if (!property || !formData.checkInDate || !formData.checkOutDate) {
      alert("Please select check-in and check-out dates.");
      return;
    }

    if (
      formData.bookingType === "room" &&
      formData.selectedRoomTypes.length === 0
    ) {
      alert("Please select at least one room type.");
      return;
    }

    if (warning) {
      alert("Please resolve booking conflicts before adding to cart.");
      return;
    }

    const customerSession = localStorage.getItem("customer_session");
    if (!customerSession) {
      navigate("/customer-login", {
        state: { propertyId, propertyName },
      });
      return;
    }

    const nights = calculateNights();

    try {
      if (formData.bookingType === "property") {
        const rate = property.final_price || property.original_price || 0;
        await addToCart({
          propertyId: property.id,
          propertyName: property.name,
          property: property,
          roomType: undefined,
          roomsNeeded: 1,
          checkInDate: formData.checkInDate,
          checkOutDate: formData.checkOutDate,
          checkInTime: formData.checkInTime,
          checkOutTime: formData.checkOutTime,
          rate: rate,
          nights: nights,
          total: calculateTotal(),
          guests: getTotalGuests(),
          guestDetails: formData.guests,
          specialRequests: formData.specialRequests,
        });
        alert("Property added to cart!");
      } else {
        // Add each room type selection as separate cart items
        for (const selection of formData.selectedRoomTypes) {
          const roomRate = selection.roomType.totalCalculatedRate || selection.roomType.price;
          await addToCart({
            propertyId: property.id,
            propertyName: property.name,
            property: property,
            roomType: selection.roomType,
            roomsNeeded: selection.quantity,
            checkInDate: formData.checkInDate,
            checkOutDate: formData.checkOutDate,
            checkInTime: formData.checkInTime,
            checkOutTime: formData.checkOutTime,
            rate: roomRate,
            nights: nights,
            total: roomRate * selection.quantity,
            guests: getTotalGuests(),
            guestDetails: formData.guests,
            specialRequests: formData.specialRequests,
          });
        }
        alert("Room bookings added to cart!");
      }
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

  const handleProceedToPayment = async () => {
    if (!property || !formData.checkInDate || !formData.checkOutDate) {
      alert("Please select check-in and check-out dates.");
      return;
    }

    if (
      formData.bookingType === "room" &&
      formData.selectedRoomTypes.length === 0
    ) {
      alert("Please select at least one room type.");
      return;
    }

    if (warning) {
      alert("Please resolve booking conflicts before proceeding.");
      return;
    }

    const customerSession = localStorage.getItem("customer_session");
    if (!customerSession) {
      navigate("/customer-login", {
        state: { propertyId, propertyName },
      });
      return;
    }

    const customer = JSON.parse(customerSession);
    const nights = calculateNights();
    const total = calculateTotal();

    // Create cart items for direct payment
    const directPaymentItems: CartItem[] = [];

    if (formData.bookingType === "property") {
      const rate = property.final_price || property.original_price || 0;
      directPaymentItems.push({
        id: `temp_${Date.now()}`,
        propertyId: property.id,
        propertyName: property.name,
        property: property,
        roomType: undefined,
        roomsNeeded: 1,
        checkInDate: formData.checkInDate,
        checkOutDate: formData.checkOutDate,
        checkInTime: formData.checkInTime,
        checkOutTime: formData.checkOutTime,
        rate: rate,
        nights: nights,
        total: rate * nights,
        guests: getTotalGuests(),
        guestDetails: formData.guests,
        specialRequests: formData.specialRequests,
        addedAt: new Date().toISOString(),
      });
    } else {
      // Create separate cart items for each room type selection
      formData.selectedRoomTypes.forEach((selection, index) => {
        const roomRate = selection.roomType.totalCalculatedRate || selection.roomType.price;
        directPaymentItems.push({
          id: `temp_${Date.now()}_${index}`,
          propertyId: property.id,
          propertyName: property.name,
          property: property,
          roomType: selection.roomType,
          roomsNeeded: selection.quantity,
          checkInDate: formData.checkInDate,
          checkOutDate: formData.checkOutDate,
          checkInTime: formData.checkInTime,
          checkOutTime: formData.checkOutTime,
          rate: roomRate,
          nights: nights,
          total: roomRate * selection.quantity,
          guests: getTotalGuests(),
          guestDetails: formData.guests,
          specialRequests: formData.specialRequests,
          addedAt: new Date().toISOString(),
        });
      });
    }

    // Navigate directly to payment page
    navigate("/payment", {
      state: {
        cartItems: directPaymentItems,
        customer: customer,
        total: total,
        directPayment: true,
      },
    });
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

    const defaultImages = {
      hotel:
        "https://images.unsplash.com/photo-1562790351-d273a961e0e9?q=80&w=1600&auto=format&fit=crop",
      event:
        "https://images.unsplash.com/photo-1522673607200-164d1b6ce486?q=80&w=1760&auto=format&fit=crop",
      restaurant:
        "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?q=80&w=1600&auto=format&fit=crop",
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

  const nights = calculateNights();
  const total = calculateTotal();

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
              {property.name}
            </h1>
            <div className="flex items-center gap-6 text-emerald-700">
              <div className="flex items-center gap-2">
                <MapPin className="w-5 h-5" />
                <span className="text-lg">
                  {property.city}, {property.state}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1">
                  {[...Array(property.star_rating || 0)].map((_, i) => (
                    <Star
                      key={i}
                      className="w-5 h-5 fill-yellow-400 text-yellow-400"
                    />
                  ))}
                </div>
                <span className="text-lg font-medium">
                  {property.star_rating} Star
                </span>
              </div>
            </div>
          </motion.div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Property Image and Details */}
            <div className="lg:col-span-2 space-y-8">
              {/* Image Carousel */}
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.3, duration: 0.5 }}
              >
                <Card className="shadow-2xl border-0 bg-white/90 backdrop-blur-sm overflow-hidden hover:shadow-3xl transition-all duration-500">
                  <div className="relative h-[28rem] overflow-hidden">
                    <motion.img
                      key={currentImageIndex}
                      initial={{ opacity: 0, scale: 1.1 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.5 }}
                      src={images[currentImageIndex]}
                      alt={property.name}
                      className="w-full h-full object-cover"
                    />

                    {hasMultipleImages && (
                      <>
                        <motion.button
                          whileHover={{ scale: 1.1 }}
                          whileTap={{ scale: 0.9 }}
                          onClick={prevImage}
                          className="absolute left-4 top-1/2 -translate-y-1/2 w-12 h-12 bg-white/90 hover:bg-white rounded-full flex items-center justify-center shadow-lg transition-all duration-300 backdrop-blur-sm"
                        >
                          <ChevronLeft className="w-6 h-6 text-emerald-700" />
                        </motion.button>
                        <motion.button
                          whileHover={{ scale: 1.1 }}
                          whileTap={{ scale: 0.9 }}
                          onClick={nextImage}
                          className="absolute right-4 top-1/2 -translate-y-1/2 w-12 h-12 bg-white/90 hover:bg-white rounded-full flex items-center justify-center shadow-lg transition-all duration-300 backdrop-blur-sm"
                        >
                          <ChevronRight className="w-6 h-6 text-emerald-700" />
                        </motion.button>
                        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-3">
                          {images.map((_, idx) => (
                            <motion.button
                              key={idx}
                              whileHover={{ scale: 1.2 }}
                              onClick={() => setCurrentImageIndex(idx)}
                              className={`w-3 h-3 rounded-full transition-all duration-300 ${idx === currentImageIndex
                                ? "bg-white shadow-lg"
                                : "bg-white/60 hover:bg-white/80"
                                }`}
                            />
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </Card>
              </motion.div>

              {/* Description */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4, duration: 0.5 }}
              >
                <Card className="shadow-2xl border-0 bg-white/90 backdrop-blur-sm hover:shadow-3xl transition-all duration-500">
                  <CardHeader>
                    <CardTitle className="text-2xl text-emerald-950 flex items-center gap-2">
                      <div className="w-1 h-6 bg-emerald-600 rounded-full"></div>
                      About this property
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    {property.description && (
                      <div>
                        <h4 className="text-lg font-semibold text-emerald-950 mb-3">Description</h4>
                        <p className="text-emerald-700 leading-relaxed">
                          {property.description}
                        </p>
                      </div>
                    )}

                    {/* Property Details Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-4">
                        <h4 className="text-lg font-semibold text-emerald-950">Property Details</h4>
                        <div className="space-y-3">
                          <div className="flex items-center gap-3">
                            <MapPin className="w-5 h-5 text-emerald-600" />
                            <div>
                              <span className="font-medium text-emerald-950">Location:</span>
                              <span className="text-emerald-700 ml-2">{property.city}, {property.state}</span>
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <Star className="w-5 h-5 text-emerald-600" />
                            <div>
                              <span className="font-medium text-emerald-950">Rating:</span>
                              <span className="text-emerald-700 ml-2">{property.star_rating} Star {property.type}</span>
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <Clock className="w-5 h-5 text-emerald-600" />
                            <div>
                              <span className="font-medium text-emerald-950">Check-in:</span>
                              <span className="text-emerald-700 ml-2">{property.check_in_time}</span>
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <Clock className="w-5 h-5 text-emerald-600" />
                            <div>
                              <span className="font-medium text-emerald-950">Check-out:</span>
                              <span className="text-emerald-700 ml-2">{property.check_out_time}</span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {(property.original_price > 0 || property.final_price > 0 || (property.discount && property.discount > 0)) && (
                        <div className="space-y-4">
                          <h4 className="text-lg font-semibold text-emerald-950">Pricing</h4>
                          <div className="space-y-3">
                            {property.original_price && property.original_price > 0 && (
                              <div className="flex items-center gap-3">
                                <IndianRupee className="w-5 h-5 text-emerald-600" />
                                <div>
                                  <span className="font-medium text-emerald-950">Base Price:</span>
                                  <span className="text-emerald-700 ml-2">₹{property.original_price.toLocaleString()}</span>
                                </div>
                              </div>
                            )}
                            {property.discount && property.discount > 0 && (
                              <div className="flex items-center gap-3">
                                <div className="w-5 h-5 bg-red-100 rounded-full flex items-center justify-center">
                                  <span className="text-red-600 text-xs font-bold">%</span>
                                </div>
                                <div>
                                  <span className="font-medium text-emerald-950">Discount:</span>
                                  <span className="text-red-600 ml-2 font-semibold">{property.discount}% OFF</span>
                                </div>
                              </div>
                            )}
                            {property.final_price && property.final_price > 0 && (
                              <div className="flex items-center gap-3">
                                <IndianRupee className="w-5 h-5 text-emerald-600" />
                                <div>
                                  <span className="font-medium text-emerald-950">Final Price:</span>
                                  <span className="text-emerald-700 ml-2 font-bold text-lg">₹{property.final_price.toLocaleString()}</span>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Common Amenities */}
                    {/* <div className="space-y-4">
                      <h4 className="text-lg font-semibold text-emerald-950">Common Amenities</h4>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        <div className="flex items-center gap-2 p-3 bg-emerald-50 rounded-lg">
                          <Wifi className="w-5 h-5 text-emerald-600" />
                          <span className="text-emerald-700 text-sm">Free WiFi</span>
                        </div>
                        <div className="flex items-center gap-2 p-3 bg-emerald-50 rounded-lg">
                          <Car className="w-5 h-5 text-emerald-600" />
                          <span className="text-emerald-700 text-sm">Parking</span>
                        </div>
                        <div className="flex items-center gap-2 p-3 bg-emerald-50 rounded-lg">
                          <Coffee className="w-5 h-5 text-emerald-600" />
                          <span className="text-emerald-700 text-sm">Restaurant</span>
                        </div>
                        <div className="flex items-center gap-2 p-3 bg-emerald-50 rounded-lg">
                          <Users className="w-5 h-5 text-emerald-600" />
                          <span className="text-emerald-700 text-sm">Reception</span>
                        </div>
                      </div>
                    </div> */}

                    {/* Policies */}
                    {/* <div className="space-y-4">
                      <h4 className="text-lg font-semibold text-emerald-950">Policies</h4>
                      <div className="bg-amber-50 p-4 rounded-lg border border-amber-200">
                        <div className="space-y-2 text-sm text-amber-800">
                          <p><strong>Cancellation:</strong> Free cancellation up to 24 hours before check-in</p>
                          <p><strong>Payment:</strong> Full payment required at the time of booking</p>
                          <p><strong>Age Restriction:</strong> Guests must be 18 years or older to check-in</p>
                          <p><strong>Pets:</strong> Pet policy varies by property - please contact us for details</p>
                        </div>
                      </div>
                    </div> */}
                  </CardContent>
                </Card>
              </motion.div>

              {/* Room Types - Only show when booking type is 'room' */}
              {formData.bookingType === "room" && roomTypes.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.5, duration: 0.5 }}
                >
                  <Card className="shadow-2xl border-0 bg-white/90 backdrop-blur-sm hover:shadow-3xl transition-all duration-500">
                    <CardHeader>
                      <CardTitle className="text-2xl text-emerald-950 flex items-center gap-2">
                        <div className="w-1 h-6 bg-emerald-600 rounded-full"></div>
                        Available Room Types
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-6">
                      {roomTypes.map((roomType, index) => {
                        const selectedQuantity =
                          formData.selectedRoomTypes.find(
                            (selection) => selection.roomType.id === roomType.id
                          )?.quantity || 0;

                        return (
                          <motion.div
                            key={roomType.id}
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: 0.1 * index }}
                            className={`p-6 rounded-xl border-2 transition-all duration-300 ${selectedQuantity > 0
                              ? "border-emerald-500 bg-emerald-50"
                              : "border-emerald-200 bg-white"
                              }`}
                          >
                            <div className="flex justify-between items-start mb-4">
                              <div className="flex-1">
                                <h3 className="text-xl font-bold text-emerald-950 mb-2">
                                  {roomType.name}
                                </h3>
                                {roomType.description && (
                                  <p className="text-emerald-700 mb-3">
                                    {roomType.description}
                                  </p>
                                )}
                              </div>
                              <div className="text-right">
                                <div className="text-2xl font-bold text-emerald-950">
                                  {calculatingRates[roomType.id] ? (
                                    <div className="flex items-center gap-2">
                                      <div className="w-4 h-4 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin"></div>
                                      <span className="text-lg">Calculating...</span>
                                    </div>
                                  ) : (
                                    <>₹{(roomType.totalCalculatedRate || roomType.price)?.toLocaleString()}</>
                                  )}
                                </div>
                                <div className="text-sm text-emerald-600">
                                  {roomType.totalCalculatedRate ? `total for ${calculateNights()} nights` : 'per night'}
                                </div>
                                {roomType.rateBreakdown && roomType.rateBreakdown.length > 0 && (
                                  <div className="mt-2 text-xs text-emerald-700">
                                    {(() => {
                                      const groupedRates = roomType.rateBreakdown.reduce((acc, item) => {
                                        const price = item.basePrice;
                                        if (!acc[price]) acc[price] = [];
                                        acc[price].push(new Date(item.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }));
                                        return acc;
                                      }, {} as Record<number, string[]>);

                                      return Object.entries(groupedRates).map(([price, dates]) => (
                                        <div key={price} className="mb-1">
                                          {dates.join(', ')} – ₹{parseInt(price).toLocaleString()}
                                        </div>
                                      ));
                                    })()}
                                  </div>
                                )}
                                {/* {formData.checkInDate && formData.checkOutDate && (
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => calculateRoomTypeRate(roomType)}
                                    disabled={calculatingRates[roomType.id]}
                                    className="text-xs mt-2 border-emerald-300 hover:border-emerald-500 text-emerald-600 hover:bg-emerald-50"
                                  >
                                    {calculatingRates[roomType.id] ? 'Calculating...' : 'Calculate Rate'}
                                  </Button>
                                )} */}
                                {roomType.available_rooms !== undefined && (
                                  <div
                                    className={`text-sm font-medium mt-1 ${roomType.available_rooms > 0
                                      ? "text-green-600"
                                      : "text-red-600"
                                      }`}
                                  >
                                    {roomType.available_rooms > 0
                                      ? `${roomType.available_rooms} available`
                                      : "Not available"}
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
                              <div className="flex items-center gap-2 text-emerald-700">
                                <Bed className="w-4 h-4" />
                                <span className="text-sm">
                                  {roomType.bed_count || 1}{" "}
                                  {roomType.bed_type || "Bed"}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 text-emerald-700">
                                <Users className="w-4 h-4" />
                                <span className="text-sm">
                                  {roomType.base_occupancy}-
                                  {roomType.max_occupancy} guests
                                </span>
                              </div>
                              {roomType.extra_bed_capacity &&
                                roomType.extra_bed_capacity > 0 && (
                                  <div className="flex items-center gap-2 text-emerald-700">
                                    <Bed className="w-4 h-4" />
                                    <span className="text-sm">
                                      +{roomType.extra_bed_capacity} extra beds
                                    </span>
                                  </div>
                                )}
                            </div>

                            {roomType.amenities &&
                              roomType.amenities.length > 0 && (
                                <div>
                                  <h4 className="text-sm font-semibold text-emerald-950 mb-2">
                                    Amenities:
                                  </h4>
                                  <div className="flex flex-wrap gap-2">
                                    {roomType.amenities
                                      .filter((amenity) => amenity && amenity.name)
                                      .map((amenity) => {
                                        const getAmenityIcon = (name: string) => {
                                          const iconName = name.toLowerCase();
                                          if (
                                            iconName.includes("wifi") ||
                                            iconName.includes("internet")
                                          )
                                            return <Wifi className="w-3 h-3" />;
                                          if (
                                            iconName.includes("parking") ||
                                            iconName.includes("car")
                                          )
                                            return <Car className="w-3 h-3" />;
                                          if (
                                            iconName.includes("coffee") ||
                                            iconName.includes("tea")
                                          )
                                            return <Coffee className="w-3 h-3" />;
                                          if (
                                            iconName.includes("tv") ||
                                            iconName.includes("television")
                                          )
                                            return <Tv className="w-3 h-3" />;
                                          if (
                                            iconName.includes("bath") ||
                                            iconName.includes("shower")
                                          )
                                            return <Bath className="w-3 h-3" />;
                                          if (
                                            iconName.includes("ac") ||
                                            iconName.includes("air")
                                          )
                                            return (
                                              <AirVent className="w-3 h-3" />
                                            );
                                          return null;
                                        };

                                        return (
                                          <span
                                            key={amenity.id}
                                            className="inline-flex items-center gap-1 px-2 py-1 bg-emerald-100 text-emerald-800 text-xs rounded-full"
                                          >
                                            {getAmenityIcon(amenity.name)}
                                            {amenity.name}
                                          </span>
                                        );
                                      })}
                                  </div>
                                </div>
                              )}

                            {/* Room Selection Controls */}
                            <div className="flex items-center justify-between mt-4 pt-4 border-t border-emerald-200">
                              <div className="flex items-center gap-3">
                                <span className="text-emerald-900 font-medium">
                                  Rooms:
                                </span>
                                <div className="flex items-center gap-2">
                                  <button
                                    onClick={() =>
                                      updateRoomQuantity(
                                        roomType.id,
                                        selectedQuantity - 1
                                      )
                                    }
                                    disabled={selectedQuantity <= 0}
                                    className="w-8 h-8 rounded-full border-2 border-emerald-300 text-emerald-700 hover:bg-emerald-50 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center font-bold"
                                  >
                                    -
                                  </button>
                                  <span className="w-8 text-center font-semibold text-emerald-900">
                                    {selectedQuantity}
                                  </span>
                                  <button
                                    onClick={() =>
                                      updateRoomQuantity(
                                        roomType.id,
                                        selectedQuantity + 1
                                      )
                                    }
                                    disabled={
                                      selectedQuantity >=
                                      (roomType.available_rooms || 0)
                                    }
                                    className="w-8 h-8 rounded-full border-2 border-emerald-300 text-emerald-700 hover:bg-emerald-50 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center font-bold"
                                  >
                                    +
                                  </button>
                                </div>
                              </div>
                              <button
                                onClick={() => addRoomType(roomType)}
                                disabled={
                                  selectedQuantity >=
                                  (roomType.available_rooms || 0) ||
                                  calculatingRates[roomType.id]
                                }
                                className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                              >
                                {calculatingRates[roomType.id] ? 'Calculating...' : 'Add Room'}
                              </button>
                            </div>
                          </motion.div>
                        );
                      })}
                    </CardContent>
                  </Card>
                </motion.div>
              )}
            </div>

            {/* Booking Form */}
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.5, duration: 0.5 }}
            >
              <Card className="shadow-2xl border-0 bg-white/95 backdrop-blur-sm sticky top-8 hover:shadow-3xl transition-all duration-500">
                <CardHeader className="bg-gradient-to-r from-emerald-50 to-emerald-100/50">
                  <CardTitle className="text-2xl text-emerald-950 flex items-center gap-2">
                    <div className="w-1 h-6 bg-emerald-600 rounded-full"></div>
                    Booking Details
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-6 p-6">
                  {/* Warning */}
                  {warning && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="p-4 bg-gradient-to-r from-red-50 via-orange-50 to-red-50 border-2 border-red-300 rounded-xl shadow-lg"
                    >
                      <div className="flex items-start gap-3">
                        <AlertTriangle className="w-6 h-6 text-red-600 flex-shrink-0 mt-0.5" />
                        <p className="text-sm text-red-900 font-medium">
                          {warning}
                        </p>
                      </div>
                    </motion.div>
                  )}

                  {/* Check-in/Check-out Dates */}
                  <div className="space-y-5">
                    <div>
                      <Label className="text-emerald-900 font-semibold text-base">
                        Check-in Date *
                      </Label>
                      <div className="relative mt-2">
                        <Calendar className="absolute left-4 top-1/2 transform -translate-y-1/2 h-5 w-5 text-emerald-600" />
                        <Input
                          type="date"
                          required
                          min={new Date().toISOString().split("T")[0]}
                          value={formData.checkInDate}
                          onChange={(e) => {
                            const newCheckInDate = e.target.value;
                            setFormData({
                              ...formData,
                              checkInDate: newCheckInDate,
                              // Clear check-out date if it's before the new check-in date
                              checkOutDate:
                                formData.checkOutDate &&
                                  new Date(formData.checkOutDate) <
                                  new Date(newCheckInDate)
                                  ? ""
                                  : formData.checkOutDate,
                            });
                          }}
                          className="pl-12 py-3 border-emerald-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 rounded-lg transition-all duration-200"
                        />
                      </div>
                    </div>

                    <div>
                      <Label className="text-emerald-900 font-semibold text-base">
                        Check-out Date *
                      </Label>
                      <div className="relative mt-2">
                        <Calendar className="absolute left-4 top-1/2 transform -translate-y-1/2 h-5 w-5 text-emerald-600" />
                        <Input
                          type="date"
                          required
                          min={
                            formData.checkInDate ||
                            new Date().toISOString().split("T")[0]
                          }
                          disabled={!formData.checkInDate}
                          value={formData.checkOutDate}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              checkOutDate: e.target.value,
                            })
                          }
                          className={`pl-12 py-3 border-emerald-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 rounded-lg transition-all duration-200 ${!formData.checkInDate
                            ? "bg-gray-100 cursor-not-allowed opacity-60"
                            : ""
                            }`}
                        />
                      </div>
                      {!formData.checkInDate && (
                        <p className="text-xs text-gray-500 mt-1">
                          Please select check-in date first
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Check-in/Check-out Times */}
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label className="text-emerald-900 font-semibold">
                        Check-in Time
                      </Label>
                      <div className="relative mt-2">
                        <Clock className="absolute left-4 top-1/2 transform -translate-y-1/2 h-5 w-5 text-emerald-600" />
                        <Input
                          type="time"
                          value={formData.checkInTime}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              checkInTime: e.target.value,
                            })
                          }
                          className="pl-12 py-3 border-emerald-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 rounded-lg transition-all duration-200"
                        />
                      </div>
                    </div>

                    <div>
                      <Label className="text-emerald-900 font-semibold">
                        Check-out Time
                      </Label>
                      <div className="relative mt-2">
                        <Clock className="absolute left-4 top-1/2 transform -translate-y-1/2 h-5 w-5 text-emerald-600" />
                        <Input
                          type="time"
                          value={formData.checkOutTime}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              checkOutTime: e.target.value,
                            })
                          }
                          className="pl-12 py-3 border-emerald-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 rounded-lg transition-all duration-200"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Selected Rooms Summary */}
                  {/* {formData.bookingType === "room" &&
                    formData.selectedRoomTypes.length > 0 && (
                      <div className="bg-emerald-50 p-4 rounded-lg border border-emerald-200">
                        <h4 className="text-emerald-900 font-semibold mb-3">
                          Selected Rooms
                        </h4>
                        <div className="space-y-3">
                          {formData.selectedRoomTypes.map((selection) => {
                            const roomRate = selection.roomType.totalCalculatedRate || selection.roomType.price;
                            const perNightRate = selection.roomType.totalCalculatedRate ? 
                              (selection.roomType.totalCalculatedRate / nights) : selection.roomType.price;
                            
                            return (
                              <div key={selection.roomType.id} className="space-y-1">
                                <div className="flex justify-between items-center text-sm">
                                  <span className="text-emerald-800">
                                    {selection.roomType.name} × {selection.quantity}
                                  </span>
                                  <span className="text-emerald-900 font-medium">
                                    ₹{perNightRate?.toLocaleString()}/night each
                                  </span>
                                </div>
                                
                                {selection.roomType.rateBreakdown && selection.roomType.rateBreakdown.length > 0 && (
                                  <div className="text-xs text-emerald-600 ml-2">
                                    {(() => {
                                      const groupedRates = selection.roomType.rateBreakdown.reduce((acc, item) => {
                                        const price = item.basePrice;
                                        if (!acc[price]) acc[price] = [];
                                        acc[price].push(new Date(item.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }));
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
                                
                                <div className="text-xs text-emerald-700">
                                  Total: ₹{(roomRate * selection.quantity).toLocaleString()}
                                </div>
                              </div>
                            );
                          })}
                          <div className="border-t border-emerald-300 pt-2 mt-2">
                            <div className="flex justify-between items-center font-semibold">
                              <span className="text-emerald-900">
                                Total Rooms: {getTotalRooms()}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    )} */}

                  {/* Guest Count */}
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label className="text-emerald-900 font-semibold text-base">
                        Adults
                      </Label>
                      <Input
                        type="number"
                        min="1"
                        value={formData.adults}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            adults: parseInt(e.target.value) || 1,
                          })
                        }
                        className="mt-2 py-3 border-emerald-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <Label className="text-emerald-900 font-semibold text-base">
                        Children
                      </Label>
                      <Input
                        type="number"
                        min="0"
                        value={formData.children}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            children: parseInt(e.target.value) || 0,
                          })
                        }
                        className="mt-2 py-3 border-emerald-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 rounded-lg"
                      />
                    </div>
                  </div>

                  {/* Guest Details */}
                  <div className="space-y-4">
                    <div className="flex justify-between items-center">
                      <Label className="text-emerald-900 font-semibold text-base">
                        Guest Details ({formData.guests.length}/
                        {getTotalGuests()})
                      </Label>
                      {canAddMoreGuests() && (
                        <Button
                          type="button"
                          onClick={() => setShowGuestModal(true)}
                          className="text-sm bg-emerald-600 hover:bg-emerald-700"
                        >
                          + Add Guest
                        </Button>
                      )}
                    </div>

                    {/* Main Guest (Editable) */}
                    {formData.guests.find((g) => g.isMainGuest) && (
                      <div className="bg-emerald-50 p-4 rounded-lg border border-emerald-200">
                        <h5 className="font-semibold text-emerald-900 mb-3">
                          Main Guest (You)
                        </h5>
                        <div className="grid grid-cols-2 gap-3">
                          <Input
                            placeholder="First Name"
                            value={
                              formData.guests.find((g) => g.isMainGuest)
                                ?.firstName || ""
                            }
                            onChange={(e) =>
                              updateMainGuest("firstName", e.target.value)
                            }
                            className="text-sm"
                          />
                          <Input
                            placeholder="Last Name"
                            value={
                              formData.guests.find((g) => g.isMainGuest)
                                ?.lastName || ""
                            }
                            onChange={(e) =>
                              updateMainGuest("lastName", e.target.value)
                            }
                            className="text-sm"
                          />
                        </div>
                      </div>
                    )}

                    {/* Other Guests */}
                    {formData.guests
                      .filter((g) => !g.isMainGuest)
                      .map((guest) => (
                        <div
                          key={guest.id}
                          className="bg-white p-4 rounded-lg border border-emerald-200"
                        >
                          <div className="flex justify-between items-start">
                            <div>
                              <p className="font-medium text-emerald-900">
                                {guest.title} {guest.firstName} {guest.lastName}
                              </p>
                              {guest.age && (
                                <p className="text-sm text-emerald-600">
                                  Age: {guest.age}
                                </p>
                              )}
                            </div>
                            <Button
                              type="button"
                              onClick={() => removeGuest(guest.id)}
                              className="text-red-600 hover:text-red-800 text-sm p-1"
                              variant="ghost"
                            >
                              Remove
                            </Button>
                          </div>
                        </div>
                      ))}
                  </div>

                  {/* Special Requests */}
                  {/* <div>
                    <Label className="text-emerald-900 font-semibold text-base">
                      Special Requests
                    </Label>
                    <textarea
                      value={formData.specialRequests}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          specialRequests: e.target.value,
                        })
                      }
                      className="w-full mt-2 px-4 py-3 border border-emerald-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all duration-200 resize-none"
                      placeholder="Any special requests or preferences..."
                      rows={3}
                    />
                  </div> */}

                  {/* Price Summary */}
                  {formData.checkInDate &&
                    formData.checkOutDate &&
                    (formData.bookingType === "property" ||
                      formData.selectedRoomTypes.length > 0) && (
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="bg-gradient-to-r from-emerald-50 to-emerald-100/50 p-6 rounded-xl border border-emerald-200 space-y-3 shadow-sm"
                      >
                        <div className="space-y-2">
                          {formData.bookingType === "property" ? (
                            <>
                              <div className="flex justify-between text-emerald-700">
                                <span className="font-medium">
                                  Entire Property
                                </span>
                                <span className="font-semibold">
                                  ₹
                                  {(
                                    property?.final_price ||
                                    property?.original_price ||
                                    0
                                  ).toLocaleString()}
                                  /night
                                </span>
                              </div>
                              <div className="flex justify-between text-emerald-700">
                                <span className="font-medium">
                                  {nights} night{nights > 1 ? "s" : ""}
                                </span>
                                <span className="font-semibold">
                                  ₹
                                  {(
                                    (property?.final_price ||
                                      property?.original_price ||
                                      0) * nights
                                  ).toLocaleString()}
                                </span>
                              </div>
                            </>
                          ) : (
                            <>
                              {formData.selectedRoomTypes.map((selection) => {
                                const roomRate = selection.roomType.totalCalculatedRate || selection.roomType.price;
                                const perNightRate = selection.roomType.totalCalculatedRate ?
                                  (selection.roomType.totalCalculatedRate / nights) : selection.roomType.price;

                                return (
                                  <div
                                    key={selection.roomType.id}
                                    className="space-y-2 border-b border-emerald-200 pb-3 mb-3 last:border-b-0 last:pb-0 last:mb-0"
                                  >
                                    <div className="flex justify-between text-emerald-700">
                                      <span className="font-medium">
                                        {selection.roomType.name} × {selection.quantity}
                                      </span>
                                      <span className="font-semibold">
                                        ₹{perNightRate?.toLocaleString()}/night each
                                      </span>
                                    </div>

                                    {selection.roomType.rateBreakdown && selection.roomType.rateBreakdown.length > 0 && (
                                      <div className="text-xs text-emerald-600 ml-2 space-y-1">
                                        {(() => {
                                          const groupedRates = selection.roomType.rateBreakdown.reduce((acc, item) => {
                                            const price = item.basePrice;
                                            if (!acc[price]) acc[price] = [];
                                            acc[price].push(new Date(item.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }));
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

                                    <div className="flex justify-between text-emerald-700 font-medium">
                                      <span>
                                        {selection.quantity} room{selection.quantity > 1 ? "s" : ""} for selected dates
                                      </span>
                                      <span>
                                        ₹{(roomRate * selection.quantity).toLocaleString()}
                                      </span>
                                    </div>
                                  </div>
                                );
                              })}
                              <div className="border-t border-emerald-300 pt-3 mt-3">
                                <div className="flex justify-between text-emerald-700 font-semibold text-base">
                                  <span>
                                    Subtotal ({getTotalRooms()} rooms)
                                  </span>
                                  <span>₹{total.toLocaleString()}</span>
                                </div>
                              </div>
                            </>
                          )}
                        </div>
                        <div className="border-t border-emerald-300 pt-3">
                          <div className="flex justify-between font-bold text-emerald-950">
                            <span className="text-lg">Total Amount</span>
                            <span className="text-2xl">
                              ₹{total.toLocaleString()}
                            </span>
                          </div>
                        </div>
                      </motion.div>
                    )}

                  {/* Action Buttons */}
                  <div className="space-y-4">
                    <motion.div
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                    >
                      <Button
                        onClick={handleProceedToPayment}
                        disabled={
                          !formData.checkInDate ||
                          !formData.checkOutDate ||
                          (formData.bookingType === "room" &&
                            formData.selectedRoomTypes.length === 0) ||
                          !!warning
                        }
                        className="w-full bg-gradient-to-r from-emerald-900 to-emerald-800 hover:from-emerald-800 hover:to-emerald-700 text-white py-4 text-lg font-semibold shadow-lg hover:shadow-xl transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <CreditCard className="w-5 h-5 mr-2" />
                        Proceed to Payment
                      </Button>
                    </motion.div>
                    <motion.div
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                    >
                      <Button
                        onClick={handleAddToCart}
                        disabled={
                          !formData.checkInDate ||
                          !formData.checkOutDate ||
                          (formData.bookingType === "room" &&
                            formData.selectedRoomTypes.length === 0) ||
                          !!warning
                        }
                        variant="outline"
                        className="w-full border-2 border-emerald-600 text-emerald-700 hover:bg-emerald-50 hover:border-emerald-700 py-4 text-lg font-semibold shadow-md hover:shadow-lg transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <ShoppingCart className="w-5 h-5 mr-2" />
                        Add to Cart
                      </Button>
                    </motion.div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          </div>
        </motion.div>
      </div>

      {/* Guest Modal */}
      {showGuestModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md mx-4 max-h-[80vh] overflow-y-auto">
            <h3 className="text-lg font-semibold text-emerald-950 mb-4">
              Add Guest
            </h3>

            {/* Saved Guests */}
            {savedGuests.length > 0 && (
              <div className="mb-6">
                <h4 className="text-sm font-medium text-emerald-900 mb-3">
                  Previously Added Guests
                </h4>
                <div className="space-y-2 max-h-32 overflow-y-auto">
                  {savedGuests.map((guest) => {
                    const isSelected = formData.guests.some(
                      (g) => g.id === guest.id
                    );
                    return (
                      <div
                        key={guest.id}
                        className="flex items-center gap-2 p-2 border rounded"
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => !isSelected && addSavedGuest(guest)}
                          disabled={isSelected}
                          className="text-emerald-600"
                        />
                        <span className="text-sm flex-1">
                          {guest.firstName} {guest.lastName} ({guest.age}y)
                        </span>
                      </div>
                    );
                  })}
                </div>
                <div className="border-t mt-4 pt-4">
                  <p className="text-sm text-emerald-700 mb-3">
                    Or add a new guest:
                  </p>
                </div>
              </div>
            )}

            {/* New Guest Form */}
            <div className="space-y-4">
              <Input
                placeholder="Full Name*"
                value={`${newGuest.firstName || ""} ${newGuest.lastName || ""
                  }`.trim()}
                onChange={(e) => {
                  const names = e.target.value.split(" ");
                  setNewGuest({
                    ...newGuest,
                    firstName: names[0] || "",
                    lastName: names.slice(1).join(" ") || "",
                  });
                }}
                className="text-sm"
              />

              <Input
                placeholder="Age*"
                type="number"
                min="0"
                max="120"
                value={newGuest.age || ""}
                onChange={(e) =>
                  setNewGuest({
                    ...newGuest,
                    age: e.target.value ? parseInt(e.target.value) : undefined,
                  })
                }
                className="text-sm"
              />
            </div>

            <div className="flex gap-3 mt-6">
              <Button
                onClick={() => setShowGuestModal(false)}
                variant="outline"
                className="flex-1"
              >
                Cancel
              </Button>
              <Button
                onClick={addGuest}
                disabled={!newGuest.firstName || !newGuest.age}
                className="flex-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50"
              >
                Add New Guest
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PropertyDetails;
