import React, { useState } from 'react';
import { GAME_CATALOG } from './registry';
import { GameModule } from '../types';
import { Gamepad2, Users, Clock, Flame, Play, CheckCircle, ChevronDown, Sparkles } from 'lucide-react';

interface CatalogViewProps {
  onPlayGame: (gameId: string) => void;
}

export const CatalogView: React.FC<CatalogViewProps> = ({ onPlayGame }) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [expandedRulesId, setExpandedRulesId] = useState<string | null>(null);

  const filteredGames = GAME_CATALOG.filter((g) => {
    if (selectedCategory === 'all') return true;
    return g.category === selectedCategory;
  });

  return (
    <div className="w-full max-w-5xl mx-auto space-y-6 animate-in fade-in duration-300">
      {/* Header Banner */}
      <div className="bg-zinc-900/90 border border-zinc-800 rounded-3xl p-5 sm:p-7 shadow-xl backdrop-blur-xl space-y-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <Gamepad2 className="w-4 h-4" />
          </div>
          <span className="text-xs font-bold uppercase tracking-widest text-emerald-400">
            Arquitetura Modular Plugável
          </span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-black text-zinc-100 tracking-tight">
          Catálogo de Minijogos TimeDuel
        </h1>
        <p className="text-xs sm:text-sm text-zinc-400 max-w-2xl">
          Nossa plataforma foi projetada com arquitetura modular de plugins de jogos: cada minijogo implementa uma interface comum, permitindo acoplar novos títulos sem refatorar o núcleo do app.
        </p>

        {/* Category Filters */}
        <div className="flex flex-wrap items-center gap-2 pt-3">
          {[
            { id: 'all', label: 'Todos os Jogos' },
            { id: 'reflex', label: '⚡ Reflexo & Velocidade' },
            { id: 'strategy', label: '♟️ Estratégia' },
            { id: 'puzzle', label: '🧩 Lógica & Puzzles' },
          ].map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                selectedCategory === cat.id
                  ? 'bg-emerald-500/15 border-emerald-400 text-emerald-300 shadow-sm'
                  : 'bg-zinc-950/60 border-zinc-800 text-zinc-400 hover:border-zinc-700'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Games Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredGames.map((game) => {
          const isRulesExpanded = expandedRulesId === game.id;

          return (
            <div
              key={game.id}
              className={`bg-zinc-900/90 border rounded-3xl p-5 sm:p-6 flex flex-col justify-between transition-all space-y-4 ${
                game.available
                  ? 'border-emerald-500/30 shadow-lg shadow-emerald-500/5'
                  : 'border-zinc-800 opacity-80'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5">
                    <div className="w-14 h-14 rounded-2xl bg-zinc-950 border border-zinc-800 flex items-center justify-center text-3xl shadow-inner">
                      {game.icon}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-lg font-bold text-zinc-100">{game.title}</h3>
                        {game.available ? (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/30">
                            Pronto para Jogar
                          </span>
                        ) : (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400 font-semibold border border-zinc-700">
                            Plugável (Prompt 2)
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-400 mt-0.5">{game.tagline}</p>
                    </div>
                  </div>
                </div>

                <p className="text-xs text-zinc-300 leading-relaxed">{game.description}</p>

                {/* Game Specs */}
                <div className="grid grid-cols-3 gap-2 py-1">
                  <div className="p-2 rounded-xl bg-zinc-950 border border-zinc-800 text-center">
                    <span className="text-[10px] text-zinc-500 block uppercase font-medium">Jogadores</span>
                    <span className="text-xs font-mono font-bold text-zinc-200">
                      {game.minPlayers}-{game.maxPlayers}
                    </span>
                  </div>
                  <div className="p-2 rounded-xl bg-zinc-950 border border-zinc-800 text-center">
                    <span className="text-[10px] text-zinc-500 block uppercase font-medium">Duração</span>
                    <span className="text-xs font-mono font-bold text-zinc-200">
                      ~{game.roundDurationSeconds}s
                    </span>
                  </div>
                  <div className="p-2 rounded-xl bg-zinc-950 border border-zinc-800 text-center">
                    <span className="text-[10px] text-zinc-500 block uppercase font-medium">Dificuldade</span>
                    <span className="text-xs font-mono font-bold text-emerald-400">
                      {game.difficulty}
                    </span>
                  </div>
                </div>

                {/* Collapsible Rules */}
                <div>
                  <button
                    onClick={() => setExpandedRulesId(isRulesExpanded ? null : game.id)}
                    className="w-full flex items-center justify-between text-xs font-semibold text-zinc-400 hover:text-zinc-200 py-1"
                  >
                    <span>Regras do Minijogo</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${isRulesExpanded ? 'rotate-180' : ''}`}
                    />
                  </button>

                  {isRulesExpanded && (
                    <ul className="mt-2 space-y-1.5 p-3 rounded-xl bg-zinc-950 border border-zinc-800 text-[11px] text-zinc-400 animate-in fade-in duration-200">
                      {game.rules.map((rule, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="text-emerald-400 font-bold shrink-0">{idx + 1}.</span>
                          <span>{rule}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {/* Action Button */}
              <div className="pt-2 border-t border-zinc-800">
                {game.available ? (
                  <button
                    onClick={() => onPlayGame(game.id)}
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-zinc-950 font-bold text-xs shadow-md shadow-emerald-500/20 transition-all flex items-center justify-center gap-2"
                  >
                    <Play className="w-3.5 h-3.5 fill-zinc-950" /> Criar Sala com {game.title}
                  </button>
                ) : (
                  <div className="w-full py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-center text-xs font-semibold text-zinc-500">
                    Módulo de interface pronto para o próximo prompt
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
