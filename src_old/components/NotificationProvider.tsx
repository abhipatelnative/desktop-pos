import React, { createContext, useContext, useEffect, ReactNode } from 'react';
import { useNotifications } from '@/hooks/useNotifications';
import { supabase } from '@/integrations/supabase/client';

interface NotificationContextType {
  requestPermission: () => Promise<boolean>;
  permission: NotificationPermission;
  isSupported: boolean;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export const useNotificationContext = () => {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotificationContext must be used within NotificationProvider');
  }
  return context;
};

interface NotificationProviderProps {
  children: ReactNode;
  isAdminPanel?: boolean;
}

export const NotificationProvider: React.FC<NotificationProviderProps> = ({ 
  children, 
  isAdminPanel = false 
}) => {
  const { permission, requestPermission, showNotification, isSupported } = useNotifications();

  useEffect(() => {
    if (!isAdminPanel) return;

    // Request notification permission on admin panel load
    if (permission === 'default') {
      requestPermission();
    }

    // Subscribe to new leads
    const subscription = supabase
      .channel('leads_notifications')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'leads'
        },
        (payload) => {
          const lead = payload.new;
          
          showNotification({
            title: '🎉 New Booking Request!',
            body: `${lead.name} requested booking for ${lead.properties?.[0]?.name || 'property'}`,
            tag: `lead-${lead.id}`,
          });
        }
      )
      .subscribe();

    return () => {
      subscription.unsubscribe();
    };
  }, [isAdminPanel, permission, requestPermission, showNotification]);

  return (
    <NotificationContext.Provider value={{ requestPermission, permission, isSupported }}>
      {children}
    </NotificationContext.Provider>
  );
};