import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';

interface SettingsData {
  // Contact Info
  phone_primary?: string;
  phone_secondary?: string;
  email_primary?: string;
  email_secondary?: string;
  address_full?: string;
  address_city?: string;
  address_state?: string;
  address_pincode?: string;
  business_hours?: string;
  map_embed_url?: string;
  
  // Company Info
  company_name?: string;
  company_tagline?: string;
  company_description?: string;
  company_established?: string;
  company_license?: string;
  company_gst?: string;
  company_logo?: string;
  
  // Social Media
  social_facebook?: string;
  social_instagram?: string;
  social_twitter?: string;
  social_linkedin?: string;
  social_youtube?: string;
  social_whatsapp?: string;
  
  // SEO
  meta_title?: string;
  meta_description?: string;
  meta_keywords?: string;
  
  // Forms
  contact_form_title?: string;
  contact_form_subtitle?: string;
  contact_success_message?: string;
}

export const useCompanySettings = () => {
  const [settings, setSettings] = useState<SettingsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchCompanySettings();
  }, []);

  const fetchCompanySettings = async () => {
    try {
      const { data, error } = await supabase
        .from('company_settings')
        .select('setting_key, setting_value')
        .eq('is_active', true)
        .eq('is_deleted', false);

      if (error) throw error;
      
      // Convert key-value pairs to object
      const settingsObj: SettingsData = {};
      data?.forEach((item) => {
        settingsObj[item.setting_key as keyof SettingsData] = item.setting_value;
      });
      
      setSettings(settingsObj);
    } catch (err: any) {
      setError(err.message);
      console.error('Error fetching company settings:', err);
    } finally {
      setLoading(false);
    }
  };

  return { settings, loading, error, refetch: fetchCompanySettings };
};