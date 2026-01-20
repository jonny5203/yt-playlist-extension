import React, { useState, useEffect, useCallback } from 'react';
import { Loader2, Play, Music2 } from 'lucide-react';
import youtubeService from '../services/youtubeService';
import storageService from '../services/storageService';
import playbackService from '../services/playbackService';
import type { YouTubeVideo } from '../services/youtubeService';
import SearchInput from './SearchInput';
import PerformerSelect from './PerformerSelect';
import { diacriticInsensitiveIncludes } from '../utils/searchUtils';
import { useSync } from '../context/syncContext';
import SyncStatusIndicator from './SyncStatusIndicator';

interface PlaylistViewProps {
  playlistId: string;
}

const PlaylistView: React.FC<PlaylistViewProps> = ({ playlistId }) => {
  const { syncState } = useSync();
  const [videos, setVideos] = useState<YouTubeVideo[]>([]);
  const [performerData, setPerformerData] = useState<Record<string, string>>({});
  const [filteredVideos, setFilteredVideos] = useState<YouTubeVideo[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [currentVideoId, setCurrentVideoId] = useState<string | null>(null);

  const filterVideos = useCallback(() => {
    if (!searchTerm) {
      setFilteredVideos(videos);
      return;
    }

    const filtered = videos.filter(video => {
      const titleMatch = diacriticInsensitiveIncludes(video.title, searchTerm);
      const performerMatch = performerData[video.id] && 
        diacriticInsensitiveIncludes(performerData[video.id], searchTerm);
      return titleMatch || performerMatch;
    });

    setFilteredVideos(filtered);
  }, [videos, performerData, searchTerm]);

  useEffect(() => {
    if (playlistId) {
      fetchPlaylistVideos(playlistId);
      fetchPerformerData(playlistId);
    }
  }, [playlistId]);

  useEffect(() => {
    filterVideos();
  }, [filterVideos]);

  // Update current video based on sync data
  useEffect(() => {
    const current = syncState.currentVideo;

    if (current) {
      if (current.playlistId === playlistId) {
        setCurrentVideoId(current.videoId);
        return;
      }

      const videoInPlaylist = !current.playlistId && videos.some(video => video.id === current.videoId);
      if (videoInPlaylist) {
        setCurrentVideoId(current.videoId);
        return;
      }
    }

    if (!current) {
      setCurrentVideoId(null);
    } else if (current.playlistId !== playlistId) {
      setCurrentVideoId(null);
    }
  }, [syncState.currentVideo, playlistId, videos]);

  // Scroll to current video when it changes
  useEffect(() => {
    if (currentVideoId && videos.length > 0) {
      const currentVideoIndex = filteredVideos.findIndex(v => v.id === currentVideoId);
      if (currentVideoIndex !== -1) {
        setTimeout(() => {
          const videoElement = document.querySelector(`[data-video-id="${currentVideoId}"]`);
          if (videoElement) {
            videoElement.scrollIntoView({ 
              behavior: 'smooth', 
              block: 'center' 
            });
          }
        }, 100);
      }
    }
  }, [currentVideoId, filteredVideos, videos.length]);

  const fetchPlaylistVideos = async (id: string) => {
    try {
      setLoading(true);
      setError(null);
      
      const fetchedVideos = await youtubeService.fetchPlaylistVideos(id);
      setVideos(fetchedVideos);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch playlist videos');
      console.error('Error fetching playlist videos:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchPerformerData = async (id: string) => {
    try {
      const data = await storageService.getPerformerData(id);
      setPerformerData(data);
    } catch (err) {
      console.error('Error fetching performer data:', err);
    }
  };

  const handleVideoClick = async (videoId: string) => {
    // Use playback service to play video in same tab for playlist
    await playbackService.playVideo(videoId, playlistId);
  };

  const handlePerformerChange = async (videoId: string, performer: string) => {
    try {
      setPerformerData(prev => ({ ...prev, [videoId]: performer }));
      await storageService.savePerformerData(playlistId, videoId, performer);
    } catch (err) {
      console.error('PlaylistView: Error saving performer data:', err);
    }
  };

  const handleSearch = (term: string) => {
    setSearchTerm(term);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-4">
        <Loader2 className="h-4 w-4 animate-spin mr-2" />
        <span>Loading videos...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 bg-red-100 text-red-800 rounded-md">
        <p className="font-medium">Error loading videos</p>
        <p className="text-sm">{error}</p>
        <button 
          onClick={() => fetchPlaylistVideos(playlistId)}
          className="mt-2 text-sm underline"
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="mt-4">
      <div className="flex flex-col gap-1 mb-4">
        <SyncStatusIndicator playlistId={playlistId} />
      </div>
      <div className="mb-4">
        <SearchInput onSearch={handleSearch} placeholder="Search by title or performer..." />
      </div>
      <div className="space-y-3" style={{ maxHeight: 'calc(100vh - 400px)', overflowY: 'auto' }}>
        {filteredVideos.length === 0 && searchTerm ? (
          <div className="text-center py-6 text-muted-foreground text-lg">
            No videos found matching "{searchTerm}"
          </div>
        ) : (
          filteredVideos.map((video) => (
            <div 
              key={video.id}
              data-video-id={video.id}
              className={`group relative flex items-center gap-4 p-4 rounded-lg border transition-all duration-200 ${
                currentVideoId === video.id 
                  ? 'bg-primary/10 border-primary shadow-md' 
                  : 'hover:bg-accent/50 hover:shadow-sm border-border'
              }`}
            >
              {currentVideoId === video.id && (
                <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary rounded-l-lg" />
              )}
              
              <div className="relative flex-shrink-0">
                {video.thumbnailUrl && (
                  <img 
                    src={video.thumbnailUrl} 
                    alt={video.title} 
                    className="w-32 h-20 object-cover rounded-md cursor-pointer group-hover:scale-105 transition-transform"
                    onClick={() => handleVideoClick(video.id)}
                  />
                )}
                <button
                  onClick={() => handleVideoClick(video.id)}
                  className="absolute inset-0 flex items-center justify-center bg-black/0 hover:bg-black/40 transition-colors rounded-md"
                >
                  <Play className={`h-10 w-10 text-white opacity-0 group-hover:opacity-100 transition-opacity ${
                    currentVideoId === video.id ? 'opacity-100' : ''
                  }`} fill="white" />
                </button>
              </div>
              
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <h4 
                    className="text-lg font-medium line-clamp-2 cursor-pointer hover:text-primary transition-colors"
                    onClick={() => handleVideoClick(video.id)}
                  >
                    {video.title}
                  </h4>
                  {currentVideoId === video.id && (
                    <div className="flex items-center gap-1 text-primary animate-pulse">
                      <Music2 className="h-4 w-4" />
                      <span className="text-xs font-medium">Now Playing</span>
                    </div>
                  )}
                </div>
                <div className="mt-2">
                  <PerformerSelect
                    value={performerData[video.id] || ''}
                    onChange={(performer) => handlePerformerChange(video.id, performer)}
                    placeholder="Add performer name..."
                    className="text-lg h-11 bg-background/80 border border-border/60 rounded-md px-3 py-2 font-medium text-foreground"
                  />
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default PlaylistView;
