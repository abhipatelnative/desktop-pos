import React, { useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  CheckCircle,
  Calendar,
  User,
  MapPin,
  CreditCard,
  Download,
  Home,
  Mail,
  Phone,
} from "lucide-react";

const BookingSuccess = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { booking, bookings, properties, property, customer, paymentId, total } = location.state || {};

  useEffect(() => {
    if (!booking || !customer) {
      navigate("/properties");
    }
  }, [booking, customer]);

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-IN", {
      weekday: "long",
      year: "numeric",
      month: "long",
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

  const calculateNights = () => {
    if (!booking) return 0;
    const checkIn = new Date(booking.check_in_date);
    const checkOut = new Date(booking.check_out_date);
    return Math.ceil((checkOut.getTime() - checkIn.getTime()) / (1000 * 60 * 60 * 24));
  };

  const handleDownloadReceipt = () => {
    // This would generate and download a PDF receipt
    // For now, we'll just show an alert
    alert("Receipt download functionality will be implemented soon!");
  };

  if (!booking || !customer) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-white to-emerald-50 flex items-center justify-center">
        <div className="text-center">
          <p className="text-emerald-700 mb-4">Invalid booking data</p>
          <Button onClick={() => navigate("/properties")} className="bg-emerald-900 hover:bg-emerald-800">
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
          className="max-w-4xl mx-auto"
        >
          {/* Success Header */}
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.2, type: "spring", stiffness: 200 }}
            className="text-center mb-8"
          >
            <div className="inline-flex items-center justify-center w-20 h-20 bg-green-100 rounded-full mb-4">
              <CheckCircle className="w-12 h-12 text-green-600" />
            </div>
            <h1 className="text-3xl font-bold text-emerald-950 mb-2">Booking Confirmed!</h1>
            <p className="text-emerald-700 text-lg">
              {bookings && bookings.length > 1 
                ? `Your ${bookings.length} reservations have been successfully confirmed`
                : 'Your reservation has been successfully confirmed'
              }
            </p>
          </motion.div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Booking Details */}
            <Card className="shadow-xl border-0 bg-white/80 backdrop-blur-sm">
              <CardHeader>
                <CardTitle className="text-xl text-emerald-950">Booking Details</CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Property Info */}
                {bookings && bookings.length > 1 ? (
                  <div className="border-b border-emerald-100 pb-4">
                    <h3 className="font-semibold text-emerald-950 mb-2">Multiple Properties Booking</h3>
                    <div className="space-y-2">
                      {bookings.map((bookingItem, index) => (
                        <div key={bookingItem.id} className="text-sm">
                          <span className="font-medium text-emerald-700">{index + 1}. {bookingItem.property_name}</span>
                          <div className="text-xs text-emerald-600 ml-4">
                            {formatDate(bookingItem.check_in_date)} - {formatDate(bookingItem.check_out_date)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="border-b border-emerald-100 pb-4">
                    <h3 className="font-semibold text-emerald-950 mb-2">{property?.name || booking.property_name}</h3>
                    {property && (
                      <>
                        <div className="flex items-center gap-2 text-emerald-700 mb-2">
                          <MapPin className="w-4 h-4" />
                          <span>{property.city}, {property.state}</span>
                        </div>
                        <div className="text-sm text-emerald-600">
                          {property.star_rating} Star {property.category}
                        </div>
                      </>
                    )}
                  </div>
                )}

                {/* Guest Info */}
                <div className="border-b border-emerald-100 pb-4">
                  <h4 className="font-semibold text-emerald-950 mb-2">Guest Information</h4>
                  <div className="space-y-1 text-emerald-700">
                    <div className="flex items-center gap-2">
                      <User className="w-4 h-4" />
                      <span>{customer.name}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Mail className="w-4 h-4" />
                      <span>{customer.email}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Phone className="w-4 h-4" />
                      <span>{customer.contact}</span>
                    </div>
                  </div>
                </div>

                {/* Stay Details */}
                <div className="border-b border-emerald-100 pb-4">
                  <h4 className="font-semibold text-emerald-950 mb-3">Stay Details</h4>
                  {bookings && bookings.length > 1 ? (
                    <div className="space-y-4">
                      {bookings.map((bookingItem, index) => (
                        <div key={bookingItem.id} className="border border-emerald-100 rounded-lg p-3">
                          <h5 className="font-medium text-emerald-950 mb-2">{bookingItem.property_name}</h5>
                          <div className="space-y-2">
                            <div>
                              <div className="flex items-center gap-2 text-emerald-700 mb-1">
                                <Calendar className="w-4 h-4" />
                                <span className="font-medium">Check-in</span>
                              </div>
                              <div className="text-emerald-600 ml-6 text-sm">
                                {formatDate(bookingItem.check_in_date)} at {formatTime(bookingItem.check_in_time)}
                              </div>
                            </div>
                            <div>
                              <div className="flex items-center gap-2 text-emerald-700 mb-1">
                                <Calendar className="w-4 h-4" />
                                <span className="font-medium">Check-out</span>
                              </div>
                              <div className="text-emerald-600 ml-6 text-sm">
                                {formatDate(bookingItem.check_out_date)} at {formatTime(bookingItem.check_out_time)}
                              </div>
                            </div>
                            <div className="text-sm text-emerald-600 ml-6">
                              Rate: ₹{bookingItem.rate.toLocaleString()}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div>
                        <div className="flex items-center gap-2 text-emerald-700 mb-1">
                          <Calendar className="w-4 h-4" />
                          <span className="font-medium">Check-in</span>
                        </div>
                        <div className="text-emerald-600 ml-6">
                          {formatDate(booking.check_in_date)} at {formatTime(booking.check_in_time)}
                        </div>
                      </div>
                      <div>
                        <div className="flex items-center gap-2 text-emerald-700 mb-1">
                          <Calendar className="w-4 h-4" />
                          <span className="font-medium">Check-out</span>
                        </div>
                        <div className="text-emerald-600 ml-6">
                          {formatDate(booking.check_out_date)} at {formatTime(booking.check_out_time)}
                        </div>
                      </div>
                      <div className="text-sm text-emerald-600 ml-6">
                        {calculateNights()} night{calculateNights() > 1 ? 's' : ''} • {booking.guests || 2} guest{(booking.guests || 2) > 1 ? 's' : ''}
                      </div>
                    </div>
                  )}
                </div>

                {/* Special Requests */}
                {(booking.special_requests || (bookings && bookings.some(b => b.special_requests))) && (
                  <div>
                    <h4 className="font-semibold text-emerald-950 mb-2">Special Requests</h4>
                    {bookings && bookings.length > 1 ? (
                      <div className="space-y-2">
                        {bookings.filter(b => b.special_requests).map((bookingItem, index) => (
                          <div key={bookingItem.id} className="bg-emerald-50 p-3 rounded-lg">
                            <span className="font-medium text-emerald-700 text-sm">{bookingItem.property_name}: </span>
                            <span className="text-emerald-600 text-sm">{bookingItem.special_requests}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-emerald-700 text-sm bg-emerald-50 p-3 rounded-lg">
                        {booking.special_requests}
                      </p>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Payment & Actions */}
            <div className="space-y-6">
              {/* Payment Summary */}
              <Card className="shadow-xl border-0 bg-white/80 backdrop-blur-sm">
                <CardHeader>
                  <CardTitle className="text-xl text-emerald-950">Payment Summary</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex justify-between text-emerald-700">
                    <span>Total Amount Paid</span>
                    <span className="font-semibold text-xl">₹{total.toLocaleString()}</span>
                  </div>
                  <div className="flex items-center gap-2 text-emerald-600 text-sm">
                    <CreditCard className="w-4 h-4" />
                    <span>Payment ID: {paymentId}</span>
                  </div>
                  <div className="bg-green-50 p-3 rounded-lg">
                    <div className="flex items-center gap-2 text-green-700">
                      <CheckCircle className="w-4 h-4" />
                      <span className="font-medium">Payment Successful</span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Booking Reference */}
              <Card className="shadow-xl border-0 bg-white/80 backdrop-blur-sm">
                <CardHeader>
                  <CardTitle className="text-xl text-emerald-950">Booking Reference</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="bg-emerald-50 p-4 rounded-lg text-center">
                    <p className="text-sm text-emerald-600 mb-1">
                      {bookings && bookings.length > 1 ? 'Booking IDs' : 'Booking ID'}
                    </p>
                    {bookings && bookings.length > 1 ? (
                      <div className="space-y-1">
                        {bookings.map((bookingItem, index) => (
                          <div key={bookingItem.id}>
                            <p className="text-sm font-mono font-bold text-emerald-950">
                              {index + 1}. {bookingItem.id.slice(0, 8).toUpperCase()}
                            </p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-lg font-mono font-bold text-emerald-950">
                        {booking.id.slice(0, 8).toUpperCase()}
                      </p>
                    )}
                    <p className="text-xs text-emerald-600 mt-2">
                      Please save {bookings && bookings.length > 1 ? 'these reference numbers' : 'this reference number'} for future communication
                    </p>
                  </div>
                </CardContent>
              </Card>

              {/* Action Buttons */}
              <div className="space-y-3">
                <Button
                  onClick={handleDownloadReceipt}
                  className="w-full bg-emerald-900 hover:bg-emerald-800 text-white"
                >
                  <Download className="w-4 h-4 mr-2" />
                  Download Receipt
                </Button>
                
                <Button
                  onClick={() => navigate("/properties")}
                  variant="outline"
                  className="w-full border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                >
                  <Home className="w-4 h-4 mr-2" />
                  Back to Properties
                </Button>
              </div>
            </div>
          </div>

          {/* Important Information */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 }}
            className="mt-8"
          >
            <Card className="shadow-xl border-0 bg-gradient-to-r from-blue-50 to-emerald-50">
              <CardContent className="p-6">
                <h3 className="font-semibold text-emerald-950 mb-3">Important Information</h3>
                <div className="space-y-2 text-sm text-emerald-700">
                  <p>• A confirmation email has been sent to {customer.email}</p>
                  <p>• Please arrive at the property by {formatTime(booking.check_in_time)} on your check-in date</p>
                  <p>• Carry a valid government-issued photo ID for verification</p>
                  <p>• For any changes or cancellations, please contact us at least 24 hours in advance</p>
                  <p>• Check-out time is {formatTime(booking.check_out_time)} on your departure date</p>
                </div>
              </CardContent>
            </Card>
          </motion.div>

          {/* Contact Information */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.7 }}
            className="mt-6 text-center"
          >
            <p className="text-emerald-700 mb-2">Need help? Contact us:</p>
            <div className="flex justify-center gap-6 text-sm text-emerald-600">
              <span>📞 +91 8740027008</span>
              <span>✉️ info@meadowdejalsa.com</span>
            </div>
          </motion.div>
        </motion.div>
      </div>
    </div>
  );
};

export default BookingSuccess;