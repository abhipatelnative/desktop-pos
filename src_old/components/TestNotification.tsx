import React from 'react';
import { Button } from '@/components/ui/button';
import { useNotifications } from '@/hooks/useNotifications';

export const TestNotification: React.FC = () => {
  const { showNotification, permission } = useNotifications();

  const handleTestNotification = () => {
    if (permission === 'granted') {
      showNotification({
        title: '🧪 Test Notification',
        body: 'This is a test notification to verify the system is working!',
        tag: 'test-notification',
      });
    } else {
      alert('Please enable notifications first');
    }
  };

  return (
    <Button 
      onClick={handleTestNotification}
      variant="outline"
      size="sm"
      disabled={permission !== 'granted'}
    >
      Test Notification
    </Button>
  );
};