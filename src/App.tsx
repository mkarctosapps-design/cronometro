import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Navbar } from './components/Navbar';
import { RoomsList } from './components/RoomsList';
import { RoomLobby } from './components/RoomLobby';
import { ProfileView } from './components/ProfileView';
import { CatalogView } from './games/CatalogView';
import { CreateRoomModal } from './components/CreateRoomModal';
import { JoinRoomModal } from './components/JoinRoomModal';
import { UsernameSetupModal } from './components/UsernameSetupModal';
import { LandingHero } from './components/LandingHero';
import { Timer } from 'lucide-react';

function MainLayout() {
  const { profile, loading, needsUsernameSetup, authReady } = useAuth();
  const [currentView, setCurrentView] = useState<'rooms' | 'catalog' | 'profile' | 'lobby'>('rooms');
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [selectedCatalogGameId, setSelectedCatalogGameId] = useState<string>('stop-in-time');
  const [isJoinModalOpen, setIsJoinModalOpen] = useState(false);
  const [prefilledJoinCode, setPrefilledJoinCode] = useState<string>('');
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const saved = window.localStorage.getItem('timeduel_theme');
    return saved ? saved === 'dark' : true;
  });

  // Sync `.dark` class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDarkMode) {
      root.classList.add('dark');
      window.localStorage.setItem('timeduel_theme', 'dark');
    } else {
      root.classList.remove('dark');
      window.localStorage.setItem('timeduel_theme', 'light');
    }
  }, [isDarkMode]);

  // Read URL query parameter ?room=CODE
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (roomParam) {
      setActiveRoomId(roomParam.toUpperCase());
      setCurrentView('lobby');
    }
  }, []);

  const toggleTheme = () => {
    setIsDarkMode((prev) => !prev);
  };

  const handleSelectRoom = (roomId: string) => {
    setActiveRoomId(roomId);
    setCurrentView('lobby');
  };

  const handleOpenJoinWithCode = (code?: string) => {
    setPrefilledJoinCode(code || '');
    setIsJoinModalOpen(true);
  };

  const handleRoomCreated = (roomId: string) => {
    setActiveRoomId(roomId);
    setCurrentView('lobby');
  };

  const handleRoomJoined = (roomId: string) => {
    setActiveRoomId(roomId);
    setCurrentView('lobby');
  };

  const handleLeaveLobby = () => {
    setActiveRoomId(null);
    setCurrentView('rooms');
  };

  const handlePlayGameFromCatalog = (gameId: string) => {
    setSelectedCatalogGameId(gameId);
    setIsCreateModalOpen(true);
  };

  if (!authReady || loading) {
    return (
      <div className="min-h-screen bg-zinc-50 dark:bg-[#09090B] flex flex-col items-center justify-center gap-3 text-zinc-900 dark:text-zinc-100">
        <div className="w-10 h-10 rounded-xl bg-zinc-900 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
          <Timer className="w-5 h-5 animate-spin" />
        </div>
        <p className="text-sm font-medium text-zinc-600 dark:text-zinc-400">Carregando TimeDuel...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-zinc-50 text-zinc-900 dark:bg-[#09090B] dark:text-zinc-100 transition-colors duration-200">
      <Navbar
        currentView={currentView}
        onNavigate={(view) => {
          setActiveRoomId(null);
          setCurrentView(view);
        }}
        isDarkMode={isDarkMode}
        onToggleTheme={toggleTheme}
      />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
        {!profile ? (
          <LandingHero onExploreClick={() => setCurrentView('rooms')} />
        ) : (
          <>
            {currentView === 'lobby' && activeRoomId ? (
              <RoomLobby roomId={activeRoomId} onLeave={handleLeaveLobby} />
            ) : currentView === 'rooms' ? (
              <RoomsList
                onCreateRoomClick={() => setIsCreateModalOpen(true)}
                onJoinRoomClick={handleOpenJoinWithCode}
                onSelectRoom={handleSelectRoom}
              />
            ) : currentView === 'catalog' ? (
              <CatalogView onPlayGame={handlePlayGameFromCatalog} />
            ) : currentView === 'profile' ? (
              <ProfileView />
            ) : (
              <RoomsList
                onCreateRoomClick={() => setIsCreateModalOpen(true)}
                onJoinRoomClick={handleOpenJoinWithCode}
                onSelectRoom={handleSelectRoom}
              />
            )}
          </>
        )}
      </main>

      <CreateRoomModal
        isOpen={isCreateModalOpen}
        initialGameId={selectedCatalogGameId}
        onClose={() => setIsCreateModalOpen(false)}
        onRoomCreated={handleRoomCreated}
      />

      <JoinRoomModal
        isOpen={isJoinModalOpen}
        prefilledCode={prefilledJoinCode}
        onClose={() => setIsJoinModalOpen(false)}
        onJoined={handleRoomJoined}
      />

      {needsUsernameSetup && <UsernameSetupModal />}

      <footer className="w-full border-t border-zinc-200/80 dark:border-zinc-800/70 py-6 text-xs text-zinc-500 dark:text-zinc-500">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-zinc-800 dark:text-zinc-300">TimeDuel</span>
            <span aria-hidden="true">·</span>
            <span>Duelos multiplayer em tempo real</span>
          </div>
          <span className="text-zinc-500">Salas privadas · Perfil evolutivo</span>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <MainLayout />
    </AuthProvider>
  );
}
