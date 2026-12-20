import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Crown,
  Globe,
  Image as ImageIcon,
  Lock,
  MessageSquare,
  Mic,
  Search,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { InfinityLogo } from './InfinityLogo';

export type StudioMenu = 'home' | 'chat' | 'images' | 'search' | 'websites' | 'voice' | 'finance';

interface LasseHomeProps {
  onNavigate: (menu: StudioMenu) => void;
  onOpenAuth: () => void;
}

interface CoreStatus {
  online: boolean;
  name?: string;
  version?: string;
  engine?: string;
  model?: string;
  modelOnline?: boolean;
  status?: string;
}

const LASSE_API = import.meta.env.VITE_LASSE_API || '';

export function LasseHome({ onNavigate, onOpenAuth }: LasseHomeProps) {
  const [coreStatus, setCoreStatus] = useState<CoreStatus | null>(null);
  const { user, profile, emailVerified } = useAuth();
  const firstName =
    user && emailVerified
      ? (profile?.displayName || user?.displayName || user?.phoneNumber || '').split(' ')[0]
      : '';

  useEffect(() => {
    fetch(`${LASSE_API}/api/lasse/health`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) setCoreStatus(data as CoreStatus);
      })
      .catch(() => {
        // ignore
      });
  }, []);

  const featureLinks: Array<{ id: StudioMenu; label: string; icon: React.ReactNode }> = [
    { id: 'chat', label: 'Chat', icon: <MessageSquare className="w-4 h-4 text-sky-300" /> },
    { id: 'images', label: 'Bilder', icon: <ImageIcon className="w-4 h-4 text-sky-300" /> },
    { id: 'search', label: 'Suche', icon: <Search className="w-4 h-4 text-sky-300" /> },
    { id: 'websites', label: 'Websites', icon: <Globe className="w-4 h-4 text-sky-300" /> },
    { id: 'voice', label: 'Sprache', icon: <Mic className="w-4 h-4 text-sky-300" /> },
    { id: 'finance', label: 'Tarife', icon: <Wallet className="w-4 h-4 text-sky-300" /> },
  ];

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-8 pt-6 pb-14 space-y-8">
      {/* Main 3-Zone Cosmic Hero matching the presentation layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center min-h-[520px]">
        {/* Left Glass Panel: Unsere Features */}
        <aside className="lg:col-span-3 order-2 lg:order-1 glass-panel p-5">
          <h2 className="text-base font-semibold text-white mb-4 px-1">Unsere Features</h2>
          <div className="flex flex-col gap-2">
            {featureLinks.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className="liquid-glass-item flex items-center gap-3 w-full px-3.5 py-2.5 rounded-xl text-left text-sm font-medium text-[#e7efff] hover:text-white cursor-pointer"
              >
                <span className="w-8 h-8 rounded-lg bg-sky-500/15 border border-sky-300/25 grid place-items-center shrink-0">
                  {item.icon}
                </span>
                <span className="whitespace-nowrap flex-1">{item.label}</span>
                {item.id === 'chat' && (!user || !emailVerified) && (
                  <Lock className="w-3.5 h-3.5 text-sky-300/80 shrink-0" aria-hidden="true" />
                )}
              </button>
            ))}
          </div>
        </aside>

        {/* Center Brand Hero */}
        <div className="lg:col-span-6 order-1 lg:order-2 flex flex-col items-center text-center py-6 px-4">
          <InfinityLogo size="lg" className="mb-3" />

          <h1 className="lasse-wordmark text-5xl sm:text-6xl lg:text-7xl font-bold tracking-[0.14em] leading-none">
            LASSE
          </h1>
          <div className="mt-2 text-lg sm:text-xl tracking-[0.34em] text-[#dce8ff] font-medium">
            KI STUDIOS
          </div>

          <p className="mt-5 text-base sm:text-lg text-[#d7e5ff] max-w-md text-balance">
            {firstName
              ? `Hallo ${firstName}! Deine eigene KI – grenzenlose Möglichkeiten`
              : 'Deine eigene KI – grenzenlose Möglichkeiten'}
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('chat')}
              className="lasse-cta-btn inline-flex items-center gap-2.5 px-7 py-3.5 rounded-full text-sm sm:text-base font-semibold text-white cursor-pointer"
            >
              <span>Jetzt starten</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>

            {(!user || !emailVerified) && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="liquid-glass-item px-6 py-3.5 rounded-full text-sm sm:text-base font-semibold text-white cursor-pointer"
              >
                {user && !emailVerified ? 'E-Mail bestätigen' : 'Anmelden'}
              </button>
            )}
          </div>
        </div>

        {/* Right Glass Card: LASSE AI Status & Highlights */}
        <aside className="lg:col-span-3 order-3 glass-panel p-5">
          <div className="flex items-center gap-2.5 mb-1">
            <Crown className="w-5 h-5 text-amber-300 shrink-0" aria-hidden="true" />
            <h2 className="text-lg font-bold tracking-wide text-white">LASSE AI</h2>
          </div>
          <p className="text-xs text-[#b7caf0] mb-5">Eigenes KI-Erlebnis</p>

          <ul className="space-y-3 text-sm text-[#e4eeff]">
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
              <span>
                Eigenes Modell ({coreStatus?.name || 'LASSE AI'} v{coreStatus?.version || '1.0.0'})
              </span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
              <span>Wikimedia Bildersuche</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
              <span>Ohne Gemini-Anbindung</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
              <span>Modernes Glasdesign</span>
            </li>
          </ul>

          <div className="mt-5 pt-4 border-t border-white/15 flex items-center justify-between text-xs">
            <span className="text-[#b7caf0]">Server-Status</span>
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-300">
              <span
                className={`w-2 h-2 rounded-full ${
                  coreStatus?.online ? 'bg-emerald-400' : 'bg-sky-400'
                }`}
                aria-hidden="true"
              />
              {coreStatus?.online ? 'Online' : 'Bereit'}
            </span>
          </div>
        </aside>
      </div>

      {/* Bottom Showcase Row inspired by the presentation layout */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="glass-panel p-6 flex flex-col justify-between gap-5">
          <div>
            <div className="text-sm font-semibold text-sky-300 tracking-wide">
              LASSE KI STUDIOS
            </div>
            <h3 className="mt-1 text-xl font-bold text-white">Mehr als nur eine KI …</h3>

            <ul className="mt-4 space-y-2.5 text-sm text-[#d4e2ff]">
              <li className="flex items-center gap-2.5">
                <Sparkles className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                <span>Eigene KI-Technologie</span>
              </li>
              <li className="flex items-center gap-2.5">
                <ImageIcon className="w-4 h-4 text-violet-300 shrink-0" aria-hidden="true" />
                <span>Bildstudio &amp; freie Suche</span>
              </li>
              <li className="flex items-center gap-2.5">
                <MessageSquare className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                <span>Deine Ideen. Unsere KI.</span>
              </li>
            </ul>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('images')}
            className="lasse-cta-btn w-full py-3 px-4 rounded-full text-sm font-semibold text-white cursor-pointer"
          >
            Bildstudio öffnen
          </button>
        </div>

        <div className="glass-panel p-6 flex flex-col items-center justify-center text-center">
          <InfinityLogo size="md" className="mb-2" />
          <div className="lasse-wordmark text-3xl font-bold tracking-[0.14em]">LASSE</div>
          <div className="text-xs tracking-[0.3em] text-[#dce8ff] mt-1">KI STUDIOS</div>
          <p className="mt-4 text-sm text-[#c7d8ff]">Dream. Create. Innovate.</p>
          <p className="mt-2 text-xs text-[#9cb3e0] tabular-nums">
            {coreStatus
              ? `${coreStatus.name || 'LASSE AI'} v${coreStatus.version || '1.0.0'} · ${
                  coreStatus.model || 'qwen2.5:1.5b'
                } (${coreStatus.modelOnline ? 'Online' : 'Lokal offline'})`
              : 'LASSE AI v1.0.0 · Ollama'}
          </p>
        </div>

        <div className="glass-panel p-6 flex flex-col justify-between gap-5">
          <div>
            <div className="text-sm font-semibold text-sky-300 tracking-wide">SPRACHSTUDIO</div>
            <h3 className="mt-1 text-xl font-bold text-white">Sprechen &amp; Zuhören</h3>
            <div className="mt-5 flex items-end justify-between gap-1.5 h-16 px-2">
              {[38, 65, 50, 88, 72, 95, 62, 80, 48, 74, 55, 40].map((height, idx) => (
                <div
                  key={idx}
                  className="flex-1 rounded-full bg-gradient-to-t from-sky-400 to-violet-400 opacity-85"
                  style={{ height: `${height}%` }}
                />
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('voice')}
            className="w-full py-3 px-4 rounded-full bg-white/10 hover:bg-white/20 border border-white/25 text-sm font-semibold text-white transition-colors cursor-pointer"
          >
            Sprachstudio starten
          </button>
        </div>
      </div>
    </section>
  );
}
