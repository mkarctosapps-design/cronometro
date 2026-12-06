import React from 'react';
import { useAuth } from '../context/AuthContext';
import { 
  Zap, 
  Users, 
  Trophy, 
  ShieldCheck, 
  Gamepad2, 
  ArrowRight, 
  Sparkles, 
  Clock, 
  Flame 
} from 'lucide-react';

interface LandingHeroProps {
  onExploreClick: () => void;
}

export const LandingHero: React.FC<LandingHeroProps> = ({ onExploreClick }) => {
  const { loginWithGoogle, loginAsGuest } = useAuth();

  return (
    <div className="w-full max-w-5xl mx-auto space-y-12 py-8 animate-in fade-in duration-300">
      {/* Hero Banner */}
      <div className="relative overflow-hidden bg-zinc-900/90 border border-zinc-800 rounded-3xl p-8 sm:p-12 text-center shadow-2xl backdrop-blur-xl">
        <div className="absolute -top-32 -left-32 w-96 h-96 bg-emerald-500/15 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-32 -right-32 w-96 h-96 bg-indigo-500/15 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 max-w-2xl mx-auto space-y-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-bold uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5" /> Plataforma Multiplayer em Tempo Real
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black text-zinc-100 tracking-tight leading-tight">
            Desafie Rivais no <span className="bg-gradient-to-r from-emerald-400 via-teal-300 to-indigo-400 bg-clip-text text-transparent">Tempo Real</span>
          </h1>

          <p className="text-sm sm:text-base text-zinc-400 leading-relaxed max-w-xl mx-auto">
            Crie salas protegidas por senha para até 5 amigos, dispute minijogos eletrizantes de reflexo e estratégia, e evolua seu avatar com molduras cósmicas e insígnias lendárias.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <button
              onClick={loginWithGoogle}
              className="w-full sm:w-auto px-7 py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-zinc-950 font-black text-sm shadow-xl shadow-emerald-500/25 active:scale-95 transition-all flex items-center justify-center gap-2"
            >
              <Zap className="w-4 h-4 fill-zinc-950" /> Entrar com Google
            </button>

            <button
              onClick={loginAsGuest}
              className="w-full sm:w-auto px-6 py-3.5 rounded-2xl bg-zinc-800/80 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 font-bold text-sm transition-all flex items-center justify-center gap-2"
            >
              Testar como Visitante <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Pillars Section */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5 space-y-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <Users className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-bold text-zinc-100">Salas e Lobbies Vivos</h3>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Código curto de 6 dígitos, proteção opcional por senha, controle total do anfitrião e expulsão de jogadores indesejados.
          </p>
        </div>

        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5 space-y-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
            <Gamepad2 className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-bold text-zinc-100">Arquitetura Modular</h3>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Cada minijogo é um plugin acoplável via interface comum, permitindo expandir o catálogo sem refatorar a base.
          </p>
        </div>

        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5 space-y-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
            <Trophy className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-bold text-zinc-100">Perfis Evolutivos</h3>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Acumule pontos em vitórias e acertos. Suba de nível para desbloquear molduras de Bronze, Prata, Ouro, Esmeralda e Cósmica.
          </p>
        </div>

        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5 space-y-3">
          <div className="w-10 h-10 rounded-xl bg-teal-500/10 border border-teal-500/30 flex items-center justify-center text-teal-400">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-bold text-zinc-100">Segurança Firestore</h3>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Nomes de usuário únicos validados no banco, regras estritas contra orphan writes e auditoria completa de acessos.
          </p>
        </div>
      </div>
    </div>
  );
};
