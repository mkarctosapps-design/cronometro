import React, { useState } from 'react';
import { GAME_CATALOG } from './registry';
import { Play, ChevronDown } from 'lucide-react';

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
    <div className="w-full space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-zinc-200 dark:border-zinc-800/80">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            Catálogo de minijogos
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 max-w-2xl">
            Escolha um jogo modular da plataforma e abra uma sala multiplayer personalizada.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 self-start">
          {[
            { id: 'all', label: 'Todos' },
            { id: 'reflex', label: 'Reflexo' },
            { id: 'strategy', label: 'Estratégia' },
            { id: 'puzzle', label: 'Lógica' },
          ].map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                selectedCategory === cat.id
                  ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredGames.map((game) => {
          const isRulesExpanded = expandedRulesId === game.id;

          return (
            <div
              key={game.id}
              className={`rounded-2xl border bg-white dark:bg-[#111114] p-6 flex flex-col justify-between gap-5 ${
                game.available
                  ? 'border-zinc-200 dark:border-zinc-800'
                  : 'border-zinc-200 dark:border-zinc-800/70 opacity-75'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 mb-1">
                      <span
                        className={
                          game.available
                            ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                            : 'text-zinc-500'
                        }
                      >
                        {game.available ? 'Disponível' : 'Em breve'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {game.minPlayers}–{game.maxPlayers} jogadores
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Dificuldade {game.difficulty}</span>
                    </div>
                    <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                      {game.title}
                    </h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                      {game.tagline}
                    </p>
                  </div>
                </div>

                <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  {game.description}
                </p>

                <div>
                  <button
                    onClick={() => setExpandedRulesId(isRulesExpanded ? null : game.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 cursor-pointer"
                  >
                    <span>Ver regras</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${
                        isRulesExpanded ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {isRulesExpanded && (
                    <ul className="mt-3 space-y-1.5 pt-3 border-t border-zinc-100 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-400">
                      {game.rules.map((rule, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="font-mono text-indigo-600 dark:text-indigo-400 shrink-0">
                            {idx + 1}.
                          </span>
                          <span>{rule}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800/80">
                {game.available ? (
                  <button
                    onClick={() => onPlayGame(game.id)}
                    className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-white" /> Criar sala com {game.title}
                  </button>
                ) : (
                  <div className="w-full py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-center text-xs font-medium text-zinc-500">
                    Em desenvolvimento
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
