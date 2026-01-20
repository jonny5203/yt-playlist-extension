import React, { useState } from 'react';
import { Button } from './ui/button';
import { useAuth } from '../context/authContext';
import { Loader2 } from 'lucide-react';

const LoginButton: React.FC = () => {
  const { authState, login } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
    setLoading(true);
    setError(null);
    
    try {
      const user = await login();
      if (!user) {
        setError('Login failed. Please try again.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An unknown error occurred');
    } finally {
      setLoading(false);
    }
  };

  if (authState.isAuthenticated) {
    return null;
  }

  return (
    <div className="space-y-2">
      <Button 
        onClick={handleLogin} 
        disabled={loading || authState.loading}
        className="w-full"
      >
        {loading || authState.loading ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Logging in...
          </>
        ) : (
          'Login with Google'
        )}
      </Button>
      {error && (
        <p className="text-sm text-red-500 text-center">
          {error}
        </p>
      )}
    </div>
  );
};

export default LoginButton;