import React, { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
  AlertTriangle,
} from "lucide-react";
import CustomerDropdown, { createCustomerInline } from "./CustomerDropdown";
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
}

interface Property {
  id: string;
  name: string;
}

interface PropertyBookingFormProps {
  isOpen: boolean;
  onClose: () => void;
  lead?: Lead;
  onBookingCreated: () => void;
}

const PropertyBookingForm: React.FC<PropertyBookingFormProps> = ({
  isOpen,
  onClose,
  lead,
  onBookingCreated,
}) => {
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newCustomerData, setNewCustomerData] = useState({
    name: "",
    email: "",
    contact: "",
    whatsapp: "",
    address: "",
  });
  const [customerData, setCustomerData] = useState({
    customer_name: "",
    customer_email: "",
    customer_contact: "",
    customer_whatsapp: "",
    customer_address: "",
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
    },
  ]);

  const [availableProperties, setAvailableProperties] = useState<Property[]>(
    []
  );
  const [bookedProperties, setBookedProperties] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  // Fetch available properties and booked properties for lead
  useEffect(() => {
    fetchProperties();
    if (lead?.id) {
      fetchBookedProperties();
    }
  }, [lead]);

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
      const { data, error } = await supabase
        .from("properties_admin")
        .select("id, name")
        .order("name");

      if (error) throw error;
      setAvailableProperties(data || []);
    } catch (error) {
      console.error("Error fetching properties:", error);
    }
  };

  // Customer matching logic for leads
  const findMatchingCustomer = async (leadData: Lead) => {
    try {
      // First try email match
      if (leadData.email) {
        const { data: emailMatch } = await supabase
          .from("customers")
          .select("id")
          .eq("email", leadData.email)
          .maybeSingle();

        if (emailMatch) return emailMatch.id;
      }

      // Then try contact match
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

  // Update form data when lead changes or booked properties are loaded
  useEffect(() => {
    const initializeForm = async () => {
      if (lead) {
        // Check for matching customer
        const matchingCustomerId = await findMatchingCustomer(lead);
        if (matchingCustomerId) {
          setSelectedCustomerId(matchingCustomerId);
          setShowCreateForm(false);
        } else {
          // Pre-fill new customer form with lead data
          setNewCustomerData({
            name: lead.name || "",
            email: lead.email || "",
            contact: lead.contact || "",
            whatsapp: lead.whatsapp_number || "",
            address: lead.address || "",
          });
          setShowCreateForm(true);
        }

        setCustomerData({
          customer_name: lead.name || "",
          customer_email: lead.email || "",
          customer_contact: lead.contact || "",
          customer_whatsapp: lead.whatsapp_number || "",
          customer_address: lead.address || "",
          status: "booked",
        });

        // Set properties from lead (only unbooked ones)
        if (lead.properties && lead.properties.length > 0) {
          const unbookedProperties = lead.properties.filter(
            (prop) => !bookedProperties.includes(prop.name)
          );

          if (unbookedProperties.length > 0) {
            setProperties(
              unbookedProperties.map((prop) => ({
                property_id: "",
                property_name: prop.name || "",
                check_in_date: prop.checkInDate || "",
                check_out_date: "",
                check_in_time: "14:00",
                check_out_time: "11:00",
                rate: "",
                warning: "",
              }))
            );
          } else {
            setProperties([
              {
                property_id: "",
                property_name: "",
                check_in_date: "",
                check_out_date: "",
                check_in_time: "14:00",
                check_out_time: "11:00",
                rate: "",
                warning: "",
              },
            ]);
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
        });
        setCustomerData({
          customer_name: "",
          customer_email: "",
          customer_contact: "",
          customer_whatsapp: "",
          customer_address: "",
          status: "booked",
        });
        setProperties([
          {
            property_id: "",
            property_name: "",
            check_in_date: "",
            check_out_date: "",
            check_in_time: "14:00",
            check_out_time: "11:00",
            rate: "",
            warning: "",
          },
        ]);
      }
    };

    initializeForm();
  }, [lead, bookedProperties]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      let customerId: string;
      let finalCustomerData = { ...customerData };

      if (selectedCustomerId) {
        // Use existing customer
        customerId = selectedCustomerId;

        const { data: customerInfo, error: fetchError } = await supabase
          .from("customers")
          .select("name, email, contact, whatsapp, address")
          .eq("id", selectedCustomerId)
          .single();

        if (fetchError) throw fetchError;

        finalCustomerData = {
          customer_name: customerInfo.name,
          customer_email: customerInfo.email || "",
          customer_contact: customerInfo.contact || "",
          customer_whatsapp: customerInfo.whatsapp || "",
          customer_address: customerInfo.address || "",
          status: customerData.status,
        };
      } else if (showCreateForm) {
        // Create new customer from inline form
        customerId = await createCustomerInline(newCustomerData);

        finalCustomerData = {
          customer_name: newCustomerData.name,
          customer_email: newCustomerData.email,
          customer_contact: newCustomerData.contact,
          customer_whatsapp: newCustomerData.whatsapp,
          customer_address: newCustomerData.address,
          status: customerData.status,
        };
      } else {
        throw new Error("Please select a customer or create a new one");
      }

      // Create multiple bookings - one for each property
      const bookingsData = properties.map((property) => {
        const { warning, ...propertyData } = property;
        return {
          ...finalCustomerData,
          ...propertyData,
          customer_id: customerId,
          lead_id: lead?.id || null,
          property_json: properties.map((p) => ({
            name: p.property_name,
            checkInDate: p.check_in_date,
          })),
          rate: parseFloat(property.rate.toString()) || 0,
        };
      });

      const { error } = await supabase
        .from("property_bookings")
        .insert(bookingsData);

      if (error) throw error;

      onBookingCreated();
      onClose();

      // Reset form
      setSelectedCustomerId("");
      setShowCreateForm(false);
      setNewCustomerData({
        name: "",
        email: "",
        contact: "",
        whatsapp: "",
        address: "",
      });
      setCustomerData({
        customer_name: "",
        customer_email: "",
        customer_contact: "",
        customer_whatsapp: "",
        customer_address: "",
        status: "booked",
      });
      setProperties([
        {
          property_id: "",
          property_name: "",
          check_in_date: "",
          check_out_date: "",
          check_in_time: "14:00",
          check_out_time: "11:00",
          rate: "",
          warning: "",
        },
      ]);
    } catch (error) {
      console.error("Error creating booking:", error);
    } finally {
      setLoading(false);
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

  const handlePropertyChange = async (
    index: number,
    field: keyof PropertyItem,
    value: string | number
  ) => {
    const updatedProperties = properties.map((prop, i) =>
      i === index ? { ...prop, [field]: value, warning: "" } : prop
    );
    setProperties(updatedProperties);

    // Check for all types of conflicts when property, date, or time changes
    if (
      field === "property_name" ||
      field === "check_in_date" ||
      field === "check_in_time"
    ) {
      const property = updatedProperties[index];
      if (property.property_name && property.check_in_date) {
        await checkAllConflicts(index, property);
      }
    }
  };

  const checkAllConflicts = async (index: number, property: PropertyItem) => {
    try {
      let warnings: string[] = [];

      // 1. Check exact time conflict (same property, date, time)
      if (property.check_in_time) {
        const { data: exactConflicts } = await supabase
          .from("property_bookings")
          .select("customer_name, check_in_date, check_in_time, status")
          .eq("property_id", property.property_id)
          .eq("check_in_date", property.check_in_date)
          .eq("check_in_time", property.check_in_time)
          .in("status", ["booked", "checked_in", "checked_out"]);

        if (exactConflicts && exactConflicts.length > 0) {
          const conflict = exactConflicts[0];
          warnings.push(
            `🚫 EXACT CONFLICT: ${
              conflict.customer_name
            } already booked this property on ${formatDateToIndian(
              conflict.check_in_date
            )} at ${conflict.check_in_time}`
          );
        }
      }

      // 2. Check same date conflicts (different times)
      const { data: sameDateConflicts } = await supabase
        .from("property_bookings")
        .select("customer_name, check_in_time, check_out_time, status")
        .eq("property_id", property.property_id)
        .eq("check_in_date", property.check_in_date)
        .in("status", ["booked", "checked_in", "checked_out"]);

      if (sameDateConflicts && sameDateConflicts.length > 0) {
        const otherBookings = sameDateConflicts.filter(
          (booking) => booking.check_in_time !== property.check_in_time
        );

        if (otherBookings.length > 0) {
          const timesList = otherBookings
            .map(
              (b) =>
                `${b.check_in_time}${
                  b.check_out_time ? `-${b.check_out_time}` : ""
                }`
            )
            .join(", ");
          warnings.push(
            `⚠️ SAME DATE: Property already booked on this date at: ${timesList}`
          );
        }
      }

      // 3. Check overlapping date ranges
      if (property.check_out_date) {
        const { data: rangeConflicts } = await supabase
          .from("property_bookings")
          .select("customer_name, check_in_date, check_out_date, status")
          .eq("property_id", property.property_id)
          .in("status", ["booked", "checked_in", "checked_out"])
          .not("check_out_date", "is", null);

        if (rangeConflicts && rangeConflicts.length > 0) {
          const overlapping = rangeConflicts.filter((booking) => {
            const bookingStart = new Date(booking.check_in_date);
            const bookingEnd = new Date(booking.check_out_date!);
            const newStart = new Date(property.check_in_date);
            const newEnd = new Date(property.check_out_date!);

            return newStart <= bookingEnd && newEnd >= bookingStart;
          });

          if (overlapping.length > 0) {
            const overlap = overlapping[0];
            warnings.push(
              `📅 DATE OVERLAP: Conflicts with ${
                overlap.customer_name
              }'s booking (${formatDateToIndian(
                overlap.check_in_date
              )} - ${formatDateToIndian(overlap.check_out_date!)})`
            );
          }
        }
      }

      // 4. Check if property is already booked by this lead
      if (lead?.id) {
        const { data: leadBookings } = await supabase
          .from("property_bookings")
          .select("customer_name, check_in_date, status")
          .eq("property_id", property.property_id)
          .eq("lead_id", lead.id)
          .in("status", ["booked", "checked_in", "checked_out"]);

        if (leadBookings && leadBookings.length > 0) {
          warnings.push(
            `✅ ALREADY BOOKED: This property is already booked by this customer`
          );
        }
      }

      // 5. Check past date warning
      const today = new Date();
      const checkInDate = new Date(property.check_in_date);
      if (checkInDate < today) {
        warnings.push(`📆 PAST DATE: Check-in date is in the past`);
      }

      // 6. Check check-out before check-in
      if (property.check_out_date) {
        const checkOutDate = new Date(property.check_out_date);
        if (checkOutDate <= checkInDate) {
          warnings.push(
            `🔄 INVALID DATES: Check-out date must be after check-in date`
          );
        }
      }

      // Set all warnings
      if (warnings.length > 0) {
        setProperties((prev) =>
          prev.map((prop, i) =>
            i === index ? { ...prop, warning: warnings.join("\n\n") } : prop
          )
        );
      }
    } catch (error) {
      console.error("Error checking conflicts:", error);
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
      },
    ]);
  };

  const removeProperty = (index: number) => {
    if (properties.length > 1) {
      setProperties((prev) => prev.filter((_, i) => i !== index));
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Calendar className="w-5 h-5" />
            Create Property Booking
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Customer Information */}
          <div className="space-y-4">
            <h3 className="text-lg font-medium flex items-center gap-2">
              <User className="w-4 h-4" />
              Customer Information
            </h3>

            <div>
              <Label>Customer *</Label>
              <CustomerDropdown
                value={selectedCustomerId}
                onChange={setSelectedCustomerId}
                showCreateForm={showCreateForm}
                onCreateFormToggle={setShowCreateForm}
                newCustomerData={newCustomerData}
                onNewCustomerChange={setNewCustomerData}
                required
              />
            </div>
          </div>

          {/* Properties Information */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-medium">Properties Information</h3>
              <Button
                type="button"
                onClick={addProperty}
                size="sm"
                variant="outline"
              >
                <Plus className="w-4 h-4 mr-1" />
                Add Property
              </Button>
            </div>

            {properties.map((property, index) => (
              <div key={index} className="border rounded-lg p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="font-medium">Property {index + 1}</h4>
                  {properties.length > 1 && (
                    <Button
                      type="button"
                      onClick={() => removeProperty(index)}
                      size="sm"
                      variant="outline"
                      className="text-red-600 hover:text-red-700"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  )}
                </div>

                <div>
                  <Label>Property Name *</Label>
                  <select
                    value={property.property_id}
                    onChange={(e) => {
                      const selectedProp = availableProperties.find(p => p.id === e.target.value);
                      const updatedProperties = properties.map((prop, i) =>
                        i === index
                          ? { ...prop, property_id: e.target.value, property_name: selectedProp?.name || "", warning: "" }
                          : prop
                      );
                      setProperties(updatedProperties);
                      const updated = updatedProperties[index];
                      if (updated.property_id && updated.check_in_date) {
                        checkAllConflicts(index, updated);
                      }
                    }}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    required
                  >
                    <option value="">Select Property</option>
                    {availableProperties.map((prop) => {
                      const isBooked = bookedProperties.includes(prop.id);
                      return (
                        <option
                          key={prop.id}
                          value={prop.id}
                          disabled={isBooked}
                          style={{ color: isBooked ? "#999" : "inherit" }}
                        >
                          {prop.name} {isBooked ? "(Already Booked)" : ""}
                        </option>
                      );
                    })}
                  </select>
                  {property.warning && (
                    <div className="mt-2 p-3 bg-yellow-50 border border-yellow-200 rounded-md">
                      <div className="flex items-start gap-2 mb-2">
                        <AlertTriangle className="w-4 h-4 text-yellow-600 mt-0.5 flex-shrink-0" />
                        <span className="text-sm font-medium text-yellow-800">
                          Booking Warnings:
                        </span>
                      </div>
                      <div className="text-sm text-yellow-800 whitespace-pre-line pl-6">
                        {property.warning}
                      </div>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label>Check-in Date *</Label>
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
                      required
                    />
                  </div>
                  <div>
                    <Label>Check-out Date</Label>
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
                    />
                  </div>
                  <div>
                    <Label>Check-in Time</Label>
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
                    />
                  </div>
                  <div>
                    <Label>Check-out Time</Label>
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
                    />
                  </div>
                </div>

                <div>
                  <Label>Rate (₹)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={property.rate}
                    onChange={(e) =>
                      handlePropertyChange(index, "rate", e.target.value)
                    }
                    placeholder="Enter rate"
                  />
                </div>
              </div>
            ))}

            <div>
              <Label htmlFor="status">Booking Status</Label>
              <select
                id="status"
                name="status"
                value={customerData.status}
                onChange={handleCustomerChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="booked">Booked</option>
                <option value="checked_in">Checked In</option>
                <option value="checked_out">Checked Out</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? "Creating..." : "Create Booking"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default PropertyBookingForm;
