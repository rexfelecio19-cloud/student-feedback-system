import React, { createContext, useState, useContext, useEffect } from 'react';
import { AppState, Alert, DeviceEventEmitter } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import axios from 'axios';
import { authAPI } from '../services/api';

const AuthContext = createContext(null);

const API_URL = 'https://student-feedback-backend-1xw4.onrender.com/api';

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadUser();
  }, []);

  // ✅ ADDED: listen for FORCE_LOGOUT from api.js interceptor to set user null and redirect to login
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('FORCE_LOGOUT', () => {
      setUser(null);
    });
    return () => sub.remove();
  }, []);

  // ✅ ADDED: heartbeat — updates lastSeen every 3s so admin sees correct online status
  useEffect(() => {
    if (!user) return;

    // Send immediately when user logs in or app loads
    authAPI.heartbeat().catch(() => {});

    // Then every 3 seconds
    const interval = setInterval(() => {
      authAPI.heartbeat().catch(() => {});
    }, 3 * 1000);

    // Also send when app comes back to foreground
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        authAPI.heartbeat().catch(() => {});
      }
    });

    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, [user]);

  // ✅ UPDATED: use raw axios for status poll so api.js interceptor doesn't swallow deleted/deactivated errors
  useEffect(() => {
    if (!user) return;

    console.log('STATUS POLL STARTED for user:', user?.id || user?._id); // ← DEBUG

    const interval = setInterval(async () => {
      try {
        const token = await SecureStore.getItemAsync('token');
        if (!token) return;

        await axios.get(`${API_URL}/auth/status`, {
          headers: { Authorization: `Bearer ${token}` },
          timeout: 10000,
        });
      } catch (error) {
        console.log('STATUS POLL ERROR:', error.response?.status, JSON.stringify(error.response?.data)); // ← DEBUG

        if (error.response?.status === 403 && error.response?.data?.deactivated) {
          const reason = error.response.data.reason || 'No reason provided';
          Alert.alert(
            'Account Deactivated',
            `Your account has been deactivated.\n\nReason: ${reason}\n\nPlease contact your administrator for assistance.`,
            [{ text: 'OK', onPress: () => logout() }],
            { cancelable: false }
          );
        } else if (error.response?.status === 401 && error.response?.data?.deleted) {
          Alert.alert(
            'Account Deleted',
            'Your account has been deleted.\n\nPlease contact your administrator for assistance.',
            [{ text: 'OK', onPress: () => logout() }],
            { cancelable: false }
          );
        }
      }
    }, 3 * 1000);

    return () => clearInterval(interval);
  }, [user]);

  const loadUser = async () => {
    try {
      const token = await SecureStore.getItemAsync('token');
      const userData = await SecureStore.getItemAsync('user');
      
      if (token && userData) {
        setUser(JSON.parse(userData));
      }
    } catch (error) {
      console.error('Error loading user:', error);
    } finally {
      setLoading(false);
    }
  };

  const login = async (email, password) => {
    try {
      // ✅ ADDED: basic input validation before sending to API
      if (!email || !password) {
        return { success: false, message: 'Email and password are required' };
      }
      if (email.length > 100 || password.length > 128) {
        return { success: false, message: 'Invalid input' };
      }

      const response = await authAPI.login({ email, password });
      const { token, user } = response.data;

      // ── ADDED: Block admin/staff from accessing the student mobile app ──
      if (['admin', 'staff'].includes(user.role)) {
        return {
          success: false,
          message: 'Access denied. This app is for students only. Please use the admin web portal.',
        };
      }
      // ─────────────────────────────────────────────────────────────────────

      await SecureStore.setItemAsync('token', token);
      await SecureStore.setItemAsync('user', JSON.stringify(user));
      setUser(user);
      
      return { success: true };
    } catch (error) {
      // ✅ UPDATED: forward deactivated flag and reason so LoginScreen can show them
      if (error.response?.status === 403 && error.response?.data?.deactivated) {
        return {
          success: false,
          deactivated: true,
          reason: error.response.data.reason || 'No reason provided',
          message: error.response.data.message || 'Your account has been deactivated',
        };
      }
      return {
        success: false,
        message: error.response?.data?.message || 'Login failed',
      };
    }
  };

  const register = async (userData) => {
    try {
      // ✅ ADDED: basic input validation before sending to API
      if (!userData.email || !userData.password || !userData.name) {
        return { success: false, message: 'Please fill in all required fields' };
      }
      if (userData.email.length > 100 || userData.password.length > 128) {
        return { success: false, message: 'Invalid input' };
      }
      if (userData.password.length < 8) {
        return { success: false, message: 'Password must be at least 8 characters' };
      }

      const response = await authAPI.register(userData);
      const { token, user } = response.data;
      
      await SecureStore.setItemAsync('token', token);
      await SecureStore.setItemAsync('user', JSON.stringify(user));
      setUser(user);
      
      return { success: true };
    } catch (error) {
      return {
        success: false,
        message: error.response?.data?.message || 'Registration failed',
      };
    }
  };

  const logout = async () => {
    await SecureStore.deleteItemAsync('token');
    await SecureStore.deleteItemAsync('user');
    setUser(null);
  };

  // ✅ FIXED: use functional setUser to always get the latest user, avoiding stale closure
  const updateUser = async (updatedFields) => {
    try {
      setUser(prevUser => {
        const updatedUser = { ...prevUser, ...updatedFields };
        SecureStore.setItemAsync('user', JSON.stringify(updatedUser)).catch(err =>
          console.error('Error persisting updated user:', err)
        );
        return updatedUser;
      });
    } catch (error) {
      console.error('Error updating user:', error);
    }
  };

  const setUserAndStore = async (userData) => {
    try {
      await SecureStore.setItemAsync('user', JSON.stringify(userData));
      setUser(userData);
    } catch (error) {
      console.error('Error persisting user:', error);
      setUser(userData);
    }
  };

  return (
    <AuthContext.Provider value={{ user, setUser: setUserAndStore, login, register, logout, loading, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};