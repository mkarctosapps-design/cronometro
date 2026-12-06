import React, { createContext, useContext, useEffect, useState, useRef } from 'react';
import {
  auth,
  db,
  googleProvider,
  signInWithPopup,
  firebaseSignOut,
  onAuthStateChanged,
  FirebaseUser,
  testConnection,
  handleFirestoreError,
  OperationType,
} from '../firebase/config';
import {
  signInWithRedirect,
  getRedirectResult,
  browserLocalPersistence,
  setPersistence,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  onSnapshot,
} from 'firebase/firestore';
import { UserProfile } from '../types';
import { calculateLevel } from '../utils/levels';

export interface AuthErrorState {
  code: string;
  message: string;
  canRetryRedirect?: boolean;
  domain?: string;
}

interface AuthContextType {
  user: FirebaseUser | null;
  profile: UserProfile | null;
  authReady: boolean;
  loading: boolean;
  isSigningIn: boolean;
  authError: AuthErrorState | null;
  clearAuthError: () => void;
  needsUsernameSetup: boolean;
  isGuest: boolean;
  loginWithGoogle: () => Promise<void>;
  loginWithGoogleRedirect: () => Promise<void>;
  loginAsGuest: () => void;
  logout: () => Promise<void>;
  registerUsername: (
    username: string,
    pin?: string,
    chosenAvatarId?: string
  ) => Promise<{ success: boolean; error?: string }>;
  updateProfile: (updates: Partial<UserProfile>) => Promise<void>;
  addPointsAndStats: (pointsDelta: number, won: boolean, correctCount?: number) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function mapFirebaseAuthError(err: unknown): AuthErrorState {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code: unknown }).code)
      : 'auth/unknown';
  const rawMessage = err instanceof Error ? err.message : String(err);
  const currentDomain = typeof window !== 'undefined' ? window.location.hostname : '';

  switch (code) {
    case 'auth/popup-closed-by-user':
      return {
        code,
        message: 'A janela de login do Google foi fechada antes de concluir.',
      };
    case 'auth/cancelled-popup-request':
      return {
        code,
        message: 'Uma solicitação de login anterior foi cancelada. Tente novamente.',
      };
    case 'auth/popup-blocked':
      return {
        code,
        message:
          'O navegador bloqueou o pop-up do Google. Libere pop-ups para este site ou use o login por redirecionamento.',
        canRetryRedirect: true,
      };
    case 'auth/unauthorized-domain':
      return {
        code,
        message: `O domínio "${currentDomain}" ainda não está autorizado no Firebase Authentication.`,
        domain: currentDomain,
      };
    case 'auth/operation-not-allowed':
      return {
        code,
        message:
          'O provedor Google não está ativado no Firebase Console (Authentication → Sign-in method).',
      };
    case 'auth/network-request-failed':
      return {
        code,
        message: 'Falha de conexão com o servidor de autenticação. Verifique sua internet.',
      };
    default:
      return {
        code,
        message: `Não foi possível entrar com o Google (${code}). ${rawMessage}`,
        canRetryRedirect: true,
      };
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<AuthErrorState | null>(null);
  const [needsUsernameSetup, setNeedsUsernameSetup] = useState(false);
  const [isGuest, setIsGuest] = useState(false);

  const isGuestRef = useRef(isGuest);
  isGuestRef.current = isGuest;

  const clearAuthError = () => setAuthError(null);

  // Initial connection test & redirect result check
  useEffect(() => {
    testConnection();
    getRedirectResult(auth).catch((err) => {
      if (err) {
        setAuthError(mapFirebaseAuthError(err));
      }
    });
  }, []);

  // Listen for Firebase Auth state changes (stable listener)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (!currentUser) {
        if (!isGuestRef.current) {
          setProfile(null);
          setNeedsUsernameSetup(false);
        }
        setAuthReady(true);
        setLoading(false);
        return;
      }

      // Signed in via Google
      setIsGuest(false);
      setAuthError(null);

      try {
        const userDocRef = doc(db, 'users', currentUser.uid);
        const userDocSnap = await getDoc(userDocRef);

        if (userDocSnap.exists()) {
          setProfile(userDocSnap.data() as UserProfile);
          setNeedsUsernameSetup(false);
        } else {
          setNeedsUsernameSetup(true);
        }
      } catch (err) {
        console.warn('Error reading profile, may need initial setup:', err);
        setNeedsUsernameSetup(true);
      } finally {
        setAuthReady(true);
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  // Subscribe to real-time profile updates if signed in
  useEffect(() => {
    if (!user || needsUsernameSetup || isGuest) return;

    const userDocRef = doc(db, 'users', user.uid);
    const unsubscribe = onSnapshot(
      userDocRef,
      (docSnap) => {
        if (docSnap.exists()) {
          setProfile(docSnap.data() as UserProfile);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
      }
    );

    return () => unsubscribe();
  }, [user, needsUsernameSetup, isGuest]);

  const loginWithGoogle = async () => {
    if (isSigningIn) return;
    setAuthError(null);
    setIsSigningIn(true);
    try {
      setIsGuest(false);
      await setPersistence(auth, browserLocalPersistence).catch(() => {});
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      console.error('Google Sign In failed:', error);
      setAuthError(mapFirebaseAuthError(error));
    } finally {
      setIsSigningIn(false);
    }
  };

  const loginWithGoogleRedirect = async () => {
    setAuthError(null);
    setIsSigningIn(true);
    try {
      setIsGuest(false);
      await setPersistence(auth, browserLocalPersistence).catch(() => {});
      await signInWithRedirect(auth, googleProvider);
    } catch (error) {
      console.error('Google Redirect Sign In failed:', error);
      setAuthError(mapFirebaseAuthError(error));
      setIsSigningIn(false);
    }
  };

  const loginAsGuest = () => {
    setAuthError(null);
    const guestUid = 'guest_' + Math.random().toString(36).substring(2, 9);
    const guestUsername = 'cronos_' + Math.floor(100 + Math.random() * 900);
    const guestProfile: UserProfile = {
      uid: guestUid,
      username: guestUsername,
      displayName: 'Duelista Convidado',
      avatarUrl: `https://api.dicebear.com/7.x/bottts/svg?seed=${guestUsername}`,
      avatarFrame: 'bronze',
      points: 250,
      level: 1,
      wins: 1,
      losses: 0,
      correctAnswers: 2,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setIsGuest(true);
    setProfile(guestProfile);
    setNeedsUsernameSetup(false);
    setAuthReady(true);
    setLoading(false);
  };

  const logout = async () => {
    setIsSigningIn(false);
    try {
      if (isGuest) {
        setIsGuest(false);
        setProfile(null);
      } else {
        await firebaseSignOut(auth);
      }
      setProfile(null);
      setNeedsUsernameSetup(false);
    } catch (err) {
      console.error('Logout error:', err);
    }
  };

  const registerUsername = async (
    usernameRaw: string,
    pin?: string,
    chosenAvatarId?: string
  ): Promise<{ success: boolean; error?: string }> => {
    const username = usernameRaw.trim().toLowerCase();

    if (!/^[a-z0-9_]{3,20}$/.test(username)) {
      return {
        success: false,
        error: 'O nome de usuário deve ter entre 3 e 20 caracteres (apenas letras, números e _).',
      };
    }

    if (!user) {
      return { success: false, error: 'Usuário não autenticado.' };
    }

    try {
      const usernameDocRef = doc(db, 'usernames', username);
      const usernameSnap = await getDoc(usernameDocRef);

      if (usernameSnap.exists()) {
        return {
          success: false,
          error: `O nome de usuário "@${username}" já está em uso. Escolha outro!`,
        };
      }

      await setDoc(usernameDocRef, {
        username,
        uid: user.uid,
        createdAt: new Date().toISOString(),
      });

      const initialPoints = 0;
      const initialLevelInfo = calculateLevel(initialPoints);

      const avatarSeed = chosenAvatarId || username;
      const avatarUrl =
        chosenAvatarId === undefined && user.photoURL
          ? user.photoURL
          : `https://api.dicebear.com/7.x/bottts/svg?seed=${avatarSeed}`;

      const cleanPin = pin?.trim();
      const newProfile: UserProfile = {
        uid: user.uid,
        username,
        displayName: user.displayName || username,
        avatarUrl,
        avatarFrame: initialLevelInfo.frame,
        ...(cleanPin ? { profilePin: cleanPin } : {}),
        ...(chosenAvatarId ? { avatarId: chosenAvatarId } : {}),
        points: initialPoints,
        level: initialLevelInfo.level,
        wins: 0,
        losses: 0,
        correctAnswers: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      await setDoc(doc(db, 'users', user.uid), newProfile);
      setProfile(newProfile);
      setNeedsUsernameSetup(false);

      return { success: true };
    } catch (err: unknown) {
      console.error('Registration error:', err);
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Falha ao salvar perfil.',
      };
    }
  };

  const updateProfile = async (updates: Partial<UserProfile>) => {
    if (isGuest && profile) {
      setProfile({ ...profile, ...updates, updatedAt: new Date().toISOString() });
      return;
    }

    if (!user || !profile) return;

    try {
      const userDocRef = doc(db, 'users', user.uid);
      const sanitizedEntries = Object.entries(updates).filter(([, val]) => val !== undefined);
      const payload = {
        ...Object.fromEntries(sanitizedEntries),
        updatedAt: new Date().toISOString(),
      };
      await updateDoc(userDocRef, payload);
      setProfile((prev) => (prev ? { ...prev, ...payload } : null));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  const addPointsAndStats = async (
    pointsDelta: number,
    won: boolean,
    correctCount = 0
  ) => {
    if (!profile) return;

    const newPoints = Math.max(0, (profile.points || 0) + pointsDelta);
    const levelInfo = calculateLevel(newPoints);
    const newWins = won ? (profile.wins || 0) + 1 : profile.wins || 0;
    const newLosses = won ? profile.losses || 0 : (profile.losses || 0) + 1;
    const newCorrect = (profile.correctAnswers || 0) + correctCount;

    const updates: Partial<UserProfile> = {
      points: newPoints,
      level: levelInfo.level,
      avatarFrame: levelInfo.frame,
      wins: newWins,
      losses: newLosses,
      correctAnswers: newCorrect,
    };

    await updateProfile(updates);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authReady,
        loading,
        isSigningIn,
        authError,
        clearAuthError,
        needsUsernameSetup,
        isGuest,
        loginWithGoogle,
        loginWithGoogleRedirect,
        loginAsGuest,
        logout,
        registerUsername,
        updateProfile,
        addPointsAndStats,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
