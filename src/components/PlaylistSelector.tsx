import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { Loader2 } from 'lucide-react';
import SearchInput from './SearchInput';
import youtubeService from '../services/youtubeService';
import storageService from '../services/storageService';

interface PlaylistSelectorProps {
  onPlaylistSelect: (playlistId: string) => void;
}

interface YouTubePlaylist {
  id: string;
  title: string;
  description: string;
  thumbnailUrl?: string;
  videoCount: number;
  publishedAt: string;
  lastModifiedAt?: string;
}

const PlaylistSelector: React.FC<PlaylistSelectorProps> = ({ onPlaylistSelect }) => {
  const [playlists, setPlaylists] = useState<YouTubePlaylist[]>([]);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState<string>('');

  const fetchPlaylists = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      
      const fetchedPlaylists = await youtubeService.fetchPlaylists();
      
      // Get last used timestamps and sort playlists by last used
      const lastUsedTimestamps = await storageService.getPlaylistLastUsedTimestamps();
      
      // Sort playlists: last used first, then by lastModifiedAt
      const sortedPlaylists = fetchedPlaylists.sort((a, b) => {
        const aLastUsed = lastUsedTimestamps[a.id] || 0;
        const bLastUsed = lastUsedTimestamps[b.id] || 0;
        
        if (aLastUsed !== bLastUsed) {
          return bLastUsed - aLastUsed; // Most recently used first
        }
        
        // If same last used time (or both never used), sort by last modified
        const aModified = new Date(a.lastModifiedAt || a.publishedAt).getTime();
        const bModified = new Date(b.lastModifiedAt || b.publishedAt).getTime();
        return bModified - aModified;
      });
      
      setPlaylists(sortedPlaylists);
      
      // Try to get the last selected playlist
      const lastSelectedId = await storageService.getSelectedPlaylistId();
      if (lastSelectedId && sortedPlaylists.some(p => p.id === lastSelectedId)) {
        setSelectedPlaylistId(lastSelectedId);
        onPlaylistSelect(lastSelectedId);
      } else if (sortedPlaylists.length > 0) {
        // Select the first playlist (most recently used) if none was previously selected
        setSelectedPlaylistId(sortedPlaylists[0].id);
        onPlaylistSelect(sortedPlaylists[0].id);
        await storageService.saveSelectedPlaylistId(sortedPlaylists[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch playlists');
      console.error('Error fetching playlists:', err);
    } finally {
      setLoading(false);
    }
  }, [onPlaylistSelect]);

  useEffect(() => {
    fetchPlaylists();
  }, [fetchPlaylists]);

  const filteredPlaylists = useMemo(() => {
    if (!searchTerm) return playlists;
    return playlists.filter(playlist =>
      playlist.title.toLowerCase().includes(searchTerm.toLowerCase())
    );
  }, [playlists, searchTerm]);

  const handlePlaylistChange = async (playlistId: string) => {
    setSelectedPlaylistId(playlistId);
    onPlaylistSelect(playlistId);
    try {
      await storageService.saveSelectedPlaylistId(playlistId);
    } catch (err) {
      console.error('Failed to save selected playlist ID:', err);
    }
  };

  const handleSearch = (term: string) => {
    setSearchTerm(term);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-4">
        <Loader2 className="h-4 w-4 animate-spin mr-2" />
        <span>Loading playlists...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 bg-red-100 text-red-800 rounded-md">
        <p className="font-medium">Error loading playlists</p>
        <p className="text-sm">{error}</p>
        <button 
          onClick={fetchPlaylists}
          className="mt-2 text-sm underline"
        >
          Try again
        </button>
      </div>
    );
  }

  // Don't render anything if no playlists available
  if (playlists.length === 0 && !loading) {
    return null;
  }

  return (
    <div className="space-y-2">
      <label className="text-sm font-medium">Select Playlist</label>
      
      {playlists.length > 5 && (
        <SearchInput 
          onSearch={handleSearch} 
          placeholder="Search playlists..." 
          className="h-9"
        />
      )}
      
      <Select value={selectedPlaylistId} onValueChange={handlePlaylistChange}>
        <SelectTrigger>
          <SelectValue placeholder="Select a playlist" />
        </SelectTrigger>
        <SelectContent>
          {filteredPlaylists.map((playlist) => (
            <SelectItem key={playlist.id} value={playlist.id}>
              {playlist.title} ({playlist.videoCount} videos)
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      
      {searchTerm && filteredPlaylists.length === 0 && (
        <div className="text-sm text-muted-foreground">
          No playlists found matching "{searchTerm}"
        </div>
      )}
    </div>
  );
};

export default PlaylistSelector;