import authService from './authService';

// Define types for our YouTube service
export interface YouTubePlaylist {
  id: string;
  title: string;
  description: string;
  thumbnailUrl?: string;
  videoCount: number;
  publishedAt: string; // ISO 8601 datetime when playlist was created
  lastModifiedAt?: string; // Will be populated with most recent item addition
}

export interface YouTubeVideo {
  id: string;
  playlistItemId?: string;
  title: string;
  thumbnailUrl?: string;
  position: number;
}

// Rate limiting and retry configuration
interface RateLimitConfig {
  maxRetries: number;
  baseDelayMs: number;
  maxDelayMs: number;
  backoffMultiplier: number;
}

interface ApiCallMetrics {
  lastCallTime: number;
  callCount: number;
  resetTime: number;
}

// YouTube API response types
interface YouTubeApiPlaylistItem {
  id: string;
  snippet: {
    title: string;
    description: string;
    publishedAt: string;
    thumbnails?: {
      default?: { url: string };
    };
  };
  contentDetails: {
    itemCount: number;
  };
}

interface YouTubeApiVideoItem {
  id: string;
  snippet: {
    title: string;
    publishedAt: string;
    thumbnails?: {
      medium?: { url: string };
    };
  };
  contentDetails: {
    videoId: string;
  };
}

class YouTubeService {
  private static instance: YouTubeService;
  private baseUrl = 'https://www.googleapis.com/youtube/v3';
  
  // Rate limiting configuration
  private rateLimitConfig: RateLimitConfig = {
    maxRetries: 3,
    baseDelayMs: 1000,
    maxDelayMs: 30000,
    backoffMultiplier: 2
  };
  
  // API call tracking for rate limiting
  private apiMetrics: ApiCallMetrics = {
    lastCallTime: 0,
    callCount: 0,
    resetTime: Date.now() + 60000 // Reset every minute
  };
  
  // Minimum delay between API calls (YouTube API allows 100 requests per 100 seconds)
  private minApiDelay = 1000; // 1 second between calls

  private constructor() {}

  static getInstance(): YouTubeService {
    if (!YouTubeService.instance) {
      YouTubeService.instance = new YouTubeService();
    }
    return YouTubeService.instance;
  }

  // Rate limiting helper - ensures minimum delay between API calls
  private async enforceRateLimit(): Promise<void> {
    const now = Date.now();
    
    // Reset metrics if time window has passed
    if (now > this.apiMetrics.resetTime) {
      this.apiMetrics.callCount = 0;
      this.apiMetrics.resetTime = now + 60000;
    }
    
    // Calculate required delay based on last call
    const timeSinceLastCall = now - this.apiMetrics.lastCallTime;
    const requiredDelay = Math.max(0, this.minApiDelay - timeSinceLastCall);
    
    if (requiredDelay > 0) {
      await new Promise(resolve => setTimeout(resolve, requiredDelay));
    }
    
    // Update metrics
    this.apiMetrics.lastCallTime = Date.now();
    this.apiMetrics.callCount++;
  }

  // Enhanced fetch with exponential backoff retry logic
  private async fetchWithRetry(url: string, options: RequestInit, retryCount = 0): Promise<Response> {
    await this.enforceRateLimit();
    
    try {
      const response = await fetch(url, options);
      
      // If successful or client error (4xx), return response
      if (response.ok || (response.status >= 400 && response.status < 500)) {
        return response;
      }
      
      // For server errors (5xx) or rate limit errors (429), retry with backoff
      if ((response.status >= 500 || response.status === 429) && retryCount < this.rateLimitConfig.maxRetries) {
        const delay = Math.min(
          this.rateLimitConfig.baseDelayMs * Math.pow(this.rateLimitConfig.backoffMultiplier, retryCount),
          this.rateLimitConfig.maxDelayMs
        );
        
        console.warn(`API call failed with ${response.status}, retrying in ${delay}ms (attempt ${retryCount + 1}/${this.rateLimitConfig.maxRetries})`);
        
        await new Promise(resolve => setTimeout(resolve, delay));
        return this.fetchWithRetry(url, options, retryCount + 1);
      }
      
      return response;
    } catch (error) {
      // For network errors, retry with exponential backoff
      if (retryCount < this.rateLimitConfig.maxRetries) {
        const delay = Math.min(
          this.rateLimitConfig.baseDelayMs * Math.pow(this.rateLimitConfig.backoffMultiplier, retryCount),
          this.rateLimitConfig.maxDelayMs
        );
        
        console.warn(`Network error occurred, retrying in ${delay}ms (attempt ${retryCount + 1}/${this.rateLimitConfig.maxRetries}):`, error);
        
        await new Promise(resolve => setTimeout(resolve, delay));
        return this.fetchWithRetry(url, options, retryCount + 1);
      }
      
      throw error;
    }
  }

