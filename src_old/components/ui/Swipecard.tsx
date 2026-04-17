import React, { useState, useEffect } from 'react';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Autoplay, Navigation } from 'swiper/modules';
import { supabase } from '@/integrations/supabase/client';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import 'swiper/css';
import 'swiper/css/navigation';

interface SwipeCard {
    id: string;
    title: string;
    description: string;
    image_url: string;
    display_order: number;
    is_active: boolean;
}

const SwipeCards = () => {
    const [cards, setCards] = useState<SwipeCard[]>([]);
    const [loading, setLoading] = useState(true);
    const [swiper, setSwiper] = useState<any>(null);

    useEffect(() => {
        fetchSwipeCards();
    }, []);

    const fetchSwipeCards = async () => {
        try {
            const { data, error } = await supabase
                .from('swipe_cards')
                .select('*')
                .eq('is_active', true)
                .order('display_order');

            if (error) throw error;
            setCards(data || []);
        } catch (error) {
            console.error('Error fetching swipe cards:', error);
            // Fallback to default images if database fails
            setCards([
                {
                    id: '1',
                    title: 'Default Image 1',
                    description: '',
                    image_url: '/hero1.png',
                    display_order: 1,
                    is_active: true
                },
                {
                    id: '2',
                    title: 'Default Image 2',
                    description: '',
                    image_url: '/hero2.jpg',
                    display_order: 2,
                    is_active: true
                }
            ]);
        } finally {
            setLoading(false);
        }
    };

    if (loading) {
        return (
            <div className="absolute inset-0 w-full h-full flex items-center justify-center bg-gray-900">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-white"></div>
            </div>
        );
    }

    return (
        <div className="absolute inset-0 w-full h-full">
            <Swiper
                modules={[Autoplay, Navigation]}
                onSwiper={setSwiper}
                autoplay={{
                    delay: 5000,
                    disableOnInteraction: false,
                }}
                loop={true}
                className="w-full h-full"
            >
                {cards.map((card) => (
                    <SwiperSlide key={card.id}>
                        <div className="relative w-full h-full">
                            <img
                                src={card.image_url}
                                alt={card.title}
                                className="w-full h-full object-cover"
                            />
                        </div>
                    </SwiperSlide>
                ))}
            </Swiper>
            
            {/* Navigation Buttons */}
            <button 
                onClick={() => swiper?.slidePrev()}
                className="absolute left-4 top-1/2 -translate-y-1/2 z-30 w-12 h-12 bg-white/20 backdrop-blur-sm rounded-full flex items-center justify-center text-white hover:bg-white/30 transition-all duration-200"
            >
                <ChevronLeft className="w-6 h-6" />
            </button>
            <button 
                onClick={() => swiper?.slideNext()}
                className="absolute right-4 top-1/2 -translate-y-1/2 z-30 w-12 h-12 bg-white/20 backdrop-blur-sm rounded-full flex items-center justify-center text-white hover:bg-white/30 transition-all duration-200"
            >
                <ChevronRight className="w-6 h-6" />
            </button>
        </div>
    );
};

export default SwipeCards;