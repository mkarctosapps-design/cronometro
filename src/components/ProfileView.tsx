import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { AvatarWithFrame } from './AvatarWithFrame';
import { calculateLevel, LEVEL_TIERS } from '../utils/levels';
import { MatchHistoryItem } from '../types';
import { db } from '../firebase/config';
import { collection, query, where, limit, getDocs } from 'firebase/firestore';
import { Trophy, Edit3, Check } from 'lucide-react';

const AVATAR_SEEDS = ['chronos', 'valkyrie', 'cyber', 'ninja', 'astral', 'titan', 'phoenix', 'spectre'];

export const ProfileView: React.FC = () => {
  const { profile, updateProfile, isGuest } = useAuth();
  const [matchHistory, setMatchHistory] = useState<MatchHistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editDisplayName, setEditDisplayName] = useState(profile?.displayName || '');
  const [editAvatarSeed, setEditAvatarSeed] = useState(profile?.avatarId || 'chronos');
  const [activeTab, setActiveTab] = useState<'stats' | 'history' | 'tiers'>('stats');

  const levelInfo = calculateLevel(profile?.points || 0);
  const totalMatches = (profile?.wins || 0) + (profile?.losses || 0);
  const winRate = totalMatches > 0 ? Math.round(((profile?.wins || 0) / totalMatches) * 100) : 0;

  useEffect(() => {
    if (!profile || isGuest) {
      setMatchHistory([
        {
          matchId: 'demo-1',
          roomId: 'ARENA1',
          gameId: 'stop-in-time',
          gameTitle: 'Pare no Tempo',
          winnerUid: profile?.uid || 'guest',
          winnerName: profile?.displayName || 'Você',
          playerUids: [profile?.uid || 'guest', 'bot_1'],
          playerSummary: [
            {
              uid: profile?.uid || 'guest',
              displayName: profile?.displayName || 'Você',
              username: profile?.username || 'você',
              avatarFrame: profile?.avatarFrame || 'bronze',
              score: 175,
              isWinner: true,
              pointsEarned: 175,
            },
            {
              uid: 'bot_1',
              displayName: 'Duelista Fantasma',
              username: 'cronos_bot',
              avatarFrame: 'silver',
              score: 35,
              isWinner: false,
              pointsEarned: 35,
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
    <div className="w-full space-y-6">
      {/* Profile Overview Card */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-6 sm:p-8 space-y-6">
        <div className="flex flex-col md:flex-row items-center md:items-start justify-between gap-6">
          <div className="flex flex-col sm:flex-row items-center gap-5 text-center sm:text-left">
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
                <h1 className="text-2xl sm:text-3xl font-bold text-zinc-900 dark:text-zinc-50 tracking-tight">
                  {profile.displayName}
                </h1>
              </div>

              <p className="text-sm font-mono text-indigo-600 dark:text-indigo-400">
                @{profile.username}
              </p>

              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {levelInfo.title} · Membro desde {new Date(profile.createdAt).toLocaleDateString('pt-BR')}
                {profile.profilePin ? ' · PIN ativo' : ''}
              </p>

              <div className="pt-2">
                <button
                  onClick={() => {
                    setEditDisplayName(profile.displayName);
                    setEditAvatarSeed(profile.avatarId || 'chronos');
                    setIsEditing(!isEditing);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 transition-colors cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  {isEditing ? 'Cancelar edição' : 'Editar perfil'}
                </button>
              </div>
            </div>
          </div>

          {/* Level Progress */}
          <div className="w-full sm:w-72 p-4 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-medium">
              <span className="text-zinc-500 dark:text-zinc-400">Progresso para o próximo nível</span>
              <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400 tabular-nums">
                {levelInfo.progressPercent}%
              </span>
            </div>

            <div className="w-full h-2 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-indigo-600 dark:bg-indigo-500 transition-all duration-300"
                style={{ width: `${levelInfo.progressPercent}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-xs font-mono text-zinc-500 dark:text-zinc-400 tabular-nums">
              <span>{profile.points} XP</span>
              <span>Meta: {levelInfo.pointsForNextLevel} XP</span>
            </div>

            <p className="text-xs text-zinc-500 pt-1 border-t border-zinc-200/80 dark:border-zinc-800">
              Moldura atual: <span className="text-zinc-900 dark:text-zinc-200 font-medium">{levelInfo.frameLabel}</span>
            </p>
          </div>
        </div>

        {isEditing && (
          <div className="pt-6 border-t border-zinc-100 dark:border-zinc-800 space-y-4">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Personalizar perfil
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                  Nome de exibição
                </label>
                <input
                  type="text"
                  value={editDisplayName}
                  onChange={(e) => setEditDisplayName(e.target.value)}
                  maxLength={40}
                  className="w-full px-3.5 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                  Avatar
                </label>
                <div className="flex flex-wrap gap-2">
                  {AVATAR_SEEDS.map((seed) => (
                    <button
                      key={seed}
                      type="button"
                      onClick={() => setEditAvatarSeed(seed)}
                      className={`p-1.5 rounded-xl border transition-colors cursor-pointer ${
                        editAvatarSeed === seed
                          ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/10'
                          : 'border-zinc-200 dark:border-zinc-800'
                      }`}
                    >
                      <img
                        src={`https://api.dicebear.com/7.x/bottts/svg?seed=${seed}`}
                        alt={seed}
                        referrerPolicy="no-referrer"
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
                className="px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-600 dark:text-zinc-400 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                onClick={handleSaveEdit}
                className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" /> Salvar alterações
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-6 border-b border-zinc-200 dark:border-zinc-800 text-sm font-medium">
        <button
          onClick={() => setActiveTab('stats')}
          className={`pb-3 border-b-2 transition-colors cursor-pointer ${
            activeTab === 'stats'
              ? 'border-indigo-600 dark:border-indigo-400 text-zinc-900 dark:text-zinc-100 font-semibold'
              : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
          }`}
        >
          Estatísticas e conquistas
        </button>
        <button
          onClick={() => setActiveTab('history')}
          className={`pb-3 border-b-2 transition-colors cursor-pointer ${
            activeTab === 'history'
              ? 'border-indigo-600 dark:border-indigo-400 text-zinc-900 dark:text-zinc-100 font-semibold'
              : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
          }`}
        >
          Histórico ({matchHistory.length})
        </button>
        <button
          onClick={() => setActiveTab('tiers')}
          className={`pb-3 border-b-2 transition-colors cursor-pointer ${
            activeTab === 'tiers'
              ? 'border-indigo-600 dark:border-indigo-400 text-zinc-900 dark:text-zinc-100 font-semibold'
              : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
          }`}
        >
          Molduras
        </button>
      </div>

      {activeTab === 'stats' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-5 space-y-1">
              <span className="text-xs text-zinc-500 dark:text-zinc-400">Pontos totais</span>
              <div className="text-3xl font-bold font-mono text-zinc-900 dark:text-zinc-50 tabular-nums">
                {profile.points}
              </div>
              <p className="text-xs text-zinc-500">XP acumulado</p>
            </div>

            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-5 space-y-1">
              <span className="text-xs text-zinc-500 dark:text-zinc-400">Vitórias</span>
              <div className="text-3xl font-bold font-mono text-emerald-600 dark:text-emerald-400 tabular-nums">
                {profile.wins}
              </div>
              <p className="text-xs text-zinc-500">Duelos vencidos</p>
            </div>

            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-5 space-y-1">
              <span className="text-xs text-zinc-500 dark:text-zinc-400">Taxa de vitória</span>
              <div className="text-3xl font-bold font-mono text-zinc-900 dark:text-zinc-50 tabular-nums">
                {winRate}%
              </div>
              <p className="text-xs text-zinc-500">{totalMatches} partidas</p>
            </div>

            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-5 space-y-1">
              <span className="text-xs text-zinc-500 dark:text-zinc-400">Acertos na margem</span>
              <div className="text-3xl font-bold font-mono text-indigo-600 dark:text-indigo-400 tabular-nums">
                {profile.correctAnswers || 0}
              </div>
              <p className="text-xs text-zinc-500">Jogadas precisas</p>
            </div>
          </div>

          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-6 space-y-4">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Conquistas desbloqueáveis
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {[
                { title: 'Primeira vitória', desc: 'Vença seu 1º duelo multiplayer', unlocked: profile.wins > 0 },
                { title: 'Veterano do tempo', desc: 'Alcance o nível 5', unlocked: profile.level >= 5 },
                { title: 'Acúmulo cósmico', desc: 'Acumule 500+ XP', unlocked: profile.points >= 500 },
                { title: 'Mestre da arena', desc: 'Conquiste 5 vitórias', unlocked: profile.wins >= 5 },
                { title: 'Moldura de ouro', desc: 'Alcance o nível 13', unlocked: profile.level >= 13 },
                { title: 'Competidor ativo', desc: 'Dispute 10 partidas', unlocked: totalMatches >= 10 },
              ].map((badge) => (
                <div
                  key={badge.title}
                  className={`p-4 rounded-xl border ${
                    badge.unlocked
                      ? 'border-emerald-500/40 bg-emerald-50/40 dark:bg-emerald-500/10'
                      : 'border-zinc-200 dark:border-zinc-800 opacity-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {badge.title}
                    </h4>
                    <span className="text-xs text-zinc-500">
                      {badge.unlocked ? 'Concluído' : 'Bloqueado'}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">{badge.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'history' && (
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-6 space-y-4">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Histórico de partidas
          </h3>

          {loadingHistory ? (
            <p className="py-8 text-center text-sm text-zinc-500">Carregando histórico...</p>
          ) : matchHistory.length === 0 ? (
            <div className="py-10 text-center text-zinc-500 space-y-2">
              <Trophy className="w-7 h-7 mx-auto text-zinc-400" />
              <p className="text-sm">Nenhuma partida registrada ainda.</p>
            </div>
          ) : (
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {matchHistory.map((match) => {
                const isWinner = match.winnerUid === profile.uid;
                const mySummary = match.playerSummary?.find((p) => p.uid === profile.uid);
                const xp = mySummary?.pointsEarned ?? (isWinner ? 150 : 35);
                const formattedDate = new Date(match.createdAt).toLocaleDateString('pt-BR', {
                  day: '2-digit',
                  month: '2-digit',
                  hour: '2-digit',
                  minute: '2-digit',
                });

                return (
                  <div
                    key={match.matchId}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-xs font-semibold ${
                            isWinner
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-zinc-500 dark:text-zinc-400'
                          }`}
                        >
                          {isWinner ? 'Vitória' : 'Participação'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                          {match.gameTitle}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-xs font-mono text-zinc-500">Sala {match.roomId}</span>
                      </div>
                      <p className="text-xs text-zinc-500 mt-0.5">
                        Vencedor: {match.winnerName} · {formattedDate}
                      </p>
                    </div>

                    <div className="text-left sm:text-right">
                      <span
                        className={`text-sm font-mono font-semibold tabular-nums ${
                          isWinner
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-zinc-600 dark:text-zinc-400'
                        }`}
                      >
                        +{xp} XP
                      </span>
                      <p className="text-xs text-zinc-500">{match.playerUids.length} jogadores</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === 'tiers' && (
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-6 space-y-4">
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Sistema de níveis e molduras
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Evolua com vitórias e jogadas precisas para desbloquear novas molduras visíveis nos lobbies.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
            {LEVEL_TIERS.map((tier) => {
              const isUnlocked = levelInfo.level >= tier.minLevel;
              const isCurrent = levelInfo.frame === tier.frame;

              return (
                <div
                  key={tier.frame}
                  className={`p-4 rounded-xl border text-center flex flex-col items-center justify-between gap-3 ${
                    isCurrent
                      ? 'border-indigo-500 bg-indigo-50/40 dark:bg-indigo-500/10'
                      : isUnlocked
                      ? 'border-zinc-200 dark:border-zinc-800'
                      : 'border-zinc-200 dark:border-zinc-800 opacity-50'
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
                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 block">
                      {tier.title}
                    </span>
                    <span className="text-[11px] font-mono text-zinc-500 block mt-0.5">
                      Nível {tier.minLevel}
                      {tier.maxLevel < 999 ? `–${tier.maxLevel}` : '+'}
                    </span>
                  </div>

                  <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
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
