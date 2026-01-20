// Define types for our storage service
export interface PlaylistData {
  id: string;
  performer?: string;
}

export interface VideoPerformerData {
  videoId: string;
  performer: string;
}

class StorageService {
  private static instance: StorageService;
  private dbName = 'YouTubePlaylistManager';
  private dbVersion = 2; // Bumped version to create performerData store
  private db: IDBDatabase | null = null;

  private constructor() {}

  static getInstance(): StorageService {
    if (!StorageService.instance) {
      StorageService.instance = new StorageService();
    }
    return StorageService.instance;
  }

  // Initialize the database
  async init(): Promise<void> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, this.dbVersion);

      request.onerror = () => {
        reject(new Error('Failed to open database'));
      };

      request.onsuccess = () => {
        this.db = request.result;
        resolve();
      };

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        
        // Create object stores
        if (!db.objectStoreNames.contains('playlists')) {
          const playlistStore = db.createObjectStore('playlists', { keyPath: 'id' });
          playlistStore.createIndex('id', 'id', { unique: true });
        }

        if (!db.objectStoreNames.contains('videos')) {
          const videoStore = db.createObjectStore('videos', { keyPath: 'videoId' });
          videoStore.createIndex('playlistId', 'playlistId', { unique: false });
          videoStore.createIndex('performer', 'performer', { unique: false });
        }

        if (!db.objectStoreNames.contains('performerData')) {
          const performerStore = db.createObjectStore('performerData', { keyPath: 'playlistId' });
          performerStore.createIndex('playlistId', 'playlistId', { unique: true });
        }
      };
    });
  }

  // Save playlist data
  async savePlaylistData(playlistId: string, videos: PlaylistData[]): Promise<void> {
    if (!this.db) {
      await this.init();
    }

    const transaction = this.db!.transaction(['videos'], 'readwrite');
    const store = transaction.objectStore('videos');

    // Clear existing data for this playlist
    const clearRequest = store.index('playlistId').openCursor(IDBKeyRange.only(playlistId));
    clearRequest.onsuccess = () => {
      const cursor = clearRequest.result;
      if (cursor) {
        cursor.delete();
        cursor.continue();
      }
    };

    // Save new data
    for (const video of videos) {
      store.put({ ...video, playlistId });
    }

    return new Promise((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  }

  // Get playlist data
  async getPlaylistData(playlistId: string): Promise<PlaylistData[]> {
    if (!this.db) {
      await this.init();
    }

    const transaction = this.db!.transaction(['videos'], 'readonly');
    const store = transaction.objectStore('videos');
    const index = store.index('playlistId');
    const request = index.getAll(IDBKeyRange.only(playlistId));

    return new Promise((resolve, reject) => {
      request.onsuccess = () => {
        resolve(request.result.map(item => ({
          id: item.id,
          performer: item.performer
        })));
      };
      request.onerror = () => {
        reject(request.error);
      };
    });
  }

  // Save selected playlist ID and update last used timestamp
  async saveSelectedPlaylistId(playlistId: string): Promise<void> {
    if (!this.db) {
      await this.init();
    }

    const transaction = this.db!.transaction(['playlists'], 'readwrite');
    const store = transaction.objectStore('playlists');
    
    // Save selected playlist
    store.put({ id: 'selected', playlistId });
    
    // Update last used timestamp for this playlist
    store.put({ id: `lastUsed_${playlistId}`, timestamp: Date.now() });

    return new Promise((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  }

  // Get selected playlist ID
  async getSelectedPlaylistId(): Promise<string | null> {
    if (!this.db) {
      await this.init();
    }

    const transaction = this.db!.transaction(['playlists'], 'readonly');
    const store = transaction.objectStore('playlists');
    const request = store.get('selected');

    return new Promise((resolve, reject) => {
      request.onsuccess = () => {
        resolve(request.result ? request.result.playlistId : null);
      };
      request.onerror = () => {
        reject(request.error);
      };
    });
  }

  // Save performer data for a video
  async savePerformerData(playlistId: string, videoId: string, performer: string): Promise<void> {
    
    if (!this.db) {
      await this.init();
    }

    const transaction = this.db!.transaction(['videos'], 'readwrite');
    const store = transaction.objectStore('videos');
    store.put({ videoId, performer, playlistId });

    return new Promise((resolve, reject) => {
      transaction.oncomplete = () => {
        resolve();
      };
      transaction.onerror = () => {
        console.error('StorageService: Failed to save performer data:', transaction.error);
        reject(transaction.error);
      };
    });
  }

  // Get performer data for all videos in a playlist
  async getPerformerData(playlistId: string): Promise<Record<string, string>> {
    
    if (!this.db) {
      await this.init();
    }

    const transaction = this.db!.transaction(['videos'], 'readonly');
    const store = transaction.objectStore('videos');
    const index = store.index('playlistId');
    const request = index.getAll(IDBKeyRange.only(playlistId));

    return new Promise((resolve, reject) => {
      request.onsuccess = () => {
        const result: Record<string, string> = {};
        request.result.forEach((item: any) => {
          if (item.performer) {
            result[item.videoId] = item.performer;
          }
        });
        resolve(result);
      };
      request.onerror = () => {
        console.error('StorageService: Failed to load performer data:', request.error);
        reject(request.error);
      };
    });
  }

  // Delete performer data for a video
  async deletePerformerData(playlistId: string, videoId: string): Promise<void> {
    await this.init();
    
    const transaction = this.db!.transaction(['performerData'], 'readwrite');
    const store = transaction.objectStore('performerData');
    
    // Try to get existing data for this playlist
    const key = playlistId;
    const request = store.get(key);
    
    return new Promise((resolve, reject) => {
      request.onsuccess = () => {
        const data = request.result || { playlistId, performers: {} };
        
        // Delete the performer for this video
        delete data.performers[videoId];
        
        // Save back to IndexedDB
        const putRequest = store.put(data);
        putRequest.onsuccess = () => resolve();
        putRequest.onerror = () => reject(putRequest.error);
      };
      
      request.onerror = () => reject(request.error);
    });
  }

  // Get all unique performers across all playlists
  async getAllPerformers(): Promise<string[]> {
    try {
      if (!this.db) {
        await this.init();
      }

      const transaction = this.db!.transaction(['videos'], 'readonly');
      const store = transaction.objectStore('videos');
      const request = store.getAll();

      return new Promise((resolve, reject) => {
        request.onsuccess = () => {
          const performers = new Set<string>();
          request.result.forEach((item: any) => {
            if (item.performer && item.performer.trim()) {
              performers.add(item.performer.trim());
            }
          });
          // Sort performers alphabetically
          resolve(Array.from(performers).sort());
        };
        request.onerror = () => {
          reject(new Error(`IndexedDB error: ${request.error?.message || 'Unknown error'}`));
        };
      });
    } catch (error) {
      console.error('StorageService.getAllPerformers: Error:', error);
      throw new Error(`Failed to get performers: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  // Get last used timestamps for playlists
  async getPlaylistLastUsedTimestamps(): Promise<Record<string, number>> {
    if (!this.db) {
      await this.init();
    }

    const transaction = this.db!.transaction(['playlists'], 'readonly');
    const store = transaction.objectStore('playlists');
    const request = store.getAll();

    return new Promise((resolve, reject) => {
      request.onsuccess = () => {
        const timestamps: Record<string, number> = {};
        request.result.forEach((item: any) => {
          if (item.id.startsWith('lastUsed_')) {
            const playlistId = item.id.replace('lastUsed_', '');
            timestamps[playlistId] = item.timestamp;
          }
        });
        resolve(timestamps);
      };
      request.onerror = () => {
        reject(request.error);
      };
    });
  }
}

export default StorageService.getInstance();