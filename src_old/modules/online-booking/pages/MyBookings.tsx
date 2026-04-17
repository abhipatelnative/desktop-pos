import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Calendar,
  MapPin,
  Clock,
  User,
  Phone,
  Mail,
  ArrowLeft,
  Receipt,
  X,
  AlertCircle,
  Users,
  Download,
  CheckCircle,
  XCircle,
  Clock3,
  RotateCcw,
} from "lucide-react";
import jsPDF from "jspdf";

interface Booking {
  id: string;
  property_name: string;
  check_in_date: string;
  check_out_date: string;
  check_in_time: string;
  check_out_time: string;
  rate: number;
  status: string;
  created_at: string;
  customer_name: string;
  customer_email: string;
  customer_contact: string;
  booking_type: "property" | "room";
  room_details?: Array<{
    room_type_name: string;
    room_number: string;
    count: number;
  }>;
  room_count?: number;
  booking_ids?: string[];
  guest_details?: Array<{
    title: string;
    firstName: string;
    lastName: string;
    age?: number;
    isMainGuest: boolean;
  }>;
}

interface Customer {
  id: string;
  name: string;
  email: string;
  contact: string;
}

const MyBookings = () => {
  const navigate = useNavigate();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [loading, setLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [existingBillings, setExistingBillings] = useState<{
    [key: string]: any;
  }>({});
  const [companyConfig, setCompanyConfig] = useState<any>({});
  const [activeCategory, setActiveCategory] = useState<
    "upcoming" | "cancelled" | "completed"
  >("upcoming");

  useEffect(() => {
    const customerSession = localStorage.getItem("customer_session");
    if (!customerSession) {
      navigate("/customer-login", { state: { redirectTo: "/my-bookings" } });
      return;
    }

    const customerData = JSON.parse(customerSession);
    setCustomer(customerData);
    fetchBookings(customerData.id);
    fetchExistingBillings();
    fetchCompanyConfig();
  }, [navigate]);

  const fetchBookings = async (customerId: string) => {
    try {
      // Fetch property bookings
      const { data: propertyBookings, error: propertyError } = await supabase
        .from("property_bookings")
        .select("*")
        .eq("customer_id", customerId);

      if (propertyError) throw propertyError;

      // Fetch room bookings with room and property details
      const { data: roomBookings, error: roomError } = await supabase
        .from("room_bookings")
        .select(
          `
          *,
          rooms(
            room_number,
            room_types(name),
            properties_admin(name)
          )
        `
        )
        .eq("customer_id", customerId);

      if (roomError) throw roomError;

      // Format property bookings
      const formattedPropertyBookings = (propertyBookings || []).map(
        (booking) => ({
          ...booking,
          booking_type: "property" as const,
          guest_details: booking.guest_details,
        })
      );

      // Group room bookings by property and date range
      const roomBookingGroups = new Map<string, any[]>();

      (roomBookings || []).forEach((booking) => {
        const key = `${booking.rooms?.properties_admin?.name || "Unknown"}_${booking.check_in_date
          }_${booking.check_out_date}_${booking.check_in_time}_${booking.check_out_time
          }_${booking.status}`;

        if (!roomBookingGroups.has(key)) {
          roomBookingGroups.set(key, []);
        }
        roomBookingGroups.get(key)!.push(booking);
      });

      // Format grouped room bookings
      const formattedRoomBookings = Array.from(roomBookingGroups.entries()).map(
        ([key, bookings]) => {
          const firstBooking = bookings[0];
          const totalAmount = bookings.reduce(
            (sum, b) => sum + (b.rate || 0),
            0
          );

          // Group by room type and count
          const roomTypeGroups = new Map<
            string,
            { count: number; rooms: string[] }
          >();
          bookings.forEach((booking) => {
            const roomTypeName = booking.rooms?.room_types?.name || "Unknown";
            if (!roomTypeGroups.has(roomTypeName)) {
              roomTypeGroups.set(roomTypeName, { count: 0, rooms: [] });
            }
            const group = roomTypeGroups.get(roomTypeName)!;
            group.count += 1;
            group.rooms.push(booking.rooms?.room_number || "N/A");
          });

          const room_details = Array.from(roomTypeGroups.entries()).map(
            ([roomType, data]) => ({
              room_type_name: roomType,
              room_number: data.rooms.join(", "),
              count: data.count,
            })
          );

          return {
            id: `grouped_${firstBooking.id}`,
            property_name:
              firstBooking.rooms?.properties_admin?.name || "Unknown Property",
            check_in_date: firstBooking.check_in_date,
            check_out_date: firstBooking.check_out_date,
            check_in_time: firstBooking.check_in_time,
            check_out_time: firstBooking.check_out_time,
            rate: totalAmount,
            status: firstBooking.status,
            created_at: firstBooking.created_at,
            customer_name: firstBooking.guest_name,
            customer_email: firstBooking.guest_email,
            customer_contact: firstBooking.guest_phone,
            booking_type: "room" as const,
            room_details,
            room_count: bookings.length,
            booking_ids: bookings.map((b) => b.id),
            guest_details:
              firstBooking.adult_guests || firstBooking.child_guests
                ? [
                  ...(firstBooking.adult_guests || []),
                  ...(firstBooking.child_guests || []),
                ]
                : undefined,
          };
        }
      );

      // Combine and sort by creation date
      const allBookings = [
        ...formattedPropertyBookings,
        ...formattedRoomBookings,
      ].sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );

      setBookings(allBookings);
    } catch (error) {
      console.error("Error fetching bookings:", error);
    } finally {
      setLoading(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case "booked":
      case "confirmed":
        return "bg-green-100 text-green-800";
      case "cancelled":
        return "bg-red-100 text-red-800";
      case "completed":
        return "bg-blue-100 text-blue-800";
      default:
        return "bg-gray-100 text-gray-800";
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

  const handleCancelBooking = async (booking: Booking) => {
    const bookingType =
      booking.booking_type === "property" ? "property booking" : "room booking";
    const confirmed = window.confirm(
      `Are you sure you want to cancel this ${bookingType}? This action cannot be undone.`
    );

    if (!confirmed) return;

    setCancellingId(booking.id);

    try {
      if (booking.booking_type === "property") {
        // Cancel property booking
        const { error } = await supabase
          .from("property_bookings")
          .update({ status: "cancelled" })
          .eq("id", booking.id);
        if (error) throw error;
      } else {
        // Cancel all room bookings in the group
        let bookingIds: string[] = [];

        if (booking.booking_ids && booking.booking_ids.length > 0) {
          // Use the provided booking IDs from the grouped booking
          bookingIds = booking.booking_ids;
        } else if (booking.id.startsWith("grouped_")) {
          // Extract the original booking ID if it's a grouped booking
          const originalId = booking.id.replace("grouped_", "");
          bookingIds = [originalId];
        } else {
          // Fallback: use the booking ID directly
          bookingIds = [booking.id];
        }

        if (bookingIds.length === 0) {
          throw new Error("No booking IDs found to cancel");
        }

        // Update all room bookings to cancelled status
        const { error } = await supabase
          .from("room_bookings")
          .update({ status: "cancelled" })
          .in("id", bookingIds);

        if (error) {
          console.error("Room booking cancellation error:", error);
          throw error;
        }
      }

      // Send cancellation email notifications
      let emailSent = false;
      try {
        // Prepare room details for email if it's a room booking
        const roomDetailsForEmail =
          booking.booking_type === "room" && booking.room_details
            ? booking.room_details.map((detail) => ({
              count: detail.count,
              roomTypeName: detail.room_type_name,
              roomNumber: detail.room_number,
            }))
            : null;

        const emailData = {
          customerName: booking.customer_name || customer?.name || "",
          customerEmail: booking.customer_email || customer?.email || "",
          customerContact: booking.customer_contact || customer?.contact || "",
          bookingType: booking.booking_type,
          propertyName: booking.property_name,
          roomDetails: roomDetailsForEmail,
          checkInDate: booking.check_in_date,
          checkOutDate: booking.check_out_date,
          checkInTime: booking.check_in_time,
          checkOutTime: booking.check_out_time,
          totalAmount: booking.rate,
          bookingId: booking.id,
        };

        console.log(
          "Sending cancellation notification emails with data:",
          emailData
        );

        const rawBackendUrl = import.meta.env.VITE_BACKEND_URL || "https://hotelapi.nsserver.in";
        const backendUrl = rawBackendUrl.replace(/\/api$/, "").replace(/\/$/, "");

        const emailResponse = await fetch(
          `${backendUrl}/api/send-cancellation-notification`,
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
          "Cancellation notification emails sent successfully:",
          emailResult
        );

        // Check which emails were sent
        const customerEmailSent = emailResult.customerEmailSent;
        const adminEmailSent = emailResult.adminEmailSent;

        if (customerEmailSent && adminEmailSent) {
          emailSent = true;
          console.log("✅ Both customer and admin cancellation emails sent");
        } else if (customerEmailSent || adminEmailSent) {
          emailSent = true;
          console.warn("⚠️ Partial email delivery:", {
            customerEmailSent,
            adminEmailSent,
          });
        }
      } catch (emailError) {
        console.error(
          "Error sending cancellation notification emails:",
          emailError
        );
        // Don't fail the cancellation if email fails - booking was already cancelled
      }

      // Refresh bookings list
      if (customer) {
        await fetchBookings(customer.id);
      }

      if (emailSent) {
        alert(
          `${bookingType.charAt(0).toUpperCase() + bookingType.slice(1)
          } cancelled successfully! Confirmation emails have been sent to you and the admin.`
        );
      } else {
        alert(
          `${bookingType.charAt(0).toUpperCase() + bookingType.slice(1)
          } cancelled successfully! Note: Email notifications may not have been sent.`
        );
      }
    } catch (error: any) {
      console.error("Error cancelling booking:", error);
      const errorMessage =
        error?.message ||
        "Failed to cancel booking. Please try again or contact support.";
      alert(errorMessage);
    } finally {
      setCancellingId(null);
    }
  };

  const fetchExistingBillings = async () => {
    try {
      // Fetch property billings with transactions
      const { data: propertyBillings, error: propertyError } =
        await supabase.from("property_billing").select(`
          *,
          property_bookings (
            customer_name,
            customer_email,
            customer_contact,
            property_name,
            check_in_date,
            check_out_date
          ),
          transactions (
            id,
            status,
            amount,
            meta
          )
        `);

      // Fetch room billings with transactions
      const { data: roomBillings, error: roomError } = await supabase.from(
        "room_billing"
      ).select(`
          *,
          room_bookings (
            guest_name,
            guest_email,
            guest_phone,
            room_number,
            property_name,
            check_in_date,
            check_out_date
          ),
          transactions (
            id,
            status,
            amount,
            meta
          )
        `);

      const billingMap: { [key: string]: any } = {};

      // Add property billings
      propertyBillings?.forEach((billing) => {
        billingMap[billing.booking_id] = billing;
      });

      // Add room billings
      roomBillings?.forEach((billing) => {
        billingMap[billing.booking_id] = billing;
      });

      setExistingBillings(billingMap);
    } catch (error) {
      console.error("Error fetching existing billings:", error);
    }
  };

  const fetchCompanyConfig = async () => {
    try {
      const { data, error } = await supabase
        .from("company_configuration")
        .select("setting_key, setting_value");

      if (error) throw error;

      const config: any = {};
      data?.forEach((item) => {
        config[item.setting_key] = item.setting_value;
      });
      setCompanyConfig(config);
    } catch (error) {
      console.error("Error fetching company config:", error);
    }
  };

  // Check if booking has been refunded and get refund details
  const getRefundInfo = (
    booking: Booking
  ): {
    isRefunded: boolean;
    refundAmount?: number;
    deductionAmount?: number;
  } => {
    if (booking.booking_type === "property") {
      const billing = existingBillings[booking.id];
      if (billing && billing.payment_status === "refunded") {
        // Try to get refund amount from transaction
        const transaction = billing.transactions;
        if (transaction && transaction.meta?.total_refunded) {
          return {
            isRefunded: true,
            refundAmount: transaction.meta.total_refunded,
            deductionAmount: transaction.meta.total_deduction || 0,
          };
        }
        return { isRefunded: true };
      }
    } else {
      // For room bookings, check if any billing has refunded status
      const roomBillings =
        booking.booking_ids
          ?.map((id) => existingBillings[id])
          .filter(Boolean) || [];
      const refundedBilling = roomBillings.find(
        (b: any) => b.payment_status === "refunded"
      );
      if (refundedBilling) {
        const transaction = refundedBilling.transactions;
        if (transaction && transaction.meta?.total_refunded) {
          return {
            isRefunded: true,
            refundAmount: transaction.meta.total_refunded,
            deductionAmount: transaction.meta.total_deduction || 0,
          };
        }
        return { isRefunded: true };
      }
    }
    return { isRefunded: false };
  };

  // Categorize bookings
  const categorizeBookings = (bookings: Booking[]) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const upcoming: Booking[] = [];
    const cancelled: Booking[] = [];
    const completed: Booking[] = [];

    bookings.forEach((booking) => {
      const statusLower = booking.status.toLowerCase();
      const checkOutDate = new Date(booking.check_out_date);
      checkOutDate.setHours(0, 0, 0, 0);

      if (statusLower === "cancelled") {
        cancelled.push(booking);
      } else if (statusLower === "completed" || checkOutDate < today) {
        completed.push(booking);
      } else {
        // Booked or confirmed with future check-in
        upcoming.push(booking);
      }
    });

    return { upcoming, cancelled, completed };
  };

  const { upcoming, cancelled, completed } = categorizeBookings(bookings);

  const generatePDF = async (
    booking: Booking,
    billing: any,
    mode: "print" | "download" = "download"
  ) => {
    // Fetch transaction details including refunds and deductions
    let transactionDetails = null;
    let refundTransactions: any[] = [];

    // For room bookings, get transaction_id from individual room billings
    let transactionId = billing.transaction_id;
    if (
      !transactionId &&
      booking.booking_type === "room" &&
      booking.booking_ids
    ) {
      // Find transaction_id from any of the room billings
      for (const bookingId of booking.booking_ids) {
        const roomBilling = existingBillings[bookingId];
        if (roomBilling?.transaction_id) {
          transactionId = roomBilling.transaction_id;
          break;
        }
      }
    }

    if (transactionId) {
      try {
        // Fetch main transaction
        const { data: transaction, error } = await supabase
          .from("transactions")
          .select("*")
          .eq("id", transactionId)
          .single();

        if (!error && transaction) {
          transactionDetails = transaction;

          // Fetch refund transactions (child transactions)
          const { data: refunds, error: refundError } = await supabase
            .from("transactions")
            .select("*")
            .eq("parent_transaction_id", transactionId)
            .order("created_at", { ascending: true });

          if (!refundError && refunds) {
            refundTransactions = refunds;
          }
        }
      } catch (error) {
        console.error("Error fetching transaction details:", error);
      }
    }

    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.width;
    const pageHeight = doc.internal.pageSize.height;
    const balance =
      billing.final_amount - billing.paid_amount - billing.advance_amount;

    // Load background image for download mode
    let backgroundImage: HTMLImageElement | null = null;
    if (mode === "download") {
      try {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.src = "/JalsaInn.jpeg";
        await new Promise((resolve, reject) => {
          img.onload = resolve;
          img.onerror = reject;
        });
        backgroundImage = img;
      } catch (error) {
        console.warn("Could not load background image:", error);
      }
    }

    // Helper function to add background image to current page
    const addBackgroundToPage = () => {
      if (mode === "download" && backgroundImage) {
        doc.addImage(
          backgroundImage,
          "JPEG",
          0,
          0,
          pageWidth,
          pageHeight,
          undefined,
          "FAST"
        );
      }
    };

    // Helper function to check if new page is needed and add background
    const checkPageBreak = (requiredSpace: number) => {
      if (currentY + requiredSpace > pageHeight - 20) {
        doc.addPage();
        addBackgroundToPage();
        return 20; // Return new Y position
      }
      return currentY;
    };

    // Add background to first page
    addBackgroundToPage();

    // Invoice Info
    doc.setFillColor(245, 245, 245);
    doc.rect(20, 55, pageWidth - 40, 35, "F");
    doc.setDrawColor(200, 200, 200);
    doc.setLineWidth(0.5);
    doc.rect(20, 55, pageWidth - 40, 35);

    doc.setTextColor(0, 0, 0);
    doc.setFontSize(9);
    doc.text(`Invoice #: ${billing.id.slice(0, 8).toUpperCase()}`, 25, 65);
    doc.text(
      `Date: ${new Date(billing.created_at).toLocaleDateString()}`,
      25,
      72
    );

    // Highlight refunded status
    if (billing.payment_status.toLowerCase() === "refunded") {
      doc.setTextColor(147, 51, 234); // Purple color
      doc.setFont("helvetica", "bold");
      doc.text(`Status: REFUNDED`, 25, 79);
      doc.setTextColor(0, 0, 0);
      doc.setFont("helvetica", "normal");
    } else {
      doc.text(`Status: ${billing.payment_status.toUpperCase()}`, 25, 79);
    }
    if (companyConfig.company_gst) {
      doc.text(`GST: ${companyConfig.company_gst}`, 25, 86);
    }

    // Calculate content heights for dynamic boxes
    const boxStartY = 95;
    let customerContentHeight = 12; // Header height
    customerContentHeight += 6; // Customer name
    if (booking.customer_email) customerContentHeight += 6;

    let roomContentHeight = 12; // Header height
    if (booking.booking_type === "room" && booking.room_details) {
      booking.room_details.forEach(() => {
        roomContentHeight += 6;
      });
    } else {
      roomContentHeight += 6; // Property name
    }

    // Calculate how many check-in/check-out lines we have
    let checkInOutLines = 0;
    if (booking.check_in_date) checkInOutLines += 1;
    if (booking.check_in_time) checkInOutLines += 1;
    if (booking.check_out_date) checkInOutLines += 1;
    if (booking.check_out_time) checkInOutLines += 1;

    // Add check-in/check-out height to room section
    roomContentHeight += 3; // Spacing
    roomContentHeight += checkInOutLines * 6;

    // Use the maximum height for both boxes to keep them aligned
    const boxHeight = Math.max(customerContentHeight, roomContentHeight) + 20; // Add padding
    const boxBorderHeight =
      Math.max(customerContentHeight, roomContentHeight) + 10;

    // Customer Details Box
    doc.setFillColor(248, 250, 252);
    doc.rect(20, boxStartY, (pageWidth - 40) / 2 - 5, boxHeight, "F");
    doc.setDrawColor(200, 200, 200);
    doc.setLineWidth(0.5);
    doc.rect(20, boxStartY, (pageWidth - 40) / 2 - 5, boxBorderHeight);

    doc.setFontSize(12);
    doc.setFont("helvetica", "bold");
    doc.text("BILL TO:", 25, boxStartY + 12);

    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.text(booking.customer_name, 25, boxStartY + 20);
    if (booking.customer_email)
      doc.text(booking.customer_email, 25, boxStartY + 26);

    // Property/Room Details Box
    const roomBoxX = pageWidth / 2 + 5;
    doc.setFillColor(248, 250, 252);
    doc.rect(roomBoxX, boxStartY, (pageWidth - 40) / 2 - 5, boxHeight, "F");
    doc.setDrawColor(200, 200, 200);
    doc.setLineWidth(0.5);
    doc.rect(roomBoxX, boxStartY, (pageWidth - 40) / 2 - 5, boxBorderHeight);

    doc.setFontSize(12);
    doc.setFont("helvetica", "bold");
    doc.text(
      booking.booking_type === "property" ? "PROPERTY:" : "ROOM:",
      roomBoxX + 5,
      boxStartY + 12
    );
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");

    // Start position for property/room details
    let yPos = boxStartY + 20;

    if (booking.booking_type === "room" && booking.room_details) {
      booking.room_details.forEach((detail, idx) => {
        doc.text(
          `${detail.count}x ${detail.room_type_name} - Room ${detail.room_number}`,
          roomBoxX + 5,
          yPos
        );
        yPos += 6;
      });
    } else {
      doc.text(booking.property_name, roomBoxX + 5, yPos);
      yPos += 6;
    }

    // Check-in details - use dynamic position after room details
    yPos += 3; // Add spacing before check-in details
    if (booking.check_in_date) {
      doc.text(
        `Check-in: ${new Date(booking.check_in_date).toLocaleDateString()}`,
        roomBoxX + 5,
        yPos
      );
      yPos += 6;
    }

    // Check-in time
    if (booking.check_in_time) {
      doc.text(`Time: ${booking.check_in_time}`, roomBoxX + 5, yPos);
      yPos += 6;
    }

    // Check-out details if available
    if (booking.check_out_date) {
      doc.text(
        `Check-out: ${new Date(booking.check_out_date).toLocaleDateString()}`,
        roomBoxX + 5,
        yPos
      );
      yPos += 6;

      if (booking.check_out_time) {
        doc.text(`Time: ${booking.check_out_time}`, roomBoxX + 5, yPos);
        yPos += 6;
      }
    }

    // Billing Table - adjust position dynamically based on box height
    const tableY = boxStartY + boxHeight + 10;
    doc.setFillColor(100, 100, 100);
    doc.rect(20, tableY, pageWidth - 40, 12, "F");

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.text("DESCRIPTION", 25, tableY + 8);
    doc.text("AMOUNT", pageWidth - 50, tableY + 8);

    // Billing Items
    let currentY = tableY + 20;
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");

    // Accommodation
    const accommodationText =
      booking.booking_type === "property"
        ? `${booking.property_name} - Accommodation`
        : `Room Accommodation - ${booking.room_count || 1} room${(booking.room_count || 1) > 1 ? "s" : ""
        }`;

    doc.text(accommodationText, 25, currentY);
    doc.text(
      `Rs. ${billing.total_amount.toLocaleString()}`,
      pageWidth - 50,
      currentY,
      { align: "right" }
    );
    currentY += 12;

    if (billing.discount_amount > 0) {
      doc.setTextColor(0, 0, 0);
      doc.text("Discount Applied", 25, currentY);
      doc.text(
        `Rs. ${billing.discount_amount.toLocaleString()}`,
        pageWidth - 50,
        currentY,
        { align: "right" }
      );
      currentY += 12;
    }

    if (billing.tax_amount > 0) {
      doc.setTextColor(0, 0, 0);
      doc.text("Tax Amount", 25, currentY);
      doc.text(
        `Rs. ${billing.tax_amount.toLocaleString()}`,
        pageWidth - 50,
        currentY,
        { align: "right" }
      );
      currentY += 12;
    }

    // Extra charges
    const extraCharges =
      billing.extra_charges ||
      billing.extra_charge ||
      billing.additional_charges ||
      0;
    if (extraCharges > 0) {
      doc.setTextColor(0, 0, 0);
      doc.text("Extra Charges", 25, currentY);
      doc.text(
        `Rs. ${extraCharges.toLocaleString()}`,
        pageWidth - 50,
        currentY,
        { align: "right" }
      );
      currentY += 12;
    }

    // Final Amount
    doc.setDrawColor(200, 200, 200);
    doc.line(20, currentY, pageWidth - 20, currentY);
    currentY += 8;

    doc.setTextColor(0, 0, 0);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text("TOTAL AMOUNT:", 25, currentY);
    doc.text(
      `Rs. ${billing.final_amount.toLocaleString()}`,
      pageWidth - 50,
      currentY,
      { align: "right" }
    );
    currentY += 15;

    // Payment Summary
    doc.setFillColor(248, 250, 252);
    doc.rect(20, currentY, pageWidth - 40, 35, "F");
    doc.setDrawColor(200, 200, 200);
    doc.rect(20, currentY, pageWidth - 40, 35);

    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.text("PAYMENT SUMMARY:", 25, currentY + 10);

    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.text(
      `Advance Payment: Rs. ${billing.advance_amount.toLocaleString()}`,
      25,
      currentY + 18
    );
    doc.text(
      `Paid: Rs. ${billing.paid_amount.toLocaleString()}`,
      25,
      currentY + 25
    );
    doc.text(
      `Total Amount: Rs. ${billing.final_amount.toLocaleString()}`,
      25,
      currentY + 32
    );

    // Balance Due
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    if (balance > 0) {
      doc.setTextColor(220, 38, 38);
      doc.text(`BALANCE DUE:`, pageWidth - 80, currentY + 25);
      doc.text(
        `Rs. ${balance.toLocaleString()}`,
        pageWidth - 80,
        currentY + 33
      );
    } else {
      doc.setTextColor(0, 0, 0);
      doc.text("FULLY PAID", pageWidth - 60, currentY + 29);
    }

    // Add Transaction Details Section
    // Update currentY to be after payment summary
    currentY = currentY + 35 + 20;
    currentY = checkPageBreak(50);

    if (transactionDetails) {
      // Calculate transaction details height dynamically
      let transactionLines = 0;
      if (transactionDetails.provider) transactionLines++;
      if (transactionDetails.provider_payment_id) transactionLines++;
      if (transactionDetails.provider_order_id) transactionLines++;
      transactionLines += 2; // Amount and Status

      // Calculate if deduction should be shown for height calculation
      const refundsForCalc = transactionDetails.meta?.refunds || [];
      const totalRefundedForCalc = transactionDetails.meta?.total_refunded || 0;
      const transactionAmountForCalc =
        parseFloat(transactionDetails.amount) || 0;
      const actualDeductionForCalc = Math.max(
        0,
        transactionAmountForCalc - totalRefundedForCalc
      );
      if (
        actualDeductionForCalc > 0 &&
        totalRefundedForCalc < transactionAmountForCalc
      ) {
        transactionLines++; // Deduction line
      }

      if (refundsForCalc.length > 0 || totalRefundedForCalc > 0) {
        transactionLines += 2; // Header and total
        transactionLines += refundsForCalc.length * 2; // Each refund
        transactionLines += refundTransactions.length * 4; // Each refund transaction
      }

      const transactionSectionHeight = transactionLines * 8 + 30;
      currentY = checkPageBreak(transactionSectionHeight);

      // Ensure minimum spacing from top (avoid header overlap)
      if (currentY < 50) {
        currentY = 50;
      }

      // Transaction Details Header
      doc.setFillColor(240, 248, 255);
      doc.rect(20, currentY, pageWidth - 40, 12, "F");
      doc.setDrawColor(200, 200, 200);
      doc.rect(20, currentY, pageWidth - 40, 12);

      doc.setTextColor(0, 0, 0);
      doc.setFontSize(10);
      doc.setFont("helvetica", "bold");
      doc.text("PAYMENT & TRANSACTION DETAILS", 25, currentY + 8);
      currentY += 18;

      doc.setFontSize(9);
      doc.setFont("helvetica", "normal");

      // Original Transaction
      if (transactionDetails.provider) {
        doc.text(
          `Payment Provider: ${transactionDetails.provider.toUpperCase()}`,
          25,
          currentY
        );
        currentY += 8;
      }
      if (transactionDetails.provider_payment_id) {
        doc.text(
          `Payment ID: ${transactionDetails.provider_payment_id}`,
          25,
          currentY
        );
        currentY += 8;
      }
      if (transactionDetails.provider_order_id) {
        doc.text(
          `Order ID: ${transactionDetails.provider_order_id}`,
          25,
          currentY
        );
        currentY += 8;
      }
      doc.text(
        `Transaction Amount: Rs. ${transactionDetails.amount.toLocaleString()}`,
        25,
        currentY
      );
      currentY += 8;
      doc.text(
        `Status: ${transactionDetails.status.toUpperCase()}`,
        25,
        currentY
      );
      currentY += 8;

      // Refund Details (calculate before deduction)
      const refunds = transactionDetails.meta?.refunds || [];
      const totalRefunded = transactionDetails.meta?.total_refunded || 0;

      // Calculate actual deduction: transaction_amount - total_refunded
      // Deduction should only be shown if there's a remaining balance
      const transactionAmount = parseFloat(transactionDetails.amount) || 0;
      const actualDeduction = Math.max(0, transactionAmount - totalRefunded);

      // Deduction Amount - Only show if there's actually a deduction and it's greater than 0
      if (actualDeduction > 0 && totalRefunded < transactionAmount) {
        doc.setTextColor(220, 38, 38);
        doc.setFont("helvetica", "bold");
        doc.text(
          `Cancellation Charges (Deduction): Rs. ${actualDeduction.toLocaleString()}`,
          25,
          currentY
        );
        doc.setFont("helvetica", "normal");
        doc.setTextColor(0, 0, 0);
        currentY += 8;
      }

      if (refunds.length > 0 || totalRefunded > 0) {
        currentY += 5;
        doc.setDrawColor(200, 200, 200);
        doc.line(20, currentY, pageWidth - 20, currentY);
        currentY += 8;

        doc.setFont("helvetica", "bold");
        doc.setTextColor(220, 38, 38);
        doc.text("REFUND DETAILS", 25, currentY);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(0, 0, 0);
        currentY += 8;

        doc.text(
          `Total Refunded: Rs. ${totalRefunded.toLocaleString()}`,
          25,
          currentY
        );
        currentY += 8;

        // Individual refunds
        if (refunds.length > 0) {
          refunds.forEach((refund: any, index: number) => {
            currentY = checkPageBreak(12);
            doc.text(
              `Refund ${index + 1
              }: Rs. ${refund.amount.toLocaleString()} - ${refund.status.toUpperCase()}`,
              30,
              currentY
            );
            currentY += 6;
            if (refund.refunded_at) {
              currentY = checkPageBreak(6);
              const refundDate = new Date(
                refund.refunded_at
              ).toLocaleDateString();
              doc.text(`Date: ${refundDate}`, 35, currentY);
              currentY += 6;
            }
          });
        }

        // Refund transaction records (child transactions)
        if (refundTransactions.length > 0) {
          currentY = checkPageBreak(15);
          currentY += 5;
          doc.setFont("helvetica", "bold");
          doc.text("Refund Transaction Records:", 25, currentY);
          doc.setFont("helvetica", "normal");
          currentY += 8;
          refundTransactions.forEach((refundTx: any, index: number) => {
            currentY = checkPageBreak(18);
            doc.text(`Refund Transaction ${index + 1}:`, 30, currentY);
            currentY += 6;
            doc.text(
              `Amount: Rs. ${refundTx.amount.toLocaleString()}`,
              35,
              currentY
            );
            currentY += 6;
            doc.text(`Status: ${refundTx.status.toUpperCase()}`, 35, currentY);
            currentY += 6;
            if (refundTx.created_at) {
              currentY = checkPageBreak(8);
              const refundDate = new Date(
                refundTx.created_at
              ).toLocaleDateString();
              doc.text(`Date: ${refundDate}`, 35, currentY);
              currentY += 8;
            }
          });
        }
      }
    }

    // Handle PDF based on mode
    const pdfBlob = doc.output("blob");
    const pdfUrl = URL.createObjectURL(pdfBlob);

    if (mode === "print") {
      window.open(pdfUrl, "_blank");
    } else {
      window.open(pdfUrl, "_blank");
    }
  };

  const canCancelBooking = (status: string, checkInDate: string) => {
    // Can cancel if status is 'booked' or 'confirmed' and check-in date is in the future
    const statusLower = status.toLowerCase();
    if (statusLower !== "booked" && statusLower !== "confirmed") return false;

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const checkIn = new Date(checkInDate);
    checkIn.setHours(0, 0, 0, 0);

    return checkIn >= today;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-white to-emerald-50 flex items-center justify-center">
        <div className="text-center">
          <div className="w-8 h-8 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-emerald-700">Loading your bookings...</p>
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
          className="max-w-6xl mx-auto"
        >
          {/* Header */}
          <div className="mb-8">
            <Button
              variant="ghost"
              onClick={() => navigate("/")}
              className="mb-4 text-emerald-700 hover:text-emerald-900"
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Home
            </Button>
            <h1 className="text-3xl font-bold text-emerald-950 mb-2">
              My Bookings
            </h1>
            {customer && (
              <p className="text-emerald-700">
                Welcome back, {customer.name}! Here are your bookings.
              </p>
            )}
          </div>

          {/* Customer Info */}
          {customer && (
            <Card className="mb-8 shadow-xl border-0 bg-white/80 backdrop-blur-sm">
              <CardHeader>
                <CardTitle className="text-xl text-emerald-950">
                  Account Information
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="flex items-center gap-2">
                    <User className="w-4 h-4 text-emerald-600" />
                    <span className="text-emerald-700">{customer.name}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Mail className="w-4 h-4 text-emerald-600" />
                    <span className="text-emerald-700">{customer.email}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Phone className="w-4 h-4 text-emerald-600" />
                    <span className="text-emerald-700">{customer.contact}</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Category Tabs */}
          {bookings.length > 0 && (
            <div className="mb-8">
              <div className="flex flex-wrap gap-3 bg-white/60 backdrop-blur-sm rounded-2xl p-2 shadow-lg border border-emerald-100">
                <button
                  onClick={() => setActiveCategory("upcoming")}
                  className={`flex-1 min-w-[140px] flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-semibold transition-all duration-300 ${activeCategory === "upcoming"
                      ? "bg-emerald-600 text-white shadow-lg scale-105"
                      : "bg-white/80 text-emerald-700 hover:bg-emerald-50"
                    }`}
                >
                  <Clock3 className="w-5 h-5" />
                  <span>Upcoming</span>
                  <Badge
                    variant="secondary"
                    className={
                      activeCategory === "upcoming"
                        ? "bg-emerald-700 text-white"
                        : "bg-emerald-100 text-emerald-700"
                    }
                  >
                    {upcoming.length}
                  </Badge>
                </button>
                <button
                  onClick={() => setActiveCategory("cancelled")}
                  className={`flex-1 min-w-[140px] flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-semibold transition-all duration-300 ${activeCategory === "cancelled"
                      ? "bg-red-600 text-white shadow-lg scale-105"
                      : "bg-white/80 text-red-700 hover:bg-red-50"
                    }`}
                >
                  <XCircle className="w-5 h-5" />
                  <span>Cancelled</span>
                  <Badge
                    variant="secondary"
                    className={
                      activeCategory === "cancelled"
                        ? "bg-red-700 text-white"
                        : "bg-red-100 text-red-700"
                    }
                  >
                    {cancelled.length}
                  </Badge>
                </button>
                <button
                  onClick={() => setActiveCategory("completed")}
                  className={`flex-1 min-w-[140px] flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-semibold transition-all duration-300 ${activeCategory === "completed"
                      ? "bg-blue-600 text-white shadow-lg scale-105"
                      : "bg-white/80 text-blue-700 hover:bg-blue-50"
                    }`}
                >
                  <CheckCircle className="w-5 h-5" />
                  <span>Completed</span>
                  <Badge
                    variant="secondary"
                    className={
                      activeCategory === "completed"
                        ? "bg-blue-700 text-white"
                        : "bg-blue-100 text-blue-700"
                    }
                  >
                    {completed.length}
                  </Badge>
                </button>
              </div>
            </div>
          )}

          {/* Bookings List */}
          {(() => {
            const displayBookings =
              activeCategory === "upcoming"
                ? upcoming
                : activeCategory === "cancelled"
                  ? cancelled
                  : completed;

            if (bookings.length === 0) {
              return (
                <Card className="shadow-xl border-0 bg-white/80 backdrop-blur-sm">
                  <CardContent className="text-center py-12">
                    <Receipt className="w-16 h-16 text-emerald-300 mx-auto mb-4" />
                    <h3 className="text-xl font-semibold text-emerald-950 mb-2">
                      No Bookings Found
                    </h3>
                    <p className="text-emerald-700 mb-6">
                      You haven't made any bookings yet. Start exploring our
                      properties!
                    </p>
                    <Button
                      onClick={() => navigate("/properties")}
                      className="bg-emerald-900 hover:bg-emerald-800"
                    >
                      Browse Properties
                    </Button>
                  </CardContent>
                </Card>
              );
            }

            if (displayBookings.length === 0) {
              return (
                <Card className="shadow-xl border-0 bg-white/80 backdrop-blur-sm">
                  <CardContent className="text-center py-12">
                    {activeCategory === "upcoming" && (
                      <>
                        <Clock3 className="w-16 h-16 text-emerald-300 mx-auto mb-4" />
                        <h3 className="text-xl font-semibold text-emerald-950 mb-2">
                          No Upcoming Bookings
                        </h3>
                        <p className="text-emerald-700">
                          You don't have any upcoming bookings at the moment.
                        </p>
                      </>
                    )}
                    {activeCategory === "cancelled" && (
                      <>
                        <XCircle className="w-16 h-16 text-red-300 mx-auto mb-4" />
                        <h3 className="text-xl font-semibold text-emerald-950 mb-2">
                          No Cancelled Bookings
                        </h3>
                        <p className="text-emerald-700">
                          You haven't cancelled any bookings.
                        </p>
                      </>
                    )}
                    {activeCategory === "completed" && (
                      <>
                        <CheckCircle className="w-16 h-16 text-blue-300 mx-auto mb-4" />
                        <h3 className="text-xl font-semibold text-emerald-950 mb-2">
                          No Completed Bookings
                        </h3>
                        <p className="text-emerald-700">
                          Your completed bookings will appear here.
                        </p>
                      </>
                    )}
                  </CardContent>
                </Card>
              );
            }

            return (
              <Card className="shadow-xl border-0 bg-white/80 backdrop-blur-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-emerald-50 border-b border-emerald-200">
                      <tr>
                        <th className="px-6 py-4 text-left text-xs font-semibold text-emerald-900 uppercase tracking-wider">
                          Property/Room
                        </th>
                        <th className="px-6 py-4 text-left text-xs font-semibold text-emerald-900 uppercase tracking-wider">
                          Check-in / Check-out
                        </th>
                        <th className="px-6 py-4 text-left text-xs font-semibold text-emerald-900 uppercase tracking-wider">
                          Amount
                        </th>
                        <th className="px-6 py-4 text-left text-xs font-semibold text-emerald-900 uppercase tracking-wider">
                          Status
                        </th>
                        <th className="px-6 py-4 text-left text-xs font-semibold text-emerald-900 uppercase tracking-wider">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-emerald-100">
                      {displayBookings.map((booking) => {
                        const refundInfo = getRefundInfo(booking);
                        return (
                          <motion.tr
                            key={booking.id}
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            className="hover:bg-emerald-50/50 transition-colors"
                          >
                            {/* Property/Room Details */}
                            <td className="px-6 py-4 whitespace-nowrap">
                              <div>
                                <div className="text-sm font-semibold text-emerald-950">
                                  {booking.property_name}
                                </div>
                                {booking.booking_type === "room" &&
                                  booking.room_details && (
                                    <div className="mt-1 text-xs text-emerald-600">
                                      {booking.room_details.map(
                                        (detail, idx) => (
                                          <span key={idx}>
                                            {detail.count}x{" "}
                                            {detail.room_type_name} - Room{" "}
                                            {detail.room_number}
                                            {idx <
                                              booking.room_details!.length -
                                              1 && ", "}
                                          </span>
                                        )
                                      )}
                                    </div>
                                  )}
                                <div className="mt-1 text-xs text-emerald-500">
                                  {booking.booking_type === "property"
                                    ? "Property Booking"
                                    : `${booking.room_count || 0} Room${(booking.room_count || 0) > 1 ? "s" : ""
                                    }`}
                                </div>
                              </div>
                            </td>

                            {/* Check-in / Check-out */}
                            <td className="px-6 py-4">
                              <div className="text-sm text-emerald-700">
                                <div className="flex items-center gap-1 mb-1">
                                  <Calendar className="w-3 h-3" />
                                  <span className="font-medium">Check-in:</span>
                                </div>
                                <div className="text-xs text-emerald-600 ml-4 mb-2">
                                  {formatDate(booking.check_in_date)} at{" "}
                                  {formatTime(booking.check_in_time)}
                                </div>
                                <div className="flex items-center gap-1">
                                  <Calendar className="w-3 h-3" />
                                  <span className="font-medium">
                                    Check-out:
                                  </span>
                                </div>
                                <div className="text-xs text-emerald-600 ml-4">
                                  {formatDate(booking.check_out_date)} at{" "}
                                  {formatTime(booking.check_out_time)}
                                </div>
                              </div>
                            </td>

                            {/* Amount */}
                            <td className="px-6 py-4 whitespace-nowrap">
                              <div className="text-sm font-semibold text-emerald-950">
                                ₹{booking.rate.toLocaleString()}
                              </div>
                              {refundInfo.isRefunded &&
                                refundInfo.refundAmount && (
                                  <div className="mt-1 text-xs">
                                    <div className="text-purple-700 font-medium">
                                      Refunded: ₹
                                      {refundInfo.refundAmount.toLocaleString()}
                                    </div>
                                    {refundInfo.deductionAmount > 0 && (
                                      <div className="text-red-600">
                                        Deduction: ₹
                                        {refundInfo.deductionAmount.toLocaleString()}
                                      </div>
                                    )}
                                  </div>
                                )}
                            </td>

                            {/* Status */}
                            <td className="px-6 py-4 whitespace-nowrap">
                              <div className="flex flex-col gap-2">
                                <Badge
                                  className={getStatusColor(booking.status)}
                                >
                                  {booking.status}
                                </Badge>
                                {booking.status.toLowerCase() === "cancelled" &&
                                  (refundInfo.isRefunded ? (
                                    <Badge className="bg-gradient-to-r from-purple-50 to-purple-100 text-purple-700 border border-purple-200 flex items-center gap-1.5 text-xs font-medium -mt-0.5">
                                      {/* <RotateCcw className="w-3 h-3" /> */}
                                      Refunded
                                    </Badge>
                                  ) : (
                                    <Badge className="bg-gradient-to-r from-amber-50 to-amber-100 text-amber-700 border border-amber-200 flex items-center gap-1.5 w-fit px-2 py-0.5 text-xs font-medium -mt-0.5">
                                      <Clock3 className="w-3 h-3" />
                                      Pending Refund
                                    </Badge>
                                  ))}
                              </div>
                            </td>

                            {/* Actions */}
                            <td className="px-6 py-4 whitespace-nowrap">
                              <div className="flex flex-col gap-2">
                                {/* Invoice Download */}
                                {(() => {
                                  if (booking.booking_type === "property") {
                                    const billing =
                                      existingBillings[booking.id];
                                    if (billing) {
                                      return (
                                        <Button
                                          variant="outline"
                                          size="sm"
                                          onClick={() =>
                                            generatePDF(
                                              booking,
                                              billing,
                                              "download"
                                            )
                                          }
                                          className="border-emerald-300 text-emerald-700 hover:bg-emerald-50 hover:border-emerald-400 hover:text-emerald-800 transition-all"
                                        >
                                          <Download className="w-4 h-4 mr-2" />
                                          Invoice
                                        </Button>
                                      );
                                    }
                                  } else {
                                    const roomBillings =
                                      booking.booking_ids
                                        ?.map((id) => existingBillings[id])
                                        .filter(Boolean) || [];
                                    if (roomBillings.length > 0) {
                                      const combinedBilling = {
                                        id: roomBillings[0].id,
                                        created_at: roomBillings[0].created_at,
                                        payment_status:
                                          roomBillings[0].payment_status,
                                        transaction_id:
                                          roomBillings.find(
                                            (b) => b.transaction_id
                                          )?.transaction_id || null,
                                        total_amount: roomBillings.reduce(
                                          (sum, b) =>
                                            sum + (b.total_amount || 0),
                                          0
                                        ),
                                        discount_amount: roomBillings.reduce(
                                          (sum, b) =>
                                            sum + (b.discount_amount || 0),
                                          0
                                        ),
                                        tax_amount: roomBillings.reduce(
                                          (sum, b) => sum + (b.tax_amount || 0),
                                          0
                                        ),
                                        extra_charges: roomBillings.reduce(
                                          (sum, b) =>
                                            sum +
                                            (b.extra_charges ||
                                              b.extra_charge ||
                                              0),
                                          0
                                        ),
                                        final_amount: roomBillings.reduce(
                                          (sum, b) =>
                                            sum + (b.final_amount || 0),
                                          0
                                        ),
                                        advance_amount: roomBillings.reduce(
                                          (sum, b) =>
                                            sum + (b.advance_amount || 0),
                                          0
                                        ),
                                        paid_amount: roomBillings.reduce(
                                          (sum, b) =>
                                            sum + (b.paid_amount || 0),
                                          0
                                        ),
                                      };
                                      return (
                                        <Button
                                          variant="outline"
                                          size="sm"
                                          onClick={() =>
                                            generatePDF(
                                              booking,
                                              combinedBilling,
                                              "download"
                                            )
                                          }
                                          className="border-emerald-300 text-emerald-700 hover:bg-emerald-50 hover:border-emerald-400 hover:text-emerald-800 transition-all"
                                        >
                                          <Download className="w-4 h-4 mr-2" />
                                          Invoice
                                        </Button>
                                      );
                                    }
                                  }
                                  return null;
                                })()}

                                {/* Cancel Button */}
                                {canCancelBooking(
                                  booking.status,
                                  booking.check_in_date
                                ) && (
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      onClick={() => handleCancelBooking(booking)}
                                      disabled={cancellingId === booking.id}
                                      className="border-red-300 text-red-700 hover:bg-red-50 hover:border-red-400 hover:text-red-800 transition-all"
                                    >
                                      {cancellingId === booking.id ? (
                                        <div className="flex items-center gap-2">
                                          <div className="w-4 h-4 border-2 border-red-600 border-t-transparent rounded-full animate-spin" />
                                          Cancelling...
                                        </div>
                                      ) : (
                                        <div className="flex items-center gap-2">
                                          <X className="w-4 h-4" />
                                          Cancel
                                        </div>
                                      )}
                                    </Button>
                                  )}
                              </div>
                            </td>
                          </motion.tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </Card>
            );
          })()}
        </motion.div>
      </div>
    </div>
  );
};

export default MyBookings;
