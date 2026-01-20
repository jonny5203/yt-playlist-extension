import React from 'react';
import { useAuth } from '../context/authContext';
import { Button } from './ui/button';

const UserProfile: React.FC = () => {
  const { authState, logout } = useAuth();

  if (!authState.isAuthenticated || !authState.user) {
    return null;
  }

  const handleLogout = async () => {
    try {
      await logout();
    } catch (error) {
      console.error('Logout failed:', error);
    }
  };

  return (
    <div className="border rounded-lg p-4 space-y-4">
      <div className="flex items-center space-x-4">
        {authState.user.picture && (
          <img 
            src={authState.user.picture} 
            alt={authState.user.name} 
            className="w-12 h-12 rounded-full"
          />
        )}
        <div>
          <h3 className="font-semibold">{authState.user.name}</h3>
          <p className="text-sm text-muted-foreground">{authState.user.email}</p>
        </div>
      </div>
      <Button variant="outline" onClick={handleLogout} className="w-full">
        Logout
      </Button>
    </div>
  );
};

export default UserProfile;