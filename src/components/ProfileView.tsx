import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { AvatarWithFrame } from './AvatarWithFrame';
import { calculateLevel, LEVEL_TIERS } from '../utils/levels';
import { MatchHistoryItem } from '../types';
import { db, handleFirestoreError, OperationType } from '../firebase/config';
import { collection, query, where, limit, getDocs, orderBy } from 'firebase/firestore';
import { 
  Trophy, 
  Flame, 
  Target, 
  Shield, 
  Clock, 
  Edit3, 
  Check, 
  Sparkles, 
  History, 
  Award,
  ChevronRight,
  TrendingUp
} from 'lucide-react';

const AVATAR_SEEDS = ['chronos', 'valkyrie', 'cyber', 'ninja', 'astral', 'titan', 'phoenix', 'spectre'];

export const ProfileView: React.FC = () => {
  const { profile, user, updateProfile, isGuest } = useAuth();
  const [matchHistory, setMatchHistory] = useState<MatchHistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editDisplayName, setEditDisplayName] = useState(profile?.displayName || '');
  const [editAvatarSeed, setEditAvatarSeed] = useState(profile?.avatarId || 'chronos');
  const [activeTab, setActiveTab] = useState<'stats' | 'history' | 'tiers'>('stats');

  const levelInfo = calculateLevel(profile?.points || 0);
  const totalMatches = (profile?.wins || 0) + (profile?.losses || 0);
  const winRate = totalMatches > 0 ? Math.round(((profile?.wins || 0) / totalMatches) * 100) : 0;

  // Load match history
  useEffect(() => {
    if (!profile || isGuest) {
      // Guest demo history
      setMatchHistory([
        {
          matchId: 'demo-1',
          roomId: 'ARENA1',
          gameId: 'reaction-duel',
          gameTitle: 'Reflexo Cronometrado',
          winnerUid: profile?.uid || 'guest',
          winnerName: profile?.displayName || 'Você',
          playerUids: [profile?.uid || 'guest', 'bot_1'],
          playerSummary: [
            {
              uid: profile?.uid || 'guest',
              displayName: profile?.displayName || 'Você',
              username: profile?.username || 'você',
              avatarFrame: profile?.avatarFrame || 'bronze',
              score: 280,
              isWinner: true,
              pointsEarned: 140,
            },
            {
              uid: 'bot_1',
              displayName: 'CyberBot',
              username: 'cyber_bot',
              avatarFrame: 'bronze',
              score: 210,
              isWinner: false,
              pointsEarned: 40,
            },
          ],
          createdAt: new Date(Date.now() - 3600000).toISOString(),
        },
      ]);
      return;
    }

    const loadHistory = async () => {
      setLoadingHistory(true);
      try {
        const q = query(
          collection(db, 'matchHistory'),
          where('playerUids', 'array-contains', profile.uid),
          limit(10)
        );
        const snap = await getDocs(q);
        const items = snap.docs.map((d) => d.data() as MatchHistoryItem);
        // Sort descending by date
        items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setMatchHistory(items);
      } catch (err) {
        console.warn('Could not load history:', err);
      } finally {
        setLoadingHistory(false);
      }
    };

    loadHistory();
  }, [profile, isGuest]);

  const handleSaveEdit = async () => {
    if (!editDisplayName.trim()) return;
    const newAvatarUrl = `https://api.dicebear.com/7.x/bottts/svg?seed=${editAvatarSeed}`;
    await updateProfile({
      displayName: editDisplayName.trim(),
      avatarId: editAvatarSeed,
      avatarUrl: newAvatarUrl,
    });
    setIsEditing(false);
  };

  if (!profile) return null;

  return (
    <div className="w-full max-w-5xl mx-auto space-y-6 animate-in fade-in duration-300">
      {/* Profile Header Card */}
      <div className="relative overflow-hidden bg-zinc-900/90 border border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-xl backdrop-blur-xl">
        {/* Background ambient lighting matching current frame tier */}
        <div
          className={`absolute -top-24 -right-24 w-80 h-80 rounded-full blur-3xl opacity-20 pointer-events-none ${
            levelInfo.frame === 'cosmic'
              ? 'bg-purple-500'
              : levelInfo.frame === 'emerald'
              ? 'bg-emerald-500'
              : levelInfo.frame === 'gold'
              ? 'bg-amber-400'
              : levelInfo.frame === 'silver'
              ? 'bg-slate-300'
              : 'bg-amber-700'
          }`}
        />

        <div className="relative z-10 flex flex-col md:flex-row items-center md:items-start justify-between gap-6">
          {/* Avatar and Basic Details */}
          <div className="flex flex-col sm:flex-row items-center gap-6 text-center sm:text-left">
            <AvatarWithFrame
              avatarUrl={profile.avatarUrl}
              displayName={profile.displayName}
              frame={levelInfo.frame}
              level={levelInfo.level}
              size="2xl"
              showBadge={true}
            />

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <h1 className="text-2xl sm:text-3xl font-black text-zinc-100 tracking-tight">
                  {profile.displayName}
                </h1>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                    levelInfo.frame === 'emerald'
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : levelInfo.frame === 'gold'
                      ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                      : levelInfo.frame === 'silver'
                      ? 'bg-slate-500/15 text-slate-200 border-slate-500/30'
                      : levelInfo.frame === 'cosmic'
                      ? 'bg-purple-500/15 text-purple-200 border-purple-500/30'
                      : 'bg-amber-800/15 text-amber-300 border-amber-700/30'
                  }`}
                >
                  {levelInfo.badge} {levelInfo.title}
                </span>
              </div>

              <p className="text-sm font-mono text-emerald-400 font-medium">@{profile.username}</p>

              <p className="text-xs text-zinc-400 flex items-center justify-center sm:justify-start gap-1.5">
                <Shield className="w-3.5 h-3.5 text-zinc-500" />
                Membro desde {new Date(profile.createdAt).toLocaleDateString('pt-BR')}
                {profile.profilePin && (
                  <span className="text-[10px] px-1.5 py-0.5 bg-zinc-800 rounded text-zinc-400 ml-1">
                    PIN Ativo
                  </span>
                )}
              </p>

              {/* Edit Profile Button */}
              <div className="pt-2">
                <button
                  onClick={() => {
                    setEditDisplayName(profile.displayName);
                    setEditAvatarSeed(profile.avatarId || 'chronos');
                    setIsEditing(!isEditing);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-800/80 hover:bg-zinc-700 border border-zinc-700 text-xs font-semibold text-zinc-300 transition-colors"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  {isEditing ? 'Cancelar Edição' : 'Personalizar Avatar'}
                </button>
              </div>
            </div>
          </div>

          {/* Level & Points Progress Widget */}
          <div className="w-full sm:w-72 bg-zinc-950/70 border border-zinc-800/80 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-zinc-400">Progresso do Nível</span>
              <span className="text-emerald-400 font-mono font-bold">
                {levelInfo.progressPercent}%
              </span>
            </div>

            {/* Progress Bar */}
            <div className="w-full h-2.5 rounded-full bg-zinc-800 overflow-hidden p-0.5">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-500"
                style={{ width: `${levelInfo.progressPercent}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-[11px] text-zinc-400 font-mono">
              <span>{profile.points} XP total</span>
              <span>Próximo: {levelInfo.pointsForNextLevel} XP</span>
            </div>

            <div className="pt-1 text-[11px] text-zinc-400 text-center border-t border-zinc-800/80">
              Moldura Atual: <span className="text-zinc-200 font-semibold">{levelInfo.frameLabel}</span>
            </div>
          </div>
        </div>

        {/* Inline Edit Form */}
        {isEditing && (
          <div className="mt-6 pt-6 border-t border-zinc-800 space-y-4 animate-in slide-in-from-top-2 duration-200">
            <h3 className="text-sm font-bold text-zinc-200 uppercase tracking-wider">
              Editar Nome e Avatar
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">Nome de Exibição</label>
                <input
                  type="text"
                  value={editDisplayName}
                  onChange={(e) => setEditDisplayName(e.target.value)}
                  maxLength={40}
                  className="w-full px-3.5 py-2 rounded-xl bg-zinc-950 border border-zinc-700 text-sm text-zinc-100 outline-none focus:border-emerald-400"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">Escolher Visual de Avatar</label>
                <div className="flex flex-wrap gap-2">
                  {AVATAR_SEEDS.map((seed) => (
                    <button
                      key={seed}
                      type="button"
                      onClick={() => setEditAvatarSeed(seed)}
                      className={`p-1 rounded-xl border transition-all ${
                        editAvatarSeed === seed
                          ? 'border-emerald-400 bg-emerald-500/10'
                          : 'border-zinc-800 hover:border-zinc-700 bg-zinc-950'
                      }`}
                    >
                      <img
                        src={`https://api.dicebear.com/7.x/bottts/svg?seed=${seed}`}
                        alt={seed}
                        className="w-7 h-7"
                      />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                onClick={() => setIsEditing(false)}
                className="px-3.5 py-1.5 rounded-xl border border-zinc-700 text-xs font-semibold text-zinc-400 hover:bg-zinc-800"
              >
                Cancelar
              </button>
              <button
                onClick={handleSaveEdit}
                className="px-4 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" /> Salvar Alterações
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Tabs Navigation */}
      <div className="flex items-center gap-2 border-b border-zinc-800 pb-2">
        <button
          onClick={() => setActiveTab('stats')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === 'stats'
              ? 'bg-zinc-800 text-emerald-400 border border-zinc-700'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Award className="w-4 h-4" /> Estatísticas e Badges
        </button>
        <button
          onClick={() => setActiveTab('history')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === 'history'
              ? 'bg-zinc-800 text-emerald-400 border border-zinc-700'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <History className="w-4 h-4" /> Histórico de Partidas ({matchHistory.length})
        </button>
        <button
          onClick={() => setActiveTab('tiers')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === 'tiers'
              ? 'bg-zinc-800 text-emerald-400 border border-zinc-700'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Sparkles className="w-4 h-4" /> Evolução de Molduras
        </button>
      </div>

      {/* Tab: Stats */}
      {activeTab === 'stats' && (
        <div className="space-y-6">
          {/* Key Metric Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-zinc-900/80 border border-zinc-800/80 rounded-2xl p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between text-zinc-400 mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider">Pontos Totais</span>
                <Flame className="w-4 h-4 text-amber-400" />
              </div>
              <div>
                <span className="text-2xl sm:text-3xl font-black font-mono text-zinc-100">
                  {profile.points}
                </span>
                <p className="text-[11px] text-zinc-500 mt-0.5">acumulados em duelos</p>
              </div>
            </div>

            <div className="bg-zinc-900/80 border border-zinc-800/80 rounded-2xl p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between text-zinc-400 mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider">Vitórias</span>
                <Trophy className="w-4 h-4 text-emerald-400" />
              </div>
              <div>
                <span className="text-2xl sm:text-3xl font-black font-mono text-emerald-400">
                  {profile.wins}
                </span>
                <p className="text-[11px] text-zinc-500 mt-0.5">duelos vencidos</p>
              </div>
            </div>

            <div className="bg-zinc-900/80 border border-zinc-800/80 rounded-2xl p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between text-zinc-400 mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider">Taxa de Vitória</span>
                <TrendingUp className="w-4 h-4 text-teal-400" />
              </div>
              <div>
                <span className="text-2xl sm:text-3xl font-black font-mono text-zinc-100">
                  {winRate}%
                </span>
                <p className="text-[11px] text-zinc-500 mt-0.5">em {totalMatches} partidas</p>
              </div>
            </div>

            <div className="bg-zinc-900/80 border border-zinc-800/80 rounded-2xl p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between text-zinc-400 mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider">Acertos Rápidos</span>
                <Target className="w-4 h-4 text-indigo-400" />
              </div>
              <div>
                <span className="text-2xl sm:text-3xl font-black font-mono text-indigo-400">
                  {profile.correctAnswers || 0}
                </span>
                <p className="text-[11px] text-zinc-500 mt-0.5">respostas perfeitas</p>
              </div>
            </div>
          </div>

          {/* Badges System */}
          <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-zinc-200 uppercase tracking-wider flex items-center gap-2">
                <Award className="w-4 h-4 text-emerald-400" /> Conquistas e Insígnias
              </h3>
              <span className="text-xs text-zinc-400">
                {(profile.wins > 0 ? 1 : 0) + (profile.level >= 5 ? 1 : 0) + (profile.points >= 500 ? 1 : 0)} de 6 desbloqueadas
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div
                className={`p-3.5 rounded-xl border flex items-center gap-3 ${
                  profile.wins > 0
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-zinc-100'
                    : 'bg-zinc-950/40 border-zinc-800/60 opacity-50'
                }`}
              >
                <div className="w-10 h-10 rounded-xl bg-zinc-800 flex items-center justify-center text-xl shrink-0">
                  ⚔️
                </div>
                <div>
                  <h4 className="text-xs font-bold">Primeiro Sangue</h4>
                  <p className="text-[10px] text-zinc-400">Vença seu 1º duelo multiplayer</p>
                </div>
              </div>

              <div
                className={`p-3.5 rounded-xl border flex items-center gap-3 ${
                  profile.level >= 5
                    ? 'bg-amber-500/10 border-amber-500/30 text-zinc-100'
                    : 'bg-zinc-950/40 border-zinc-800/60 opacity-50'
                }`}
              >
                <div className="w-10 h-10 rounded-xl bg-zinc-800 flex items-center justify-center text-xl shrink-0">
                  ⚡
                </div>
                <div>
                  <h4 className="text-xs font-bold">Veterano do Tempo</h4>
                  <p className="text-[10px] text-zinc-400">Alcance o Nível 5</p>
                </div>
              </div>

              <div
                className={`p-3.5 rounded-xl border flex items-center gap-3 ${
                  profile.points >= 500
                    ? 'bg-indigo-500/10 border-indigo-500/30 text-zinc-100'
                    : 'bg-zinc-950/40 border-zinc-800/60 opacity-50'
                }`}
              >
                <div className="w-10 h-10 rounded-xl bg-zinc-800 flex items-center justify-center text-xl shrink-0">
                  💎
                </div>
                <div>
                  <h4 className="text-xs font-bold">Acúmulo Cósmico</h4>
                  <p className="text-[10px] text-zinc-400">Acumule 500+ pontos</p>
                </div>
              </div>

              <div
                className={`p-3.5 rounded-xl border flex items-center gap-3 ${
                  profile.wins >= 5
                    ? 'bg-teal-500/10 border-teal-500/30 text-zinc-100'
                    : 'bg-zinc-950/40 border-zinc-800/60 opacity-50'
                }`}
              >
                <div className="w-10 h-10 rounded-xl bg-zinc-800 flex items-center justify-center text-xl shrink-0">
                  👑
                </div>
                <div>
                  <h4 className="text-xs font-bold">Mestre da Arena</h4>
                  <p className="text-[10px] text-zinc-400">Conquiste 5 vitórias</p>
                </div>
              </div>

              <div
                className={`p-3.5 rounded-xl border flex items-center gap-3 ${
                  profile.level >= 13
                    ? 'bg-purple-500/10 border-purple-500/30 text-zinc-100'
                    : 'bg-zinc-950/40 border-zinc-800/60 opacity-50'
                }`}
              >
                <div className="w-10 h-10 rounded-xl bg-zinc-800 flex items-center justify-center text-xl shrink-0">
                  🌌
                </div>
                <div>
                  <h4 className="text-xs font-bold">Moldura de Ouro</h4>
                  <p className="text-[10px] text-zinc-400">Alcance o Tier Mestre do Tempo</p>
                </div>
              </div>

              <div
                className={`p-3.5 rounded-xl border flex items-center gap-3 ${
                  totalMatches >= 10
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-zinc-100'
                    : 'bg-zinc-950/40 border-zinc-800/60 opacity-50'
                }`}
              >
                <div className="w-10 h-10 rounded-xl bg-zinc-800 flex items-center justify-center text-xl shrink-0">
                  🔥
                </div>
                <div>
                  <h4 className="text-xs font-bold">Guerreiro Fiel</h4>
                  <p className="text-[10px] text-zinc-400">Dispute 10 duelos na plataforma</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab: Match History */}
      {activeTab === 'history' && (
        <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-bold text-zinc-200 uppercase tracking-wider flex items-center gap-2">
            <History className="w-4 h-4 text-emerald-400" /> Histórico Recente de Duelos
          </h3>

          {loadingHistory ? (
            <div className="py-8 text-center text-zinc-400 text-xs">Carregando histórico...</div>
          ) : matchHistory.length === 0 ? (
            <div className="py-12 text-center text-zinc-500 space-y-2">
              <Trophy className="w-8 h-8 mx-auto text-zinc-600" />
              <p className="text-sm">Nenhuma partida finalizada ainda.</p>
              <p className="text-xs text-zinc-600">Crie ou entre em uma sala para iniciar seu primeiro duelo!</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {matchHistory.map((match) => {
                const isWinner = match.winnerUid === profile.uid;
                const formattedDate = new Date(match.createdAt).toLocaleDateString('pt-BR', {
                  day: '2-digit',
                  month: '2-digit',
                  hour: '2-digit',
                  minute: '2-digit',
                });

                return (
                  <div
                    key={match.matchId}
                    className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-4 rounded-xl bg-zinc-950/60 border border-zinc-800 hover:border-zinc-700 transition-colors gap-3"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm shrink-0 ${
                          isWinner
                            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                            : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
                        }`}
                      >
                        {isWinner ? 'VIT' : 'DER'}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-bold text-zinc-100">{match.gameTitle}</h4>
                          <span className="text-[10px] px-2 py-0.5 rounded bg-zinc-800 text-zinc-400 font-mono">
                            Sala {match.roomId}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-400 mt-0.5">
                          Vencedor: <span className="text-emerald-400 font-semibold">{match.winnerName}</span> • {formattedDate}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 self-end sm:self-center">
                      <div className="text-right">
                        <span
                          className={`text-sm font-mono font-bold ${
                            isWinner ? 'text-emerald-400' : 'text-zinc-400'
                          }`}
                        >
                          {isWinner ? '+140 XP' : '+25 XP'}
                        </span>
                        <p className="text-[10px] text-zinc-500">{match.playerUids.length} jogadores</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab: Frame Tiers Evolution */}
      {activeTab === 'tiers' && (
        <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-5 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-zinc-200 uppercase tracking-wider flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-400" /> Sistema de Níveis e Molduras
            </h3>
            <p className="text-xs text-zinc-400 mt-1">
              Conforme você acumula vitórias e pontos de reflexo, seu avatar ganha molduras dinâmicas exclusivas visíveis para todos os oponentes nos lobbies.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 pt-2">
            {LEVEL_TIERS.map((tier) => {
              const isUnlocked = levelInfo.level >= tier.minLevel;
              const isCurrent = levelInfo.frame === tier.frame;

              return (
                <div
                  key={tier.frame}
                  className={`p-4 rounded-2xl border text-center flex flex-col items-center justify-between space-y-3 transition-all ${
                    isCurrent
                      ? 'bg-zinc-800/80 border-emerald-400 ring-2 ring-emerald-400/20'
                      : isUnlocked
                      ? 'bg-zinc-900 border-zinc-700'
                      : 'bg-zinc-950/40 border-zinc-800/50 opacity-50'
                  }`}
                >
                  <AvatarWithFrame
                    displayName={tier.title}
                    frame={tier.frame}
                    level={tier.minLevel}
                    size="lg"
                    showBadge={true}
                  />

                  <div>
                    <span className="text-xs font-bold text-zinc-200 block">{tier.title}</span>
                    <span className="text-[10px] font-mono text-zinc-400 block mt-0.5">
                      Nível {tier.minLevel} {tier.maxLevel < 999 ? `a ${tier.maxLevel}` : '+'}
                    </span>
                  </div>

                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                      isCurrent
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : isUnlocked
                        ? 'bg-zinc-800 text-zinc-300'
                        : 'bg-zinc-900 text-zinc-600'
                    }`}
                  >
                    {isCurrent ? 'Atual' : isUnlocked ? 'Desbloqueado' : 'Bloqueado'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
