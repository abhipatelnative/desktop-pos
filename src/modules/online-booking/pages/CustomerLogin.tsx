import React, { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Mail, Phone, User, ArrowRight, Lock, Eye, EyeOff } from "lucide-react";

const CustomerLogin = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const { propertyId, propertyName, checkInDate, checkOutDate } =
        location.state || {};

    const [isLogin, setIsLogin] = useState(true);
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [formData, setFormData] = useState({
        emailOrPhone: "", // For login - accepts either email or phone
        email: "",
        contact: "",
        password: "",
        firstName: "",
        lastName: "",
    });

    const handleInputChange = (
        e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
    ) => {
        setFormData((prev) => ({
            ...prev,
            [e.target.name]: e.target.value,
        }));
    };

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);

        try {
            // Simple password hashing (in production, use bcrypt)
            const passwordHash = btoa(formData.password);

            // Check if customer exists with email or contact and password
            const { data: customers, error } = await supabase
                .from("customers")
                .select("*")
                .or(
                    `email.eq."${formData.emailOrPhone}",contact.eq."${formData.emailOrPhone}"`
                )
                .eq("password_hash", passwordHash)
                .eq("is_active", true);

            if (error || !customers || customers.length === 0) {
                alert(
                    "Invalid credentials. Please check your email/phone and password."
                );
                setLoading(false);
                return;
            }

            const customer = customers[0];

            // Update customer islogin status to true
            const { error: updateError } = await supabase
                .from("customers")
                .update({ islogin: true })
                .eq("id", customer.id);

            if (updateError) {
                console.error("Error updating customer login status:", updateError);
            }

            // Store customer session
            localStorage.setItem(
                "customer_session",
                JSON.stringify({
                    id: customer.id,
                    name: customer.name,
                    email: customer.email,
                    contact: customer.contact,
                })
            );

            // Trigger cart reload event
            window.dispatchEvent(new Event("customer-login"));

            // Navigate to property details page
            navigate(`/property/${propertyId}`, {
                state: {
                    propertyName,
                    customer: customer,
                    checkInDate: checkInDate,
                    checkOutDate: checkOutDate,
                },
            });
        } catch (error) {
            console.error("Login error:", error);
            alert("Login failed. Please try again.");
        } finally {
            setLoading(false);
        }
    };

    const handleRegister = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);

        try {
            // Check if customer already exists
            const { data: existingCustomer } = await supabase
                .from("customers")
                .select("id")
                .or(`email.eq."${formData.email}",contact.eq."${formData.contact}"`);

            if (existingCustomer && existingCustomer.length > 0) {
                alert(
                    "Customer already exists with this email or contact. Please login instead."
                );
                setLoading(false);
                return;
            }

            // Simple password hashing (in production, use bcrypt)
            const passwordHash = btoa(formData.password);

            // Create new customer with concatenated name
            const fullName =
                `${formData.firstName.trim()} ${formData.lastName.trim()}`.trim();
            const { data: newCustomer, error } = await supabase
                .from("customers")
                .insert({
                    name: fullName,
                    email: formData.email,
                    contact: formData.contact,
                    password_hash: passwordHash,
                })
                .select()
                .single();

            if (error) throw error;

            // Store customer session
            localStorage.setItem(
                "customer_session",
                JSON.stringify({
                    id: newCustomer.id,
                    name: newCustomer.name,
                    email: newCustomer.email,
                    contact: newCustomer.contact,
                })
            );

            // Navigate to booking form
            navigate(`/property/${propertyId}`, {
                state: {
                    propertyName,
                    customer: newCustomer,
                    checkInDate: checkInDate,
                    checkOutDate: checkOutDate,
                },
            });
        } catch (error) {
            console.error("Registration error:", error);
            alert("Registration failed. Please try again.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-white to-emerald-50">
            <div className="container mx-auto px-4 py-8 pt-24">
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.6 }}
                    className="max-w-lg mx-auto"
                >
                    {/* Header */}
                    <motion.div
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.2 }}
                        className="mb-8 text-center"
                    >
                        <h1 className="text-4xl font-bold text-emerald-950 mb-3">
                            {isLogin ? "Welcome Back" : "Create Account"}
                        </h1>
                        <p className="text-emerald-700 text-lg">
                            {isLogin
                                ? "Sign in with your email or phone to continue booking."
                                : "A few details and you're ready to book your perfect stay."}
                        </p>
                        {propertyName && (
                            <motion.div
                                initial={{ opacity: 0, scale: 0.95 }}
                                animate={{ opacity: 1, scale: 1 }}
                                transition={{ delay: 0.3 }}
                                className="mt-4 inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-800"
                            >
                                <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" />
                                Booking for: {propertyName}
                            </motion.div>
                        )}
                    </motion.div>

                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.4, duration: 0.5 }}
                    >
                        <Card className="shadow-2xl border-0 bg-white/95 backdrop-blur-sm hover:shadow-3xl transition-all duration-500">
                            <CardHeader className="bg-gradient-to-r from-emerald-50 to-emerald-100/50">
                                <div className="flex items-center justify-center">
                                    <div className="inline-flex rounded-lg bg-white/80 p-1 shadow-sm">
                                        <button
                                            type="button"
                                            onClick={() => setIsLogin(true)}
                                            className={`rounded-md px-6 py-2 text-sm font-semibold transition-all duration-200 ${isLogin
                                                    ? "bg-emerald-600 text-white shadow-md"
                                                    : "text-emerald-700 hover:text-emerald-900 hover:bg-emerald-50"
                                                }`}
                                        >
                                            Sign In
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setIsLogin(false)}
                                            className={`rounded-md px-6 py-2 text-sm font-semibold transition-all duration-200 ${!isLogin
                                                    ? "bg-emerald-600 text-white shadow-md"
                                                    : "text-emerald-700 hover:text-emerald-900 hover:bg-emerald-50"
                                                }`}
                                        >
                                            Create Account
                                        </button>
                                    </div>
                                </div>
                                {/* <CardTitle className="text-2xl text-emerald-950 text-center mt-4 flex items-center justify-center gap-2">
                  <div className="w-1 h-6 bg-emerald-600 rounded-full"></div>
                  {isLogin ? "Sign In" : "Create Account"}
                </CardTitle> */}
                            </CardHeader>

                            <CardContent className="space-y-6 p-8">
                                <form
                                    onSubmit={isLogin ? handleLogin : handleRegister}
                                    className="space-y-6"
                                >
                                    {!isLogin && (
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
                                                        required={!isLogin}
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
                                                        required={!isLogin}
                                                        value={formData.lastName}
                                                        onChange={handleInputChange}
                                                        className="pl-12 py-3 border-emerald-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 rounded-lg transition-all duration-200"
                                                        placeholder="Last name"
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {isLogin ? (
                                        <div>
                                            <Label className="text-emerald-900 font-semibold text-base">
                                                Email or Phone Number *
                                            </Label>
                                            <div className="relative mt-2">
                                                <Mail className="absolute left-4 top-1/2 transform -translate-y-1/2 h-5 w-5 text-emerald-600" />
                                                <Input
                                                    name="emailOrPhone"
                                                    type="text"
                                                    required
                                                    value={formData.emailOrPhone}
                                                    onChange={handleInputChange}
                                                    className="pl-12 py-3 border-emerald-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 rounded-lg transition-all duration-200"
                                                    placeholder="Enter your email or phone number"
                                                />
                                            </div>
                                        </div>
                                    ) : (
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
                                        </div>
                                    )}

                                    <div>
                                        <Label className="text-emerald-900 font-semibold text-base">
                                            Password *
                                        </Label>
                                        <div className="relative mt-2">
                                            <Lock className="absolute left-4 top-1/2 transform -translate-y-1/2 h-5 w-5 text-emerald-600" />
                                            <Input
                                                name="password"
                                                type={showPassword ? "text" : "password"}
                                                required
                                                value={formData.password}
                                                onChange={handleInputChange}
                                                className="pl-12 pr-12 py-3 border-emerald-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 rounded-lg transition-all duration-200"
                                                placeholder="Enter your password"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setShowPassword(!showPassword)}
                                                className="absolute right-4 top-1/2 transform -translate-y-1/2 text-emerald-600 hover:text-emerald-800 transition-colors"
                                            >
                                                {showPassword ? (
                                                    <EyeOff className="h-5 w-5" />
                                                ) : (
                                                    <Eye className="h-5 w-5" />
                                                )}
                                            </button>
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
                                                    Processing...
                                                </div>
                                            ) : (
                                                <div className="flex items-center gap-2">
                                                    {isLogin ? "Sign In" : "Create Account"}
                                                    <ArrowRight className="w-5 h-5" />
                                                </div>
                                            )}
                                        </Button>
                                    </motion.div>

                                    <p className="text-center text-sm text-emerald-600 mt-4">
                                        We respect your privacy. Your details are used only for
                                        bookings.
                                    </p>
                                </form>

                                <div className="mt-6 text-center border-t border-emerald-100 pt-6">
                                    <button
                                        type="button"
                                        onClick={() => setIsLogin(!isLogin)}
                                        className="text-emerald-700 hover:text-emerald-900 font-medium transition-colors"
                                    >
                                        {isLogin
                                            ? "Don't have an account? Create one"
                                            : "Already have an account? Sign in"}
                                    </button>
                                </div>
                            </CardContent>
                        </Card>
                    </motion.div>
                </motion.div>
            </div>
        </div>
    );
};

export default CustomerLogin;
