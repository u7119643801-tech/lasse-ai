import React, { useEffect, useState } from 'react';
import { Check, Edit3, LogOut, ShieldCheck, User as UserIcon, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AuthForm } from './AuthForm';
import { InfinityLogo } from './InfinityLogo';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  requireChatReason?: boolean;
}

export function AuthModal({ open, onClose, requireChatReason = false }: AuthModalProps) {
  const {
    user,
    emailVerified,
    profile,
    authLoading,
    authError,
    authNotice,
    updateUserDisplayName,
    signOutUser,
    clearAuthError,
  } = useAuth();

  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState('');

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    if (open) {
      const prevBodyOverflow = document.body.style.overflow;
      const prevHtmlOverflow = document.documentElement.style.overflow;
      document.body.style.overflow = 'hidden';
      document.documentElement.style.overflow = 'hidden';
      window.addEventListener('keydown', onKeyDown);
      return () => {
        document.body.style.overflow = prevBodyOverflow;
        document.documentElement.style.overflow = prevHtmlOverflow;
        window.removeEventListener('keydown', onKeyDown);
      };
    }
  }, [open, onClose]);

  if (!open) return null;

  const displayName =
    profile?.displayName || user?.displayName || user?.phoneNumber || 'LASSE Nutzer';
  const email = profile?.email || user?.email || user?.phoneNumber || '';
  const photoURL = profile?.photoURL || user?.photoURL || '';
  const initials = displayName
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/65 backdrop-blur-md p-3 sm:p-4 overflow-y-auto overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-label="Konto & Anmeldung"
      onClick={onClose}
    >
      <div
        className="glass-panel w-full max-w-md flex flex-col max-h-[88dvh] my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 flex items-start justify-between gap-4 px-6 pt-6 pb-4 sm:px-7 sm:pt-7">
          <div className="flex items-center gap-3">
            <InfinityLogo size="sm" />
            <div>
              <div className="text-[11px] tracking-[0.18em] text-[#a7c7ff] font-semibold">
                LASSE KI STUDIOS
              </div>
              <h2 className="text-lg font-bold text-white">
                {user && emailVerified ? 'Dein Studio-Konto' : 'Bei LASSE anmelden'}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              clearAuthError();
              onClose();
            }}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer shrink-0"
            aria-label="Fenster schließen"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-6 pb-6 sm:px-7 sm:pb-7">
          {user && emailVerified ? (
            <div className="space-y-4">
              <div className="liquid-glass-item rounded-2xl p-4 flex items-center gap-4">
                {photoURL ? (
                  <img
                    src={photoURL}
                    alt={displayName}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-full object-cover border border-white/35 shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[#398bff]/50 to-[#8759ed]/50 border border-white/35 grid place-items-center text-sm font-bold text-white shrink-0">
                    {initials || <UserIcon className="w-5 h-5" />}
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <div className="text-base font-semibold text-white truncate">
                    {displayName}
                  </div>
                  <div className="text-xs text-[#c7d6f5] truncate">{email}</div>
                  <div className="mt-1 inline-flex items-center gap-1.5 text-[11px] text-emerald-300">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Angemeldet · LASSE nennt dich „{displayName}“</span>
                  </div>
                </div>
              </div>

              {editingName ? (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const ok = await updateUserDisplayName(nameInput);
                    if (ok) {
                      setEditingName(false);
                    }
                  }}
                  className="rounded-2xl border border-white/15 bg-white/[0.04] p-3.5 space-y-2.5"
                >
                  <label className="block text-xs text-[#d4e2ff]">
                    Wie soll LASSE dich nennen?
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      required
                      maxLength={60}
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      placeholder="Dein Name ..."
                      className="flex-1 px-3.5 py-2 rounded-xl bg-[#050a1e]/60 border border-white/25 text-xs sm:text-sm text-white placeholder:text-white/45 outline-none focus:border-[#92baff]"
                    />
                    <button
                      type="submit"
                      disabled={authLoading || !nameInput.trim()}
                      className="lasse-cta-btn px-3.5 py-2 rounded-xl inline-flex items-center gap-1.5 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Speichern</span>
                    </button>
                  </div>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setNameInput(displayName === 'LASSE Nutzer' ? '' : displayName);
                    setEditingName(true);
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 inline-flex items-center justify-center gap-2 text-xs font-medium text-[#d4e2ff] hover:text-white transition-colors cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Namen für LASSE ändern</span>
                </button>
              )}

              {authNotice && (
                <div className="rounded-xl border border-emerald-300/35 bg-emerald-500/15 px-3.5 py-2.5 text-xs text-emerald-100 leading-relaxed">
                  {authNotice}
                </div>
              )}

              {authError && (
                <div className="image-error !mt-0" role="alert">
                  {authError}
                </div>
              )}

              <button
                type="button"
                disabled={authLoading}
                onClick={async () => {
                  await signOutUser();
                  onClose();
                }}
                className="liquid-glass-item w-full py-3 px-4 rounded-2xl flex items-center justify-center gap-2 text-sm font-semibold text-white cursor-pointer disabled:opacity-50"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span>{authLoading ? 'Wird abgemeldet ...' : 'Abmelden'}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {requireChatReason && (
                <div className="rounded-xl border border-sky-300/35 bg-sky-500/15 px-3.5 py-2.5 text-xs text-[#e3edff] leading-relaxed">
                  Bitte melde dich zuerst an, bevor du in den <strong>LASSE Chat</strong> wechselst. Nach der Anmeldung wirst du automatisch weitergeleitet.
                </div>
              )}
              <p className="text-xs sm:text-sm text-[#d4e2ff] leading-relaxed">
                Melde dich normal mit <strong>E-Mail &amp; Passwort</strong>, deiner <strong>Telefonnummer</strong> oder einem <strong>E-Mail-Link</strong> an (optional auch per Google).
              </p>
              <AuthForm />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
