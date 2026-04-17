import React, { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Calendar, Clock, User, Mail, Phone, MessageCircle, Bed, AlertTriangle, IndianRupee } from 'lucide-react';
import CustomerDropdown, { createCustomerInline } from './CustomerDropdown';
import { toast } from '@/hooks/use-toast';
import { RoomMasterGuard } from '@/components/RoomMasterGuard';
import { formatDateToIndian } from '@/utils/dateFormat';

interface Room {
  id: string;
  room_number: string;
  floor: number;
  wing: string;
  status: string;
  room_type_id: string;
  property_id: string;
  final_price?: number;
  room_types?: {
    name: string;
    code: string;
  };
  properties_admin?: {
    name: string;
  };
}

interface RoomBookingFormProps {
  isOpen: boolean;
  onClose: () => void;
  rooms?: Room[];
  onBookingCreated: () => void;
}

const RoomBookingForm: React.FC<RoomBookingFormProps> = ({
  isOpen,
  onClose,
  rooms = [],
  onBookingCreated
}) => {
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newCustomerData, setNewCustomerData] = useState({
    name: '',
    email: '',
    contact: '',
    whatsapp: '',
    address: ''
  });

  const [bookingData, setBookingData] = useState({
    check_in_date: '',
    check_out_date: '',
    check_in_time: '14:00',
    check_out_time: '11:00',
    adults: 1,
    children: 0,
    rate: '',
    advance_amount: '',
    discount_percentage: 0,
    discount_amount: 0,
    discount_type: 'percentage',
    tax_percentage: 18,
    special_requests: '',
    status: 'confirmed'
  });

  const [adultGuests, setAdultGuests] = useState<Array<{name: string, age: string}>>([{name: '', age: ''}]);
  const [childGuests, setChildGuests] = useState<Array<{name: string, age: string}>>([]);

  const [conflicts, setConflicts] = useState<string[]>([]);
  const [priceWarnings, setPriceWarnings] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (rooms.length > 0 && isOpen) {
      const avgRate = rooms.reduce((sum, room) => sum + (room.final_price || 0), 0) / rooms.length;
      setBookingData(prev => ({
        ...prev,
        rate: avgRate.toString() || ''
      }));
    }
  }, [rooms, isOpen]);

  useEffect(() => {
    if (bookingData.check_in_date && bookingData.check_out_date && rooms.length > 0) {
      checkRoomAvailability();
    }
  }, [bookingData.check_in_date, bookingData.check_out_date, rooms]);

  const checkRoomAvailability = async () => {
    if (rooms.length === 0) return;

    try {
      const roomIds = rooms.map(room => room.id);
      const { data, error } = await supabase
        .from('room_bookings')
        .select('guest_name, check_in_date, check_out_date, status, room_id')
        .in('room_id', roomIds)
        .in('status', ['confirmed', 'checked_in'])
        .or(`and(check_in_date.lte.${bookingData.check_out_date},check_out_date.gte.${bookingData.check_in_date})`);

      if (error) throw error;

      const conflictMessages: string[] = [];
      
      if (data && data.length > 0) {
        data.forEach(booking => {
          const room = rooms.find(r => r.id === booking.room_id);
          conflictMessages.push(
            `⚠️ CONFLICT: Room ${room?.room_number} - ${booking.guest_name} has booked from ${formatDateToIndian(booking.check_in_date)} to ${formatDateToIndian(booking.check_out_date)}`
          );
        });
      }

      // Check if dates are in the past
      const today = new Date();
      const checkIn = new Date(bookingData.check_in_date);
      if (checkIn < today) {
        conflictMessages.push('📆 WARNING: Check-in date is in the past');
      }

      // Check if check-out is before check-in
      const checkOut = new Date(bookingData.check_out_date);
      if (checkOut <= checkIn) {
        conflictMessages.push('🔄 ERROR: Check-out date must be after check-in date');
      }

      setConflicts(conflictMessages);
    } catch (error) {
      console.error('Error checking room availability:', error);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rooms.length === 0) return;

    setLoading(true);

    try {
      let customerId: string;
      let customerInfo: any;

      if (selectedCustomerId) {
        customerId = selectedCustomerId;
        const { data, error } = await supabase
          .from('customers')
          .select('name, email, contact, whatsapp, address')
          .eq('id', selectedCustomerId)
          .single();

        if (error) throw error;
        customerInfo = data;
      } else if (showCreateForm) {
        customerId = await createCustomerInline(newCustomerData);
        customerInfo = newCustomerData;
      } else {
        throw new Error('Please select a customer or create a new one');
      }

      // Prepare guest details
      const adultGuestDetails = adultGuests.filter(guest => guest.name.trim() || guest.age.trim());
      const childGuestDetails = childGuests.filter(guest => guest.name.trim() || guest.age.trim());

      // Create multiple room bookings
      const bookingsData = rooms.map(room => ({
        room_id: room.id,
        customer_id: customerId,
        guest_name: customerInfo.name,
        guest_email: customerInfo.email || '',
        guest_phone: customerInfo.contact || '',
        guest_whatsapp: customerInfo.whatsapp || '',
        guest_address: customerInfo.address || '',
        check_in_date: bookingData.check_in_date,
        check_out_date: bookingData.check_out_date,
        check_in_time: bookingData.check_in_time,
        check_out_time: bookingData.check_out_time,
        adults: bookingData.adults,
        children: bookingData.children,
        adult_guests: adultGuestDetails,
        child_guests: childGuestDetails,
        rate: parseFloat(bookingData.rate) || 0,
        advance_amount: parseFloat(bookingData.advance_amount) || 0,
        discount_percentage: bookingData.discount_type === 'percentage' ? bookingData.discount_percentage : 0,
        discount_amount: bookingData.discount_type === 'amount' ? bookingData.discount_amount : 0,
        tax_percentage: bookingData.tax_percentage,
        total_amount: priceCalculation.finalTotal,
        special_requests: bookingData.special_requests,
        status: bookingData.status,
        property_name: room.properties_admin?.name || '',
        room_number: room.room_number,
        room_type: room.room_types?.name || ''
      }));

      const { error: bookingError } = await supabase
        .from('room_bookings')
        .insert(bookingsData);

      if (bookingError) throw bookingError;

      // Update all room statuses to occupied
      const roomIds = rooms.map(room => room.id);
      const { error: roomError } = await supabase
        .from('rooms')
        .update({ status: 'OCCUPIED' })
        .in('id', roomIds);

      if (roomError) throw roomError;

      toast({
        title: 'Booking Confirmed',
        description: `${rooms.length} room${rooms.length > 1 ? 's' : ''} booked successfully`,
      });

      onBookingCreated();
      onClose();
      resetForm();
    } catch (error) {
      console.error('Error creating booking:', error);
      toast({
        title: 'Booking Failed',
        description: 'Failed to create booking. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setSelectedCustomerId('');
    setShowCreateForm(false);
    setNewCustomerData({
      name: '',
      email: '',
      contact: '',
      whatsapp: '',
      address: ''
    });
    setBookingData({
      check_in_date: '',
      check_out_date: '',
      check_in_time: '14:00',
      check_out_time: '11:00',
      adults: 1,
      children: 0,
      rate: '',
      advance_amount: '',
      discount_percentage: 0,
      discount_amount: 0,
      discount_type: 'percentage',
      tax_percentage: 18,
      special_requests: '',
      status: 'confirmed'
    });
    setAdultGuests([{name: '', age: ''}]);
    setChildGuests([]);
    setConflicts([]);
  };

  const calculateNights = () => {
    if (bookingData.check_in_date && bookingData.check_out_date) {
      const checkIn = new Date(bookingData.check_in_date);
      const checkOut = new Date(bookingData.check_out_date);
      const diffTime = checkOut.getTime() - checkIn.getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      return Math.max(0, diffDays);
    }
    return 0;
  };

  const priceCalculation = React.useMemo(() => {
    const warnings: string[] = [];
    
    // Validation checks
    if (!bookingData.check_in_date || !bookingData.check_out_date) {
      warnings.push('Please select both check-in and check-out dates.');
    }
    
    if (bookingData.check_in_date && bookingData.check_out_date) {
      const checkIn = new Date(bookingData.check_in_date);
      const checkOut = new Date(bookingData.check_out_date);
      if (checkOut <= checkIn) {
        warnings.push('Invalid date selection. Check-out date cannot be before check-in date.');
      }
    }
    
    const rate = parseFloat(bookingData.rate) || 0;
    if (rate <= 0) {
      warnings.push('Room price not available. Please check the room details.');
    }
    
    if (rooms.length === 0) {
      warnings.push('Please select at least one room and valid dates.');
    }
    
    const nights = calculateNights();
    if (nights <= 0 && bookingData.check_in_date && bookingData.check_out_date) {
      warnings.push('Please select valid dates with at least one night stay.');
    }
    
    // Update warnings only when they change
    if (JSON.stringify(warnings) !== JSON.stringify(priceWarnings)) {
      setPriceWarnings(warnings);
    }
    
    // Calculate pricing if no critical errors
    if (warnings.length === 0) {
      const billingNights = Math.max(1, nights); // Minimum 1 night for billing
      const roomTotal = rate * billingNights * rooms.length;
      let discountAmount = 0;
      if (bookingData.discount_type === 'percentage') {
        discountAmount = (roomTotal * (bookingData.discount_percentage || 0)) / 100;
      } else {
        discountAmount = bookingData.discount_amount || 0;
      }
      const subtotal = roomTotal - discountAmount;
      const taxAmount = (subtotal * (bookingData.tax_percentage || 0)) / 100;
      const finalTotal = subtotal + taxAmount;
      
      return {
        nights: billingNights,
        roomCount: rooms.length,
        ratePerNight: rate,
        roomTotal,
        discountAmount,
        subtotal,
        taxAmount,
        finalTotal,
        hasErrors: false
      };
    }
    
    return {
      nights: 0,
      roomCount: rooms.length,
      ratePerNight: rate,
      roomTotal: 0,
      discountAmount: 0,
      subtotal: 0,
      taxAmount: 0,
      finalTotal: 0,
      hasErrors: true
    };
  }, [bookingData, rooms.length, priceWarnings]);

  if (rooms.length === 0) return null;

  return (
    <RoomMasterGuard>
      <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Bed className="w-5 h-5" />
            Book {rooms.length} Room{rooms.length > 1 ? 's' : ''}
          </DialogTitle>
          <div className="text-sm text-gray-600">
            {rooms.map(room => room.room_number).join(', ')}
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Customer Information */}
          <div className="space-y-4">
            <h3 className="text-lg font-medium flex items-center gap-2">
              <User className="w-4 h-4" />
              Guest Information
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

          {/* Booking Details */}
          <div className="space-y-4">
            <h3 className="text-lg font-medium flex items-center gap-2">
              <Calendar className="w-4 h-4" />
              Booking Details
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label>Check-in Date *</Label>
                <Input
                  type="date"
                  value={bookingData.check_in_date}
                  onChange={(e) => setBookingData(prev => ({ ...prev, check_in_date: e.target.value }))}
                  min={new Date().toISOString().split('T')[0]}
                  required
                />
              </div>
              <div>
                <Label>Check-out Date *</Label>
                <Input
                  type="date"
                  value={bookingData.check_out_date}
                  onChange={(e) => setBookingData(prev => ({ ...prev, check_out_date: e.target.value }))}
                  min={bookingData.check_in_date || new Date().toISOString().split('T')[0]}
                  required
                />
              </div>
              <div>
                <Label>Check-in Time</Label>
                <Input
                  type="time"
                  value={bookingData.check_in_time}
                  onChange={(e) => setBookingData(prev => ({ ...prev, check_in_time: e.target.value }))}
                />
              </div>
              <div>
                <Label>Check-out Time</Label>
                <Input
                  type="time"
                  value={bookingData.check_out_time}
                  onChange={(e) => setBookingData(prev => ({ ...prev, check_out_time: e.target.value }))}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label>Adults</Label>
                <Input
                  type="number"
                  min="1"
                  value={bookingData.adults}
                  onChange={(e) => {
                    const count = parseInt(e.target.value) || 1;
                    setBookingData(prev => ({ ...prev, adults: count }));
                    
                    // Update adult guests array
                    const newAdultGuests = Array.from({ length: count }, (_, i) => 
                      adultGuests[i] || { name: '', age: '' }
                    );
                    setAdultGuests(newAdultGuests);
                  }}
                />
              </div>
              <div>
                <Label>Children</Label>
                <Input
                  type="number"
                  min="0"
                  value={bookingData.children}
                  onChange={(e) => {
                    const count = parseInt(e.target.value) || 0;
                    setBookingData(prev => ({ ...prev, children: count }));
                    
                    // Update child guests array
                    const newChildGuests = Array.from({ length: count }, (_, i) => 
                      childGuests[i] || { name: '', age: '' }
                    );
                    setChildGuests(newChildGuests);
                  }}
                />
              </div>
            </div>

            {/* Adult Guest Details */}
            {bookingData.adults > 0 && (
              <div className="space-y-3">
                <Label className="text-sm font-medium">Adult Guest Details (Optional)</Label>
                {adultGuests.map((guest, index) => (
                  <div key={index} className="grid grid-cols-2 gap-3 p-3 bg-gray-50 rounded-lg">
                    <div>
                      <Label className="text-xs">Adult {index + 1} Name</Label>
                      <Input
                        placeholder="Enter name"
                        value={guest.name}
                        onChange={(e) => {
                          const updated = [...adultGuests];
                          updated[index] = { ...updated[index], name: e.target.value };
                          setAdultGuests(updated);
                        }}
                      />
                    </div>
                    <div>
                      <Label className="text-xs">Age</Label>
                      <Input
                        type="number"
                        min="1"
                        placeholder="Age"
                        value={guest.age}
                        onChange={(e) => {
                          const updated = [...adultGuests];
                          updated[index] = { ...updated[index], age: e.target.value };
                          setAdultGuests(updated);
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Child Guest Details */}
            {bookingData.children > 0 && (
              <div className="space-y-3">
                <Label className="text-sm font-medium">Child Guest Details (Optional)</Label>
                {childGuests.map((guest, index) => (
                  <div key={index} className="grid grid-cols-2 gap-3 p-3 bg-blue-50 rounded-lg">
                    <div>
                      <Label className="text-xs">Child {index + 1} Name</Label>
                      <Input
                        placeholder="Enter name"
                        value={guest.name}
                        onChange={(e) => {
                          const updated = [...childGuests];
                          updated[index] = { ...updated[index], name: e.target.value };
                          setChildGuests(updated);
                        }}
                      />
                    </div>
                    <div>
                      <Label className="text-xs">Age</Label>
                      <Input
                        type="number"
                        min="1"
                        placeholder="Age"
                        value={guest.age}
                        onChange={(e) => {
                          const updated = [...childGuests];
                          updated[index] = { ...updated[index], age: e.target.value };
                          setChildGuests(updated);
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Conflicts Warning */}
            {conflicts.length > 0 && (
              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                <div className="flex items-start gap-2 mb-2">
                  <AlertTriangle className="w-4 h-4 text-yellow-600 mt-0.5 flex-shrink-0" />
                  <span className="text-sm font-medium text-yellow-800">Booking Warnings:</span>
                </div>
                <div className="text-sm text-yellow-800 space-y-1 pl-6">
                  {conflicts.map((conflict, index) => (
                    <div key={index}>{conflict}</div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Pricing */}
          <div className="space-y-4">
            <h3 className="text-lg font-medium flex items-center gap-2">
              <IndianRupee className="w-4 h-4" />
              Pricing
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label>Rate per Night (₹) *</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={bookingData.rate}
                  onChange={(e) => setBookingData(prev => ({ ...prev, rate: e.target.value }))}
                  placeholder="Enter rate per night"
                  required
                />
              </div>
              <div>
                <Label>Advance Amount (₹)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={bookingData.advance_amount}
                  onChange={(e) => setBookingData(prev => ({ ...prev, advance_amount: e.target.value }))}
                  placeholder="Enter advance amount"
                />
              </div>
              <div>
                <Label>Discount Type</Label>
                <select
                  value={bookingData.discount_type}
                  onChange={(e) => {
                    setBookingData(prev => ({
                      ...prev,
                      discount_type: e.target.value,
                      discount_percentage: e.target.value === 'percentage' ? prev.discount_percentage : 0,
                      discount_amount: e.target.value === 'amount' ? prev.discount_amount : 0
                    }));
                  }}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="percentage">Percentage (%)</option>
                  <option value="amount">Amount (₹)</option>
                </select>
              </div>
              <div>
                {bookingData.discount_type === 'percentage' ? (
                  <>
                    <Label>Discount (%)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      value={bookingData.discount_percentage}
                      onChange={(e) => setBookingData(prev => ({ ...prev, discount_percentage: parseFloat(e.target.value) || 0 }))}
                      placeholder="Enter discount percentage"
                    />
                  </>
                ) : (
                  <>
                    <Label>Discount Amount (₹)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      value={bookingData.discount_amount}
                      onChange={(e) => setBookingData(prev => ({ ...prev, discount_amount: parseFloat(e.target.value) || 0 }))}
                      placeholder="Enter discount amount"
                    />
                  </>
                )}
              </div>
              <div>
                <Label>Tax (%)</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={bookingData.tax_percentage}
                  onChange={(e) => setBookingData(prev => ({ ...prev, tax_percentage: parseFloat(e.target.value) || 0 }))}
                  placeholder="Enter tax percentage"
                />
              </div>
            </div>

            {/* Price Warnings */}
            {priceWarnings.length > 0 && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                <div className="flex items-start gap-2 mb-2">
                  <AlertTriangle className="w-4 h-4 text-red-600 mt-0.5 flex-shrink-0" />
                  <span className="text-sm font-medium text-red-800">Price Calculation Warnings:</span>
                </div>
                <div className="text-sm text-red-800 space-y-1 pl-6">
                  {priceWarnings.map((warning, index) => (
                    <div key={index}>{warning}</div>
                  ))}
                </div>
              </div>
            )}

            {/* Booking Summary */}
            <div className="bg-gray-50 p-4 rounded-lg">
              <h4 className="font-semibold text-sm mb-3">Booking Summary</h4>
              
              {/* Basic Details */}
              <div className="text-sm space-y-2 mb-4">
                <div className="flex justify-between">
                  <span>Selected Rooms:</span>
                  <span className="font-medium">{priceCalculation.roomCount}</span>
                </div>
                <div className="flex justify-between">
                  <span>Number of Nights:</span>
                  <span className="font-medium">{priceCalculation.nights}</span>
                </div>
                <div className="flex justify-between">
                  <span>Rate per Room/Night:</span>
                  <span className="font-medium">₹{priceCalculation.ratePerNight.toLocaleString()}</span>
                </div>
              </div>
              
              {/* Price Breakdown */}
              {!priceCalculation.hasErrors && (
                <div className="border-t pt-3 space-y-2">
                  <div className="flex justify-between text-sm">
                    <span>Room Total ({priceCalculation.roomCount} × ₹{priceCalculation.ratePerNight.toLocaleString()} × {priceCalculation.nights} nights):</span>
                    <span className="font-medium">₹{priceCalculation.roomTotal.toLocaleString()}</span>
                  </div>
                  
                  {(bookingData.discount_percentage > 0 || bookingData.discount_amount > 0) && (
                    <div className="flex justify-between text-sm text-green-600">
                      <span>Discount {bookingData.discount_type === 'percentage' ? `(${bookingData.discount_percentage}%)` : '(Fixed)'}:</span>
                      <span className="font-medium">-₹{priceCalculation.discountAmount.toLocaleString()}</span>
                    </div>
                  )}
                  
                  <div className="flex justify-between text-sm">
                    <span>Subtotal:</span>
                    <span className="font-medium">₹{priceCalculation.subtotal.toLocaleString()}</span>
                  </div>
                  
                  {bookingData.tax_percentage > 0 && (
                    <div className="flex justify-between text-sm text-blue-600">
                      <span>Tax ({bookingData.tax_percentage}%):</span>
                      <span className="font-medium">+₹{priceCalculation.taxAmount.toLocaleString()}</span>
                    </div>
                  )}
                  
                  <div className="flex justify-between font-bold text-lg border-t pt-2 text-gray-900">
                    <span>Final Total:</span>
                    <span>₹{priceCalculation.finalTotal.toLocaleString()}</span>
                  </div>
                  
                  {bookingData.advance_amount && (
                    <div className="flex justify-between text-sm text-orange-600 border-t pt-2">
                      <span>Advance Paid:</span>
                      <span className="font-medium">₹{parseFloat(bookingData.advance_amount).toLocaleString()}</span>
                    </div>
                  )}
                  
                  {bookingData.advance_amount && (
                    <div className="flex justify-between font-semibold text-red-600">
                      <span>Balance Due:</span>
                      <span>₹{Math.max(0, priceCalculation.finalTotal - parseFloat(bookingData.advance_amount || '0')).toLocaleString()}</span>
                    </div>
                  )}
                </div>
              )}
              
              {/* Selected Rooms */}
              <div className="mt-4 pt-3 border-t">
                <h5 className="font-medium text-xs mb-2">Selected Rooms:</h5>
                <div className="flex flex-wrap gap-1">
                  {rooms.map(room => (
                    <span key={room.id} className="bg-blue-100 text-blue-800 px-2 py-1 rounded text-xs">
                      {room.room_number} (₹{room.final_price?.toLocaleString() || 0}/night)
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Additional Information */}
          <div className="space-y-4">
            <div>
              <Label>Special Requests</Label>
              <Textarea
                value={bookingData.special_requests}
                onChange={(e) => setBookingData(prev => ({ ...prev, special_requests: e.target.value }))}
                placeholder="Any special requests or notes..."
                rows={3}
              />
            </div>

            <div>
              <Label>Booking Status</Label>
              <select
                value={bookingData.status}
                onChange={(e) => setBookingData(prev => ({ ...prev, status: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="confirmed">Confirmed</option>
                <option value="pending">Pending</option>
                <option value="checked_in">Checked In</option>
                <option value="checked_out">Checked Out</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
          </div>

          <div className="flex gap-3 pt-4">
            <Button type="button" variant="outline" onClick={onClose} className="flex-1">
              Cancel
            </Button>
            <Button 
              type="submit" 
              disabled={loading || conflicts.some(c => c.includes('ERROR')) || priceCalculation.hasErrors} 
              className="flex-1"
            >
              {loading ? 'Creating Booking...' : `Confirm Booking (₹${priceCalculation.finalTotal.toLocaleString()})`}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default RoomBookingForm;