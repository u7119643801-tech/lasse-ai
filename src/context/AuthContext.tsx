import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  applyActionCode,
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  isSignInWithEmailLink,
  onAuthStateChanged,
  RecaptchaVerifier,
  sendEmailVerification,
  sendPasswordResetEmail,
  sendSignInLinkToEmail,
  signInWithEmailAndPassword,
  signInWithEmailLink,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  updateProfile,
  verifyPasswordResetCode,
  type ConfirmationResult,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { parsePhoneNumberFromString } from 'libphonenumber-js';
import {
  auth,
  configureAuthPersistence,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';

const LASSE_API = import.meta.env.VITE_LASSE_API || '';
const PENDING_EMAIL_KEY = 'lasse_pending_email_link_v1';
const PENDING_NAME_KEY = 'lasse_pending_display_name_v1';

function savePendingDisplayName(name?: string) {
  const clean = (name || '').trim().slice(0, 60);
  try {
    if (clean) {
      localStorage.setItem(PENDING_NAME_KEY, clean);
    } else {
      localStorage.removeItem(PENDING_NAME_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function readPendingDisplayName(): string {
  try {
    return (localStorage.getItem(PENDING_NAME_KEY) || '').trim().slice(0, 60);
  } catch {
    return '';
  }
}

function clearPendingDisplayName() {
  try {
    localStorage.removeItem(PENDING_NAME_KEY);
  } catch {
    // ignore
  }
}

export interface StudioUser {
  uid: string;
  email: string | null;
  phoneNumber?: string | null;
  displayName: string | null;
  photoURL: string | null;
  emailVerified: boolean;
  getIdToken: (forceRefresh?: boolean) => Promise<string>;
}

export interface UserProfileData {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
}

export interface AuthCapabilities {
  emailPasswordReady: boolean;
  emailCodeDeliveryConfigured: boolean;
}

interface ServerAuthResponse {
  token?: string;
  code?: string;
  needsVerification?: boolean;
  email?: string;
  phoneNumber?: string;
  user?: {
    uid: string;
    email: string;
    phoneNumber?: string | null;
    displayName: string;
    emailVerified: boolean;
  };
  error?: string;
  message?: string;
}

interface AuthContextValue {
  user: StudioUser | null;
  profile: UserProfileData | null;
  emailVerified: boolean;
  isFirebaseUser: boolean;
  authReady: boolean;
  authLoading: boolean;
  authError: string;
  authNotice: string;
  emailAccountNotFound: boolean;
  authCapabilities: AuthCapabilities;
  pendingEmailLinkAddress: string;
  pendingServerVerifyEmail: string;
  pendingPhoneNumber: string;
  pendingPasswordResetCode: string;
  pendingPasswordResetEmail: string;
  signInWithGoogle: (rememberMe?: boolean) => Promise<void>;
  sendPhoneLoginCode: (
    phone: string,
    rememberMe?: boolean,
    displayName?: string
  ) => Promise<boolean>;
  verifyPhoneLoginCode: (code: string, displayName?: string) => Promise<boolean>;
  cancelPhoneLogin: () => void;
  sendEmailLoginLink: (email: string, displayName?: string) => Promise<boolean>;
  completeEmailLoginWithLinkOrCode: (
    email: string,
    linkOrCode: string,
    rememberMe?: boolean,
    displayName?: string
  ) => Promise<boolean>;
  signInWithEmailPassword: (
    email: string,
    password: string,
    rememberMe?: boolean,
    displayName?: string
  ) => Promise<void>;
  registerWithEmailPassword: (
    email: string,
    password: string,
    displayName?: string,
    rememberMe?: boolean
  ) => Promise<void>;
  verifyServerEmailCode: (
    email: string,
    code: string,
    displayName?: string
  ) => Promise<boolean>;
  updateUserDisplayName: (displayName: string) => Promise<boolean>;
  resendVerificationEmail: () => Promise<void>;
  verifyEmailWithCodeOrLink: (linkOrCode: string) => Promise<boolean>;
  refreshEmailVerification: () => Promise<boolean>;
  sendPasswordReset: (email: string) => Promise<boolean>;
  completePasswordReset: (newPassword: string) => Promise<boolean>;
  cancelPasswordResetMode: () => void;
  signOutUser: () => Promise<void>;
  clearAuthMessages: () => void;
  clearAuthError: () => void;
  clearEmailAccountNotFound: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const BLOCKED_EMAIL_DOMAINS = new Set([
  'example.com',
  'example.org',
  'example.net',
  'test.com',
  'test.de',
  'localhost',
  'invalid',
  'domain.com',
  'email.com',
  'asdf.com',
  'mailinator.com',
  '10minutemail.com',
  'tempmail.com',
  'guerrillamail.com',
  'yopmail.com',
  'trashmail.com',
  'throwawaymail.com',
  'fakeinbox.com',
]);

export function validateEmailSyntax(email: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const normalized = email.trim().toLowerCase();
  if (!normalized) {
    return { valid: false, normalized: '', error: 'Bitte gib eine E-Mail-Adresse ein.' };
  }
  if (normalized.length < 5 || normalized.length > 254 || /\s/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Die E-Mail-Adresse hat ein ungültiges Format.',
    };
  }
  const atIdx = normalized.indexOf('@');
  if (atIdx <= 0 || atIdx !== normalized.lastIndexOf('@')) {
    return {
      valid: false,
      normalized,
      error: 'Eine gültige E-Mail-Adresse benötigt genau ein @-Zeichen.',
    };
  }

  const local = normalized.slice(0, atIdx);
  const domain = normalized.slice(atIdx + 1);
  if (
    !local ||
    local.length > 64 ||
    local.startsWith('.') ||
    local.endsWith('.') ||
    local.includes('..') ||
    !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/i.test(local)
  ) {
    return {
      valid: false,
      normalized,
      error: 'Der Teil vor dem @-Zeichen ist ungültig.',
    };
  }

  if (
    !domain ||
    domain.length > 253 ||
    domain.startsWith('.') ||
    domain.endsWith('.') ||
    domain.includes('..')
  ) {
    return {
      valid: false,
      normalized,
      error: 'Die Domain nach dem @-Zeichen ist ungültig.',
    };
  }

  const labels = domain.split('.');
  if (labels.length < 2) {
    return {
      valid: false,
      normalized,
      error: 'Bitte gib eine vollständige E-Mail-Domain an (z. B. name@beispiel.de).',
    };
  }
  for (const label of labels) {
    if (!label || label.length > 63 || label.startsWith('-') || label.endsWith('-') || !/^[a-z0-9-]+$/i.test(label)) {
      return {
        valid: false,
        normalized,
        error: 'Die E-Mail-Domain enthält ungültige Zeichen.',
      };
    }
  }

  const tld = labels[labels.length - 1];
  if (!/^([a-z]{2,24}|xn--[a-z0-9]{2,})$/i.test(tld)) {
    return {
      valid: false,
      normalized,
      error: 'Die Domain-Endung der E-Mail-Adresse ist ungültig (z. B. .de oder .com).',
    };
  }

  if (BLOCKED_EMAIL_DOMAINS.has(domain)) {
    return {
      valid: false,
      normalized,
      error: `Bitte verwende deine echte E-Mail-Adresse („${domain}“ ist nicht zulässig).`,
    };
  }

  return { valid: true, normalized };
}

export function isValidEmailAddress(email: string): boolean {
  return validateEmailSyntax(email).valid;
}

export function validatePhoneDetails(raw: string): {
  valid: boolean;
  e164: string;
  formatted?: string;
  country?: string;
  error?: string;
} {
  let compact = String(raw || '')
    .trim()
    .replace(/[\s\-()./]/g, '');
  if (!compact || compact.length > 30) {
    return {
      valid: false,
      e164: '',
      error: 'Bitte gib eine gültige Telefonnummer mit Vorwahl ein (z. B. +49 170 1234567).',
    };
  }
  if (compact.startsWith('00')) {
    compact = `+${compact.slice(2)}`;
  }

  const parsed = parsePhoneNumberFromString(compact, 'DE');
  if (!parsed || !parsed.isValid()) {
    return {
      valid: false,
      e164: '',
      error:
        'Diese Telefonnummer ist ungültig. Bitte prüfe Ländervorwahl und Ziffernlänge (z. B. +49 170 1234567).',
    };
  }

  const national = String(parsed.nationalNumber || '');
  if (/^(\d)\1{6,}$/.test(national) || national.startsWith('0000')) {
    return {
      valid: false,
      e164: '',
      error: 'Bitte gib eine echte Telefonnummer ein.',
    };
  }

  return {
    valid: true,
    e164: parsed.number,
    formatted: parsed.formatInternational(),
    country: parsed.country,
  };
}

export function normalizePhoneInput(raw: string): string {
  return validatePhoneDetails(raw).e164;
}

export async function validateEmailOnServer(email: string): Promise<{
  valid: boolean;
  normalized: string;
  error?: string;
}> {
  const syntax = validateEmailSyntax(email);
  if (!syntax.valid) {
    return syntax;
  }
  try {
    const res = await fetch(`${LASSE_API}/api/auth/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: syntax.normalized }),
    });
    if (!res.ok) return syntax;
    const data = (await res.json()) as {
      email?: { valid: boolean; normalized: string; error?: string };
    };
    return data.email ?? syntax;
  } catch {
    return syntax;
  }
}

export async function validatePhoneOnServer(phoneNumber: string): Promise<{
  valid: boolean;
  e164: string;
  formatted?: string;
  country?: string;
  error?: string;
}> {
  const localCheck = validatePhoneDetails(phoneNumber);
  if (!localCheck.valid) {
    return localCheck;
  }
  try {
    const res = await fetch(`${LASSE_API}/api/auth/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phoneNumber }),
    });
    if (!res.ok) return localCheck;
    const data = (await res.json()) as {
      phone?: {
        valid: boolean;
        e164: string | null;
        formatted?: string;
        country?: string;
        error?: string;
      };
    };
    if (!data.phone) return localCheck;
    return {
      valid: data.phone.valid,
      e164: data.phone.e164 || '',
      formatted: data.phone.formatted,
      country: data.phone.country,
      error: data.phone.error,
    };
  } catch {
    return localCheck;
  }
}

function sanitizeDisplayName(user: {
  displayName?: string | null;
  email?: string | null;
  phoneNumber?: string | null;
}): string {
  const raw =
    user.displayName?.trim() ||
    user.email?.split('@')[0] ||
    user.phoneNumber?.trim() ||
    'LASSE Nutzer';
  return raw.slice(0, 100);
}

function sanitizePhotoUrl(url: string | null): string {
  if (!url) return '';
  if (/^https?:\/\//i.test(url) && url.length <= 500) {
    return url;
  }
  return '';
}

function isProviderDisabledError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  return (
    raw.includes('operation-not-allowed') ||
    raw.includes('admin-restricted-operation')
  );
}

function mapFirebaseAuthError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('popup-closed-by-user')) return 'Das Anmeldefenster wurde geschlossen.';
  if (raw.includes('popup-blocked')) {
    return 'Das Anmeldefenster wurde vom Browser blockiert. Bitte erlaube Pop-ups für diese Seite.';
  }
  if (raw.includes('invalid-email')) {
    return 'Die eingegebene E-Mail-Adresse ist ungültig. Bitte prüfe deine Eingabe.';
  }
  if (raw.includes('user-not-found') || raw.includes('invalid-credential')) {
    return 'E-Mail-Adresse oder Passwort stimmt nicht.';
  }
  if (raw.includes('wrong-password')) return 'Das eingegebene Passwort ist falsch.';
  if (raw.includes('email-already-in-use')) {
    return 'Für diese E-Mail-Adresse existiert bereits ein Konto. Bitte melde dich an oder setze dein Passwort zurück.';
  }
  if (raw.includes('weak-password')) {
    return 'Das Passwort muss mindestens 6 Zeichen lang sein.';
  }
  if (raw.includes('invalid-phone-number') || raw.includes('missing-phone-number')) {
    return 'Bitte gib eine gültige Telefonnummer mit Ländervorwahl ein (z. B. +49 170 1234567).';
  }
  if (raw.includes('invalid-verification-code') || raw.includes('missing-verification-code')) {
    return 'Der eingegebene SMS-Code ist ungültig. Bitte prüfe die 6-stellige Zahl.';
  }
  if (raw.includes('code-expired') || raw.includes('session-expired')) {
    return 'Der SMS-Code ist abgelaufen. Bitte fordere einen neuen Code an.';
  }
  if (raw.includes('captcha-check-failed')) {
    return 'Sicherheitsprüfung (reCAPTCHA) fehlgeschlagen. Bitte lade die Seite kurz neu und versuche es erneut.';
  }
  if (raw.includes('unauthorized-domain')) {
    return 'Diese App-Domain ist in Firebase Authentication noch nicht unter „Autorisierte Domains“ freigeschaltet.';
  }
  if (
    raw.includes('invalid-app-credential') ||
    raw.includes('app-not-authorized') ||
    raw.includes('missing-client-identifier')
  ) {
    return 'Die SMS-App-Verifizierung in Firebase ist für diese Domain noch nicht freigegeben.';
  }
  if (raw.includes('billing-not-enabled') || raw.includes('quota-exceeded')) {
    return 'Das SMS-Kontingent in Firebase ist noch nicht freigeschaltet oder ausgeschöpft. Bitte melde dich per „E-Mail & Passwort“ oder Google an.';
  }
  if (raw.includes('too-many-requests')) {
    return 'Zu viele Versuche in kurzer Zeit. Bitte warte einen kurzen Moment.';
  }
  if (raw.includes('expired-action-code') || raw.includes('invalid-action-code')) {
    return 'Der Bestätigungs- oder Reset-Link ist ungültig oder abgelaufen.';
  }
  if (raw.includes('user-disabled')) {
    return 'Dieses Benutzerkonto wurde deaktiviert.';
  }
  if (raw.includes('network-request-failed')) {
    return 'Netzwerkfehler bei der Anmeldung. Bitte prüfe deine Internetverbindung.';
  }
  if (isProviderDisabledError(err)) {
    return 'Diese Anmeldemethode ist in Firebase noch nicht aktiviert. Bitte melde dich mit „E-Mail & Passwort“ oder Google an.';
  }
  return raw;
}

