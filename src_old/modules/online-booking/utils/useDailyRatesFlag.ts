import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';

/**
 * When true: website booking uses daily_room_rates when available (current behavior).
 * When false: website booking uses only room type default price (ignores daily_room_rates).
 */
export const useDailyRatesFlag = () => {
    const [isDailyRatesEnabled, setIsDailyRatesEnabled] = useState(true);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchFlag = async () => {
            try {
                const { data, error } = await supabase
                    .from('company_configuration')
                    .select('setting_value')
                    .eq('setting_key', 'website_use_daily_room_rates')
                    .eq('is_active', true)
                    .maybeSingle();

                if (error) {
                    console.error('Error fetching website daily rates flag:', error);
                    setIsDailyRatesEnabled(true);
                } else {
                    setIsDailyRatesEnabled(data?.setting_value !== 'false');
                }
            } catch (error) {
                console.error('Error fetching website daily rates flag:', error);
                setIsDailyRatesEnabled(true);
            } finally {
                setLoading(false);
            }
        };

        fetchFlag();
    }, []);

    return { isDailyRatesEnabled, loading };
};
