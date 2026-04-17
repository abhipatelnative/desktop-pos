import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';

export const useRoomMasterFlag = () => {
    const [isRoomMasterEnabled, setIsRoomMasterEnabled] = useState(false);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchFlag = async () => {
            try {
                const { data, error } = await supabase
                    .from('company_configuration')
                    .select('setting_value')
                    .eq('setting_key', 'room_master_enabled')
                    .single();

                if (error) {
                    console.error('Error fetching room master flag:', error);
                    setIsRoomMasterEnabled(false);
                } else {
                    // Convert string 'true'/'false' to boolean
                    setIsRoomMasterEnabled(data?.setting_value === 'true');
                }
            } catch (error) {
                console.error('Error fetching room master flag:', error);
                setIsRoomMasterEnabled(false);
            } finally {
                setLoading(false);
            }
        };

        fetchFlag();
    }, []);

    return { isRoomMasterEnabled, loading };
};