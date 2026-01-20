import React, { useState, useEffect, useRef, useCallback } from 'react';
import type { DragEvent } from 'react';
import { Loader2, Play, Music2, GripVertical } from 'lucide-react';
import youtubeService from '../services/youtubeService';
import storageService from '../services/storageService';
import playbackService from '../services/playbackService';
import type { YouTubeVideo } from '../services/youtubeService';
import SearchInput from './SearchInput';
import PerformerSelect from './PerformerSelect';
import { diacriticInsensitiveIncludes } from '../utils/searchUtils';
import { useAuth } from '../context/authContext';
import { useSync } from '../context/syncContext';
import SyncStatusIndicator from './SyncStatusIndicator';

interface DraggablePlaylistViewProps {
  playlistId: string;
}

const DraggablePlaylistView: React.FC<DraggablePlaylistViewProps> = ({ playlistId }) => {
  const { authState } = useAuth();
  const { syncState } = useSync();
  const [videos, setVideos] = useState<YouTubeVideo[]>([]);
  const [performerData, setPerformerData] = useState<Record<string, string>>({});
  const [filteredVideos, setFilteredVideos] = useState<YouTubeVideo[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [currentVideoId, setCurrentVideoId] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  
  // Drag state
  const [draggedVideo, setDraggedVideo] = useState<YouTubeVideo | null>(null);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [isDraggingExternal, setIsDraggingExternal] = useState(false);
  const [dropTargetIndex, setDropTargetIndex] = useState<number | null>(null);
  const [dropTargetType, setDropTargetType] = useState<'between' | 'swap' | null>(null);
  
  // Track internal drag with a unique ID
  const internalDragId = useRef<string | null>(null);

  useEffect(() => {
    if (playlistId) {
      fetchPlaylistVideos(playlistId);
      fetchPerformerData(playlistId);
    }
  }, [playlistId]);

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
    
    // Verify filtered videos retain playlistItemId
    const missingInFiltered = filtered.filter(v => !v.playlistItemId);
    if (missingInFiltered.length > 0) {
      console.warn('Filtered videos missing playlistItemId:', missingInFiltered);
    }

    setFilteredVideos(filtered);
  }, [videos, performerData, searchTerm]);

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
        // Find the video element and scroll it into view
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
      
      
      // Check if any video is missing playlistItemId
      const missingIds = fetchedVideos.filter(v => !v.playlistItemId);
      if (missingIds.length > 0) {
        console.warn('Videos missing playlistItemId:', missingIds);
      }
      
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
    await playbackService.playVideo(videoId, playlistId);
  };

  const handlePerformerChange = async (videoId: string, performer: string) => {
    try {
      setPerformerData(prev => ({ ...prev, [videoId]: performer }));
      await storageService.savePerformerData(playlistId, videoId, performer);
    } catch (err) {
      console.error('DraggablePlaylistView: Error saving performer data:', err);
    }
  };

  const handleSearch = (term: string) => {
    setSearchTerm(term);
  };

  // Extract YouTube video ID from various sources
  const extractVideoIdFromData = (data: string): string | null => {
    
    // First try direct URL extraction
    const videoId = youtubeService.extractVideoId(data);
    if (videoId) {
      return videoId;
    }
    
    // Try to find YouTube URLs in HTML content
    const urlMatches = data.match(/(?:https?:\/\/)?(?:www\.)?(?:youtube\.com|youtu\.be)\/[^\s<>"]+/gi);
    if (urlMatches && urlMatches.length > 0) {
      for (const url of urlMatches) {
        const id = youtubeService.extractVideoId(url);
        if (id) {
          return id;
        }
      }
    }
    
    // Check if it's a direct video ID (11 characters)
    const trimmed = data.trim();
    if (trimmed.match(/^[a-zA-Z0-9_-]{11}$/)) {
      return trimmed;
    }
    
    return null;
  };

  // Drag start - internal video
  const handleDragStart = (e: DragEvent<HTMLDivElement>, video: YouTubeVideo, filteredIndex: number) => {
    // Generate unique ID for this drag operation
    const dragId = `internal-${Date.now()}-${Math.random()}`;
    internalDragId.current = dragId;
    
    // Store the actual index in the full videos array
    const actualIndex = videos.findIndex(v => v.id === video.id);
    
    setDraggedVideo(video);
    setDraggedIndex(filteredIndex);  // Store filtered index for UI purposes
    
    e.dataTransfer.effectAllowed = 'move';
    // Set multiple data types for better compatibility
    e.dataTransfer.setData('text/plain', dragId);
    e.dataTransfer.setData('application/x-playlist-video', JSON.stringify({ 
      video, 
      filteredIndex, 
      actualIndex,
      dragId 
    }));
    
    // Make the dragged element semi-transparent
    const target = e.currentTarget;
    setTimeout(() => {
      target.style.opacity = '0.4';
    }, 0);
    
  };

  // Drag end - cleanup
  const handleDragEnd = (e: DragEvent<HTMLDivElement>) => {
    e.currentTarget.style.opacity = '1';
    
    internalDragId.current = null;
    setDraggedVideo(null);
    setDraggedIndex(null);
    setIsDraggingExternal(false);
    setDropTargetIndex(null);
    setDropTargetType(null);
  };

  // Drag enter - detect type of drag
  const handleDragEnter = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    
    // Check data transfer types to determine if it's external
    Array.from(e.dataTransfer.types);
    
    // If we have our internal drag ID, it's internal
    if (internalDragId.current) {
      return;
    }
    
    // Otherwise it's external
    setIsDraggingExternal(true);
  };

  // Drag leave
  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    // Check if we're really leaving the container
    const rect = e.currentTarget.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || 
        e.clientY < rect.top || e.clientY > rect.bottom) {
      setDropTargetIndex(null);
      setDropTargetType(null);
      if (!internalDragId.current) {
        setIsDraggingExternal(false);
      }
    }
  };

  // Drag over a video item
  const handleDragOver = (e: DragEvent<HTMLDivElement>, index?: number) => {
    e.preventDefault();
    e.stopPropagation(); // Prevent container handler from interfering
    e.dataTransfer.dropEffect = internalDragId.current ? 'move' : 'copy';

    // Update drop target highlight
    if (index !== undefined) {
      const rect = e.currentTarget.getBoundingClientRect();
      const mouseY = e.clientY;
      const elementTop = rect.top;
      const elementHeight = rect.height;
      const relativeY = mouseY - elementTop;

      // If internal drag and mouse is in middle 60% of element, show swap highlight
      // If mouse is in top/bottom 20%, show between-line highlight
      if (internalDragId.current && relativeY > elementHeight * 0.2 && relativeY < elementHeight * 0.8) {
        setDropTargetIndex(index);
        setDropTargetType('swap');
      } else {
        // Show between-line highlight
        if (relativeY < elementHeight * 0.5) {
          setDropTargetIndex(index);
          setDropTargetType('between');
        } else {
          setDropTargetIndex(index + 1);
          setDropTargetType('between');
        }
      }
    }
  };

  // Handle drop
  const handleDrop = async (e: DragEvent<HTMLDivElement>, dropIndex: number) => {
    e.preventDefault();
    e.stopPropagation();
    
    
    // Clear drop target highlight
    setDropTargetIndex(null);
    setDropTargetType(null);
    
    const targetIndex = dropIndex;
    
    // Check if it's an internal drag
    const plainText = e.dataTransfer.getData('text/plain');
    if (internalDragId.current && plainText === internalDragId.current) {
      // Internal reorder
      if (draggedIndex !== null) {
        // For internal drops, target index should be the position where we want to insert
        // If dragging down, we need to account for the removed item
        let finalTargetIndex = targetIndex;
        if (draggedIndex < targetIndex) {
          finalTargetIndex = targetIndex;
        } else if (draggedIndex > targetIndex) {
          finalTargetIndex = targetIndex;
        }
        
        if (draggedIndex === finalTargetIndex) {
          handleDragEnd(e);
          return;
        }
        
        await reorderVideo(draggedIndex, finalTargetIndex);
      }
    } else {
      // External drop - try multiple data formats
      let videoId: string | null = null;
      
      // Try different data formats
      const formats = [
        'text/plain',
        'text/uri-list',
        'text/html',
        'text/x-moz-url',
        'URL'
      ];
      
      for (const format of formats) {
        try {
          const data = e.dataTransfer.getData(format);
          if (data) {
            videoId = extractVideoIdFromData(data);
            if (videoId) break;
          }
        } catch {
          // Ignore parsing errors and continue with next format
        }
      }
      
      // Also check files (some browsers send URLs as files)
      if (!videoId && e.dataTransfer.files.length > 0) {
        const file = e.dataTransfer.files[0];
        if (file.type === 'text/uri-list' || file.type === 'text/plain') {
          const text = await file.text();
          videoId = extractVideoIdFromData(text);
        }
      }
      
      if (videoId) {
        await addExternalVideo(videoId, targetIndex);
      } else {
        setError('Could not extract YouTube video from dropped content. Try copying the video URL and dragging it as text.');
      }
    }
    
    // Cleanup
    internalDragId.current = null;
    setDraggedVideo(null);
    setDraggedIndex(null);
    setIsDraggingExternal(false);
    setDropTargetIndex(null);
    setDropTargetType(null);
  };

  // Reorder video
  const reorderVideo = async (fromIndex: number, toIndex: number) => {
    if (!authState.hasWritePermission) {
      setError('You need write permission to reorder videos');
      return;
    }
    
    
    // Get the actual video from the current videos array (not filtered)
    // This ensures we're working with the video that has all its properties
    const videoToMove = filteredVideos[fromIndex];
    
    
    const actualFromIndex = videos.findIndex(v => v.id === videoToMove?.id);
    if (actualFromIndex === -1) {
      console.error('Could not find video in main array');
      setError('Could not reorder video. Please refresh and try again.');
      return;
    }
    
    // Optimistic update
    const newVideos = [...videos];
    const [movedVideo] = newVideos.splice(actualFromIndex, 1);
    
    
    // Calculate actual target index in the full videos array
    let actualToIndex = toIndex;
    if (searchTerm && filteredVideos.length < videos.length) {
      // If we're in filtered view, calculate the target position in the full array
      if (toIndex >= filteredVideos.length) {
        // Dropping at the end of filtered list means end of full list
        actualToIndex = videos.length;
      } else {
        // Find where this filtered index maps to in the full array
        const targetVideo = filteredVideos[toIndex];
        actualToIndex = videos.findIndex(v => v.id === targetVideo.id);
        if (actualToIndex === -1) actualToIndex = toIndex;
      }
    }
    
    // Don't go beyond array bounds
    if (actualToIndex > newVideos.length) {
      actualToIndex = newVideos.length;
    }
    
    newVideos.splice(actualToIndex, 0, movedVideo);
    
    // Update positions
    newVideos.forEach((video, idx) => {
      video.position = idx;
    });
    
    setVideos(newVideos);
    
    // Sync with YouTube
    setIsSyncing(true);
    try {
      if (!movedVideo.playlistItemId) {
        console.error('Missing playlistItemId for video:', JSON.stringify({
          id: movedVideo.id,
          title: movedVideo.title,
          playlistItemId: movedVideo.playlistItemId,
          position: movedVideo.position,
          hasPlaylistItemId: !!movedVideo.playlistItemId,
          typeOfPlaylistItemId: typeof movedVideo.playlistItemId,
          allKeys: Object.keys(movedVideo)
        }, null, 2));
        throw new Error('Video is missing playlist item ID. This video may have been added externally. Please refresh the playlist.');
      }
      
      
      const success = await youtubeService.updateVideoPosition(
        playlistId,
        movedVideo.playlistItemId,
        movedVideo.id,
        actualToIndex
      );
      
      if (success) {
        setError(null);
      } else {
        throw new Error('API returned false');
      }
    } catch (error) {
      console.error('Failed to sync with YouTube:', error);
      setError('Failed to update video position on YouTube. Please check your permissions and try again.');
      // Revert on error
      await fetchPlaylistVideos(playlistId);
    } finally {
      setIsSyncing(false);
    }
  };

  // Add external video
  const addExternalVideo = async (videoId: string, position: number) => {
    if (!authState.hasWritePermission) {
      setError('You need write permission to add videos');
      return;
    }
    
    
    setIsSyncing(true);
    try {
      const success = await youtubeService.addVideoToPlaylist(playlistId, videoId, position);
      
      if (success) {
        // Wait a moment for YouTube API to propagate the change
        await new Promise(resolve => setTimeout(resolve, 500));
        // Refresh the playlist
        await fetchPlaylistVideos(playlistId);
        setError(null);
      } else {
        throw new Error('API returned false');
      }
    } catch (error) {
      console.error('Failed to add video to playlist:', error);
      console.error('Error type:', error instanceof Error ? error.constructor.name : typeof error);
      console.error('Error message:', error instanceof Error ? error.message : String(error));
      
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      setError(`Failed to add video: ${errorMessage}`);
    } finally {
      setIsSyncing(false);
    }
  };
  // Delete video from playlist
  const deleteVideo = async (video: YouTubeVideo) => {
    if (!authState.hasWritePermission) {
      setError('You need write permission to delete videos');
      return;
    }
    
    if (!video.playlistItemId) {
      setError('Cannot delete this video. Please refresh the playlist.');
      return;
    }
    
    // Confirm deletion
    if (!window.confirm(`Are you sure you want to remove "${video.title}" from this playlist?`)) {
      return;
    }
    
    
    // Optimistic update - immediately remove from UI
    const originalVideos = videos;
    const originalFilteredVideos = filteredVideos;
    setVideos(prev => prev.filter(v => v.id !== video.id));
    setFilteredVideos(prev => prev.filter(v => v.id !== video.id));
    
    setIsSyncing(true);
    try {
      const success = await youtubeService.deleteVideoFromPlaylist(video.playlistItemId);
      
      if (success) {
        // Remove performer data
        await storageService.deletePerformerData(playlistId, video.id);
        // Wait a moment for YouTube API to propagate the change
        await new Promise(resolve => setTimeout(resolve, 500));
        // Refresh the playlist to ensure sync with YouTube
        await fetchPlaylistVideos(playlistId);
        await fetchPerformerData(playlistId);
        setError(null);
      } else {
        throw new Error('API returned false');
      }
    } catch (error) {
      console.error('Failed to delete video from playlist:', error);
      console.error('Error type:', error instanceof Error ? error.constructor.name : typeof error);
      console.error('Error message:', error instanceof Error ? error.message : String(error));
      console.error('Error stack:', error instanceof Error ? error.stack : 'No stack trace');
      
      // Revert optimistic update on error
      setVideos(originalVideos);
      setFilteredVideos(originalFilteredVideos);
      
      const errorMessage = error instanceof Error ? error.message : 'Failed to remove video from playlist';
      setError(`Failed to remove video: ${errorMessage}`);
    } finally {
      setIsSyncing(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-4">
        <Loader2 className="h-4 w-4 animate-spin mr-2" />
        <span>Loading videos...</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <div className="flex-shrink-0">
        <div className="mb-4">
          <SyncStatusIndicator playlistId={playlistId} />
        </div>
        
        <div className="mb-4">
          <SearchInput onSearch={handleSearch} placeholder="Search by title or performer..." />
        </div>

        {error && (
          <div className="mb-4 p-3 bg-red-100 text-red-800 rounded-md">
            <p className="text-sm">{error}</p>
            <button 
              onClick={() => setError(null)}
              className="mt-1 text-xs underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {isSyncing && (
          <div className="mb-2 p-2 bg-blue-100 text-blue-800 rounded-md flex items-center">
            <Loader2 className="h-4 w-4 animate-spin mr-2" />
            Syncing with YouTube...
          </div>
        )}
      </div>

      <div 
        className={`flex-1 overflow-y-auto relative space-y-1 ${
          isDraggingExternal && authState.hasWritePermission 
            ? 'ring-2 ring-primary/50 ring-offset-2 rounded-lg p-2' 
            : ''
        }`}
        onDragEnter={authState.hasWritePermission ? handleDragEnter : undefined}
        onDragLeave={authState.hasWritePermission ? handleDragLeave : undefined}
        onDragOver={(e) => {
          e.preventDefault();
          // Only highlight drop zone at end when dragging over the container itself (empty space)
          if (e.target === e.currentTarget && filteredVideos.length > 0) {
            setDropTargetIndex(filteredVideos.length);
            setDropTargetType('between');
          }
        }}
        onDrop={(e) => {
          // Handle drops on empty space (add to end)
          if (authState.hasWritePermission && e.target === e.currentTarget) {
            handleDrop(e, filteredVideos.length);
          }
        }}
      >
        {filteredVideos.length === 0 && searchTerm ? (
          <div className="text-center py-6 text-muted-foreground text-lg">
            No videos found matching "{searchTerm}"
          </div>
        ) : filteredVideos.length === 0 ? (
          <div 
            className="text-center py-12 text-muted-foreground"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => authState.hasWritePermission && handleDrop(e, 0)}
          >
            <p className="text-lg mb-2">No videos in this playlist</p>
            {authState.hasWritePermission && (
              <p className="text-sm">Drag YouTube video URLs here to add them</p>
            )}
          </div>
        ) : (
          filteredVideos.map((video, index) => {
            const isBeingDragged = draggedVideo?.id === video.id;
            
            return (
              <div key={video.id} className="relative">
                {/* Drop zone indicator above this item */}
                {dropTargetIndex === index && dropTargetType === 'between' && (
                  <div className="h-1 bg-blue-500 rounded-full mb-1 animate-pulse" />
                )}
                
                <div 
                  data-video-id={video.id}
                  draggable={authState.hasWritePermission}
                  onDragStart={(e) => handleDragStart(e, video, index)}
                  onDragEnd={handleDragEnd}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDrop={(e) => handleDrop(e, index)}
                  className={`
                    group relative flex items-center gap-3 p-3 rounded-lg border
                    transition-all duration-200
                    ${currentVideoId === video.id
                      ? 'bg-primary/10 border-primary shadow-sm'
                      : 'hover:bg-accent/50 hover:shadow-sm border-border'
                    }
                    ${authState.hasWritePermission ? 'cursor-move' : ''}
                    ${isBeingDragged ? 'opacity-40' : ''}
                    ${dropTargetIndex === index && dropTargetType === 'swap' && internalDragId.current ? 'bg-blue-100 border-blue-300' : ''}
                  `}
                >
                  {/* Current playing indicator */}
                  {currentVideoId === video.id && (
                    <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary rounded-l-lg" />
                  )}
                  
                  {/* Drag handle */}
                  {authState.hasWritePermission && (
                    <div className="flex-shrink-0 opacity-40 hover:opacity-70 transition-opacity">
                      <GripVertical className="h-5 w-5 text-muted-foreground" />
                    </div>
                  )}
                  
                  {/* Thumbnail */}
                  <div className="relative flex-shrink-0">
                    {video.thumbnailUrl && (
                      <img 
                        src={video.thumbnailUrl} 
                        alt={video.title} 
                        className="w-28 h-18 object-cover rounded-md cursor-pointer hover:scale-105 transition-transform"
                        onClick={() => handleVideoClick(video.id)}
                        draggable={false}
                      />
                    )}
                    <button
                      onClick={() => handleVideoClick(video.id)}
                      className="absolute inset-0 flex items-center justify-center bg-black/0 hover:bg-black/50 transition-colors rounded-md"
                    >
                      <Play className={`h-8 w-8 text-white opacity-0 hover:opacity-100 transition-opacity ${
                        currentVideoId === video.id ? 'opacity-100' : ''
                      }`} fill="white" />
                    </button>
                  </div>
                  
                  {/* Video info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h4 
                        className="text-lg font-medium line-clamp-2 cursor-pointer hover:text-primary transition-colors select-none"
                        onClick={() => handleVideoClick(video.id)}
                      >
                        {video.title}
                      </h4>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        {currentVideoId === video.id && (
                          <div className="flex items-center gap-1 text-primary animate-pulse">
                            <Music2 className="h-3 w-3" />
                            <span className="text-xs font-medium">Playing</span>
                          </div>
                        )}
                        {authState.hasWritePermission && (
                          <button
                            onClick={() => deleteVideo(video)}
                            className="p-1.5 rounded-md hover:bg-red-100 text-muted-foreground hover:text-red-600 transition-colors"
                            title="Remove from playlist"
                          >
                            <svg 
                              xmlns="http://www.w3.org/2000/svg" 
                              width="18" 
                              height="18" 
                              viewBox="0 0 24 24" 
                              fill="none" 
                              stroke="currentColor" 
                              strokeWidth="2" 
                              strokeLinecap="round" 
                              strokeLinejoin="round"
                            >
                              <path d="M3 6h18" />
                              <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                              <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                              <line x1="10" y1="11" x2="10" y2="17" />
                              <line x1="14" y1="11" x2="14" y2="17" />
                            </svg>
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="mt-2">
                      <PerformerSelect
                        value={performerData[video.id] || ''}
                        onChange={(performer) => handlePerformerChange(video.id, performer)}
                        placeholder="Add performer..."
                        className="text-lg h-10 bg-background/80 border border-border/60 rounded-md px-3 py-2 font-medium text-foreground"
                        onClick={(e) => e.stopPropagation()}
                        onMouseDown={(e) => e.stopPropagation()}
                      />
                    </div>
                  </div>
                </div>
                
                {/* Drop zone indicator below this item */}
                {dropTargetIndex === index + 1 && dropTargetType === 'between' && (
                  <div className="h-1 bg-blue-500 rounded-full mt-1 animate-pulse" />
                )}
              </div>
            );
          })
        )}
        
        {/* Drop zone at the very end */}
        {dropTargetIndex === filteredVideos.length && filteredVideos.length > 0 && (
          <div className="h-1 bg-blue-500 rounded-full mt-1 animate-pulse" />
        )}
      </div>
    </div>
  );
};

export default DraggablePlaylistView;
