import React, { useState } from 'react';
import { Button } from './ui/button';
import { useAuth } from '../context/authContext';
import { Loader2 } from 'lucide-react';

const EnableReordering: React.FC = () => {
  const { authState, requestWritePermission } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleEnableReordering = async () => {
    setLoading(true);
    setError(null);
    
    try {
      const success = await requestWritePermission();
      if (!success) {
        setError('Failed to enable reordering. Please try again.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An unknown error occurred');
    } finally {
      setLoading(false);
    }
  };

  // Only show this component if the user is authenticated but doesn't have write permission
  if (!authState.isAuthenticated || authState.hasWritePermission) {
    return null;
  }

  return (
    <div className="border rounded-lg p-4 bg-yellow-50">
      <h3 className="font-semibold mb-2">Enable Playlist Reordering</h3>
      <p className="text-sm text-muted-foreground mb-3">
        To enable drag-and-drop reordering of playlist items, we need additional permissions to modify your YouTube playlists.
      </p>
      <Button 
        onClick={handleEnableReordering} 
        disabled={loading}
        className="w-full"
      >
        {loading ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Enabling...
          </>
        ) : (
          'Enable Reordering'
        )}
      </Button>
      {error && (
        <p className="text-sm text-red-500 text-center mt-2">
          {error}
        </p>
      )}
    </div>
  );
};

export default EnableReordering;