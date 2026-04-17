import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { PartyPopper, Check } from 'lucide-react';
import { motion } from 'framer-motion';
import { supabase } from '@/integrations/supabase/client';
import { useFeatureFlags } from '@/hooks/useFeatureFlags';
import { FEATURE_FLAGS } from '@/utils/featureFlags';

interface EventPackage {
  id: string;
  title: string;
  description: string;
  capacity: string;
  features: string[];
  price: string;
  display_order: number;
  is_active: boolean;
}

const EventsSection: React.FC = () => {
  const [eventPackages, setEventPackages] = useState<EventPackage[]>([]);
  const [loading, setLoading] = useState(true);
  const { isEnabled } = useFeatureFlags();

  useEffect(() => {
    fetchEventPackages();
  }, []);

  const fetchEventPackages = async () => {
    try {
      const { data } = await supabase
        .from('event_packages')
        .select('*')
        .eq('is_active', true)
        .order('display_order');

      setEventPackages(data || []);
    } catch (error) {
      console.error('Error fetching event packages:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <section className="bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16">
          <div className="animate-pulse">
            <div className="h-8 bg-slate-200 rounded w-64 mx-auto mb-12"></div>
            <div className="grid md:grid-cols-2 gap-8">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-64 bg-slate-200 rounded-2xl"></div>
              ))}
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="bg-white">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16">
        <div className="text-center mb-12">
          <h2 className="text-3xl sm:text-4xl tracking-tight text-emerald-950 font-semibold" style={{ fontFamily: "'Cormorant Garamond', serif" }}>
            Memorable <span className="text-amber-600">Events</span> & Celebrations
          </h2>
          <p className="mt-3 text-slate-600 max-w-2xl mx-auto">
            Create unforgettable memories with our comprehensive event management and elegant venues
          </p>
        </div>
        
        <div className="grid md:grid-cols-2 gap-8">
          {eventPackages.map((event, index) => (
            <div 
              key={event.id} 
              className="bg-slate-50 rounded-2xl p-8 ring-1 ring-slate-200 hover:ring-emerald-300 hover:shadow-lg transition-all duration-300"
            >
              <div className="flex justify-between items-start mb-4">
                <h3 className="text-xl font-semibold text-emerald-950">{event.title}</h3>
                <div className="px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-[12px] font-medium">
                  {event.capacity}
                </div>
              </div>
              <p className="text-slate-600 mb-6">
                {event.description}
              </p>
              <div className="grid grid-cols-2 gap-3 mb-6">
                {event.features?.map((feature, idx) => (
                  <div 
                    key={idx} 
                    className="flex items-center gap-2 text-[13px] text-slate-700"
                  >
                    <Check className="w-3 h-3 text-emerald-700" />
                    <span>{feature}</span>
                  </div>
                ))}
              </div>
              <div className="pt-4 border-t border-slate-200">
                <p className="text-[14px] font-semibold text-emerald-900">{event.price}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="text-center mt-10">
          <div>
            {isEnabled(FEATURE_FLAGS.EVENT_BOOKING) ? (
              <Link to="/events" className="inline-flex items-center gap-2 rounded-full px-6 py-3 text-[14px] text-white bg-emerald-900 hover:bg-emerald-800 transition">
                <PartyPopper className="w-4 h-4" />
                Book Now
              </Link>
            ) : (
              <div className="inline-flex items-center gap-2 rounded-full px-6 py-3 text-[14px] text-slate-500 bg-slate-200 cursor-not-allowed">
                <PartyPopper className="w-4 h-4" />
                Coming Soon
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

export default EventsSection;