function extractOobCode(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  try {
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      const url = new URL(trimmed);
      const code = url.searchParams.get('oobCode');
      if (code) return code;
    }
  } catch {
    // ignore URL parse error
  }
  const match = trimmed.match(/oobCode=([^&\s]+)/);
  if (match?.[1]) {
    return decodeURIComponent(match[1]);
  }
  if (/^[A-Za-z0-9_-]{12,}$/.test(trimmed)) {
    return trimmed;
  }
  return null;
}

function buildServerStudioUser(
  userData: {
    uid: string;
    email: string;
    phoneNumber?: string | null;
    displayName: string;
    emailVerified: boolean;
  },
  sessionToken: string
): StudioUser {
  return {
    uid: userData.uid,
    email: userData.email || null,
    phoneNumber: userData.phoneNumber || null,
    displayName: userData.displayName,
    photoURL: null,
    emailVerified: userData.emailVerified,
    getIdToken: async () => sessionToken,
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [serverUser, setServerUser] = useState<StudioUser | null>(null);
  const [profile, setProfile] = useState<UserProfileData | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authNotice, setAuthNotice] = useState('');
  const [emailAccountNotFound, setEmailAccountNotFound] = useState(false);
  const [authCapabilities, setAuthCapabilities] = useState<AuthCapabilities>({
    emailPasswordReady: true,
    emailCodeDeliveryConfigured: false,
  });
  const [pendingServerVerifyEmail, setPendingServerVerifyEmail] = useState('');
  const [pendingPhoneNumber, setPendingPhoneNumber] = useState('');
  const [pendingPasswordResetCode, setPendingPasswordResetCode] = useState('');
  const [pendingPasswordResetEmail, setPendingPasswordResetEmail] = useState('');
  const [pendingEmailLinkAddress, setPendingEmailLinkAddress] = useState<string>(() => {
    try {
      return localStorage.getItem(PENDING_EMAIL_KEY) || '';
    } catch {
      return '';
    }
  });

  const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);
  const phoneConfirmationRef = useRef<ConfirmationResult | null>(null);
  const phoneRequestInFlightRef = useRef(false);
  const pendingPhoneDisplayNameRef = useRef<string>('');
  const serverUserRef = useRef<StudioUser | null>(null);

  useEffect(() => {
    serverUserRef.current = serverUser;
  }, [serverUser]);

  useEffect(() => {
    let cancelled = false;
    fetch(`${LASSE_API}/api/auth/capabilities`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: AuthCapabilities | null) => {
        if (!cancelled && data) {
          setAuthCapabilities({
            emailPasswordReady: Boolean(data.emailPasswordReady),
            emailCodeDeliveryConfigured: Boolean(data.emailCodeDeliveryConfigured),
          });
        }
      })
      .catch(() => {
        // ignore network hiccup on capability check
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const activeUser: StudioUser | null = useMemo(() => {
    if (firebaseUser) {
      return {
        uid: firebaseUser.uid,
        email: firebaseUser.email,
        phoneNumber: firebaseUser.phoneNumber,
        displayName: firebaseUser.displayName,
        photoURL: firebaseUser.photoURL,
        emailVerified: Boolean(firebaseUser.emailVerified || firebaseUser.phoneNumber),
        getIdToken: (forceRefresh?: boolean) => firebaseUser.getIdToken(forceRefresh),
      };
    }
    return serverUser;
  }, [firebaseUser, serverUser]);

  // Firestore-Regeln erlauben Profil/Chats/Bilder nur für Konten mit email_verified == true.
  // Reine Telefon- oder Server-Konten nutzen automatisch das LASSE-Backend statt Firestore.
  const isFirebaseUser = Boolean(firebaseUser && firebaseUser.emailVerified);

  async function syncUserProfile(fbUser: User, explicitDisplayName?: string) {
    const cleanExplicit = explicitDisplayName?.trim().slice(0, 60) || '';
    const nextDisplayName = cleanExplicit || sanitizeDisplayName(fbUser);
    const nextEmail = (fbUser.email || '').slice(0, 200);
    const nextPhotoURL = sanitizePhotoUrl(fbUser.photoURL);

    if (!fbUser.emailVerified) {
      setProfile({
        uid: fbUser.uid,
        displayName: nextDisplayName,
        email: nextEmail,
        photoURL: nextPhotoURL,
      });
      return;
    }

    const userPath = `users/${fbUser.uid}`;
    try {
      const userRef = doc(db, 'users', fbUser.uid);
      const snapshot = await getDoc(userRef);

      if (!snapshot.exists()) {
        if (nextEmail) {
          await setDoc(userRef, {
            uid: fbUser.uid,
            displayName: nextDisplayName,
            email: nextEmail,
            photoURL: nextPhotoURL,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        setProfile({
          uid: fbUser.uid,
          displayName: nextDisplayName,
          email: nextEmail,
          photoURL: nextPhotoURL,
        });
      } else {
        const existing = snapshot.data() as UserProfileData;
        const resolvedName = cleanExplicit || existing.displayName || nextDisplayName;
        if (cleanExplicit && cleanExplicit !== existing.displayName && nextEmail) {
          await updateDoc(userRef, {
            displayName: cleanExplicit,
            updatedAt: serverTimestamp(),
          });
        }
        setProfile({
          uid: fbUser.uid,
          displayName: resolvedName,
          email: existing.email || nextEmail,
          photoURL: existing.photoURL || nextPhotoURL,
        });
      }
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.GET, userPath);
      } catch (wrapped) {
        setAuthError(
          wrapped instanceof Error ? wrapped.message : 'Profil konnte nicht geladen werden.'
        );
      }
    }
  }

  function applyServerSession(data: ServerAuthResponse, noticeText?: string) {
    if (!data.token || !data.user) {
      throw new Error('Anmeldedaten vom Server unvollständig.');
    }
    const nextUser = buildServerStudioUser(data.user, data.token);
    serverUserRef.current = nextUser;
    setServerUser(nextUser);
    setEmailAccountNotFound(false);
    setPendingServerVerifyEmail('');
    setEmailVerified(Boolean(data.user.emailVerified));
    setProfile({
      uid: data.user.uid,
      displayName: data.user.displayName,
      email: data.user.email,
      photoURL: '',
    });
    if (noticeText) {
      setAuthNotice(noticeText);
    }
  }

  // Handle Firebase Action Links automatically (verifyEmail, resetPassword, signIn)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const currentUrl = window.location.href;
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode');
    const oobCode = params.get('oobCode');

    if (mode === 'verifyEmail' && oobCode) {
      setAuthLoading(true);
      applyActionCode(auth, oobCode)
        .then(async () => {
          if (auth.currentUser) {
            await auth.currentUser.reload();
            await auth.currentUser.getIdToken(true);
            setEmailVerified(Boolean(auth.currentUser.emailVerified));
            setFirebaseUser(auth.currentUser);
            if (auth.currentUser.emailVerified) {
              await syncUserProfile(auth.currentUser);
            }
          }
          setAuthNotice('E-Mail-Adresse erfolgreich bestätigt! Du kannst dich jetzt anmelden.');
          window.history.replaceState({}, document.title, window.location.pathname);
        })
        .catch((err) => {
          setAuthError(mapFirebaseAuthError(err));
        })
        .finally(() => {
          setAuthLoading(false);
        });
      return;
    }

    if (mode === 'resetPassword' && oobCode) {
      setAuthLoading(true);
      verifyPasswordResetCode(auth, oobCode)
        .then((email) => {
          setPendingPasswordResetCode(oobCode);
          setPendingPasswordResetEmail(email);
          setAuthNotice(`Lege jetzt ein neues Passwort für ${email} fest.`);
          window.history.replaceState({}, document.title, window.location.pathname);
        })
        .catch((err) => {
          setAuthError(mapFirebaseAuthError(err));
        })
        .finally(() => {
          setAuthLoading(false);
        });
      return;
    }

    if (!isSignInWithEmailLink(auth, currentUrl)) return;

    let storedEmail = '';
    try {
      storedEmail = localStorage.getItem(PENDING_EMAIL_KEY) || '';
    } catch {
      storedEmail = '';
    }

    if (!storedEmail) {
      setAuthNotice(
        'Anmelde-Link erkannt. Bitte gib deine E-Mail-Adresse ein, um die Anmeldung abzuschließen.'
      );
      return;
    }

    setAuthLoading(true);
    signInWithEmailLink(auth, storedEmail, currentUrl)
      .then(async (cred) => {
        const pendingName = readPendingDisplayName();
        if (pendingName && cred.user) {
          await updateProfile(cred.user, { displayName: pendingName });
          await cred.user.reload();
          await cred.user.getIdToken(true);
          setFirebaseUser(auth.currentUser);
          await syncUserProfile(cred.user, pendingName);
        }
        try {
          localStorage.removeItem(PENDING_EMAIL_KEY);
        } catch {
          // ignore
        }
        clearPendingDisplayName();
        setPendingEmailLinkAddress('');
        setAuthNotice('E-Mail-Anmeldung erfolgreich abgeschlossen.');
        window.history.replaceState({}, document.title, window.location.pathname);
      })
      .catch((err) => {
        setAuthError(mapFirebaseAuthError(err));
      })
      .finally(() => {
        setAuthLoading(false);
      });
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextFbUser) => {
      setFirebaseUser(nextFbUser);

      if (!nextFbUser) {
        if (!serverUserRef.current) {
          setEmailVerified(false);
          setProfile(null);
        }
        setAuthReady(true);
        return;
      }

      serverUserRef.current = null;
      setServerUser(null);
      setEmailAccountNotFound(false);
      setPendingServerVerifyEmail('');
      setPendingPhoneNumber('');
      phoneConfirmationRef.current = null;
      setEmailVerified(Boolean(nextFbUser.emailVerified || nextFbUser.phoneNumber));
      await syncUserProfile(nextFbUser);
      setAuthReady(true);
    });

    return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function clearAuthMessages() {
    setAuthError('');
    setAuthNotice('');
    setEmailAccountNotFound(false);
  }

  function clearEmailAccountNotFound() {
    setEmailAccountNotFound(false);
  }

  function clearRecaptcha() {
    if (recaptchaVerifierRef.current) {
      try {
        recaptchaVerifierRef.current.clear();
      } catch {
        // ignore cleanup error
      }
      recaptchaVerifierRef.current = null;
    }
    if (typeof document !== 'undefined') {
      document.querySelectorAll('#lasse-recaptcha-container').forEach((el) => {
        el.innerHTML = '';
      });
    }
  }

  async function signInWithGoogle(rememberMe = true) {
    setAuthLoading(true);
    clearAuthMessages();
    try {
      await configureAuthPersistence(rememberMe);
      await signInWithPopup(auth, googleProvider);
      setServerUser(null);
      setPendingServerVerifyEmail('');
      setPendingPhoneNumber('');
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  }

  async function sendPhoneLoginCode(
    phone: string,
    rememberMe = true,
    displayName?: string
  ): Promise<boolean> {
    if (phoneRequestInFlightRef.current) {
      return false;
    }

    const localPhone = validatePhoneDetails(phone);
    if (!localPhone.valid || !localPhone.e164) {
      setAuthError(
        localPhone.error ||
          'Bitte gib eine gültige Telefonnummer ein (z. B. +49 170 1234567).'
      );
      return false;
    }

    const cleanName = (displayName || '').trim().slice(0, 60);
    if (cleanName) {
      pendingPhoneDisplayNameRef.current = cleanName;
      savePendingDisplayName(cleanName);
    }

    phoneRequestInFlightRef.current = true;
    setAuthLoading(true);
    clearAuthMessages();
    try {
      const serverPhone = await validatePhoneOnServer(phone);
      if (!serverPhone.valid || !serverPhone.e164) {
        setAuthError(
          serverPhone.error ||
            'Diese Telefonnummer ist ungültig. Bitte prüfe Vorwahl und Ziffern.'
        );
        return false;
      }

      const normalized = serverPhone.e164;
      await configureAuthPersistence(rememberMe);
      clearRecaptcha();

      const containerEl = document.getElementById('lasse-recaptcha-container');
      if (!containerEl) {
        throw new Error('reCAPTCHA-Container nicht gefunden. Bitte versuche es erneut.');
      }

      const widgetSlot = document.createElement('div');
      widgetSlot.id = `lasse-recaptcha-slot-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      containerEl.appendChild(widgetSlot);

      const verifier = new RecaptchaVerifier(auth, widgetSlot, {
        size: 'invisible',
      });
      recaptchaVerifierRef.current = verifier;

      const confirmation = await signInWithPhoneNumber(auth, normalized, verifier);
      phoneConfirmationRef.current = confirmation;
      setPendingPhoneNumber(normalized);
      setAuthNotice(
        `Wir haben einen 6-stelligen SMS-Code an ${normalized} gesendet. Gib ihn unten ein.`
      );
      return true;
    } catch (err) {
      clearRecaptcha();
      if (isProviderDisabledError(err)) {
        setAuthError(
          'Die Telefonnummern-Anmeldung ist in der Firebase-Konsole noch nicht aktiviert. Bitte aktiviere dort unter „Authentication → Anmeldemethode“ den Anbieter „Telefon“ (oder melde dich per E-Mail / Google an).'
        );
        return false;
      }
      setAuthError(mapFirebaseAuthError(err));
      return false;
    } finally {
      phoneRequestInFlightRef.current = false;
      setAuthLoading(false);
    }
  }

  async function verifyPhoneLoginCode(code: string, displayName?: string): Promise<boolean> {
    const cleanCode = code.trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      setAuthError('Bitte gib den 6-stelligen SMS-Code ein.');
      return false;
    }

    setAuthLoading(true);
    clearAuthMessages();
    try {
      if (phoneConfirmationRef.current) {
        const cred = await phoneConfirmationRef.current.confirm(cleanCode);
        const chosenName = (
          displayName ||
          pendingPhoneDisplayNameRef.current ||
          readPendingDisplayName()
        )
          .trim()
          .slice(0, 60);

        if (chosenName && cred.user) {
          await updateProfile(cred.user, { displayName: chosenName });
          await cred.user.reload();
          await cred.user.getIdToken(true);
          setFirebaseUser(auth.currentUser);
          await syncUserProfile(cred.user, chosenName);
        }

        pendingPhoneDisplayNameRef.current = '';
        clearPendingDisplayName();
        phoneConfirmationRef.current = null;
        clearRecaptcha();
        setPendingPhoneNumber('');
        setAuthNotice('Erfolgreich mit Telefonnummer angemeldet.');
        return true;
      }

      setAuthError('Bitte fordere zuerst einen neuen SMS-Code an.');
      return false;
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
      return false;
    } finally {
      setAuthLoading(false);
    }
  }

  function cancelPhoneLogin() {
    phoneConfirmationRef.current = null;
    pendingPhoneDisplayNameRef.current = '';
    clearRecaptcha();
    setPendingPhoneNumber('');
    clearAuthMessages();
  }

  async function sendEmailLoginLink(email: string, displayName?: string): Promise<boolean> {
    const syntaxCheck = validateEmailSyntax(email);
    if (!syntaxCheck.valid) {
      setAuthError(syntaxCheck.error || 'Bitte gib eine gültige E-Mail-Adresse ein.');
      return false;
    }

    const cleanName = (displayName || '').trim().slice(0, 60);
    if (cleanName) {
      savePendingDisplayName(cleanName);
    }

    setAuthLoading(true);
    clearAuthMessages();
    const emailCheck = await validateEmailOnServer(syntaxCheck.normalized);
    if (!emailCheck.valid) {
      setAuthError(emailCheck.error || 'Bitte gib eine gültige E-Mail-Adresse ein.');
      setAuthLoading(false);
      return false;
    }
    const cleanEmail = emailCheck.normalized;

    try {
      await sendSignInLinkToEmail(auth, cleanEmail, {
        url: window.location.origin,
        handleCodeInApp: true,
      });
      try {
        localStorage.setItem(PENDING_EMAIL_KEY, cleanEmail);
      } catch {
        // ignore
      }
      setPendingEmailLinkAddress(cleanEmail);
      setAuthNotice(
        `Wir haben eine Anmelde-Mail an ${cleanEmail} gesendet. Öffne den Link in der Mail oder füge den Link bzw. Code unten ein.`
      );
      return true;
    } catch (err) {
      if (isProviderDisabledError(err)) {
        try {
          const res = await fetch(`${LASSE_API}/api/auth/email/request-code`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: cleanEmail, displayName: cleanName }),
          });
          const data = (await res.json().catch(() => ({}))) as ServerAuthResponse;
          if (!res.ok) {
            setAuthError(
              data.error ||
                'Nutze bitte „E-Mail & Passwort“ oder Google zur sofortigen Anmeldung.'
            );
            return false;
          }
          setPendingEmailLinkAddress(cleanEmail);
          setAuthNotice(
            data.message || `Wir haben einen 6-stelligen Code an ${cleanEmail} gesendet.`
          );
          return true;
        } catch {
          setAuthError('Nutze bitte „E-Mail & Passwort“ oder Google zur Anmeldung.');
          return false;
        }
      }
      setAuthError(mapFirebaseAuthError(err));
      return false;
    } finally {
      setAuthLoading(false);
    }
  }

  async function completeEmailLoginWithLinkOrCode(
    email: string,
    linkOrCode: string,
    rememberMe = true,
    displayName?: string
  ): Promise<boolean> {
    const cleanEmail = email.trim() || pendingEmailLinkAddress;
    if (!isValidEmailAddress(cleanEmail)) {
      setAuthError('Bitte gib eine gültige E-Mail-Adresse ein.');
      return false;
    }

    const chosenName = (displayName || readPendingDisplayName()).trim().slice(0, 60);
    const raw = linkOrCode.trim();
    if (/^\d{6}$/.test(raw)) {
      return verifyServerEmailCode(cleanEmail, raw, chosenName);
    }

    let targetLink = '';
    if (isSignInWithEmailLink(auth, raw)) {
      targetLink = raw;
    } else if (isSignInWithEmailLink(auth, window.location.href)) {
      targetLink = window.location.href;
    } else {
      const code = extractOobCode(raw);
      if (code) {
        const current = new URL(window.location.origin);
        current.searchParams.set('mode', 'signIn');
        current.searchParams.set('oobCode', code);
        targetLink = current.toString();
      }
    }

    if (!targetLink) {
      setAuthError('Bitte füge den vollständigen Anmelde-Link oder Code aus der E-Mail ein.');
      return false;
    }

    setAuthLoading(true);
    clearAuthMessages();
    try {
      await configureAuthPersistence(rememberMe);
      const cred = await signInWithEmailLink(auth, cleanEmail, targetLink);
      if (chosenName && cred.user) {
        await updateProfile(cred.user, { displayName: chosenName });
        await cred.user.reload();
        await cred.user.getIdToken(true);
        setFirebaseUser(auth.currentUser);
        await syncUserProfile(cred.user, chosenName);
      }
      try {
        localStorage.removeItem(PENDING_EMAIL_KEY);
      } catch {
        // ignore
      }
      clearPendingDisplayName();
      setPendingEmailLinkAddress('');
      setAuthNotice('Erfolgreich per E-Mail angemeldet.');
      return true;
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
      return false;
    } finally {
      setAuthLoading(false);
    }
  }

  async function verifyServerEmailCode(
    email: string,
    code: string,
    displayName?: string
  ): Promise<boolean> {
    const cleanEmail = email.trim();
    if (!isValidEmailAddress(cleanEmail) || !/^\d{6}$/.test(code.trim())) {
      setAuthError('Bitte gib deine E-Mail-Adresse und den 6-stelligen Code ein.');
      return false;
    }

    const chosenName = (displayName || readPendingDisplayName()).trim().slice(0, 60);
    setAuthLoading(true);
    clearAuthMessages();
    try {
      const res = await fetch(`${LASSE_API}/api/auth/email/verify-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          code: code.trim(),
          displayName: chosenName,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as ServerAuthResponse;
      if (!res.ok) {
        setAuthError(data.error || 'Der Code ist ungültig oder abgelaufen.');
        return false;
      }
      clearPendingDisplayName();
      applyServerSession(data, 'E-Mail-Adresse bestätigt und erfolgreich angemeldet.');
      return true;
    } catch {
      setAuthError('Code-Prüfung fehlgeschlagen. Bitte versuche es erneut.');
      return false;
    } finally {
      setAuthLoading(false);
    }
  }

  async function signInWithEmailPassword(
    email: string,
    password: string,
    rememberMe = true,
    displayName?: string
  ) {
    const syntaxCheck = validateEmailSyntax(email);
    if (!syntaxCheck.valid) {
      setAuthError(syntaxCheck.error || 'Bitte gib eine gültige E-Mail-Adresse ein.');
      return;
    }
    if (!password) {
      setAuthError('Bitte gib dein Passwort ein.');
      return;
    }

    const cleanName = (displayName || '').trim().slice(0, 60);
    if (cleanName) {
      savePendingDisplayName(cleanName);
    }

    setAuthLoading(true);
    clearAuthMessages();
    const emailCheck = await validateEmailOnServer(syntaxCheck.normalized);
    if (!emailCheck.valid) {
      setAuthError(emailCheck.error || 'Bitte gib eine gültige E-Mail-Adresse ein.');
      setAuthLoading(false);
      return;
    }
    const cleanEmail = emailCheck.normalized;

    try {
      await configureAuthPersistence(rememberMe);
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
      if (cleanName && cleanName !== cred.user.displayName) {
        await updateProfile(cred.user, { displayName: cleanName });
        await cred.user.getIdToken(true);
      }
      await cred.user.reload();
      setFirebaseUser(auth.currentUser);

      if (!cred.user.emailVerified) {
        await sendEmailVerification(cred.user, {
          url: window.location.origin,
        }).catch(() => {
          // ignore rate-limit throttle
        });
        setEmailVerified(false);
        await syncUserProfile(cred.user, cleanName || undefined);
        setAuthNotice(
          `Deine E-Mail-Adresse (${cleanEmail}) ist noch nicht bestätigt. Bitte klicke zuerst auf den Bestätigungs-Link in deinem Postfach.`
        );
      } else {
        setEmailVerified(true);
        await syncUserProfile(cred.user, cleanName || undefined);
      }
      clearPendingDisplayName();
    } catch (err) {
      const rawErr = err instanceof Error ? err.message : String(err);

      // Falls noch kein Firebase-Konto existiert, direkt nahtlos anlegen statt Fehlermeldung
      if (rawErr.includes('user-not-found') || rawErr.includes('invalid-credential')) {
        if (password.length >= 6) {
          try {
            const newCred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
            if (cleanName) {
              await updateProfile(newCred.user, { displayName: cleanName });
              await newCred.user.reload();
              await newCred.user.getIdToken(true);
            }
            setFirebaseUser(auth.currentUser);
            await sendEmailVerification(newCred.user, {
              url: window.location.origin,
            });
            setEmailVerified(false);
            await syncUserProfile(newCred.user, cleanName || undefined);
            clearPendingDisplayName();
            setAuthNotice(
              `Konto erstellt! Wir haben automatisch eine Bestätigungs-E-Mail an ${cleanEmail} gesendet. Bitte bestätige deine E-Mail vor der Nutzung.`
            );
            return;
          } catch (createErr) {
            const createRaw =
              createErr instanceof Error ? createErr.message : String(createErr);
            if (createRaw.includes('email-already-in-use')) {
              setAuthError('E-Mail-Adresse oder Passwort stimmt nicht.');
              return;
            }
            if (!isProviderDisabledError(createErr)) {
              setAuthError(mapFirebaseAuthError(createErr));
              return;
            }
          }
        } else {
          setAuthError('Das Passwort muss mindestens 6 Zeichen lang sein.');
          return;
        }
      }

      if (isProviderDisabledError(err)) {
        try {
          const res = await fetch(`${LASSE_API}/api/auth/email/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: cleanEmail,
              password,
              displayName: cleanName,
            }),
          });
          const data = (await res.json().catch(() => ({}))) as ServerAuthResponse;
          if (data.needsVerification) {
            setEmailAccountNotFound(false);
            setPendingServerVerifyEmail(data.email || cleanEmail);
            if (!res.ok && data.error) {
              setAuthError(data.error);
            } else {
              setAuthNotice(
                data.message || `Bitte bestätige deine E-Mail-Adresse (${cleanEmail}) mit dem Code.`
              );
            }
            return;
          }
          if (!res.ok) {
            setAuthError(data.error || 'E-Mail-Adresse oder Passwort stimmt nicht.');
            return;
          }
          clearPendingDisplayName();
          applyServerSession(data, 'Erfolgreich angemeldet.');
          return;
        } catch {
          setAuthError('Anmeldung fehlgeschlagen. Bitte prüfe deine Internetverbindung.');
          return;
        }
      }
      setAuthError(mapFirebaseAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  }

  async function registerWithEmailPassword(
    email: string,
    password: string,
    displayName?: string,
    rememberMe = true
  ) {
    const syntaxCheck = validateEmailSyntax(email);
    if (!syntaxCheck.valid) {
      setAuthError(
        syntaxCheck.error || 'Bitte gib eine gültige E-Mail-Adresse ein (z. B. name@beispiel.de).'
      );
      return;
    }
    if (password.length < 6) {
      setAuthError('Das Passwort muss mindestens 6 Zeichen lang sein.');
      return;
    }

    const cleanName = (displayName || '').trim().slice(0, 60);
    if (cleanName) {
      savePendingDisplayName(cleanName);
    }

    setAuthLoading(true);
    clearAuthMessages();
    const emailCheck = await validateEmailOnServer(syntaxCheck.normalized);
    if (!emailCheck.valid) {
      setAuthError(
        emailCheck.error || 'Bitte gib eine gültige E-Mail-Adresse ein (z. B. name@beispiel.de).'
      );
      setAuthLoading(false);
      return;
    }
    const cleanEmail = emailCheck.normalized;

    try {
      await configureAuthPersistence(rememberMe);
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      if (cleanName) {
        await updateProfile(cred.user, {
          displayName: cleanName,
        });
        await cred.user.reload();
        await cred.user.getIdToken(true);
      }
      setFirebaseUser(auth.currentUser);
      await sendEmailVerification(cred.user, {
        url: window.location.origin,
      });
      setEmailVerified(false);
      await syncUserProfile(cred.user, cleanName || undefined);
      clearPendingDisplayName();
      setAuthNotice(
        `Konto erstellt! Wir haben automatisch eine Bestätigungs-E-Mail an ${cleanEmail} gesendet. Bitte bestätige deine E-Mail vor der Nutzung.`
      );
    } catch (err) {
      if (isProviderDisabledError(err)) {
        try {
          const res = await fetch(`${LASSE_API}/api/auth/email/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: cleanEmail,
              password,
              displayName: cleanName,
            }),
          });
          const data = (await res.json().catch(() => ({}))) as ServerAuthResponse;
          if (!res.ok) {
            setAuthError(data.error || 'Registrierung fehlgeschlagen.');
            return;
          }
          if (data.needsVerification) {
            setPendingServerVerifyEmail(data.email || cleanEmail);
            setAuthNotice(
              data.message || `Wir haben einen Bestätigungs-Code an ${cleanEmail} gesendet.`
            );
            return;
          }
          clearPendingDisplayName();
          applyServerSession(data, `Konto für ${cleanEmail} erstellt und angemeldet.`);
          return;
        } catch {
          setAuthError('Registrierung fehlgeschlagen. Bitte prüfe deine Internetverbindung.');
          return;
        }
      }
      setAuthError(mapFirebaseAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  }

  async function updateUserDisplayName(nextName: string): Promise<boolean> {
    const cleanName = nextName.trim().slice(0, 60);
    if (!cleanName) {
      setAuthError('Bitte gib einen gültigen Namen ein.');
      return false;
    }

    setAuthLoading(true);
    clearAuthMessages();
    try {
      if (auth.currentUser) {
        await updateProfile(auth.currentUser, { displayName: cleanName });
        await auth.currentUser.reload();
        await auth.currentUser.getIdToken(true);
        setFirebaseUser(auth.currentUser);
        await syncUserProfile(auth.currentUser, cleanName);
        setAuthNotice(`Gespeichert! LASSE nennt dich ab jetzt ${cleanName}.`);
        return true;
      }

      if (serverUserRef.current) {
        const token = await serverUserRef.current.getIdToken();
        const res = await fetch(`${LASSE_API}/api/auth/profile`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ displayName: cleanName }),
        });
        const data = (await res.json().catch(() => ({}))) as ServerAuthResponse;
        if (!res.ok) {
          setAuthError(data.error || 'Name konnte nicht gespeichert werden.');
          return false;
        }
        applyServerSession(data, `Gespeichert! LASSE nennt dich ab jetzt ${cleanName}.`);
        return true;
      }

      return false;
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
      return false;
    } finally {
      setAuthLoading(false);
    }
  }

  async function resendVerificationEmail() {
    if (pendingServerVerifyEmail) {
      setAuthLoading(true);
      clearAuthMessages();
      try {
        const res = await fetch(`${LASSE_API}/api/auth/email/request-code`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: pendingServerVerifyEmail }),
        });
        const data = (await res.json().catch(() => ({}))) as ServerAuthResponse;
        if (!res.ok) {
          setAuthError(
            data.error || `Die Bestätigungs-E-Mail an ${pendingServerVerifyEmail} konnte nicht gesendet werden.`
          );
          return;
        }
        setAuthNotice(
          data.message || `Neuer Bestätigungs-Code an ${pendingServerVerifyEmail} gesendet.`
        );
      } catch {
        setAuthError('E-Mail-Versand fehlgeschlagen. Bitte prüfe deine Internetverbindung.');
      } finally {
        setAuthLoading(false);
      }
      return;
    }
    const current = auth.currentUser;
    if (!current) return;
    setAuthLoading(true);
    clearAuthMessages();
    try {
      await sendEmailVerification(current, {
        url: window.location.origin,
      });
      setAuthNotice(`Neue Bestätigungs-E-Mail an ${current.email || 'deine Adresse'} gesendet.`);
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  }

  async function verifyEmailWithCodeOrLink(linkOrCode: string): Promise<boolean> {
    if (pendingServerVerifyEmail && /^\d{6}$/.test(linkOrCode.trim())) {
      return verifyServerEmailCode(pendingServerVerifyEmail, linkOrCode.trim());
    }

    const code = extractOobCode(linkOrCode);
    if (!code) {
      setAuthError('Bitte füge den Link oder Bestätigungscode aus deiner E-Mail ein.');
      return false;
    }

    setAuthLoading(true);
    clearAuthMessages();
    try {
      await applyActionCode(auth, code);
      return await refreshEmailVerification();
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
      return false;
    } finally {
      setAuthLoading(false);
    }
  }

  async function refreshEmailVerification(): Promise<boolean> {
    const current = auth.currentUser;
    if (!current) return Boolean(serverUser?.emailVerified);
    setAuthLoading(true);
    clearAuthMessages();
    try {
      await current.reload();
      await current.getIdToken(true);
      const verified = Boolean(current.emailVerified);
      setEmailVerified(verified);
      setFirebaseUser(auth.currentUser);
      if (verified) {
        await syncUserProfile(current);
        setAuthNotice('E-Mail-Adresse erfolgreich bestätigt! Dein Konto ist jetzt freigeschaltet.');
      } else {
        setAuthError(
          'Deine E-Mail ist noch nicht bestätigt. Bitte öffne zuerst den Link in deiner Bestätigungs-E-Mail.'
        );
      }
      return verified;
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
      return false;
    } finally {
      setAuthLoading(false);
    }
  }

  async function sendPasswordReset(email: string): Promise<boolean> {
    const syntaxCheck = validateEmailSyntax(email);
    if (!syntaxCheck.valid) {
      setAuthError(syntaxCheck.error || 'Bitte gib eine gültige E-Mail-Adresse ein.');
      return false;
    }
    setAuthLoading(true);
    clearAuthMessages();
    const emailCheck = await validateEmailOnServer(syntaxCheck.normalized);
    if (!emailCheck.valid) {
      setAuthError(emailCheck.error || 'Bitte gib eine gültige E-Mail-Adresse ein.');
      setAuthLoading(false);
      return false;
    }
    const cleanEmail = emailCheck.normalized;

    try {
      await sendPasswordResetEmail(auth, cleanEmail, {
        url: window.location.origin,
      });
      setAuthNotice(
        `Wir haben eine E-Mail zum Zurücksetzen des Passworts an ${cleanEmail} gesendet. Prüfe auch deinen Spam-Ordner.`
      );
      return true;
    } catch (err) {
      if (isProviderDisabledError(err)) {
        setAuthError(
          'Automatische Passwort-Reset-Mails sind in Firebase noch nicht aktiviert. Falls du hier noch kein Konto erstellt hast, wechsle zu „Registrieren“ oder melde dich direkt mit Google an.'
        );
        return false;
      }
      setAuthError(mapFirebaseAuthError(err));
      return false;
    } finally {
      setAuthLoading(false);
    }
  }

  async function completePasswordReset(newPassword: string): Promise<boolean> {
    if (!pendingPasswordResetCode) {
      setAuthError('Kein gültiger Zurücksetzen-Code gefunden.');
      return false;
    }
    if (newPassword.length < 6) {
      setAuthError('Das neue Passwort muss mindestens 6 Zeichen lang sein.');
      return false;
    }

    setAuthLoading(true);
    clearAuthMessages();
    try {
      await confirmPasswordReset(auth, pendingPasswordResetCode, newPassword);
      setPendingPasswordResetCode('');
      setPendingPasswordResetEmail('');
      setAuthNotice('Dein Passwort wurde erfolgreich geändert. Du kannst dich jetzt anmelden.');
      return true;
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
      return false;
    } finally {
      setAuthLoading(false);
    }
  }

  function cancelPasswordResetMode() {
    setPendingPasswordResetCode('');
    setPendingPasswordResetEmail('');
    setPendingServerVerifyEmail('');
    clearAuthMessages();
  }

  async function signOutUser() {
    setAuthLoading(true);
    clearAuthMessages();
    try {
      if (auth.currentUser) {
        await signOut(auth);
      }
      clearRecaptcha();
      phoneConfirmationRef.current = null;
      serverUserRef.current = null;
      setFirebaseUser(null);
      setServerUser(null);
      setEmailAccountNotFound(false);
      setPendingServerVerifyEmail('');
      setPendingPhoneNumber('');
      setProfile(null);
      setEmailVerified(false);
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  }

  return (
    <AuthContext.Provider
      value={{
        user: activeUser,
        profile,
        emailVerified,
        isFirebaseUser,
        authReady,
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
        updateUserDisplayName,
        resendVerificationEmail,
        verifyEmailWithCodeOrLink,
        refreshEmailVerification,
        sendPasswordReset,
        completePasswordReset,
        cancelPasswordResetMode,
        signOutUser,
        clearAuthMessages,
        clearAuthError: clearAuthMessages,
        clearEmailAccountNotFound,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth muss innerhalb von AuthProvider verwendet werden.');
  }
  return ctx;
}
