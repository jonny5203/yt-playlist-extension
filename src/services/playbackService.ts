// Service to manage YouTube playback and tab management
class PlaybackService {
  private static instance: PlaybackService | null = null;
  private currentPlaylistTabId: number | null = null;
  private currentPlaylistId: string | null = null; // Tracks current playlist for state management
  private currentVideoId: string | null = null;
  private listeners: Array<(videoId: string | null) => void> = [];

  private constructor() {
    // Listen for tab updates to track when videos change
    chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
      if (tabId === this.currentPlaylistTabId && changeInfo.url) {
        this.updateCurrentVideo(changeInfo.url);
      }
    });

    // Listen for tab removal to clear state
    chrome.tabs.onRemoved.addListener((tabId) => {
      if (tabId === this.currentPlaylistTabId) {
        this.currentPlaylistTabId = null;
        this.currentPlaylistId = null;
        this.setCurrentVideo(null);
      }
    });
  }

  static getInstance(): PlaybackService {
    if (!PlaybackService.instance) {
      PlaybackService.instance = new PlaybackService();
    }
    return PlaybackService.instance;
  }

  // Parse video ID from YouTube URL
  private parseVideoId(url: string): string | null {
    try {
      const urlObj = new URL(url);
      if (urlObj.hostname.includes('youtube.com')) {
        return urlObj.searchParams.get('v');
      }
    } catch {
      return null;
    }
    return null;
  }

  // Update current video based on URL change
  private updateCurrentVideo(url: string) {
    const videoId = this.parseVideoId(url);
    if (videoId) {
      this.setCurrentVideo(videoId);
    }
  }

  // Set current playing video and notify listeners
  private setCurrentVideo(videoId: string | null) {
    this.currentVideoId = videoId;
    this.listeners.forEach(listener => listener(videoId));
  }

  // Subscribe to current video changes
  onCurrentVideoChange(callback: (videoId: string | null) => void): () => void {
    this.listeners.push(callback);
    // Immediately call with current state
    callback(this.currentVideoId);
    
    // Return unsubscribe function
    return () => {
      const index = this.listeners.indexOf(callback);
      if (index > -1) {
        this.listeners.splice(index, 1);
      }
    };
  }

  // Get current playing video ID
  getCurrentVideo(): string | null {
    return this.currentVideoId;
  }

  // Play a video from a playlist
  async playVideo(videoId: string, playlistId: string): Promise<void> {
    const url = `https://www.youtube.com/watch?v=${videoId}`;
    
    
    try {
      // First, try to find any existing YouTube tab in the current window
      const currentWindow = await chrome.windows.getCurrent();
      const tabs = await chrome.tabs.query({ 
        windowId: currentWindow.id,
        url: ['*://www.youtube.com/*', '*://youtube.com/*']
      });
      
      // If we find any YouTube tab, use the first one (most likely to be active)
      if (tabs.length > 0) {
        const existingTab = tabs[0];
        
        // Update the existing tab
        await chrome.tabs.update(existingTab.id, { 
          url,
          active: true 
        });
        
        this.currentPlaylistTabId = existingTab.id ?? null;
        this.currentPlaylistId = playlistId;
        this.setCurrentVideo(videoId);
        return;
      }
      
      // If we have a tracked tab for this playlist, try to use it
      if (this.currentPlaylistTabId !== null) {
        try {
          // Check if tab still exists and update it
          await chrome.tabs.get(this.currentPlaylistTabId);
          
          // Tab exists, update it
          await chrome.tabs.update(this.currentPlaylistTabId, { 
            url,
            active: true 
          });
          
          this.currentPlaylistId = playlistId;
          this.setCurrentVideo(videoId);
          return;
        } catch {
          // Tab doesn't exist anymore, will create new one
          this.currentPlaylistTabId = null;
        }
      }

      // Only create new tab if no existing YouTube tab was found
      const tab = await chrome.tabs.create({ url, active: true });
      
      this.currentPlaylistTabId = tab.id ?? null;
      this.currentPlaylistId = playlistId;
      this.setCurrentVideo(videoId);
    } catch (error) {
      console.error('PlaybackService: Error playing video', error);
      // Fallback: create new tab
      const tab = await chrome.tabs.create({ url, active: true });
      this.currentPlaylistTabId = tab.id ?? null;
      this.currentPlaylistId = playlistId;
      this.setCurrentVideo(videoId);
    }
  }

  // Clear current playback state
  clearPlayback() {
    this.currentPlaylistTabId = null;
    this.currentPlaylistId = null;
    this.setCurrentVideo(null);
  }

  // Get current playlist ID for state tracking
  getCurrentPlaylistId(): string | null {
    return this.currentPlaylistId;
  }
}

export default PlaybackService.getInstance();
