import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useFeatureFlags } from '@/hooks/useFeatureFlags';
import { FEATURE_FLAGS } from '@/utils/featureFlags';
import LeadsModal from '@/components/LeadsModal';
import { motion } from 'framer-motion';
import {
  Calendar,
  Image,
  Wifi,
  Snowflake,
  Tv2,
  CupSoda,
  Coffee,
  BedDouble,
  ShowerHead,
  CheckCircle2,
  Building2,
  Sparkles,
  Bath
} from 'lucide-react';

interface Property {
  id: string;
  name: string;
  description?: string;
  images?: string[];
  type: string;
  category: string;
  star_rating: number;
  is_active: boolean;
}

const iconMap: { [key: string]: React.ComponentType<any> } = {
  'WiFi': Wifi,
  'AC': Snowflake,
  'Smart TV': Tv2,
  'Minibar': CupSoda,
  'Tea/Coffee': Coffee,
  'King Bed': BedDouble,
  'Rain Shower': ShowerHead,
  'Butler Service': CheckCircle2,
  'Lounge': Building2,
  'Luxury Linen': Sparkles,
  'Soaking Tub': Bath
};

export const RoomsShowcase: React.FC = () => {
  const navigate = useNavigate();
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedProperty, setSelectedProperty] = useState('');
  const { isEnabled } = useFeatureFlags();

  const checkOnlineBookingEnabled = (propertyId: string) => {
    // 1. Check global feature flag first
    if (!isEnabled(FEATURE_FLAGS.ONLINE_RESERVATIONS)) return false;

    // 2. We need to know if this property has a master and its setting
    // The properties in this component don't have master_properties joined yet in fetchProperties
    const prop = properties.find(p => p.id === propertyId) as any;
    if (prop?.master_properties) {
      return prop.master_properties.is_online_booking_available;
    }
    return true;
  };

  const handleBookNow = (propertyId: string) => {
    if (checkOnlineBookingEnabled(propertyId)) {
      navigate(`/property/${propertyId}`);
    } else {
      setSelectedProperty(properties.find(p => p.id === propertyId)?.name || '');
      setIsModalOpen(true);
    }
  };

  useEffect(() => {
    fetchProperties();
  }, []);

  const fetchProperties = async () => {
    try {
      const { data, error } = await supabase
        .from('properties_admin')
        .select('*, master_properties(id, is_online_booking_available)')
        .eq('is_active', true)
        .eq('is_deleted', false)
        .order('created_at', { ascending: false })
        .limit(3);

      if (error) throw error;
      setProperties(data || []);
    } catch (error) {
      console.error('Error fetching properties:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <section className="bg-slate-50">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16">
          <div className="animate-pulse">
            <div className="h-8 bg-slate-200 rounded w-64 mb-8"></div>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
              {[1, 2, 3].map((i) => (
                <div key={i} className="bg-white rounded-2xl h-80"></div>
              ))}
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="bg-slate-50">
      <motion.div
        initial={{ opacity: 0, y: 50 }}
        whileInView={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, ease: "easeOut" }}
        viewport={{ once: true }}
        className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16"
      >
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.2, ease: "easeOut" }}
          viewport={{ once: true }}
          className="flex flex-col sm:flex-row items-start sm:items-end justify-between gap-3 sm:gap-4"
        >
          <div>
            <h2 className="text-2xl sm:text-3xl lg:text-4xl tracking-tight text-emerald-950 font-semibold" style={{ fontFamily: "'Cormorant Garamond', serif" }}>
              Meadow De Jalsa
            </h2>
            <p className="text-sm sm:text-base text-slate-600 mt-1">Choose your perfect stay with immersive visuals and amenities.</p>
          </div>
          <motion.div
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
          >
            <Link to="/properties" className="px-3 sm:px-4 py-1.5 sm:py-2 rounded-full text-xs sm:text-[13px] ring-1 ring-slate-200 hover:ring-emerald-300 transition">
              View All
            </Link>
          </motion.div>
        </motion.div>

        <div className="mt-6 sm:mt-8 grid grid-cols-1 sm:grid-cols-2 laptop-sm:grid-cols-3 gap-4 sm:gap-5">
          {properties.map((property, index) => (
            <motion.div
              key={property.id}
              initial={{ opacity: 0, y: 40, scale: 0.9 }}
              whileInView={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.6, delay: index * 0.15, ease: "easeOut" }}
              viewport={{ once: true }}
              whileHover={{ y: -8, scale: 1.02 }}
              className="bg-white rounded-2xl overflow-hidden ring-1 ring-slate-200 hover:ring-emerald-300 hover:shadow-lg transition-all duration-300 h-[30rem] group"
            >
              <div className="relative h-80 overflow-hidden">
                <motion.img
                  whileHover={{ scale: 1.05 }}
                  transition={{ duration: 0.3 }}
                  src={property.images?.[0] || 'https://images.unsplash.com/photo-1562790351-d273a961e0e9?q=80&w=1600&auto=format&fit=crop'}
                  className="w-full h-full object-cover"
                  alt={property.name}
                />
              </div>

              <div className="p-4 flex flex-col justify-between">
                <div className="text-center mb-3">
                  <h3 className="text-lg font-semibold text-emerald-950 line-clamp-2">{property.name}</h3>
                </div>

                <div className="text-center">
                  <button
                    onClick={() => handleBookNow(property.id)}
                    className="w-full px-4 py-2 rounded-full text-sm text-white bg-emerald-900 hover:bg-emerald-800 transition"
                  >
                    Book Now
                  </button>
                </div>
              </div>
            </motion.div>
          ))}
        </div>

        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.8, ease: "easeOut" }}
          viewport={{ once: true }}
          className="mt-6 sm:mt-8 flex items-center justify-center"
        >
          <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
            <Link to="/properties" className="inline-flex items-center gap-2 rounded-full px-4 sm:px-5 py-2 sm:py-2.5 text-xs sm:text-[14px] text-emerald-950 font-medium ring-1 ring-slate-300 hover:ring-emerald-300 hover:bg-emerald-50 transition">
              View All Properties
            </Link>
          </motion.div>
        </motion.div>
      </motion.div>

      <LeadsModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        propertyTitle={selectedProperty}
      />
    </section>
  );
};

export default RoomsShowcase;