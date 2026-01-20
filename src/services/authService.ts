// Define types for our authentication service
export interface User {
  id: string;
  name: string;
  email: string;
  picture?: string;
}

export interface AuthState {
  isAuthenticated: boolean;
  user: User | null;
  loading: boolean;
  error: string | null;
  hasWritePermission: boolean;
}

class AuthService {
  private static instance: AuthService;
  private authState: AuthState = {
    isAuthenticated: false,
    user: null,
    loading: true,
    error: null,
    hasWritePermission: false
  };
  private listeners: Array<(state: AuthState) => void> = [];
  private initialized: boolean = false;

  private constructor() {
    // Check for existing authentication when the service is first created
    this.initializeAuthState();
  }

  static getInstance(): AuthService {
    if (!AuthService.instance) {
      AuthService.instance = new AuthService();
    }
    return AuthService.instance;
  }

  // Initialize auth state by checking for existing token
  private async initializeAuthState(): Promise<void> {
    if (this.initialized) return;
    
    try {
      // Try to get an existing token
      const token = await this.getToken();
      
      if (token) {
        // If we have a token, try to fetch user profile
        const user = await this.fetchUserProfile(token);
        const hasWritePermission = await this.checkWritePermission();
        
        // Update state to reflect authenticated user
        this.updateState({
          isAuthenticated: true,
          user,
          loading: false,
          error: null,
          hasWritePermission
        });
      } else {
        // No token available, set loading to false
        this.updateState({
          isAuthenticated: false,
          user: null,
          loading: false,
          error: null,
          hasWritePermission: false
        });
      }
    } catch (error) {
      // If there's an error checking auth state, set loading to false and show error
      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
      this.updateState({
        isAuthenticated: false,
        user: null,
        loading: false,
        error: errorMessage,
        hasWritePermission: false
      });
    } finally {
      this.initialized = true;
    }
  }

  // Get current authentication state
  getAuthState(): AuthState {
    return { ...this.authState };
  }

  // Subscribe to authentication state changes
  onAuthStateChanged(callback: (state: AuthState) => void): () => void {
    this.listeners.push(callback);
    // Immediately call with current state
    callback(this.getAuthState());
    
    // Return unsubscribe function
    return () => {
      const index = this.listeners.indexOf(callback);
      if (index > -1) {
        this.listeners.splice(index, 1);
      }
    };
  }

  // Login with Google using Chrome Identity API
  async login(): Promise<User | null> {
    try {
      this.updateState({ loading: true, error: null });
      
      // Use Chrome Identity API to get OAuth token
      // Requesting youtube.readonly scope as specified in the requirements
      const token = await new Promise<string>((resolve, reject) => {
        chrome.identity.getAuthToken(
          { interactive: true },
          (token) => {
            if (chrome.runtime.lastError) {
              reject(new Error(chrome.runtime.lastError.message));
            } else if (token) {
              resolve(token as string);
            } else {
              reject(new Error('Authentication failed'));
            }
          }
        );
      });

      // Get user profile information
      const user = await this.fetchUserProfile(token);
      
      // Check if user already has write permissions
      const hasWritePermission = await this.checkWritePermission();
      
      // Update state
      this.updateState({
        isAuthenticated: true,
        user,
        loading: false,
        error: null,
        hasWritePermission
      });
      
      return user;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
      this.updateState({
        isAuthenticated: false,
        user: null,
        loading: false,
        error: errorMessage,
        hasWritePermission: false
      });
      return null;
    }
  }

  // Logout user
  async logout(): Promise<void> {
    try {
      // Clear the auth token
      await new Promise<void>((resolve, reject) => {
        chrome.identity.getAuthToken({ interactive: false }, (token) => {
          if (token) {
            chrome.identity.removeCachedAuthToken({ token: token as string }, () => {
              if (chrome.runtime.lastError) {
                reject(new Error(chrome.runtime.lastError.message));
              } else {
                resolve();
              }
            });
          } else {
            resolve();
          }
        });
      });

      // Update state
      this.updateState({
        isAuthenticated: false,
        user: null,
        loading: false,
        error: null,
        hasWritePermission: false
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
      this.updateState({
        ...this.authState,
        error: errorMessage
      });
      throw error;
    }
  }

  // Get current auth token
  async getToken(): Promise<string | null> {
    return new Promise((resolve) => {
      chrome.identity.getAuthToken({ interactive: false }, (token) => {
        resolve((token as string) || null);
      });
    });
  }

  // Check if the user already has write permissions
  private async checkWritePermission(): Promise<boolean> {
    // In Manifest V3, scopes are defined in manifest.json
    // The token will include all scopes if user has authorized them
    return new Promise((resolve) => {
      chrome.identity.getAuthToken(
        { 
          interactive: false
        },
        (token) => {
          // If we have a token, user has authorized the scopes in manifest
          resolve(!!token);
        }
      );
    });
  }

  // Request write permissions from the user
  async requestWritePermission(): Promise<boolean> {
    try {
      // In Manifest V3, all scopes are requested together from manifest.json
      // Interactive mode will prompt user to authorize all scopes if not already done
      await new Promise<string>((resolve, reject) => {
        chrome.identity.getAuthToken(
          { 
            interactive: true
          },
          (token) => {
            if (chrome.runtime.lastError) {
              reject(new Error(chrome.runtime.lastError.message));
            } else if (token) {
              resolve(token as string);
            } else {
              reject(new Error('Failed to obtain write permissions'));
            }
          }
        );
      });

      // If we successfully got the token, update the auth state
      this.updateState({
        hasWritePermission: true,
        error: null
      });

      return true;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
      this.updateState({
        error: errorMessage
      });
      return false;
    }
  }

  // Check if user has write permissions
  hasWritePermissions(): boolean {
    return this.authState.hasWritePermission;
  }

  // Fetch user profile information using the token
  private async fetchUserProfile(token: string): Promise<User> {
    const response = await fetch(
      'https://www.googleapis.com/oauth2/v1/userinfo?alt=json',
      {
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    );

    if (!response.ok) {
      // If we get a 401, the token is invalid, clear it
      if (response.status === 401) {
        await new Promise<void>((resolve) => {
          chrome.identity.removeCachedAuthToken({ token }, () => {
            resolve();
          });
        });
      }
      throw new Error('Failed to fetch user profile');
    }

    const userData = await response.json();
    
    return {
      id: userData.id,
      name: userData.name,
      email: userData.email,
      picture: userData.picture
    };
  }

  // Update authentication state and notify listeners
  private updateState(newState: Partial<AuthState>): void {
    this.authState = {
      ...this.authState,
      ...newState
    };
    
    // Notify all listeners of state change
    this.listeners.forEach(listener => {
      listener(this.getAuthState());
    });
  }
}

export default AuthService.getInstance();