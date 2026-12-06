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
import { Zap, Heart, Shield } from 'lucide-react';

function MainLayout() {
  const { user, profile, loading, needsUsernameSetup, authReady } = useAuth();
  const [currentView, setCurrentView] = useState<'rooms' | 'catalog' | 'profile' | 'lobby'>('rooms');
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [selectedCatalogGameId, setSelectedCatalogGameId] = useState<string>('stop-in-time');
  const [isJoinModalOpen, setIsJoinModalOpen] = useState(false);
  const [prefilledJoinCode, setPrefilledJoinCode] = useState<string>('');
  const [isDarkMode, setIsDarkMode] = useState(true);

  // Read URL query parameter ?autostart=1 or room code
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
      <div className="min-h-screen bg-zinc-950 flex flex-col items-center justify-center space-y-4 text-zinc-100">
        <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
          <Zap className="w-6 h-6 animate-pulse" />
        </div>
        <p className="text-sm font-medium text-zinc-400">Inicializando TimeDuel...</p>
      </div>
    );
  }

  return (
    <div
      className={`min-h-screen flex flex-col transition-colors duration-200 ${
        isDarkMode ? 'bg-zinc-950 text-zinc-100' : 'bg-zinc-100 text-zinc-900'
      }`}
    >
      {/* Navigation Bar */}
      <Navbar
        currentView={currentView}
        onNavigate={(view) => {
          setActiveRoomId(null);
          setCurrentView(view);
        }}
        isDarkMode={isDarkMode}
        onToggleTheme={toggleTheme}
      />

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {/* If user is not logged in and not in guest mode, offer Hero view */}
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

      {/* Modals */}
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

      {/* Mandatory First-Time Username Setup */}
      {needsUsernameSetup && <UsernameSetupModal />}

      {/* Footer */}
      <footer className="w-full border-t border-zinc-800/60 py-6 text-center text-xs text-zinc-500">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="font-bold text-zinc-400">TimeDuel</span>
            <span>• Plataforma Multiplayer de Minijogos</span>
          </div>
          <div className="flex items-center gap-4 text-[11px] text-zinc-500 font-mono">
            <span>Firebase Auth & Firestore Realtime</span>
            <span>•</span>
            <span>Arquitetura Modular Plugável</span>
          </div>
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
