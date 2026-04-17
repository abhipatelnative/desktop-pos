import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowLeft, User, Mail, Phone, Lock, Eye, EyeOff, MapPin } from "lucide-react";

interface Customer {
  id: string;
  name: string;
  email: string;
  contact: string;
  address?: string;
}

const CustomerProfile = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    email: "",
    contact: "",
    address: "",
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [passwordError, setPasswordError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  useEffect(() => {
    const customerSession = localStorage.getItem("customer_session");
    if (!customerSession) {
      navigate("/customer-login");
      return;
    }

    const customerData = JSON.parse(customerSession);
    setCustomer(customerData);
    
    // Split name into first and last name
    const nameParts = customerData.name.split(" ");
    setFormData({
      firstName: nameParts[0] || "",
      lastName: nameParts.slice(1).join(" ") || "",
      email: customerData.email,
      contact: customerData.contact,
      address: customerData.address || "",
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    });
  }, [navigate]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setFormData(prev => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer) return;
    
    setLoading(true);
    try {
      const fullName = `${formData.firstName.trim()} ${formData.lastName.trim()}`.trim();
      const updateData: any = {
        name: fullName,
        email: formData.email,
        contact: formData.contact,
        address: formData.address || null,
      };

      // If changing password, verify current password first
      if (formData.newPassword) {
        setPasswordError("");
        
        if (!formData.currentPassword) {
          setPasswordError("Please enter your current password to change it.");
          setLoading(false);
          return;
        }

        if (formData.newPassword !== formData.confirmPassword) {
          setPasswordError("New password and confirm password do not match.");
          setLoading(false);
          return;
        }

        const currentPasswordHash = btoa(formData.currentPassword);
        const { data: verifyCustomer } = await supabase
          .from("customers")
          .select("id")
          .eq("id", customer.id)
          .eq("password_hash", currentPasswordHash)
          .single();

        if (!verifyCustomer) {
          setPasswordError("Current password is incorrect. Please try again.");
          setLoading(false);
          return;
        }

        updateData.password_hash = btoa(formData.newPassword);
      }

      const { error } = await supabase
        .from("customers")
        .update(updateData)
        .eq("id", customer.id);

      if (error) throw error;

      // Update local session
      const updatedCustomer = {
        ...customer,
        name: fullName,
        email: formData.email,
        contact: formData.contact,
        address: formData.address,
      };
      
      localStorage.setItem("customer_session", JSON.stringify(updatedCustomer));
      setCustomer(updatedCustomer);
      
      // Clear password fields and errors
      setFormData(prev => ({
        ...prev,
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
      }));
      setPasswordError("");
      setSuccessMessage("Profile updated successfully!");
      
      // Clear success message after 3 seconds
      setTimeout(() => setSuccessMessage(""), 3000);
    } catch (error) {
      console.error("Error updating profile:", error);
      alert("Failed to update profile. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  if (!customer) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-white to-emerald-50 flex items-center justify-center">
        <div className="text-center">
          <div className="w-8 h-8 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-emerald-700">Loading profile...</p>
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
          className="max-w-2xl mx-auto"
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
              onClick={() => navigate("/")}
              className="mb-4 text-emerald-700 hover:text-emerald-900"
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Home
            </Button>
            <h1 className="text-4xl font-bold text-emerald-950 mb-3">
              My Profile
            </h1>
            <p className="text-emerald-700 text-lg">
              Update your personal information and account settings.
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4, duration: 0.5 }}
          >
            <Card className="shadow-2xl border-0 bg-white/95 backdrop-blur-sm hover:shadow-3xl transition-all duration-500">
              <CardHeader className="bg-gradient-to-r from-emerald-50 to-emerald-100/50">
                <CardTitle className="text-2xl text-emerald-950 flex items-center gap-2">
                  <div className="w-1 h-6 bg-emerald-600 rounded-full"></div>
                  Profile Information
                </CardTitle>
              </CardHeader>

              <CardContent className="space-y-6 p-8">
                {/* Success Message Display */}
                {successMessage && (
                  <div className="mb-4 p-3 bg-green-50 border border-green-200 rounded-lg">
                    <p className="text-sm text-green-800 flex items-center gap-2">
                      <span className="w-4 h-4 text-green-600">✅</span>
                      {successMessage}
                    </p>
                  </div>
                )}

                <form onSubmit={handleUpdateProfile} className="space-y-6">
                  {/* Name Fields */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <Label className="text-emerald-900 font-semibold text-base">
                        First Name *
                      </Label>
                      <div className="relative mt-2">
                        <User className="absolute left-4 top-1/2 transform -translate-y-1/2 h-5 w-5 text-emerald-600" />
                        <Input
                          name="firstName"
                          type="text"
                          required
                          value={formData.firstName}
                          onChange={handleInputChange}
                          className="pl-12 py-3 border-emerald-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 rounded-lg transition-all duration-200"
                          placeholder="First name"
                        />
                      </div>
                    </div>
                    <div>
                      <Label className="text-emerald-900 font-semibold text-base">
                        Last Name *
                      </Label>
                      <div className="relative mt-2">
                        <User className="absolute left-4 top-1/2 transform -translate-y-1/2 h-5 w-5 text-emerald-600" />
                        <Input
                          name="lastName"
                          type="text"
                          required
                          value={formData.lastName}
                          onChange={handleInputChange}
                          className="pl-12 py-3 border-emerald-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 rounded-lg transition-all duration-200"
                          placeholder="Last name"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Contact Fields */}
                  <div className="space-y-5">
                    <div>
                      <Label className="text-emerald-900 font-semibold text-base">
                        Email Address *
                      </Label>
                      <div className="relative mt-2">
                        <Mail className="absolute left-4 top-1/2 transform -translate-y-1/2 h-5 w-5 text-emerald-600" />
                        <Input
                          name="email"
                          type="email"
                          required
                          value={formData.email}
                          onChange={handleInputChange}
                          className="pl-12 py-3 border-emerald-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 rounded-lg transition-all duration-200"
                          placeholder="Enter your email address"
                        />
                      </div>
                    </div>

                    <div>
                      <Label className="text-emerald-900 font-semibold text-base">
                        Phone Number *
                      </Label>
                      <div className="relative mt-2">
                        <Phone className="absolute left-4 top-1/2 transform -translate-y-1/2 h-5 w-5 text-emerald-600" />
                        <Input
                          name="contact"
                          type="tel"
                          required
                          value={formData.contact}
                          onChange={handleInputChange}
                          className="pl-12 py-3 border-emerald-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 rounded-lg transition-all duration-200"
                          placeholder="Enter your phone number"
                        />
                      </div>
                    </div>

                    <div>
                      <Label className="text-emerald-900 font-semibold text-base">
                        Address (Optional)
                      </Label>
                      <div className="relative mt-2">
                        <MapPin className="absolute left-4 top-4 h-5 w-5 text-emerald-600" />
                        <textarea
                          name="address"
                          value={formData.address}
                          onChange={handleInputChange}
                          className="w-full pl-12 pr-4 py-3 border border-emerald-200 rounded-lg focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 transition-all duration-200 resize-none"
                          placeholder="Enter your address (optional)"
                          rows={3}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Password Change Section */}
                  <div className="border-t border-emerald-100 pt-6">
                    <h3 className="text-lg font-semibold text-emerald-950 mb-4">Change Password</h3>
                    
                    {/* Password Error Display */}
                    {passwordError && (
                      <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg">
                        <p className="text-sm text-red-800 flex items-center gap-2">
                          <span className="w-4 h-4 text-red-600">⚠️</span>
                          {passwordError}
                        </p>
                      </div>
                    )}
                    
                    <div className="space-y-4">
                      <div>
                        <Label className="text-emerald-900 font-semibold text-base">
                          Current Password
                        </Label>
                        <div className="relative mt-2">
                          <Lock className="absolute left-4 top-1/2 transform -translate-y-1/2 h-5 w-5 text-emerald-600" />
                          <Input
                            name="currentPassword"
                            type={showPassword ? "text" : "password"}
                            value={formData.currentPassword}
                            onChange={handleInputChange}
                            className="pl-12 pr-12 py-3 border-emerald-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 rounded-lg transition-all duration-200"
                            placeholder="Enter current password"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute right-4 top-1/2 transform -translate-y-1/2 text-emerald-600 hover:text-emerald-800 transition-colors"
                          >
                            {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                          </button>
                        </div>
                      </div>

                      <div>
                        <Label className="text-emerald-900 font-semibold text-base">
                          New Password
                        </Label>
                        <div className="relative mt-2">
                          <Lock className="absolute left-4 top-1/2 transform -translate-y-1/2 h-5 w-5 text-emerald-600" />
                          <Input
                            name="newPassword"
                            type={showNewPassword ? "text" : "password"}
                            value={formData.newPassword}
                            onChange={handleInputChange}
                            className="pl-12 pr-12 py-3 border-emerald-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 rounded-lg transition-all duration-200"
                            placeholder="Enter new password"
                          />
                          <button
                            type="button"
                            onClick={() => setShowNewPassword(!showNewPassword)}
                            className="absolute right-4 top-1/2 transform -translate-y-1/2 text-emerald-600 hover:text-emerald-800 transition-colors"
                          >
                            {showNewPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                          </button>
                        </div>
                        <p className="text-sm text-emerald-600 mt-1">
                          Leave blank to keep current password
                        </p>
                      </div>

                      <div>
                        <Label className="text-emerald-900 font-semibold text-base">
                          Confirm New Password
                        </Label>
                        <div className="relative mt-2">
                          <Lock className="absolute left-4 top-1/2 transform -translate-y-1/2 h-5 w-5 text-emerald-600" />
                          <Input
                            name="confirmPassword"
                            type={showConfirmPassword ? "text" : "password"}
                            value={formData.confirmPassword}
                            onChange={handleInputChange}
                            className="pl-12 pr-12 py-3 border-emerald-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 rounded-lg transition-all duration-200"
                            placeholder="Confirm new password"
                          />
                          <button
                            type="button"
                            onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                            className="absolute right-4 top-1/2 transform -translate-y-1/2 text-emerald-600 hover:text-emerald-800 transition-colors"
                          >
                            {showConfirmPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  <motion.div
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    className="pt-4"
                  >
                    <Button
                      type="submit"
                      disabled={loading}
                      className="w-full bg-gradient-to-r from-emerald-900 to-emerald-800 hover:from-emerald-800 hover:to-emerald-700 text-white py-4 text-lg font-semibold shadow-lg hover:shadow-xl transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {loading ? (
                        <div className="flex items-center gap-2">
                          <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          Updating Profile...
                        </div>
                      ) : (
                        "Update Profile"
                      )}
                    </Button>
                  </motion.div>
                </form>
              </CardContent>
            </Card>
          </motion.div>
        </motion.div>
      </div>
    </div>
  );
};

export default CustomerProfile;