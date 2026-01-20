import React from 'react';
import { RadioIcon as Radio, Clock, Check, AlertCircle } from 'lucide-react';
import { useSync } from '../context/syncContext';

interface SyncStatusIndicatorProps {
  playlistId: string;
}

const SyncStatusIndicator: React.FC<SyncStatusIndicatorProps> = ({ playlistId }) => {
  const { syncState } = useSync();

  const getSyncStatus = () => {
    if (!syncState.isActive) {
      return { 
        icon: AlertCircle, 
        text: 'Sync disabled', 
        className: 'text-muted-foreground',
        description: 'YouTube sync is not active'
      };
    }

    if (syncState.currentVideo) {
      if (syncState.currentVideo.playlistId === playlistId) {
        return { 
          icon: Check, 
          text: 'Synced', 
          className: 'text-green-600',
          description: `Currently playing: ${syncState.currentVideo.videoId}`
        };
      } else {
        return { 
          icon: Clock, 
          text: 'Other playlist', 
          className: 'text-yellow-600',
          description: 'Playing from a different playlist'
        };
      }
    }

    const timeSinceUpdate = syncState.lastUpdate ? Date.now() - syncState.lastUpdate : null;
    if (timeSinceUpdate && timeSinceUpdate > 10000) {
      return { 
        icon: Clock, 
        text: 'Waiting', 
        className: 'text-muted-foreground',
        description: 'Waiting for YouTube activity'
      };
    }

    return { 
      icon: Radio, 
      text: 'Listening', 
      className: 'text-blue-600 animate-pulse',
      description: 'Monitoring YouTube for playlist activity'
    };
  };

  const status = getSyncStatus();
  const StatusIcon = status.icon;

  return (
    <div className="flex items-center gap-2 text-xs">
      <StatusIcon className={`h-3 w-3 ${status.className}`} />
      <span className={status.className}>{status.text}</span>
    </div>
  );
};

export default SyncStatusIndicator;