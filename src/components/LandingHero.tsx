import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { GoogleLogo } from './Navbar';
import {
  ArrowRight,
  AlertCircle,
  Copy,
  Check,
  ExternalLink,
  RefreshCw,
  Play,
  Square,
  EyeOff,
} from 'lucide-react';
import firebaseConfig from '../../firebase-applet-config.json';

interface LandingHeroProps {
  onExploreClick: () => void;
}

export const LandingHero: React.FC<LandingHeroProps> = () => {
  const {
    loginWithGoogle,
    loginWithGoogleRedirect,
    loginAsGuest,
    isSigningIn,
    authError,
    clearAuthError,
  } = useAuth();

  const [copiedDomain, setCopiedDomain] = useState(false);

  // Interactive mini-demo of "Pare no Tempo" right in the Hero
  const [demoRunning, setDemoRunning] = useState(false);
  const [demoElapsedMs, setDemoElapsedMs] = useState(0);
  const [demoResultMs, setDemoResultMs] = useState<number | null>(null);
  const demoStartRef = useRef<number>(0);
  const demoRafRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (demoRafRef.current) cancelAnimationFrame(demoRafRef.current);
    };
  }, []);

  const toggleDemo = () => {
    if (!demoRunning) {
      setDemoResultMs(null);
      setDemoElapsedMs(0);
      setDemoRunning(true);
      demoStartRef.current = performance.now();
      const tick = () => {
        setDemoElapsedMs(performance.now() - demoStartRef.current);
        demoRafRef.current = requestAnimationFrame(tick);
      };
      demoRafRef.current = requestAnimationFrame(tick);
    } else {
      if (demoRafRef.current) cancelAnimationFrame(demoRafRef.current);
      const finalMs = Math.round(performance.now() - demoStartRef.current);
      setDemoElapsedMs(finalMs);
      setDemoResultMs(finalMs);
      setDemoRunning(false);
    }
  };

  const demoDiffSeconds = demoResultMs !== null ? demoResultMs / 1000 - 2.0 : null;
  const demoIsHit = demoDiffSeconds !== null && Math.abs(demoDiffSeconds) <= 0.05;
  const hideDemoDigits = demoRunning && demoElapsedMs >= 500;

  const copyDomain = () => {
    if (authError?.domain) {
      navigator.clipboard.writeText(authError.domain);
      setCopiedDomain(true);
      setTimeout(() => setCopiedDomain(false), 2000);
    }
  };

  const openInNewTab = () => {
    window.open(window.location.href, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="w-full space-y-16 py-6 sm:py-12">
      {/* Split Editorial Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
        {/* Left Column: Typography & Auth Actions */}
        <div className="lg:col-span-7 space-y-6">
          <p className="text-sm font-medium text-indigo-600 dark:text-indigo-400">
            Arena multiplayer em tempo real · Até 5 jogadores por sala
          </p>

          <h1 className="text-4xl sm:text-5xl lg:text-[3.25rem] font-bold tracking-tight text-zinc-900 dark:text-zinc-50 leading-[1.08] text-balance">
            Precisão, reflexo e blefe no segundo exato.
          </h1>

          <p className="text-base sm:text-lg text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-xl">
            Crie salas privadas com senha, desafie amigos em partidas de cronômetro oculto e use a
            dúvida estratégica para eliminar quem errar o tempo alvo.
          </p>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
            <button
              type="button"
              onClick={loginWithGoogle}
              disabled={isSigningIn}
              className="inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-white dark:hover:bg-zinc-200 text-white dark:text-zinc-950 font-semibold text-sm shadow-sm transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <GoogleLogo className="w-4 h-4" />
              {isSigningIn ? 'Abrindo login do Google...' : 'Entrar com Google'}
            </button>

            <button
              type="button"
              onClick={loginAsGuest}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] hover:bg-zinc-50 dark:hover:bg-zinc-900 text-zinc-800 dark:text-zinc-200 font-medium text-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              Testar como visitante
              <ArrowRight className="w-4 h-4 text-zinc-400" />
            </button>
          </div>

          {/* Actionable Google Sign-In Error Guidance */}
          {authError && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-500/10 p-4 space-y-3 text-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 text-rose-700 dark:text-rose-300">
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  <div className="space-y-1">
                    <p className="font-semibold text-xs sm:text-sm">{authError.message}</p>
                    {authError.domain && (
                      <p className="text-xs text-rose-600/90 dark:text-rose-200/80">
                        Adicione este domínio em{' '}
                        <span className="font-medium">
                          Firebase Console → Authentication → Settings → Authorized domains
                        </span>
                        .
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={clearAuthError}
                  className="text-xs text-rose-600 dark:text-rose-300 hover:underline shrink-0"
                >
                  Fechar
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {authError.domain && (
                  <>
                    <button
                      type="button"
                      onClick={copyDomain}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-rose-200 dark:border-rose-500/30 text-xs font-mono text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50"
                    >
                      {copiedDomain ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-500" /> Domínio copiado
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" /> Copiar: {authError.domain}
                        </>
                      )}
                    </button>
                    <a
                      href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-medium hover:bg-rose-500"
                    >
                      Abrir Firebase Auth <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </>
                )}

                {authError.canRetryRedirect && (
                  <>
                    <button
                      type="button"
                      onClick={loginWithGoogleRedirect}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 text-xs font-semibold hover:opacity-90"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Entrar por redirecionamento
                    </button>
                    <button
                      type="button"
                      onClick={openInNewTab}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 text-xs font-medium"
                    >
                      Abrir app em nova aba <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Interactive Instrument Preview Card */}
        <div className="lg:col-span-5">
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-6 sm:p-7 shadow-sm space-y-6">
            <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400 border-b border-zinc-100 dark:border-zinc-800/80 pb-4">
              <span className="font-semibold text-zinc-900 dark:text-zinc-200">
                Pare no Tempo · Prévia interativa
              </span>
              <span className="font-mono">Alvo 2.00s · ±0,05s</span>
            </div>

            <div className="py-4 text-center space-y-2">
              <span className="text-xs text-zinc-500 dark:text-zinc-400 block">
                {demoRunning
                  ? hideDemoDigits
                    ? 'Cronômetro oculto após 0,5s'
                    : 'Contando...'
                  : demoResultMs !== null
                  ? demoIsHit
                    ? 'Dentro da margem'
                    : 'Fora da margem'
                  : 'Teste seu senso de tempo agora'}
              </span>

              {hideDemoDigits ? (
                <div className="h-16 flex items-center justify-center gap-2 text-zinc-400 dark:text-zinc-500">
                  <EyeOff className="w-5 h-5 text-indigo-500" />
                  <span className="font-mono text-3xl font-semibold tracking-widest text-zinc-900 dark:text-zinc-100">
                    ...
                  </span>
                </div>
              ) : (
                <div
                  className={`h-16 flex items-center justify-center font-mono text-5xl font-bold tracking-tight tabular-nums ${
                    demoResultMs !== null
                      ? demoIsHit
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                      : 'text-zinc-900 dark:text-zinc-50'
                  }`}
                >
                  {(demoElapsedMs / 1000).toFixed(3)}s
                </div>
              )}

              <div className="h-5 text-xs font-mono text-zinc-500 dark:text-zinc-400">
                {demoDiffSeconds !== null && (
                  <span>
                    Diferença: {demoDiffSeconds >= 0 ? '+' : ''}
                    {demoDiffSeconds.toFixed(3)}s
                  </span>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={toggleDemo}
              className={`w-full py-3 rounded-xl font-semibold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer ${
                demoRunning
                  ? 'bg-rose-600 hover:bg-rose-500 text-white'
                  : 'bg-indigo-600 hover:bg-indigo-500 text-white'
              }`}
            >
              {demoRunning ? (
                <>
                  <Square className="w-4 h-4 fill-white" /> Parar em 2.00s
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-white" />{' '}
                  {demoResultMs !== null ? 'Tentar novamente' : 'Iniciar teste rápido'}
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {/* Editorial 3-Column Feature Strip with Hairlines */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-8 pt-10 border-t border-zinc-200/80 dark:border-zinc-800/80">
        <div className="space-y-2">
          <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            Salas privadas em segundos
          </h3>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
            Gere um código de 6 dígitos, proteja com senha opcional, configure o modo do cronômetro e
            gerencie jogadores no lobby ao vivo.
          </p>
        </div>

        <div className="space-y-2">
          <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            Cronômetro justo e anti-trapaça
          </h3>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
            Escolha entre Oculto, Oculto após 0,5s ou Visível para treino, com validação de duração
            por servidor no Firestore.
          </p>
        </div>

        <div className="space-y-2">
          <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            Progressão e histórico real
          </h3>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
            Ganhe XP por vitórias e acertos exatos, evolua de nível para desbloquear molduras de
            avatar e acompanhe seu histórico.
          </p>
        </div>
      </section>
    </div>
  );
};
