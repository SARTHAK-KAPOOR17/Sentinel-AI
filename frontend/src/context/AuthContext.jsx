import { createContext, useEffect, useMemo, useState } from 'react';
import * as authService from '../services/authService.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = async () => {
    try {
      const profile = await authService.fetchCurrentUser();
      setUser(profile.user || null);
      return profile.user || null;
    } catch (_err) {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    authService
      .fetchCurrentUser()
      .then((profile) => setUser(profile.user || null))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  const logout = async () => {
    await authService.logout().catch(() => {});
    setUser(null);
    setLoading(false);
  };

  const googleLogin = () => authService.googleLogin();
  const githubLogin = () => authService.githubLogin();
  const loginWithJwt = async (credentials) => {
    const data = await authService.loginWithJwt(credentials);
    setUser(data.user);
    setLoading(false);
    return data.user;
  };
  const loginToDemo = async () => {
    const data = await authService.loginToDemo();
    setUser(data.user);
    setLoading(false);
    return data.user;
  };
  const signupWithJwt = async (credentials) => {
    const data = await authService.signupWithJwt(credentials);
    setUser(data.user);
    setLoading(false);
    return data.user;
  };

  const contextValue = useMemo(
    () => ({ user, loading, refreshUser, logout, googleLogin, githubLogin, loginWithJwt, loginToDemo, signupWithJwt }),
    [user, loading]
  );

  return <AuthContext.Provider value={contextValue}>{children}</AuthContext.Provider>;
}

export default AuthContext;
