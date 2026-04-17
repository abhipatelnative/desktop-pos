import { useEffect } from 'react';
import { useTabVisibility } from './useTabVisibility';

export const useSessionPersistence = (userRole: string) => {
  const isTabVisible = useTabVisibility();

  useEffect(() => {
    // Save state when tab becomes hidden
    if (!isTabVisible && userRole) {
      sessionStorage.setItem('app-state', JSON.stringify({
        userRole,
        timestamp: Date.now()
      }));
    }
  }, [isTabVisible, userRole]);

  useEffect(() => {
    // Restore state when tab becomes visible
    if (isTabVisible) {
      const savedState = sessionStorage.getItem('app-state');
      if (savedState) {
        try {
          const { timestamp } = JSON.parse(savedState);
          // Clear old state (older than 1 hour)
          if (Date.now() - timestamp > 3600000) {
            sessionStorage.removeItem('app-state');
          }
        } catch (error) {
          sessionStorage.removeItem('app-state');
        }
      }
    }
  }, [isTabVisible]);
};