  // Sanitize error messages to prevent information disclosure
  private sanitizeError(error: unknown, context: string): Error {
    const baseMessage = `${context} failed`;
    
    const errorMessage = error instanceof Error ? error.message : String(error);
    
    if (errorMessage.includes('401') || errorMessage.includes('unauthorized')) {
      return new Error(`${baseMessage}: Authentication required`);
    }
    
    if (errorMessage.includes('403') || errorMessage.includes('forbidden')) {
      return new Error(`${baseMessage}: Permission denied`);
    }
    
    if (errorMessage.includes('404') || errorMessage.includes('not found')) {
      return new Error(`${baseMessage}: Resource not found`);
    }
    
    if (errorMessage.includes('429') || errorMessage.includes('rate limit')) {
      return new Error(`${baseMessage}: Service temporarily unavailable`);
    }
    
    if (errorMessage.includes('500') || errorMessage.includes('internal server')) {
      return new Error(`${baseMessage}: Service temporarily unavailable`);
    }
    
    // For unknown errors, provide generic message
    return new Error(`${baseMessage}: Please try again later`);
  }

  // Fetch user's playlists with real last activity data
  async fetchPlaylists(): Promise<YouTubePlaylist[]> {
    try {
      const token = await authService.getToken();
      if (!token) {
        throw new Error('Authentication required');
      }

      const response = await this.fetchWithRetry(
        `${this.baseUrl}/playlists?part=snippet,contentDetails&mine=true&maxResults=50`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      
      // Map playlists and get their last activity
      const playlistsWithActivity = await Promise.all(
        data.items.map(async (item: YouTubeApiPlaylistItem) => {
          const playlist = {
            id: item.id,
            title: item.snippet.title,
            description: item.snippet.description,
            thumbnailUrl: item.snippet.thumbnails?.default?.url,
            videoCount: item.contentDetails.itemCount,
            publishedAt: item.snippet.publishedAt,
            lastModifiedAt: item.snippet.publishedAt, // Default to creation date
          };

          // Get the most recent video addition date for non-empty playlists
          if (playlist.videoCount > 0) {
            try {
              const lastActivityDate = await this.getPlaylistLastActivity(playlist.id);
              if (lastActivityDate) {
                playlist.lastModifiedAt = lastActivityDate;
              }
            } catch (error) {
              console.warn(`Failed to get activity for playlist ${playlist.id}:`, error);
              // Keep the default publishedAt date
            }
          }

          return playlist;
        })
      );

      // Sort by last activity (most recent first)
      return playlistsWithActivity.sort((a: YouTubePlaylist, b: YouTubePlaylist) => {
        const dateA = new Date(a.lastModifiedAt || a.publishedAt).getTime();
        const dateB = new Date(b.lastModifiedAt || b.publishedAt).getTime();
        return dateB - dateA;
      });
    } catch (error) {
      console.error('Error fetching playlists:', error);
      throw this.sanitizeError(error, 'Fetch playlists');
    }
  }

  // Get the date of the most recently added video to a playlist
  private async getPlaylistLastActivity(playlistId: string): Promise<string | null> {
    try {
      const token = await authService.getToken();
      if (!token) {
        return null;
      }

      // Get the last few items to find the most recently added video
      // YouTube API returns items in playlist order, but we can check their publishedAt dates
      const response = await this.fetchWithRetry(
        `${this.baseUrl}/playlistItems?part=snippet&playlistId=${playlistId}&maxResults=5`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (!response.ok) {
        return null;
      }

      const data = await response.json();
      
      if (data.items && data.items.length > 0) {
        // Find the item with the most recent publishedAt date
        // This represents when the video was added to the playlist
        const mostRecentItem = data.items.reduce((latest: YouTubeApiVideoItem, current: YouTubeApiVideoItem) => {
          const latestDate = new Date(latest.snippet.publishedAt).getTime();
          const currentDate = new Date(current.snippet.publishedAt).getTime();
          return currentDate > latestDate ? current : latest;
        });

        return mostRecentItem.snippet.publishedAt;
      }

      return null;
    } catch (error) {
      console.error('Error getting playlist activity:', error);
      return null;
    }
  }

  // Fetch videos from a playlist
  async fetchPlaylistVideos(playlistId: string): Promise<YouTubeVideo[]> {
    try {
      const token = await authService.getToken();
      if (!token) {
        throw new Error('No authentication token available');
      }

      // Note: We need to add ID part to get the playlist item ID
      const response = await this.fetchWithRetry(
        `${this.baseUrl}/playlistItems?part=id,snippet,contentDetails&playlistId=${playlistId}&maxResults=50`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      
      
      
      const videos = data.items.map((item: YouTubeApiVideoItem, index: number) => {
        const video = {
          id: item.contentDetails.videoId,
          playlistItemId: item.id, // Store the playlist item ID for updates
          title: item.snippet.title,
          thumbnailUrl: item.snippet.thumbnails?.medium?.url,
          position: index,
        };
        
        if (!item.id) {
          console.warn('YouTube API item missing ID:', item);
        }
        
        return video;
      });
      
      
      return videos;
    } catch (error) {
      console.error('Error fetching playlist videos:', error);
      throw this.sanitizeError(error, 'Fetch playlist videos');
    }
  }

  // Update the position of a video in a playlist
  updateVideoPosition = async (playlistId: string, playlistItemId: string, videoId: string, newPosition: number): Promise<boolean> => {
    try {
      const token = await authService.getToken();
      if (!token) {
        throw new Error('No authentication token available');
      }

      const response = await this.fetchWithRetry(
        `${this.baseUrl}/playlistItems?part=snippet`,
        {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            id: playlistItemId,
            snippet: {
              playlistId: playlistId,
              resourceId: {
                kind: 'youtube#video',
                videoId: videoId,
              },
              position: newPosition,
            },
          }),
        }
      );

      if (!response.ok) {
        const error = await response.json().catch(() => ({ error: { message: 'Unknown error' } }));
        console.error('Failed to update video position:', error);
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      return true;
    } catch (error) {
      console.error('Error updating video position:', error);
      throw this.sanitizeError(error, 'Update video position');
    }
  }

  // Add a video to a playlist
  addVideoToPlaylist = async (playlistId: string, videoId: string, position?: number): Promise<boolean> => {
    try {
      const token = await authService.getToken();
      if (!token) {
        throw new Error('No authentication token available');
      }

      const body: {
        snippet: {
          playlistId: string;
          resourceId: {
            kind: string;
            videoId: string;
          };
          position?: number;
        };
      } = {
        snippet: {
          playlistId: playlistId,
          resourceId: {
            kind: 'youtube#video',
            videoId: videoId,
          },
        },
      };

      if (position !== undefined) {
        body.snippet.position = position;
      }

      const response = await this.fetchWithRetry(
        `${this.baseUrl}/playlistItems?part=snippet`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
        }
      );

      if (!response.ok) {
        const error = await response.json().catch(() => ({ error: { message: 'Unknown error' } }));
        console.error('Failed to add video to playlist:', error);
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      return true;
    } catch (error) {
      console.error('Error adding video to playlist:', error);
      throw this.sanitizeError(error, 'Add video to playlist');
    }
  }

  // Extract video ID from YouTube URL
  // Delete a video from a playlist
  deleteVideoFromPlaylist = async (playlistItemId: string): Promise<boolean> => {
    
    const token = await authService.getToken();
    if (!token) {
      throw new Error('Not authenticated');
    }

    try {
      // YouTube API v3 uses query parameter for DELETE
      const url = `${this.baseUrl}/playlistItems?id=${encodeURIComponent(playlistItemId)}`;
      
      const response = await this.fetchWithRetry(url, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/json',
          'Content-Type': 'application/json',
        },
      });


      if (response.status === 204 || response.status === 200) {
        return true;
      }

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: { message: 'Unknown error' } }));
        console.error('Delete error response:', errorData);
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      return true;
    } catch (error) {
      console.error('Error deleting video from playlist:', error);
      throw this.sanitizeError(error, 'Delete video from playlist');
    }
  };
  extractVideoId = (url: string): string | null => {
    const patterns = [
      /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([^&\n?#]+)/,
      /youtube\.com\/v\/([^&\n?#]+)/,
    ];

    for (const pattern of patterns) {
      const match = url.match(pattern);
      if (match && match[1]) {
        return match[1];
      }
    }

    return null;
  }
}

export default YouTubeService.getInstance();