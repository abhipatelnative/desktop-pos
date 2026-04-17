import React, { useState, useEffect } from "react";
import {
  X,
  Calendar,
  Clock,
  MapPin,
  Phone,
  Mail,
  MessageCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

interface LeadsModalProps {
  isOpen: boolean;
  onClose: () => void;
  propertyTitle?: string;
}

interface PropertySelection {
  name: string;
  checkInDate: string;
  checkOutDate: string;
}

const LeadsModal: React.FC<LeadsModalProps> = ({
  isOpen,
  onClose,
  propertyTitle,
}) => {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    contact: "",
    whatsappNumber: "",
    address: "",
    preferredMethod: "call",
    purposeOfBooking: "",
  });

  const [properties, setProperties] = useState<PropertySelection[]>([
    { name: propertyTitle || "", checkInDate: "", checkOutDate: "" },
  ]);

  const [availableProperties, setAvailableProperties] = useState<
    { id: string; name: string }[]
  >([]);
  const [loading, setLoading] = useState(false);

  const resetForm = () => {
    setFormData({
      name: "",
      email: "",
      contact: "",
      whatsappNumber: "",
      address: "",
      preferredMethod: "call",
      purposeOfBooking: "",
    });
    setProperties([{ name: propertyTitle || "", checkInDate: "", checkOutDate: "" }]);
  };

  useEffect(() => {
    if (isOpen) {
      fetchProperties();
      if (propertyTitle) {
        setProperties([{ name: propertyTitle, checkInDate: "", checkOutDate: "" }]);
      }
    } else {
      // Reset form when modal closes
      resetForm();
    }
  }, [isOpen, propertyTitle]);

  const fetchProperties = async () => {
    try {
      const { data, error } = await supabase
        .from("properties_admin")
        .select("id, name")
        .eq("is_active", true)
        .eq("is_deleted", false)
        .order("name");

      if (error) throw error;
      setAvailableProperties(data || []);
    } catch (error) {
      console.error("Error fetching properties:", error);
    }
  };

  const addProperty = () => {
    setProperties([...properties, { name: "", checkInDate: "", checkOutDate: "" }]);
  };

  const removeProperty = (index: number) => {
    setProperties(properties.filter((_, i) => i !== index));
  };

  const updateProperty = (
    index: number,
    field: keyof PropertySelection,
    value: string
  ) => {
    const updated = [...properties];
    updated[index][field] = value;
    setProperties(updated);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      // Insert lead into database
      const { error } = await supabase.from("leads").insert({
        name: formData.name,
        email: formData.email,
        contact: formData.contact,
        whatsapp_number: formData.whatsappNumber || null,
        address: formData.address || null,
        preferred_method: formData.preferredMethod,
        properties: properties.filter((p) => p.name),
        purpose_of_booking: formData.purposeOfBooking || null,
      });

      if (error) throw error;

      // Trigger real-time notification (handled by NotificationProvider)
      console.log('Lead created successfully, notification will be sent to admin panel');

      // Send email notification
      let emailSent = false;
      try {
        const validProperties = properties.filter((p) => p.name.trim());

        if (validProperties.length === 0) {
          throw new Error("Please select at least one property");
        }

        const emailData = {
          name: formData.name,
          email: formData.email,
          contact: formData.contact,
          whatsappNumber: formData.whatsappNumber,
          address: formData.address,
          preferredMethod: formData.preferredMethod,
          properties: validProperties,
          purposeOfBooking: formData.purposeOfBooking,
        };

        console.log("Sending booking email with data:", emailData);

        const response = await fetch(
          "https://backend.meadowdejalsa.in/api/send-booking-email",
          // "http://localhost:5000//api/send-booking-email",
          
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify(emailData),
          }
        );

        const result = await response.json();

        if (!response.ok) {
          console.error("Email API error:", result);
          throw new Error(result.error || "Failed to send email notification");
        }

        console.log("Email sent successfully:", result);
        emailSent = true;
      } catch (emailError) {
        console.error("Error sending email notification:", emailError);
        // Show warning but don't fail the entire process
        alert(
          `Booking saved successfully, but email notification failed: ${emailError.message}. Please contact us directly.`
        );
      }

      if (emailSent) {
        alert(
          "🎉 Booking request submitted successfully! Email notification sent. We will contact you soon."
        );
      } else {
        alert(
          "✅ Booking request saved successfully! We will contact you soon."
        );
      }
      resetForm();
      onClose();
    } catch (error) {
      console.error("Error submitting lead:", error);
      alert("Error submitting booking request. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-xl font-semibold text-emerald-950">
            Book Your Stay
          </h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-slate-100 rounded-full"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Name *
              </label>
              <input
                type="text"
                required
                value={formData.name}
                onChange={(e) =>
                  setFormData({ ...formData, name: e.target.value })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Email *
              </label>
              <input
                type="email"
                required
                value={formData.email}
                onChange={(e) =>
                  setFormData({ ...formData, email: e.target.value })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Contact Number *
              </label>
              <input
                type="tel"
                required
                value={formData.contact}
                onChange={(e) => {
                  const value = e.target.value.replace(/[^0-9]/g, '');
                  setFormData({ ...formData, contact: value });
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                placeholder="Enter 10-digit mobile number"
                maxLength={10}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                WhatsApp Number
              </label>
              <input
                type="tel"
                value={formData.whatsappNumber}
                onChange={(e) => {
                  const value = e.target.value.replace(/[^0-9]/g, '');
                  setFormData({ ...formData, whatsappNumber: value });
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                placeholder="Enter 10-digit WhatsApp number"
                maxLength={10}
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Address
            </label>
            <textarea
              value={formData.address}
              onChange={(e) =>
                setFormData({ ...formData, address: e.target.value })
              }
              rows={2}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Preferred Contact Method *
            </label>
            <div className="flex gap-4">
              {[
                { value: "call", label: "Call", icon: Phone },
                { value: "email", label: "Email", icon: Mail },
                { value: "whatsapp", label: "WhatsApp", icon: MessageCircle },
              ].map(({ value, label, icon: Icon }) => (
                <label
                  key={value}
                  className="flex items-center gap-2 cursor-pointer"
                >
                  <input
                    type="radio"
                    name="preferredMethod"
                    value={value}
                    checked={formData.preferredMethod === value}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        preferredMethod: e.target.value,
                      })
                    }
                    className="text-emerald-600"
                  />
                  <Icon className="w-4 h-4" />
                  <span className="text-sm">{label}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-4">
              <label className="block text-sm font-medium text-slate-700">
                Properties
              </label>
              <Button
                type="button"
                onClick={addProperty}
                variant="outline"
                size="sm"
              >
                Add Property
              </Button>
            </div>

            {properties.map((property, index) => (
              <div
                key={index}
                className="border border-slate-200 rounded-lg p-4 mb-4"
              >
                <div className="flex items-center justify-between mb-3">
                  <h4 className="font-medium text-slate-700">
                    Property {index + 1}
                  </h4>
                  {properties.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeProperty(index)}
                      className="text-red-500 hover:text-red-700"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="space-y-3">
                  <select
                    value={property.name}
                    onChange={(e) =>
                      updateProperty(index, "name", e.target.value)
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                  >
                    <option value="">Select Property</option>
                    {availableProperties.map((prop) => (
                      <option key={prop.id} value={prop.name}>
                        {prop.name}
                      </option>
                    ))}
                  </select>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-slate-600 mb-1">
                        Check-in Date
                      </label>
                      <input
                        type="date"
                        value={property.checkInDate}
                        onChange={(e) =>
                          updateProperty(index, "checkInDate", e.target.value)
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-600 mb-1">
                        Check-out Date
                      </label>
                      <input
                        type="date"
                        value={property.checkOutDate}
                        onChange={(e) =>
                          updateProperty(index, "checkOutDate", e.target.value)
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                      />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Purpose of Booking
            </label>
            <textarea
              value={formData.purposeOfBooking}
              onChange={(e) =>
                setFormData({ ...formData, purposeOfBooking: e.target.value })
              }
              rows={3}
              placeholder="Wedding, Corporate Event, Family Vacation, etc."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
            />
          </div>

          <div className="flex gap-3 pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="flex-1"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={loading}
              className="flex-1 bg-emerald-900 hover:bg-emerald-800"
            >
              {loading ? "Submitting..." : "Submit Booking Request"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default LeadsModal;
