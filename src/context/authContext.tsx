import React, { createContext, useContext, useEffect, useState } from 'react';
import authService, { type AuthState, type User } from '../services/authService';

// Define the context type
interface AuthContextType {
  authState: AuthState;
  login: () => Promise<User | null>;
  logout: () => Promise<void>;
  requestWritePermission: () => Promise<boolean>;
}

// Create the context
const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Provider component
export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authState, setAuthState] = useState<AuthState>({
    isAuthenticated: false,
    user: null,
    loading: true,
    error: null,
    hasWritePermission: false
  });

  // Initialize auth state
  useEffect(() => {
    const unsubscribe = authService.onAuthStateChanged((state) => {
      setAuthState(state);
    });

    return () => {
      unsubscribe();
    };
  }, []);

  const login = async (): Promise<User | null> => {
    return authService.login();
  };

  const logout = async (): Promise<void> => {
    return authService.logout();
  };

  const requestWritePermission = async (): Promise<boolean> => {
    const result = await authService.requestWritePermission();
    // Update the auth state after requesting permission
    const updatedState = authService.getAuthState();
    setAuthState(updatedState);
    return result;
  };

  return (
    <AuthContext.Provider value={{ authState, login, logout, requestWritePermission }}>
      {children}
    </AuthContext.Provider>
  );
};

// Custom hook to use the auth context
export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export default AuthContext;