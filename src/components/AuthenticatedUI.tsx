import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/authContext';
import LoginButton from './LoginButton';
import PlaylistList from './PlaylistList';
import PlaylistView from './PlaylistView';
import DraggablePlaylistView from './DraggablePlaylistView';
import EnableReordering from './EnableReordering';
import { Button } from './ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { ArrowLeft, Shield } from 'lucide-react';

const AuthenticatedUI: React.FC = () => {
  const { authState, logout } = useAuth();
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string>('');
  const hasHydratedState = useRef(false);

  useEffect(() => {
    let isMounted = true;
    chrome.storage.local
      .get('ui:selectedPlaylistId')
      .then((result) => {
        if (!isMounted) return;
        const storedId = result['ui:selectedPlaylistId'];
        if (typeof storedId === 'string') {
          setSelectedPlaylistId(storedId);
        }
      })
      .finally(() => {
        hasHydratedState.current = true;
      });

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (!hasHydratedState.current) return;
    chrome.storage.local.set({ 'ui:selectedPlaylistId': selectedPlaylistId }).catch(() => {
      // Non-critical persistence failure
    });
  }, [selectedPlaylistId]);

  const handlePlaylistSelect = (playlistId: string) => {
    setSelectedPlaylistId(playlistId);
  };

  const handleBackToList = () => {
    setSelectedPlaylistId('');
  };

  if (authState.loading) {
    return (
      <Card className="border shadow-md">
        <CardContent className="flex items-center justify-center py-12">
          <div className="text-center space-y-2">
            <div className="animate-pulse">
              <Shield className="h-8 w-8 mx-auto text-primary/50" />
            </div>
            <p className="text-sm text-muted-foreground">Authenticating...</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!authState.isAuthenticated) {
    return (
      <Card className="border shadow-md bg-gradient-to-br from-card to-muted/5">
        <CardHeader>
          <CardTitle className="text-xl flex items-center gap-2">
            <Shield className="h-5 w-5 text-primary" />
            Getting Started
          </CardTitle>
          <CardDescription>
            Connect your Google account to start managing your YouTube playlists
          </CardDescription>
        </CardHeader>
        <CardContent>
          <LoginButton />
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Simple header with email and logout */}
      <div className="flex items-center justify-between p-3 border-b flex-shrink-0">
        <div className="text-sm text-muted-foreground">
          {authState.user?.email}
        </div>
        <Button variant="outline" size="sm" onClick={logout}>
          Logout
        </Button>
      </div>
      
      <div className="flex-shrink-0">
        <EnableReordering />
      </div>

      {/* Playlists Card */}
      <Card className="border shadow-md flex-1 overflow-hidden flex flex-col">
        <CardContent className="p-0 flex-1 overflow-hidden flex flex-col">
          {selectedPlaylistId ? (
            <div className="flex-1 overflow-hidden flex flex-col">
              <div className="p-2 flex-shrink-0">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleBackToList}
                  className="hover:bg-primary/10"
                >
                  <ArrowLeft className="h-4 w-4 mr-1" />
                  Back to playlists
                </Button>
              </div>
              <div className="flex-1 overflow-hidden px-4 pb-4">
                {authState.hasWritePermission ? (
                  <DraggablePlaylistView playlistId={selectedPlaylistId} />
                ) : (
                  <PlaylistView playlistId={selectedPlaylistId} />
                )}
              </div>
            </div>
          ) : (
            <PlaylistList onPlaylistSelect={handlePlaylistSelect} />
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default AuthenticatedUI;
