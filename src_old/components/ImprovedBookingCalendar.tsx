import React, { useState, useEffect } from 'react';
import { Calendar, momentLocalizer, Views } from 'react-big-calendar';
import moment from 'moment';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { CalendarDays, Home, User, Clock } from 'lucide-react';
import 'react-big-calendar/lib/css/react-big-calendar.css';

const localizer = momentLocalizer(moment);

interface Booking {
  id: string;
  customer_name: string;
  property_name: string;
  check_in_date: string;
  check_out_date?: string;
  check_in_time?: string;
  check_out_time?: string;
  status: string;
  rate: number;
}

interface CalendarEvent {
  id: string;
  title: string;
  start: Date;
  end: Date;
  resource: Booking;
}

const ImprovedBookingCalendar = () => {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [showTodayBookings, setShowTodayBookings] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchBookings();
  }, []);

  const fetchBookings = async () => {
    try {
      const { data, error } = await supabase
        .from('property_bookings')
        .select('*')
        .in('status', ['booked', 'checked_in', 'checked_out'])
        .order('check_in_date');

      if (error) throw error;
      
      const calendarEvents: CalendarEvent[] = (data || []).map(booking => {
        const startDate = new Date(booking.check_in_date);
        let endDate = booking.check_out_date ? new Date(booking.check_out_date) : new Date(booking.check_in_date);
        
        // Handle invalid dates
        if (endDate < startDate) {
          endDate = new Date(startDate);
        }
        
        // Add time if available
        if (booking.check_in_time) {
          const [hours, minutes] = booking.check_in_time.split(':');
          startDate.setHours(parseInt(hours), parseInt(minutes));
        }
        
        if (booking.check_out_time && booking.check_out_date) {
          const [hours, minutes] = booking.check_out_time.split(':');
          endDate.setHours(parseInt(hours), parseInt(minutes));
        } else {
          // Set end time to end of day for multi-day bookings
          endDate.setHours(23, 59);
        }

        return {
          id: booking.id,
          title: `${booking.property_name} - ${booking.customer_name}`,
          start: startDate,
          end: endDate,
          resource: booking
        };
      });

      setBookings(data || []);
      setEvents(calendarEvents);
    } catch (error) {
      console.error('Error fetching bookings:', error);
    } finally {
      setLoading(false);
    }
  };

  const getTodayBookings = () => {
    const today = new Date().toISOString().split('T')[0];
    return bookings.filter(booking => {
      const checkIn = booking.check_in_date;
      const checkOut = booking.check_out_date || booking.check_in_date;
      return today >= checkIn && today <= checkOut;
    });
  };

  const eventStyleGetter = (event: CalendarEvent) => {
    const booking = event.resource;
    let backgroundColor = '#3174ad';
    
    switch (booking.status) {
      case 'booked':
        backgroundColor = '#3b82f6';
        break;
      case 'checked_in':
        backgroundColor = '#10b981';
        break;
      case 'checked_out':
        backgroundColor = '#6b7280';
        break;
    }

    return {
      style: {
        backgroundColor,
        borderRadius: '4px',
        opacity: 0.8,
        color: 'white',
        border: '0px',
        display: 'block'
      }
    };
  };

  const CustomEvent = ({ event }: { event: CalendarEvent }) => {
    const booking = event.resource;
    return (
      <div className="p-1">
        <div className="font-semibold text-xs truncate flex items-center gap-1">
          <Home className="w-3 h-3" />
          {booking.property_name}
        </div>
        <div className="text-xs truncate flex items-center gap-1">
          <User className="w-3 h-3" />
          {booking.customer_name}
        </div>
        {booking.check_in_time && (
          <div className="text-xs flex items-center gap-1">
            <Clock className="w-3 h-3" />
            {booking.check_in_time}
          </div>
        )}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-gray-50">
        <div className="flex flex-col items-center gap-4">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
          <p className="text-lg font-medium text-gray-600">Loading Bookings...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50/50">
      <div className="container mx-auto p-4 md:p-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-white border rounded-lg shadow-sm">
              <CalendarDays className="w-7 h-7 text-blue-600" />
            </div>
            <div>
              <h1 className="text-3xl font-bold text-gray-800">Booking Calendar</h1>
              <p className="text-gray-500">Professional booking management calendar</p>
            </div>
          </div>
          <Button variant="outline" onClick={() => setShowTodayBookings(!showTodayBookings)}>
            <CalendarDays className="w-4 h-4 mr-2" /> Today Bookings
          </Button>
        </div>

        {/* Main Content */}
        <div className="flex flex-col lg:flex-row gap-6">
          {/* Calendar */}
          <div className={`${showTodayBookings ? 'lg:w-2/3' : 'w-full'} transition-all duration-300`}>
            <Card className="overflow-hidden border-gray-200 shadow-md">
              <CardContent className="p-4">
                <div style={{ height: '600px' }}>
                  <Calendar
                    localizer={localizer}
                    events={events}
                    startAccessor="start"
                    endAccessor="end"
                    style={{ height: '100%' }}
                    eventPropGetter={eventStyleGetter}
                    components={{
                      event: CustomEvent
                    }}
                    views={[Views.MONTH, Views.WEEK, Views.DAY]}
                    defaultView={Views.MONTH}
                    popup
                    showMultiDayTimes
                  />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Today Bookings Sidebar */}
          {showTodayBookings && (
            <div className="lg:w-1/3">
              <Card className="border-gray-200 shadow-md">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2">
                    <CalendarDays className="w-5 h-5 text-blue-600" />
                    Today's Bookings
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {getTodayBookings().length === 0 ? (
                    <div className="text-center py-8 text-gray-500">
                      <CalendarDays className="w-12 h-12 mx-auto mb-3 opacity-50" />
                      <p>No bookings for today</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {getTodayBookings().map(booking => (
                        <div key={booking.id} className="p-3 border rounded-lg">
                          <div className="flex items-center justify-between mb-2">
                            <h4 className="font-semibold">{booking.property_name}</h4>
                            <Badge variant={booking.status === 'booked' ? 'default' : 'secondary'}>
                              {booking.status}
                            </Badge>
                          </div>
                          <p className="text-sm text-gray-600">{booking.customer_name}</p>
                          <p className="text-sm text-green-600 font-medium">₹{booking.rate}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ImprovedBookingCalendar;