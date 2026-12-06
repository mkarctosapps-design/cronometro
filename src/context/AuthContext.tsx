import React, { createContext, useContext, useEffect, useState } from 'react';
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
  doc,
  getDoc,
  setDoc,
  updateDoc,
  onSnapshot,
} from 'firebase/firestore';
import { UserProfile } from '../types';
import { calculateLevel } from '../utils/levels';

interface AuthContextType {
  user: FirebaseUser | null;
  profile: UserProfile | null;
  authReady: boolean;
  loading: boolean;
  needsUsernameSetup: boolean;
  isGuest: boolean;
  loginWithGoogle: () => Promise<void>;
  loginAsGuest: () => void;
  logout: () => Promise<void>;
  registerUsername: (username: string, pin?: string, chosenAvatarId?: string) => Promise<{ success: boolean; error?: string }>;
  updateProfile: (updates: Partial<UserProfile>) => Promise<void>;
  addPointsAndStats: (pointsDelta: number, won: boolean, correctCount?: number) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [needsUsernameSetup, setNeedsUsernameSetup] = useState(false);
  const [isGuest, setIsGuest] = useState(false);

  // Initial connection test
  useEffect(() => {
    testConnection();
  }, []);

  // Listen for Firebase Auth state changes
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (!currentUser) {
        if (!isGuest) {
          setProfile(null);
          setNeedsUsernameSetup(false);
        }
        setAuthReady(true);
        setLoading(false);
        return;
      }

      // Check if user has an existing profile in Firestore
      try {
        const userDocRef = doc(db, 'users', currentUser.uid);
        const userDocSnap = await getDoc(userDocRef);

        if (userDocSnap.exists()) {
          const data = userDocSnap.data() as UserProfile;
          setProfile(data);
          setNeedsUsernameSetup(false);
        } else {
          // New user! Needs to pick a username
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
  }, [isGuest]);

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
    setLoading(true);
    try {
      setIsGuest(false);
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      console.error('Google Sign In failed:', error);
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const loginAsGuest = () => {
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
    setLoading(true);
    try {
      if (isGuest) {
        setIsGuest(false);
        setProfile(null);
      } else {
        await firebaseSignOut(auth);
      }
      setProfile(null);
      setNeedsUsernameSetup(false);
    } finally {
      setLoading(false);
    }
  };

  const registerUsername = async (
    usernameRaw: string,
    pin?: string,
    chosenAvatarId?: string
  ): Promise<{ success: boolean; error?: string }> => {
    const username = usernameRaw.trim().toLowerCase();

    // Regex check: 3 to 20 letters, numbers, and underscores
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
      // 1. Check if username doc already exists
      const usernameDocRef = doc(db, 'usernames', username);
      const usernameSnap = await getDoc(usernameDocRef);

      if (usernameSnap.exists()) {
        return {
          success: false,
          error: `O nome de usuário "@${username}" já está em uso. Escolha outro!`,
        };
      }

      // 2. Claim username in /usernames/{username}
      await setDoc(usernameDocRef, {
        username,
        uid: user.uid,
        createdAt: new Date().toISOString(),
      });

      // 3. Create user profile in /users/{uid}
      const initialPoints = 0;
      const initialLevelInfo = calculateLevel(initialPoints);

      const avatarSeed = chosenAvatarId || username;
      const avatarUrl =
        user.photoURL || `https://api.dicebear.com/7.x/bottts/svg?seed=${avatarSeed}`;

      const newProfile: UserProfile = {
        uid: user.uid,
        username,
        displayName: user.displayName || username,
        avatarUrl,
        avatarFrame: initialLevelInfo.frame,
        profilePin: pin ? pin.trim() : undefined,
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
      const payload = {
        ...updates,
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
        needsUsernameSetup,
        isGuest,
        loginWithGoogle,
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
