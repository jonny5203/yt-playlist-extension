import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Loader2, PlayCircle, Clock, Music, TrendingUp } from 'lucide-react';
import SearchInput from './SearchInput';
import youtubeService from '../services/youtubeService';
import type { YouTubePlaylist } from '../services/youtubeService';
import { CardHeader, CardTitle } from './ui/card';

interface PlaylistListProps {
  onPlaylistSelect: (playlistId: string) => void;
}

const ITEMS_PER_PAGE = 10;

const PlaylistList: React.FC<PlaylistListProps> = ({ onPlaylistSelect }) => {
  const [allPlaylists, setAllPlaylists] = useState<YouTubePlaylist[]>([]);
  const [displayedPlaylists, setDisplayedPlaylists] = useState<YouTubePlaylist[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchPlaylists();
  }, []);

  // Filter playlists based on search term
  const filteredPlaylists = useMemo(() => {
    if (!searchTerm) return allPlaylists;
    return allPlaylists.filter(playlist =>
      playlist.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      playlist.description.toLowerCase().includes(searchTerm.toLowerCase())
    );
  }, [allPlaylists, searchTerm]);

  // Update displayed playlists when filtered playlists change
  useEffect(() => {
    setDisplayedPlaylists(filteredPlaylists.slice(0, ITEMS_PER_PAGE));
    setHasMore(filteredPlaylists.length > ITEMS_PER_PAGE);
  }, [filteredPlaylists]);

  const fetchPlaylists = async () => {
    try {
      setLoading(true);
      setError(null);
      
      // Playlists are now returned pre-sorted by actual last activity from YouTube service
      const fetchedPlaylists = await youtubeService.fetchPlaylists();
      
      setAllPlaylists(fetchedPlaylists);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch playlists');
      console.error('Error fetching playlists:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadMore = useCallback(() => {
    if (loadingMore || !hasMore) return;
    
    setLoadingMore(true);
    setTimeout(() => {
      const currentLength = displayedPlaylists.length;
      const nextBatch = filteredPlaylists.slice(currentLength, currentLength + ITEMS_PER_PAGE);
      setDisplayedPlaylists(prev => [...prev, ...nextBatch]);
      setHasMore(currentLength + nextBatch.length < filteredPlaylists.length);
      setLoadingMore(false);
    }, 300);
  }, [loadingMore, hasMore, displayedPlaylists.length, filteredPlaylists]);

  const handleScroll = useCallback(() => {
    if (!scrollContainerRef.current) return;
    
    const { scrollTop, scrollHeight, clientHeight } = scrollContainerRef.current;
    if (scrollHeight - scrollTop <= clientHeight * 1.5) {
      loadMore();
    }
  }, [loadMore]);

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffTime = Math.abs(now.getTime() - date.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    if (diffDays === 0) {
      return 'Today';
    } else if (diffDays === 1) {
      return 'Yesterday';
    } else if (diffDays < 7) {
      return `${diffDays}d ago`;
    } else if (diffDays < 30) {
      const weeks = Math.floor(diffDays / 7);
      return `${weeks}w ago`;
    } else if (diffDays < 365) {
      const months = Math.floor(diffDays / 30);
      return `${months}mo ago`;
    } else {
      const years = Math.floor(diffDays / 365);
      return `${years}y ago`;
    }
  };

  const handleSearch = (term: string) => {
    setSearchTerm(term);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-12">
        <div className="text-center space-y-3">
          <Loader2 className="h-8 w-8 animate-spin mx-auto text-primary" />
          <p className="text-sm text-muted-foreground">Loading your playlists...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6">
        <div className="bg-destructive/10 text-destructive rounded-lg p-4">
          <p className="font-medium">Error loading playlists</p>
          <p className="text-sm mt-1">{error}</p>
          <button 
            onClick={fetchPlaylists}
            className="mt-3 text-sm underline hover:no-underline"
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  if (allPlaylists.length === 0) {
    return (
      <div className="text-center p-12">
        <Music className="h-12 w-12 mx-auto mb-4 text-muted-foreground/50" />
        <p className="text-lg font-medium mb-2">No playlists found</p>
        <p className="text-sm text-muted-foreground">
          Create a playlist on YouTube to get started
        </p>
      </div>
    );
  }

  return (
    <>
      <CardHeader className="border-b bg-muted/30 space-y-4">
        <CardTitle className="text-2xl flex items-center justify-between">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-6 w-6 text-primary" />
            <span>Your Playlists</span>
          </div>
          <span className="text-base font-normal text-muted-foreground">
            {searchTerm ? filteredPlaylists.length : allPlaylists.length} 
            {searchTerm ? ' found' : ' total'}
          </span>
        </CardTitle>
        
        <SearchInput 
          onSearch={handleSearch} 
          placeholder="Search playlists..." 
          className="h-9"
        />
      </CardHeader>
      
      <div 
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="overflow-y-auto"
        style={{ maxHeight: 'calc(100vh - 280px)' }}
      >
        <div className="p-4 space-y-2">
          {searchTerm && filteredPlaylists.length === 0 ? (
            <div className="text-center py-8">
              <Music className="h-8 w-8 mx-auto mb-3 text-muted-foreground/50" />
              <p className="text-lg font-medium mb-1">No playlists found</p>
              <p className="text-sm text-muted-foreground">
                No playlists match "{searchTerm}"
              </p>
            </div>
          ) : (
            displayedPlaylists.map((playlist, index) => (
            <div
              key={playlist.id}
              className="group relative overflow-hidden rounded-lg border bg-card hover:bg-accent/50 transition-all duration-200 cursor-pointer hover:shadow-md hover:border-primary/30 animate-in fade-in-0 slide-in-from-bottom-2"
              onClick={() => onPlaylistSelect(playlist.id)}
              style={{
                animationDelay: `${index * 50}ms`
              }}
            >
              <div className="p-4">
                <div className="flex items-start gap-3">
                  {playlist.thumbnailUrl && (
                    <div className="relative overflow-hidden rounded-md flex-shrink-0">
                      <img 
                        src={playlist.thumbnailUrl} 
                        alt={playlist.title}
                        className="w-20 h-20 object-cover group-hover:scale-105 transition-transform duration-200"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold text-xl mb-2 truncate group-hover:text-primary transition-colors">
                      {playlist.title}
                    </h3>
                    {playlist.description && (
                      <p className="text-sm text-muted-foreground line-clamp-2 mb-2">
                        {playlist.description}
                      </p>
                    )}
                    <div className="flex items-center gap-3 text-sm text-muted-foreground">
                      <div className="flex items-center gap-1">
                        <PlayCircle className="h-3 w-3" />
                        <span>{playlist.videoCount}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        <span>{formatDate(playlist.lastModifiedAt || playlist.publishedAt)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <div className="absolute inset-x-0 bottom-0 h-0.5 bg-gradient-to-r from-primary/0 via-primary to-primary/0 scale-x-0 group-hover:scale-x-100 transition-transform duration-300" />
            </div>
            ))
          )}
          
          {!searchTerm && loadingMore && (
            <div className="flex items-center justify-center py-4">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            </div>
          )}
          
          {!searchTerm && !hasMore && displayedPlaylists.length > 0 && (
            <div className="text-center py-4 text-xs text-muted-foreground">
              End of playlists
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default PlaylistList;