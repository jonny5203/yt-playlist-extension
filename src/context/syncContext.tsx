import React, { createContext, useContext, useEffect, useState } from 'react';

export interface SyncData {
  videoId: string;
  playlistId: string | null;
  index: number | null;
  timestamp: number;
}

interface SyncState {
  currentVideo: SyncData | null;
  isActive: boolean;
  lastUpdate: number | null;
}

interface SyncContextType {
  syncState: SyncState;
  startSync: () => void;
  stopSync: () => void;
  getCurrentVideo: () => Promise<SyncData | null>;
}

const SyncContext = createContext<SyncContextType | undefined>(undefined);

export const SyncProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [syncState, setSyncState] = useState<SyncState>({
    currentVideo: null,
    isActive: false,
    lastUpdate: null
  });

  useEffect(() => {
    const handleMessage = (message: { type: string; data?: SyncData }) => {
      if (message.type === 'YOUTUBE_SYNC_UPDATE') {
        setSyncState(prev => ({
          ...prev,
          currentVideo: message.data || null,
          lastUpdate: Date.now()
        }));
      } else if (message.type === 'YOUTUBE_SYNC_CLEAR') {
        setSyncState(prev => ({
          ...prev,
          currentVideo: null,
          lastUpdate: Date.now()
        }));
      }
    };

    // Listen for messages from background script
    chrome.runtime.onMessage.addListener(handleMessage);

    // Start sync on mount
    startSync();

    return () => {
      chrome.runtime.onMessage.removeListener(handleMessage);
    };
  }, []);

  const startSync = () => {
    chrome.runtime.sendMessage({ type: 'START_YOUTUBE_SYNC' }, (response) => {
      if (response?.success) {
        setSyncState(prev => ({ ...prev, isActive: true }));
      }
    });
  };

  const stopSync = () => {
    chrome.runtime.sendMessage({ type: 'STOP_YOUTUBE_SYNC' }, (response) => {
      if (response?.success) {
        setSyncState(prev => ({ 
          ...prev, 
          isActive: false,
          currentVideo: null
        }));
      }
    });
  };

  const getCurrentVideo = (): Promise<SyncData | null> => {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage({ type: 'GET_CURRENT_YOUTUBE_TAB' }, (response) => {
        resolve(response?.data || null);
      });
    });
  };

  return (
    <SyncContext.Provider value={{ syncState, startSync, stopSync, getCurrentVideo }}>
      {children}
    </SyncContext.Provider>
  );
};

export const useSync = (): SyncContextType => {
  const context = useContext(SyncContext);
  if (context === undefined) {
    throw new Error('useSync must be used within a SyncProvider');
  }
  return context;
};

export default SyncContext;