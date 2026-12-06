import React, { useState, useEffect, useRef } from 'react';
import { GameModuleProps } from '../types';
import { Zap, Timer, Trophy, AlertTriangle, Play, RefreshCw, Flame } from 'lucide-react';

type DuelPhase = 'ready' | 'waiting' | 'active' | 'early' | 'round_result' | 'match_over';

interface PlayerRoundResult {
  round: number;
  timeMs: number | null;
  early: boolean;
  score: number;
}

export const ReactionDuel: React.FC<GameModuleProps> = ({
  room,
  members,
  currentUser,
  isHost,
  onFinishMatch,
  onExitGame,
}) => {
  const [currentRound, setCurrentRound] = useState(1);
  const maxRounds = 3;
  const [phase, setPhase] = useState<DuelPhase>('ready');
  const [myReactionTime, setMyReactionTime] = useState<number | null>(null);
  const [scores, setScores] = useState<Record<string, number>>({});
  const [roundHistory, setRoundHistory] = useState<Record<string, PlayerRoundResult[]>>({});
  const [countdown, setCountdown] = useState<number | null>(null);

  const startTimeRef = useRef<number>(0);
  const triggerTimeoutRef = useRef<number | null>(null);

  // Initialize scores
  useEffect(() => {
    const initialScores: Record<string, number> = {};
    members.forEach((m) => {
      initialScores[m.userId] = 0;
    });
    setScores(initialScores);
  }, [members]);

  const startRound = () => {
    setPhase('waiting');
    setMyReactionTime(null);
    setCountdown(null);

    // Random trigger delay between 2000ms and 5000ms
    const randomDelay = Math.floor(Math.random() * 3000) + 2000;

    triggerTimeoutRef.current = window.setTimeout(() => {
      startTimeRef.current = performance.now();
      setPhase('active');
    }, randomDelay);
  };

  const handleAction = () => {
    if (phase === 'waiting') {
      // Clicked too early! False start
      if (triggerTimeoutRef.current) {
        clearTimeout(triggerTimeoutRef.current);
      }
      setPhase('early');
      setMyReactionTime(null);
      // Penalty or 0 points for this round
      recordRoundResult(currentUser.uid, null, true, 0);
    } else if (phase === 'active') {
      const reactionTime = Math.round(performance.now() - startTimeRef.current);
      setMyReactionTime(reactionTime);
      setPhase('round_result');

      // Points based on speed: < 250ms = 100pts, 250-400ms = 70pts, > 400ms = 40pts
      let pts = 40;
      if (reactionTime < 220) pts = 120;
      else if (reactionTime < 300) pts = 90;
      else if (reactionTime < 450) pts = 60;

      recordRoundResult(currentUser.uid, reactionTime, false, pts);
    }
  };

  const recordRoundResult = (uid: string, timeMs: number | null, early: boolean, pts: number) => {
    setScores((prev) => ({
      ...prev,
      [uid]: (prev[uid] || 0) + pts,
    }));

    setRoundHistory((prev) => ({
      ...prev,
      [uid]: [...(prev[uid] || []), { round: currentRound, timeMs, early, score: pts }],
    }));
  };

  const nextRoundOrFinish = () => {
    if (currentRound < maxRounds) {
      setCurrentRound((r) => r + 1);
      setPhase('ready');
      setMyReactionTime(null);
    } else {
      setPhase('match_over');
      // Determine winner
      let highestScore = -1;
      let winnerUid = currentUser.uid;

      Object.entries(scores).forEach(([uid, sc]) => {
        if (sc > highestScore) {
          highestScore = sc;
          winnerUid = uid;
        }
      });

      if (isHost) {
        onFinishMatch({ winnerUid, scores });
      }
    }
  };

  // Keyboard shortcut: space bar to trigger
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        if (phase === 'waiting' || phase === 'active') {
          handleAction();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [phase]);

  return (
    <div className="flex flex-col items-center justify-between min-h-[620px] w-full max-w-4xl mx-auto p-4 sm:p-6 bg-zinc-900/90 backdrop-blur-xl border border-zinc-800 rounded-3xl shadow-2xl text-zinc-100">
      {/* Header Info */}
      <div className="w-full flex items-center justify-between pb-4 border-b border-zinc-800">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <Zap className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold tracking-tight text-zinc-100">Reflexo Cronometrado</h2>
            <p className="text-xs text-zinc-400">
              Rodada <span className="text-emerald-400 font-semibold">{currentRound}</span> de {maxRounds} • Sala {room.code}
            </p>
          </div>
        </div>

        <button
          onClick={onExitGame}
          className="text-xs px-3 py-1.5 rounded-lg border border-zinc-700 bg-zinc-800/80 hover:bg-zinc-700 text-zinc-300 transition-colors"
        >
          Sair para o Lobby
        </button>
      </div>

      {/* Main Interactive Stage */}
      <div className="w-full flex-1 flex flex-col items-center justify-center py-8">
        {phase === 'ready' && (
          <div className="text-center space-y-5 animate-in fade-in duration-300">
            <div className="w-20 h-20 mx-auto rounded-3xl bg-zinc-800/80 border border-zinc-700 flex items-center justify-center text-zinc-300 shadow-inner">
              <Timer className="w-10 h-10 text-emerald-400" />
            </div>
            <div>
              <h3 className="text-2xl font-bold text-zinc-100">Prepare seu reflexo!</h3>
              <p className="text-sm text-zinc-400 max-w-md mx-auto mt-1">
                Quando a tela ficar <span className="text-emerald-400 font-semibold">VERDE</span> com o sinal de disparo, clique no botão gigante ou aperte a tecla <kbd className="px-1.5 py-0.5 rounded bg-zinc-800 border border-zinc-700 text-xs font-mono text-zinc-200">ESPAÇO</kbd> o mais rápido possível!
              </p>
            </div>
            <button
              onClick={startRound}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 font-semibold text-zinc-950 shadow-lg shadow-emerald-500/20 active:scale-95 transition-all text-sm"
            >
              <Play className="w-4 h-4 fill-zinc-950" /> Iniciar Rodada {currentRound}
            </button>
          </div>
        )}

        {phase === 'waiting' && (
          <button
            onClick={handleAction}
            className="w-full max-w-md h-64 sm:h-80 rounded-3xl bg-amber-500/10 border-2 border-dashed border-amber-500/40 hover:border-amber-400 flex flex-col items-center justify-center p-6 text-center cursor-pointer select-none transition-all duration-150 animate-pulse active:scale-98"
          >
            <div className="w-16 h-16 rounded-full bg-amber-500/20 flex items-center justify-center mb-4 text-amber-400">
              <AlertTriangle className="w-8 h-8" />
            </div>
            <span className="text-3xl font-extrabold text-amber-400 tracking-wider">AGUARDE...</span>
            <span className="text-xs text-amber-300/70 mt-2 font-medium">Não clique agora ou terá queimada de largada!</span>
          </button>
        )}

        {phase === 'active' && (
          <button
            onClick={handleAction}
            className="w-full max-w-md h-64 sm:h-80 rounded-3xl bg-emerald-500 hover:bg-emerald-400 flex flex-col items-center justify-center p-6 text-center cursor-pointer select-none shadow-2xl shadow-emerald-500/50 scale-102 transition-all duration-75 active:scale-95"
          >
            <div className="w-20 h-20 rounded-full bg-zinc-950/20 flex items-center justify-center mb-4 text-zinc-950 animate-bounce">
              <Zap className="w-10 h-10 fill-current" />
            </div>
            <span className="text-4xl font-black text-zinc-950 tracking-tight">CLIQUE AGORA!</span>
            <span className="text-xs text-zinc-900 font-bold mt-2 uppercase tracking-widest">[Ou barra de espaço]</span>
          </button>
        )}

        {phase === 'early' && (
          <div className="text-center space-y-4 animate-in zoom-in-95 duration-200">
            <div className="w-20 h-20 mx-auto rounded-3xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400">
              <AlertTriangle className="w-10 h-10" />
            </div>
            <div>
              <h3 className="text-2xl font-black text-rose-400">Queimou a largada!</h3>
              <p className="text-sm text-zinc-400 max-w-sm mx-auto mt-1">
                Você clicou antes do sinal verde. Nessa rodada você somou 0 pontos.
              </p>
            </div>
            <button
              onClick={nextRoundOrFinish}
              className="px-5 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-sm font-semibold text-zinc-200 border border-zinc-700 transition-colors"
            >
              {currentRound < maxRounds ? 'Continuar para Próxima Rodada' : 'Ver Resultado Final'}
            </button>
          </div>
        )}

        {phase === 'round_result' && (
          <div className="text-center space-y-4 animate-in zoom-in-95 duration-200">
            <div className="w-20 h-20 mx-auto rounded-3xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Flame className="w-10 h-10" />
            </div>
            <div>
              <span className="text-xs font-semibold text-emerald-400 uppercase tracking-widest">Tempo de Reação</span>
              <h3 className="text-4xl font-black text-zinc-100 font-mono mt-1">
                {myReactionTime} <span className="text-lg font-sans font-normal text-zinc-400">ms</span>
              </h3>
              <p className="text-xs text-zinc-400 mt-2">
                {myReactionTime && myReactionTime < 240
                  ? '⚡ Reflexo nível divino! Pontuação máxima!'
                  : myReactionTime && myReactionTime < 350
                  ? '🎯 Excelente tempo de resposta!'
                  : '👍 Bom reflexo! Tente antecipar o disparo na próxima.'}
              </p>
            </div>
            <button
              onClick={nextRoundOrFinish}
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-zinc-950 font-bold text-sm shadow-md transition-all"
            >
              {currentRound < maxRounds ? `Ir para Rodada ${currentRound + 1}` : 'Ver Resultado do Duelo'}
            </button>
          </div>
        )}

        {phase === 'match_over' && (
          <div className="text-center space-y-5 animate-in fade-in duration-300">
            <div className="w-24 h-24 mx-auto rounded-full bg-amber-500/10 border-2 border-amber-500/30 flex items-center justify-center text-amber-400 shadow-xl shadow-amber-500/10">
              <Trophy className="w-12 h-12" />
            </div>
            <div>
              <span className="text-xs uppercase tracking-widest text-amber-400 font-bold">Duelo Encerrado</span>
              <h3 className="text-3xl font-extrabold text-zinc-100 mt-1">Classificação Final</h3>
              <p className="text-xs text-zinc-400 mt-1">Os pontos foram computados e somados ao seu perfil!</p>
            </div>

            <div className="w-full max-w-sm mx-auto space-y-2 text-left bg-zinc-950/60 p-4 rounded-2xl border border-zinc-800">
              {members.map((m, idx) => {
                const pScore = scores[m.userId] || 0;
                return (
                  <div
                    key={m.userId}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-zinc-900/60 border border-zinc-800/80"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-6 text-center font-bold text-xs text-zinc-500">#{idx + 1}</span>
                      <span className="text-sm font-semibold text-zinc-200">{m.displayName}</span>
                    </div>
                    <span className="font-mono font-bold text-emerald-400 text-sm">{pScore} pts</span>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                onClick={() => {
                  setCurrentRound(1);
                  setPhase('ready');
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-semibold border border-zinc-700 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Jogar Novamente
              </button>
              <button
                onClick={onExitGame}
                className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-bold transition-colors"
              >
                Voltar ao Lobby
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Players Progress Bar at the bottom */}
      <div className="w-full pt-4 border-t border-zinc-800">
        <div className="text-xs font-semibold text-zinc-400 mb-2 flex items-center justify-between">
          <span>Jogadores na Partida ({members.length})</span>
          <span>Placar Total</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {members.map((m) => (
            <div
              key={m.userId}
              className={`p-2.5 rounded-xl border flex items-center justify-between ${
                m.userId === currentUser.uid
                  ? 'bg-emerald-500/10 border-emerald-500/40'
                  : 'bg-zinc-800/40 border-zinc-800'
              }`}
            >
              <div className="flex items-center gap-2 truncate">
                <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0"></span>
                <span className="text-xs font-medium text-zinc-200 truncate">
                  {m.displayName} {m.userId === currentUser.uid && '(Você)'}
                </span>
              </div>
              <span className="text-xs font-mono font-bold text-emerald-400 shrink-0">
                {scores[m.userId] || 0}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
