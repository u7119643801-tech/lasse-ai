import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  Mail,
  Phone,
  RefreshCw,
  Send,
  UserPlus,
} from 'lucide-react';
import {
  isValidEmailAddress,
  useAuth,
  validateEmailOnServer,
  validateEmailSyntax,
  validatePhoneDetails,
} from '../context/AuthContext';

export function AuthForm() {
  const {
    user,
    emailVerified,
    authLoading,
    authError,
    authNotice,
    emailAccountNotFound,
    authCapabilities,
    pendingEmailLinkAddress,
    pendingServerVerifyEmail,
    pendingPhoneNumber,
    pendingPasswordResetCode,
    pendingPasswordResetEmail,
    signInWithGoogle,
    sendPhoneLoginCode,
    verifyPhoneLoginCode,
    cancelPhoneLogin,
    sendEmailLoginLink,
    completeEmailLoginWithLinkOrCode,
    signInWithEmailPassword,
    registerWithEmailPassword,
    verifyServerEmailCode,
    resendVerificationEmail,
    verifyEmailWithCodeOrLink,
    refreshEmailVerification,
    sendPasswordReset,
    completePasswordReset,
    cancelPasswordResetMode,
    signOutUser,
    clearAuthMessages,
    clearEmailAccountNotFound,
  } = useAuth();

  const [authMethod, setAuthMethod] = useState<'password' | 'phone' | 'email_link'>('password');
  const [passwordView, setPasswordView] = useState<'login' | 'register' | 'reset'>('login');
  const [email, setEmail] = useState(pendingEmailLinkAddress || '');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [smsCode, setSmsCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [newResetPassword, setNewResetPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [displayName, setDisplayName] = useState('');
  const [linkSent, setLinkSent] = useState(Boolean(pendingEmailLinkAddress));
  const [linkOrCode, setLinkOrCode] = useState('');
  const [localError, setLocalError] = useState('');
  const [emailDomainStatus, setEmailDomainStatus] = useState<{
    checkedFor: string;
    valid: boolean;
    message?: string;
    checking?: boolean;
  } | null>(null);

  const combinedError = localError || authError;

  const phoneLive = phoneNumber.trim() ? validatePhoneDetails(phoneNumber) : null;
  const emailSyntaxLive = email.trim() ? validateEmailSyntax(email) : null;

  useEffect(() => {
    const trimmed = email.trim().toLowerCase();
    if (!trimmed || !emailSyntaxLive?.valid) {
      setEmailDomainStatus(null);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      setEmailDomainStatus({ checkedFor: trimmed, valid: true, checking: true });
      void validateEmailOnServer(trimmed).then((res) => {
        if (cancelled) return;
        setEmailDomainStatus({
          checkedFor: trimmed,
          valid: res.valid,
          message: res.valid
            ? 'E-Mail-Adresse & Domain sind gültig.'
            : res.error || 'Diese E-Mail-Adresse ist ungültig.',
          checking: false,
        });
      });
    }, 450);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [email, emailSyntaxLive?.valid]);

  function resetLocalFeedback() {
    setLocalError('');
    clearAuthMessages();
  }

  function renderEmailFeedback() {
    if (!email.trim()) return null;
    if (emailSyntaxLive && !emailSyntaxLive.valid) {
      return (
        <p className="flex items-center gap-1.5 px-1 text-[11px] text-rose-300" role="status">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{emailSyntaxLive.error}</span>
        </p>
      );
    }
    if (emailDomainStatus?.checking) {
      return (
        <p className="px-1 text-[11px] text-[#9cb2e2]" role="status">
          E-Mail-Domain wird geprüft ...
        </p>
      );
    }
    if (emailDomainStatus && !emailDomainStatus.valid) {
      return (
        <p className="flex items-center gap-1.5 px-1 text-[11px] text-rose-300" role="status">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{emailDomainStatus.message}</span>
        </p>
      );
    }
    if (emailDomainStatus?.valid && emailDomainStatus.message) {
      return (
        <p className="flex items-center gap-1.5 px-1 text-[11px] text-emerald-300" role="status">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{emailDomainStatus.message}</span>
        </p>
      );
    }
    return null;
  }

  // Fall 1: Nutzer kam über Passwort-Zurücksetzen-Link in die App
  if (pendingPasswordResetCode) {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-sky-300/35 bg-sky-500/10 p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <KeyRound className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
            <span>Neues Passwort festlegen</span>
          </div>
          <p className="text-xs text-[#dce6ff]">
            Konto: <strong>{pendingPasswordResetEmail}</strong>
          </p>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setLocalError('');
            if (newResetPassword.length < 6) {
              setLocalError('Das neue Passwort muss mindestens 6 Zeichen lang sein.');
              return;
            }
            const ok = await completePasswordReset(newResetPassword);
            if (ok) {
              setNewResetPassword('');
              setPasswordView('login');
            }
          }}
          className="space-y-3"
        >
          <input
            type={showPassword ? 'text' : 'password'}
            required
            minLength={6}
            value={newResetPassword}
            onChange={(e) => setNewResetPassword(e.target.value)}
            placeholder="Neues Passwort (mind. 6 Zeichen)"
            autoComplete="new-password"
            className="w-full px-4 py-3 rounded-xl bg-[#050a1e]/55 border border-white/25 text-sm text-white placeholder:text-white/45 outline-none focus:border-[#92baff]"
          />

          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={authLoading}
              className="lasse-cta-btn flex-1 py-3 px-4 rounded-full text-sm font-semibold text-white cursor-pointer disabled:opacity-55"
            >
              Passwort speichern
            </button>
            <button
              type="button"
              onClick={cancelPasswordResetMode}
              className="liquid-glass-item py-3 px-4 rounded-full text-xs font-semibold text-white cursor-pointer"
            >
              Abbrechen
            </button>
          </div>
        </form>

        {combinedError && (
          <div className="image-error !mt-0" role="alert">
            {combinedError}
          </div>
        )}
      </div>
    );
  }

  // Fall 2: Konto existiert, aber E-Mail-Bestätigung fehlt noch (Pflicht vor Zugang)
  if (pendingServerVerifyEmail || (user && !emailVerified)) {
    const verifyEmailTarget = pendingServerVerifyEmail || user?.email || '';
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-amber-300/35 bg-amber-500/10 p-4 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Mail className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
            <span>E-Mail-Bestätigung erforderlich</span>
          </div>
          <p className="text-xs text-[#dce6ff] leading-relaxed">
            Wir haben eine Bestätigungs-E-Mail an <strong>{verifyEmailTarget}</strong> gesendet. Öffne den Bestätigungs-Link bzw. gib den Code aus deinem Postfach ein.
          </p>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setLocalError('');
            if (pendingServerVerifyEmail) {
              await verifyServerEmailCode(pendingServerVerifyEmail, linkOrCode);
            } else if (linkOrCode.trim()) {
              await verifyEmailWithCodeOrLink(linkOrCode);
            } else {
              await refreshEmailVerification();
            }
          }}
          className="space-y-3"
        >
          <input
            type="text"
            value={linkOrCode}
            onChange={(e) => setLinkOrCode(e.target.value)}
            placeholder={
              pendingServerVerifyEmail
                ? '6-stelligen Code aus der Mail eingeben'
                : 'Optional: Bestätigungs-Link oder Code aus der Mail einfügen'
            }
            className="w-full px-4 py-3 rounded-xl bg-[#050a1e]/55 border border-white/25 text-sm text-white placeholder:text-white/45 outline-none focus:border-[#92baff]"
          />

          <div className="flex flex-wrap gap-2.5">
            <button
              type="submit"
              disabled={authLoading}
              className="lasse-cta-btn flex-1 py-3 px-4 rounded-full inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold text-white cursor-pointer disabled:opacity-55"
            >
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>
                {linkOrCode.trim() ? 'Code / Link prüfen' : 'Bestätigung prüfen'}
              </span>
            </button>

            <button
              type="button"
              disabled={authLoading}
              onClick={() => void resendVerificationEmail()}
              className="liquid-glass-item py-3 px-4 rounded-full inline-flex items-center justify-center gap-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-55"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>E-Mail erneut senden</span>
            </button>
          </div>
        </form>

        {authNotice && (
          <div className="rounded-xl border border-emerald-300/35 bg-emerald-500/15 px-3.5 py-2.5 text-xs text-emerald-100 leading-relaxed">
            {authNotice}
          </div>
        )}
        {combinedError && (
          <div className="image-error !mt-0" role="alert">
            {combinedError}
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            if (pendingServerVerifyEmail) {
              cancelPasswordResetMode();
            } else {
              void signOutUser();
            }
          }}
          className="text-xs text-[#b8c7ea] hover:text-white underline underline-offset-4 cursor-pointer"
        >
          Abmelden / Mit anderem Konto anmelden
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Mode Switcher: E-Mail & Passwort vs. Telefon vs. E-Mail-Link */}
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() => {
            setAuthMethod('password');
            resetLocalFeedback();
          }}
          className={`px-2.5 py-2 rounded-xl text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 ${
            authMethod === 'password'
              ? 'bg-sky-500/30 text-white border border-sky-300/50'
              : 'bg-white/[0.06] text-[#c7d6f5] border border-white/15 hover:text-white'
          }`}
        >
          <KeyRound className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">E-Mail</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setAuthMethod('phone');
            resetLocalFeedback();
          }}
          className={`px-2.5 py-2 rounded-xl text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 ${
            authMethod === 'phone'
              ? 'bg-sky-500/30 text-white border border-sky-300/50'
              : 'bg-white/[0.06] text-[#c7d6f5] border border-white/15 hover:text-white'
          }`}
        >
          <Phone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">Telefon</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setAuthMethod('email_link');
            resetLocalFeedback();
          }}
          className={`px-2.5 py-2 rounded-xl text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 ${
            authMethod === 'email_link'
              ? 'bg-sky-500/30 text-white border border-sky-300/50'
              : 'bg-white/[0.06] text-[#c7d6f5] border border-white/15 hover:text-white'
          }`}
        >
          <Mail className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">E-Mail-Link</span>
        </button>
      </div>

      {authMethod === 'phone' ? (
        <div className="space-y-3">
          <div id="lasse-recaptcha-container" />

          {!pendingPhoneNumber ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setLocalError('');
                const check = validatePhoneDetails(phoneNumber);
                if (!check.valid || !check.e164) {
                  setLocalError(
                    check.error ||
                      'Bitte gib eine gültige Telefonnummer ein (z. B. +49 170 1234567).'
                  );
                  return;
                }
                const ok = await sendPhoneLoginCode(phoneNumber, rememberMe, displayName);
                if (ok) {
                  setSmsCode('');
                }
              }}
              className="space-y-2.5"
            >
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Dein Name (so nennt dich LASSE)"
                autoComplete="name"
                maxLength={60}
                className="w-full px-4 py-3 rounded-xl bg-[#050a1e]/55 border border-white/25 text-sm text-white placeholder:text-white/45 outline-none focus:border-[#92baff]"
              />

              <input
                type="tel"
                required
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="+49 170 1234567"
                autoComplete="tel"
                className="w-full px-4 py-3 rounded-xl bg-[#050a1e]/55 border border-white/25 text-sm text-white placeholder:text-white/45 outline-none focus:border-[#92baff]"
              />

              {phoneLive && phoneNumber.replace(/\D/g, '').length >= 4 && (
                <p
                  className={`flex items-center gap-1.5 px-1 text-[11px] ${
                    phoneLive.valid ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                  role="status"
                >
                  {phoneLive.valid ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Gültige Nummer ({phoneLive.formatted || phoneLive.e164})</span>
                    </>
                  ) : (
                    <>
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{phoneLive.error}</span>
                    </>
                  )}
                </p>
              )}

              <label className="inline-flex items-center gap-2 px-1 text-xs text-[#c7d6f5] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded accent-sky-400 cursor-pointer"
                />
                <span>Angemeldet bleiben</span>
              </label>

              <button
                type="submit"
                disabled={authLoading || !phoneNumber.trim()}
                className="lasse-cta-btn w-full py-3.5 px-5 rounded-full inline-flex items-center justify-center gap-2 text-sm font-semibold text-white cursor-pointer disabled:opacity-55"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                <span>{authLoading ? 'SMS wird gesendet ...' : 'SMS-Code senden'}</span>
              </button>

              <div className="rounded-xl border border-white/12 bg-white/[0.04] px-3 py-2.5 text-[11px] text-[#b8c7ea] space-y-1.5 leading-relaxed">
                <p>
                  Der SMS-Versand läuft direkt über Firebase Authentication (erfordert aktivierten „Telefon“-Anbieter und freigeschaltete App-Domain).
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMethod('password');
                    resetLocalFeedback();
                  }}
                  className="text-sky-300 hover:text-white underline underline-offset-4 cursor-pointer font-medium"
                >
                  Sofort mit E-Mail &amp; Passwort anmelden
                </button>
              </div>
            </form>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setLocalError('');
                const cleanCode = smsCode.trim();
                if (!/^\d{6}$/.test(cleanCode)) {
                  setLocalError('Bitte gib den 6-stelligen SMS-Code ein.');
                  return;
                }
                await verifyPhoneLoginCode(cleanCode, displayName);
              }}
              className="rounded-2xl border border-white/15 bg-white/[0.05] p-3.5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2 text-xs text-[#d4e2ff]">
                <span>
                  SMS-Code an <strong>{pendingPhoneNumber}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    cancelPhoneLogin();
                    setSmsCode('');
                    setLocalError('');
                  }}
                  className="text-sky-300 hover:text-white underline underline-offset-4 cursor-pointer shrink-0"
                >
                  Nummer ändern
                </button>
              </div>

              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                required
                value={smsCode}
                onChange={(e) => setSmsCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="6-stelliger SMS-Code"
                className="w-full px-4 py-3 rounded-xl bg-[#050a1e]/60 border border-white/25 text-sm tracking-[0.22em] text-center font-semibold text-white placeholder:tracking-normal placeholder:font-normal placeholder:text-white/45 outline-none focus:border-[#92baff]"
              />

              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={authLoading || smsCode.trim().length !== 6}
                  className="lasse-cta-btn flex-1 py-2.5 px-4 rounded-full inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold text-white cursor-pointer disabled:opacity-55"
                >
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>Code bestätigen</span>
                </button>
                <button
                  type="button"
                  disabled={authLoading}
                  onClick={() => void sendPhoneLoginCode(pendingPhoneNumber, rememberMe, displayName)}
                  className="liquid-glass-item py-2.5 px-3.5 rounded-full inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-white cursor-pointer disabled:opacity-55"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Erneut senden</span>
                </button>
              </div>
            </form>
          )}
        </div>
      ) : authMethod === 'password' ? (
        passwordView === 'reset' ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setLocalError('');
              if (!isValidEmailAddress(email)) {
                setLocalError('Bitte gib eine gültige E-Mail-Adresse ein.');
                return;
              }
              await sendPasswordReset(email);
            }}
            className="space-y-3"
          >
            <div className="flex items-center justify-between text-xs text-[#c2cff0] px-1">
              <span className="font-medium text-white">Passwort zurücksetzen</span>
              <button
                type="button"
                onClick={() => {
                  setPasswordView('login');
                  resetLocalFeedback();
                }}
                className="inline-flex items-center gap-1 text-sky-300 hover:text-white cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Zurück</span>
              </button>
            </div>

            <p className="text-xs text-[#b8c7ea] leading-relaxed px-1">
              Gib deine registrierte E-Mail-Adresse ein. Wir senden dir einen Link zum Festlegen eines neuen Passworts.
            </p>

            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="deine@email.de"
              autoComplete="email"
              className="w-full px-4 py-3 rounded-xl bg-[#050a1e]/55 border border-white/25 text-sm text-white placeholder:text-white/45 outline-none focus:border-[#92baff]"
            />
            {renderEmailFeedback()}

            <button
              type="submit"
              disabled={authLoading}
              className="liquid-glass-item w-full py-3 px-4 rounded-full inline-flex items-center justify-center gap-2 text-sm font-semibold text-white cursor-pointer disabled:opacity-55"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>Reset-E-Mail senden</span>
            </button>
          </form>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setLocalError('');
              if (!isValidEmailAddress(email)) {
                setLocalError('Bitte gib eine gültige E-Mail-Adresse ein (z. B. name@beispiel.de).');
                return;
              }
              if (password.length < 6) {
                setLocalError('Das Passwort muss mindestens 6 Zeichen lang sein.');
                return;
              }
              if (passwordView === 'register') {
                if (password !== confirmPassword) {
                  setLocalError('Die beiden Passwörter stimmen nicht überein.');
                  return;
                }
                await registerWithEmailPassword(email, password, displayName, rememberMe);
              } else {
                await signInWithEmailPassword(email, password, rememberMe, displayName);
              }
            }}
            className="space-y-2.5"
          >
            {/* Login / Register Sub-Toggle */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-white/[0.04] border border-white/10">
              <button
                type="button"
                onClick={() => {
                  setPasswordView('login');
                  resetLocalFeedback();
                }}
                className={`py-1.5 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                  passwordView === 'login'
                    ? 'bg-white/18 text-white'
                    : 'text-[#b8c7ea] hover:text-white'
                }`}
              >
                <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Anmelden</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPasswordView('register');
                  resetLocalFeedback();
                }}
                className={`py-1.5 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                  passwordView === 'register'
                    ? 'bg-white/18 text-white'
                    : 'text-[#b8c7ea] hover:text-white'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Registrieren</span>
              </button>
            </div>

            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Dein Name (so nennt dich LASSE)"
              autoComplete="name"
              maxLength={60}
              className="w-full px-4 py-3 rounded-xl bg-[#050a1e]/55 border border-white/25 text-sm text-white placeholder:text-white/45 outline-none focus:border-[#92baff]"
            />

            <input
              type="email"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (emailAccountNotFound) clearEmailAccountNotFound();
              }}
              placeholder="deine@email.de"
              autoComplete="email"
              className="w-full px-4 py-3 rounded-xl bg-[#050a1e]/55 border border-white/25 text-sm text-white placeholder:text-white/45 outline-none focus:border-[#92baff]"
            />
            {renderEmailFeedback()}

            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Passwort (mind. 6 Zeichen)"
                autoComplete={passwordView === 'login' ? 'current-password' : 'new-password'}
                className="w-full pl-4 pr-11 py-3 rounded-xl bg-[#050a1e]/55 border border-white/25 text-sm text-white placeholder:text-white/45 outline-none focus:border-[#92baff]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Passwort verbergen' : 'Passwort anzeigen'}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#a7c7ff] hover:text-white cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {passwordView === 'register' && (
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Passwort bestätigen"
                autoComplete="new-password"
                className="w-full px-4 py-3 rounded-xl bg-[#050a1e]/55 border border-white/25 text-sm text-white placeholder:text-white/45 outline-none focus:border-[#92baff]"
              />
            )}

            <div className="flex items-center justify-between gap-3 px-1 text-xs">
              <label className="inline-flex items-center gap-2 text-[#c7d6f5] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded accent-sky-400 cursor-pointer"
                />
                <span>Angemeldet bleiben</span>
              </label>

              {passwordView === 'login' && (
                <button
                  type="button"
                  disabled={authLoading}
                  onClick={() => {
                    setPasswordView('reset');
                    resetLocalFeedback();
                  }}
                  className="text-sky-300 hover:text-white underline underline-offset-4 cursor-pointer shrink-0"
                >
                  Passwort vergessen?
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={authLoading}
              className="lasse-cta-btn w-full py-3.5 px-5 rounded-full text-sm font-semibold text-white cursor-pointer disabled:opacity-55"
            >
              {passwordView === 'login'
                ? 'Mit E-Mail anmelden'
                : authCapabilities.emailCodeDeliveryConfigured
                  ? 'Konto erstellen & Bestätigungs-Mail senden'
                  : 'Konto erstellen & anmelden'}
            </button>
          </form>
        )
      ) : (
        <div className="space-y-3">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setLocalError('');
              if (!isValidEmailAddress(email)) {
                setLocalError('Bitte gib eine gültige E-Mail-Adresse ein.');
                return;
              }
              const ok = await sendEmailLoginLink(email, displayName);
              if (ok) setLinkSent(true);
            }}
            className="space-y-2.5"
          >
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Dein Name (so nennt dich LASSE)"
              autoComplete="name"
              maxLength={60}
              className="w-full px-4 py-3 rounded-xl bg-[#050a1e]/55 border border-white/25 text-sm text-white placeholder:text-white/45 outline-none focus:border-[#92baff]"
            />

            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="deine@email.de"
              autoComplete="email"
              className="w-full px-4 py-3 rounded-xl bg-[#050a1e]/55 border border-white/25 text-sm text-white placeholder:text-white/45 outline-none focus:border-[#92baff]"
            />
            {renderEmailFeedback()}

            <button
              type="submit"
              disabled={authLoading || !email.trim()}
              className="lasse-cta-btn w-full py-3.5 px-5 rounded-full inline-flex items-center justify-center gap-2 text-sm font-semibold text-white cursor-pointer disabled:opacity-55"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>
                {linkSent ? 'Anmelde-Mail erneut senden' : 'Anmelde-Mail senden'}
              </span>
            </button>

            {!authCapabilities.emailCodeDeliveryConfigured && !linkSent && (
              <div className="rounded-xl border border-white/12 bg-white/[0.04] px-3 py-2.5 text-[11px] text-[#b8c7ea] space-y-1.5 leading-relaxed">
                <p>
                  Hinweis: Für Anmelde-Links per Mail muss E-Mail-Link in Firebase oder ein Mail-Dienst eingerichtet sein.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMethod('password');
                    resetLocalFeedback();
                  }}
                  className="text-sky-300 hover:text-white underline underline-offset-4 cursor-pointer font-medium"
                >
                  Zu „E-Mail &amp; Passwort“ wechseln
                </button>
              </div>
            )}
          </form>

          {linkSent && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setLocalError('');
                await completeEmailLoginWithLinkOrCode(email, linkOrCode, rememberMe, displayName);
              }}
              className="rounded-2xl border border-white/15 bg-white/[0.05] p-3.5 space-y-2.5"
            >
              <label className="block text-xs text-[#d4e2ff]">
                Link oder Code aus der E-Mail hier einfügen (falls in anderem Tab geöffnet):
              </label>
              <input
                type="text"
                value={linkOrCode}
                onChange={(e) => setLinkOrCode(e.target.value)}
                placeholder="Anmelde-Link oder Code einfügen ..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#050a1e]/60 border border-white/20 text-xs text-white placeholder:text-white/45 outline-none focus:border-[#92baff]"
              />
              <button
                type="submit"
                disabled={authLoading || !linkOrCode.trim()}
                className="w-full py-2.5 px-4 rounded-full bg-sky-500/35 hover:bg-sky-500/50 border border-sky-300/40 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
              >
                Mit Link / Code anmelden
              </button>
            </form>
          )}
        </div>
      )}

      {authNotice && (
        <div className="rounded-xl border border-emerald-300/35 bg-emerald-500/15 px-3.5 py-2.5 text-xs text-emerald-100 leading-relaxed">
          {authNotice}
        </div>
      )}

      {combinedError && (
        <div className="space-y-2">
          <div className="image-error !mt-0" role="alert">
            {combinedError}
          </div>
          {authMethod === 'password' && passwordView === 'login' && emailAccountNotFound && (
            <button
              type="button"
              onClick={() => {
                setPasswordView('register');
                resetLocalFeedback();
              }}
              className="lasse-cta-btn w-full py-2.5 px-4 rounded-full inline-flex items-center justify-center gap-2 text-xs font-semibold text-white cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Konto für diese E-Mail jetzt registrieren</span>
            </button>
          )}
        </div>
      )}

      <div className="flex items-center gap-3 text-xs text-[#9cb2e2] pt-1">
        <span className="h-px flex-1 bg-white/15" />
        <span>oder schnell mit</span>
        <span className="h-px flex-1 bg-white/15" />
      </div>

      <button
        type="button"
        disabled={authLoading}
        onClick={() => {
          resetLocalFeedback();
          void signInWithGoogle(rememberMe);
        }}
        className="liquid-glass-item w-full py-3 px-4 rounded-full flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold text-white cursor-pointer disabled:opacity-50"
      >
        <LogIn className="w-4 h-4" aria-hidden="true" />
        <span>{authLoading ? 'Anmeldung läuft ...' : 'Mit Google anmelden'}</span>
      </button>
    </div>
  );
}
