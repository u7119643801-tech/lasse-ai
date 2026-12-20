import { useEffect, useState } from 'react';
import {
  Globe,
  Home,
  Image as ImageIcon,
  Lock,
  LogIn,
  MessageSquare,
  Mic,
  Search,
  User,
  Wallet,
} from 'lucide-react';
import { AuthModal } from './components/AuthModal';
import { CosmicHorizon } from './components/CosmicHorizon';
import { InfinityLogo } from './components/InfinityLogo';
import { LasseChat } from './components/LasseChat';
import { LasseFinance } from './components/LasseFinance';
import { LasseHome, type StudioMenu } from './components/LasseHome';
import { LasseImages } from './components/LasseImages';
import { LasseVoice } from './components/LasseVoice';
import { LasseWebsiteStudio } from './components/LasseWebsiteStudio';
import { useAuth } from './context/AuthContext';

export default function App() {
  const [menu, setMenu] = useState<StudioMenu>('home');
  const [studioMode, setStudioMode] = useState<'search' | 'generate' | 'web' | 'analyze'>('generate');
  const [studioQuery, setStudioQuery] = useState('');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [pendingChatRedirect, setPendingChatRedirect] = useState(false);

  const { user, profile, emailVerified, authReady } = useAuth();
  const isAuthenticated = Boolean(user && emailVerified);

  useEffect(() => {
    if (pendingChatRedirect && isAuthenticated) {
      setPendingChatRedirect(false);
      setAuthModalOpen(false);
      setMenu('chat');
    }
  }, [pendingChatRedirect, isAuthenticated]);

  useEffect(() => {
    if (authReady && menu === 'chat' && !isAuthenticated) {
      setMenu('home');
      setPendingChatRedirect(true);
      setAuthModalOpen(true);
    }
  }, [authReady, menu, isAuthenticated]);

  function handleOpenImageStudio(mode: 'search' | 'generate', query?: string) {
    setStudioMode(mode);
    if (query) {
      setStudioQuery(query);
    }
    setMenu('images');
  }

  function handleSelectNav(target: StudioMenu) {
    if (target === 'chat' && !isAuthenticated) {
      setPendingChatRedirect(true);
      setAuthModalOpen(true);
      return;
    }
    if (target === 'images') {
      setStudioMode('generate');
    } else if (target === 'search') {
      setStudioMode('web');
    }
    setMenu(target);
  }

  const navItems: Array<{ id: StudioMenu; label: string; icon: React.ReactNode }> = [
    { id: 'home', label: 'Home', icon: <Home className="w-4 h-4 shrink-0" aria-hidden="true" /> },
    { id: 'chat', label: 'Chat', icon: <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" /> },
    { id: 'images', label: 'Bilder', icon: <ImageIcon className="w-4 h-4 shrink-0" aria-hidden="true" /> },
    { id: 'search', label: 'Suche', icon: <Search className="w-4 h-4 shrink-0" aria-hidden="true" /> },
    { id: 'websites', label: 'Websites', icon: <Globe className="w-4 h-4 shrink-0" aria-hidden="true" /> },
    { id: 'voice', label: 'Sprache', icon: <Mic className="w-4 h-4 shrink-0" aria-hidden="true" /> },
    { id: 'finance', label: 'Tarife', icon: <Wallet className="w-4 h-4 shrink-0" aria-hidden="true" /> },
  ];

  const firstName = (
    profile?.displayName ||
    user?.displayName ||
    user?.phoneNumber ||
    ''
  ).split(' ')[0];
  const photoURL = profile?.photoURL || user?.photoURL || '';

  return (
    <div className="lasse-shell relative flex flex-col">
      <CosmicHorizon />

      {/* Top Glass Navigation Bar */}
      <header className="sticky top-0 z-30 px-4 sm:px-8 pt-3 pb-2">
        <div className="max-w-7xl mx-auto glass-panel !rounded-full px-4 sm:px-6 py-2.5 flex items-center justify-between gap-4">
          {/* Brand Zone */}
          <button
            type="button"
            onClick={() => handleSelectNav('home')}
            className="flex items-center gap-2.5 text-left cursor-pointer whitespace-nowrap shrink-0"
          >
            <InfinityLogo size="sm" />
            <span className="font-semibold tracking-wider text-sm sm:text-base text-white">
              LASSE <span className="text-sky-300 font-medium">KI STUDIOS</span>
            </span>
          </button>

          {/* Center Navigation Links */}
          <nav
            className="hidden md:flex items-center gap-1.5 overflow-x-auto"
            aria-label="Hauptnavigation"
          >
            {navItems.map((item) => {
              const isActive = menu === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectNav(item.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-sm font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-white/20 text-white border border-white/40 shadow-[inset_0_1px_1px_rgba(255,255,255,0.4),0_4px_16px_rgba(56,189,248,0.28)]'
                      : 'text-white/80 hover:text-white hover:bg-white/10 border border-transparent'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                  {item.id === 'chat' && !isAuthenticated && (
                    <Lock className="w-3.5 h-3.5 text-sky-300/85 shrink-0" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Action: Account / Sign In */}
          <div className="flex items-center gap-2 shrink-0">
            {user && emailVerified ? (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="inline-flex items-center gap-2 pl-1.5 pr-3.5 py-1.5 rounded-full bg-white/14 hover:bg-white/22 border border-white/30 text-sm font-medium text-white transition-colors cursor-pointer whitespace-nowrap"
                aria-label="Konto verwalten"
              >
                {photoURL ? (
                  <img
                    src={photoURL}
                    alt={firstName || 'Konto'}
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 rounded-full object-cover border border-white/40"
                  />
                ) : (
                  <span className="w-7 h-7 rounded-full bg-white/15 grid place-items-center">
                    <User className="w-4 h-4" />
                  </span>
                )}
                <span className="max-w-[110px] truncate">{firstName || 'Konto'}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!authReady}
                onClick={() => setAuthModalOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/14 hover:bg-white/24 border border-white/35 text-sm font-medium text-white transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                <LogIn className="w-4 h-4" aria-hidden="true" />
                <span>{user && !emailVerified ? 'E-Mail bestätigen' : 'Anmelden'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Mobile Navigation Strip */}
        <nav
          className="md:hidden mt-2 max-w-7xl mx-auto flex items-center gap-1.5 overflow-x-auto pb-1"
          aria-label="Mobile Navigation"
        >
          {navItems.map((item) => {
            const isActive = menu === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer backdrop-blur-xl ${
                  isActive
                    ? 'bg-white/22 text-white border border-white/40'
                    : 'bg-white/10 text-white/80 border border-white/20'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
                {item.id === 'chat' && !isAuthenticated && (
                  <Lock className="w-3 h-3 text-sky-300/85 shrink-0" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="relative z-10 flex-1">
        {menu === 'home' && (
          <LasseHome
            onNavigate={handleSelectNav}
            onOpenAuth={() => setAuthModalOpen(true)}
          />
        )}
        {menu === 'chat' && (
          <LasseChat
            onOpenImageStudio={handleOpenImageStudio}
            onOpenAuth={() => setAuthModalOpen(true)}
            onOpenFinance={() => handleSelectNav('finance')}
          />
        )}
        {(menu === 'images' || menu === 'search') && (
          <LasseImages
            initialMode={studioMode}
            initialQuery={studioQuery}
            onOpenAuth={() => setAuthModalOpen(true)}
          />
        )}
        {menu === 'websites' && <LasseWebsiteStudio />}
        {menu === 'voice' && <LasseVoice onOpenAuth={() => setAuthModalOpen(true)} />}
        {menu === 'finance' && <LasseFinance onOpenAuth={() => setAuthModalOpen(true)} />}
      </main>

      <AuthModal
        open={authModalOpen}
        requireChatReason={pendingChatRedirect}
        onClose={() => {
          setAuthModalOpen(false);
          setPendingChatRedirect(false);
        }}
      />
    </div>
  );
}
