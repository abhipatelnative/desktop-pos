import React from 'react';
import { Bell, BellOff, AlertCircle } from 'lucide-react';
import { useNotificationContext } from './NotificationProvider';

export const NotificationStatus: React.FC = () => {
  const { permission, requestPermission, isSupported } = useNotificationContext();

  if (!isSupported) {
    return (
      <div className="flex items-center gap-2 text-sm text-slate-500">
        <BellOff className="w-4 h-4" />
        <span>Notifications not supported</span>
      </div>
    );
  }

  const handleEnableNotifications = async () => {
    await requestPermission();
  };

  return (
    <div className="flex items-center gap-2">
      {permission === 'granted' ? (
        <div className="flex items-center gap-2 text-sm text-green-600">
          {/* <Bell className="w-4 h-4" /> */}
          {/* <span>Notifications enabled</span> */}
        </div>
      ) : permission === 'denied' ? (
        <div className="flex items-center gap-2 text-sm text-red-600">
          <BellOff className="w-4 h-4" />
          <span>Notifications blocked</span>
        </div>
      ) : (
        <button
          onClick={handleEnableNotifications}
          className="flex items-center gap-2 text-sm text-amber-600 hover:text-amber-700 transition-colors"
        >
          <AlertCircle className="w-4 h-4" />
          <span>Enable notifications</span>
        </button>
      )}
    </div>
  );
};