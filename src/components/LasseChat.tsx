import React, { useEffect, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
  type Timestamp,
} from 'firebase/firestore';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Crown,
  MessageSquare,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { AuthForm } from './AuthForm';

const LASSE_API = import.meta.env.VITE_LASSE_API || '';

type Plan = 'free' | 'plus' | 'pro';

interface ChatSource {
  title: string;
  url: string;
  snippet: string;
}

interface ChatMessage {
  id: string;
  firestoreId?: string;
  role: 'user' | 'assistant';
  content: string;
  model?: string;
  neuralPrediction?: string | null;
  webSearch?: boolean;
  sources?: ChatSource[];
  timestamp: string;
  createdAtMs?: number;
}

interface LasseCoreHealth {
  online: boolean;
  name?: string;
  version?: string;
  engine?: string;
  model?: string;
  modelOnline?: boolean;
  status?: string;
}

interface UsageState {
  plan: Plan;
  planSelected?: boolean;
  limit: number | null;
  count: number;
  remaining: number | null;
  resetsAt: number;
}

interface LasseChatProps {
  onOpenImageStudio: (mode: 'search' | 'generate', query?: string) => void;
  onOpenAuth: () => void;
  onOpenFinance?: () => void;
}

const STARTER_PROMPTS = [
  'Hallo LASSE.',
  'Was ist Python?',
  'Was ist künstliche Intelligenz?',
  'Aktuelle Nachrichten zu KI 2026',
  'Rechne 48 * 12',
];

const PLAN_OPTIONS: Array<{
  id: Plan;
  title: string;
  price: string;
  quota: string;
  description: string;
  highlights: string[];
}> = [
  {
    id: 'free',
    title: 'Free',
    price: '0 €',
    quota: '20 Nachrichten / 3 Stunden',
    description: 'Ideal zum Kennenlernen von LASSE AI.',
    highlights: [
      '20 Nachrichten pro 3 Stunden',
      'Gespeicherter Chatverlauf im Konto',
      'Wissensbasis & Rechenkern',
    ],
  },
  {
    id: 'plus',
    title: 'Plus',
    price: '9,90 € / Monat',
    quota: '100 Nachrichten / 3 Stunden',
    description: 'Für regelmäßige Fragen, Lernen und Code-Hilfe.',
    highlights: [
      '100 Nachrichten pro 3 Stunden',
      'Erweiterter Gesprächsspeicher',
      'Priorisierte Verarbeitung',
    ],
  },
  {
    id: 'pro',
    title: 'Pro',
    price: '24,90 € / Monat',
    quota: 'Kein festes Nachrichtenlimit',
    description: 'Maximale Freiheit mit Überlastungsschutz.',
    highlights: [
      'Unbegrenzte Chat-Nachrichten',
      'Technischer Überlastungsschutz',
      'Voller Zugriff auf alle Studio-Tools',
    ],
  },
];

function resolveUserCallName(
  profileName?: string | null,
  userDisplayName?: string | null
): string {
  const raw = (profileName || userDisplayName || '').trim();
  if (!raw) return '';
  const lower = raw.toLowerCase();
  if (lower === 'lasse nutzer' || lower === 'nutzer' || lower === 'user' || lower === 'konto') {
    return '';
  }
  if (/^\+?\d[\d\s\-().]{5,}$/.test(raw)) {
    return '';
  }
  return raw;
}

function createWelcomeMessage(userName?: string): ChatMessage {
  const cleanName = (userName || '').trim();
  return {
    id: 'welcome',
    role: 'assistant',
    model: 'LASSE AI v1.1.0',
    content: cleanName
      ? `Hallo ${cleanName}! Willkommen bei LASSE KI Studios. Ich bin LASSE AI (v1.1.0) mit trainiertem LASSE-Wissenskern – komplett ohne Gemini. Wie kann ich dir heute helfen, ${cleanName}?`
      : 'Willkommen bei LASSE KI Studios. Ich bin LASSE AI (v1.1.0) mit trainiertem LASSE-Wissenskern – komplett ohne Gemini.',
    timestamp: new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }),
  };
}

export function LasseChat({ onOpenImageStudio, onOpenFinance }: LasseChatProps) {
  const { user, emailVerified, isFirebaseUser, profile, authReady } = useAuth();
  const userCallName = resolveUserCallName(profile?.displayName, user?.displayName);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    createWelcomeMessage(userCallName),
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [selectingPlan, setSelectingPlan] = useState<Plan | null>(null);
  const [planEntered, setPlanEntered] = useState(false);
  const [error, setError] = useState('');
  const [limitReachedMsg, setLimitReachedMsg] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [coreHealth, setCoreHealth] = useState<LasseCoreHealth | null>(null);
  const [usage, setUsage] = useState<UsageState | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const prevMsgCountRef = useRef<number>(messages.length);

  const activeUid = user?.uid ?? null;

  useEffect(() => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === 'welcome'
          ? {
              ...m,
              content: createWelcomeMessage(userCallName).content,
            }
          : m
      )
    );
  }, [userCallName]);

  useEffect(() => {
    fetch(`${LASSE_API}/api/lasse/health`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) setCoreHealth(data as LasseCoreHealth);
      })
      .catch(() => {
        // ignore
      });
  }, []);

  // Load usage & persisted Firestore messages when user ID / verification changes
  useEffect(() => {
    if (!authReady) return;
    if (!activeUid || !emailVerified || !user) {
      setPlanEntered(false);
      setUsage(null);
      setMessages([createWelcomeMessage()]);
      setError('');
      setLimitReachedMsg('');
      return;
    }

    const activeUser = user;
    const uid = activeUid;

    async function loadUsageAndChats() {
      try {
        const token = await activeUser.getIdToken();
        const usageRes = await fetch(`${LASSE_API}/api/lasse/usage`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (usageRes.ok) {
          const data = (await usageRes.json()) as UsageState;
          setUsage(data);
        }
      } catch {
        // ignore
      }

      if (!isFirebaseUser) {
        setMessages([createWelcomeMessage(userCallName)]);
        return;
      }

      const chatPath = `users/${uid}/chats`;
      try {
        const q = query(
          collection(db, 'users', uid, 'chats'),
          where('ownerId', '==', uid),
          limit(50)
        );
        const snap = await getDocs(q);
        const loaded: ChatMessage[] = snap.docs
          .map((d) => {
            const data = d.data() as {
              role?: 'user' | 'assistant';
              content?: string;
              model?: string;
              createdAt?: Timestamp | null;
            };
            const ms = data.createdAt ? data.createdAt.toMillis() : 0;
            return {
              id: d.id,
              firestoreId: d.id,
              role: data.role === 'user' ? 'user' : 'assistant',
              content: data.content || '',
              model: data.model || 'LASSE AI',
              createdAtMs: ms,
              timestamp: ms
                ? new Date(ms).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
                : '--:--',
            } satisfies ChatMessage;
          })
          .sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));

        if (loaded.length > 0) {
          setMessages([createWelcomeMessage(userCallName), ...loaded]);
        } else {
          setMessages([createWelcomeMessage(userCallName)]);
        }
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.LIST, chatPath);
        } catch (wrapped) {
          setError(
            wrapped instanceof Error
              ? wrapped.message
              : 'Gespeicherter Chatverlauf konnte nicht geladen werden.'
          );
        }
      }
    }

    void loadUsageAndChats();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, activeUid, emailVerified, isFirebaseUser]);

  useEffect(() => {
    if (messages.length !== prevMsgCountRef.current) {
      prevMsgCountRef.current = messages.length;
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages]);

  useEffect(() => {
    if (planEntered && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [planEntered]);

  async function choosePlanAndEnter(plan: Plan) {
    if (!user || selectingPlan) return;
    setSelectingPlan(plan);
    setError('');

    try {
      const token = await user.getIdToken();
      const response = await fetch(`${LASSE_API}/api/lasse/plan`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ plan }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Tarif konnte nicht aktiviert werden.');
      }

      setUsage(data as UsageState);
      setLimitReachedMsg('');
      setPlanEntered(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Tarifauswahl fehlgeschlagen.');
    } finally {
      setSelectingPlan(null);
    }
  }

  async function persistChatMessage(
    uid: string,
    role: 'user' | 'assistant',
    content: string,
    model: string
  ): Promise<string | undefined> {
    const chatPath = `users/${uid}/chats`;
    try {
      const ref = await addDoc(collection(db, 'users', uid, 'chats'), {
        ownerId: uid,
        role,
        content: content.slice(0, 4000),
        model: model.slice(0, 80),
        createdAt: serverTimestamp(),
      });
      return ref.id;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, chatPath);
    }
  }

  async function sendMessage(overrideText?: string) {
    const text = (overrideText ?? input).trim();
    if (!text || loading || !user || !planEntered) return;

    const nowTime = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    const userMsgId = `user-${Date.now()}`;
    const userMessage: ChatMessage = {
      id: userMsgId,
      role: 'user',
      content: text,
      timestamp: nowTime,
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput('');
    setError('');
    setLimitReachedMsg('');
    setLoading(true);

    try {
      const token = await user.getIdToken();
      const response = await fetch(`${LASSE_API}/api/lasse/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          message: text,
          userName: userCallName,
        }),
      });

      const data = await response.json();

      if (response.status === 401) {
        setPlanEntered(false);
        setInput(text);
        throw new Error(data.error || 'Bitte melde dich erneut an.');
      }

      if (response.status === 403 && data.code === 'PLAN_SELECTION_REQUIRED') {
        setPlanEntered(false);
        setInput(text);
        throw new Error(data.error || 'Bitte wähle zuerst deinen Tarif.');
      }

      if (response.status === 429) {
        setLimitReachedMsg(
          `${data.error || 'Nachrichtenlimit erreicht.'} ${data.upgradeMessage || ''}`.trim()
        );
        setUsage((prev) =>
          prev
            ? { ...prev, remaining: 0, resetsAt: data.resetsAt ?? prev.resetsAt }
            : null
        );
        return;
      }

      if (!response.ok) {
        setInput(text);
        throw new Error(data.error || 'Chat-Anfrage fehlgeschlagen.');
      }

      if (data.usage) {
        setUsage(data.usage as UsageState);
      }

      const modelLabel = data.version
        ? `${data.model || 'LASSE AI'} v${data.version}`
        : data.model || 'LASSE AI';
      const answerText = data.answer || 'Keine Antwort erhalten.';

      let savedUserDocId: string | undefined;
      let savedAssistantDocId: string | undefined;

      if (emailVerified && isFirebaseUser) {
        savedUserDocId = await persistChatMessage(user.uid, 'user', text, modelLabel);
        savedAssistantDocId = await persistChatMessage(
          user.uid,
          'assistant',
          answerText,
          modelLabel
        );
      }

      const reply: ChatMessage = {
        id: savedAssistantDocId || `assistant-${Date.now()}`,
        firestoreId: savedAssistantDocId,
        role: 'assistant',
        model: modelLabel,
        neuralPrediction: data.neuralPrediction || null,
        webSearch: Boolean(data.webSearch),
        sources: Array.isArray(data.sources) ? (data.sources as ChatSource[]) : [],
        content: answerText,
        timestamp: new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }),
      };

      setMessages((prev) =>
        prev
          .map((m) => (m.id === userMsgId && savedUserDocId ? { ...m, firestoreId: savedUserDocId } : m))
          .concat(reply)
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Verbindung zu LASSE KI fehlgeschlagen.');
    } finally {
      setLoading(false);
    }
  }

  async function resetChat() {
    if (!user) return;
    try {
      const token = await user.getIdToken();
      await fetch(`${LASSE_API}/api/lasse/memory/${encodeURIComponent(user.uid)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {
      // ignore network error on reset
    }

    if (emailVerified && isFirebaseUser) {
      const chatPath = `users/${user.uid}/chats`;
      try {
        const toDelete = messages.filter((m) => m.firestoreId);
        await Promise.all(
          toDelete.map((m) =>
            deleteDoc(doc(db, 'users', user.uid, 'chats', m.firestoreId!))
          )
        );
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.DELETE, chatPath);
        } catch (wrapped) {
          setError(
            wrapped instanceof Error ? wrapped.message : 'Verlauf konnte nicht gelöscht werden.'
          );
        }
      }
    }

    setMessages([createWelcomeMessage(userCallName)]);
    setError('');
    setLimitReachedMsg('');
  }

  async function copyText(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore
    }
  }

  if (!authReady) {
    return (
      <section className="lasse-images max-w-4xl mx-auto w-full">
        <div className="image-glass text-center py-12">
          <p className="text-sm text-[#d4e2ff]">Anmeldestatus wird geprüft ...</p>
        </div>
      </section>
    );
  }

  // Gate 1: Google oder E-Mail (Mail-Link / Code / Passwort) erforderlich vor Chat-Zugang
  if (!user || !emailVerified) {
    return (
      <section className="lasse-images max-w-4xl mx-auto w-full">
        <div className="image-heading">
          <div className="image-symbol" aria-hidden="true">
            <MessageSquare className="w-7 h-7 text-white" />
          </div>
          <div>
            <div className="image-eyebrow">SCHRITT 1 VON 2 · ANMELDUNG</div>
            <h1>
              Erst <span>anmelden</span>, dann chatten
            </h1>
            <p>
              Melde dich mit Google oder per E-Mail (Anmelde-Mail / Code) an und wähle danach Free, Plus oder Pro.
            </p>
          </div>
        </div>

        <div className="image-glass space-y-6">
          <div className="liquid-glass-item rounded-2xl p-6 space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-sky-500/20 border border-sky-300/30 grid place-items-center shrink-0">
                <ShieldCheck className="w-5 h-5 text-sky-300" aria-hidden="true" />
              </div>
              <div>
                <h2 className="!mb-0 text-base font-semibold text-white">
                  Anmeldung erforderlich
                </h2>
                <p className="text-xs text-[#b8c7ea]">
                  Bei Anmeldung per E-Mail erhältst du eine Mail mit Anmelde-Link und Bestätigungscode.
                </p>
              </div>
            </div>

            <ul className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-[#dce8ff]">
              <li className="rounded-xl bg-white/[0.05] border border-white/15 px-3.5 py-2.5 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                <span>Free: 20 Nachrichten / 3 Std.</span>
              </li>
              <li className="rounded-xl bg-white/[0.05] border border-white/15 px-3.5 py-2.5 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                <span>Plus: 100 Nachrichten / 3 Std.</span>
              </li>
              <li className="rounded-xl bg-white/[0.05] border border-white/15 px-3.5 py-2.5 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-violet-300 shrink-0" aria-hidden="true" />
                <span>Pro: Unbegrenzter Chat</span>
              </li>
            </ul>

            <AuthForm />
          </div>
        </div>
      </section>
    );
  }

  // Gate 2: Tarifauswahl (Free, Plus, Pro) vor dem Eintritt in den Chat
  if (!planEntered) {
    const firstName = (
      profile?.displayName ||
      user.displayName ||
      user.email?.split('@')[0] ||
      user.phoneNumber ||
      'Nutzer'
    ).split(' ')[0];
    return (
      <section className="lasse-images max-w-6xl mx-auto w-full">
        <div className="image-heading">
          <div className="image-symbol" aria-hidden="true">
            <Crown className="w-7 h-7 text-white" />
          </div>
          <div>
            <div className="image-eyebrow">SCHRITT 2 VON 2 · TARIF AUSWÄHLEN</div>
            <h1>
              Hallo {firstName}, wähle <span>deinen Tarif</span>
            </h1>
            <p>
              Entscheide dich vor dem Chat für Free, Plus oder Pro. Die Limits werden serverseitig geprüft.
            </p>
          </div>
        </div>

        <div className="image-glass space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {PLAN_OPTIONS.map((tier) => {
              const isActive = usage?.planSelected && usage.plan === tier.id;
              const isBusy = selectingPlan === tier.id;
              return (
                <article
                  key={tier.id}
                  className={`liquid-glass-item rounded-2xl p-6 flex flex-col justify-between gap-5 ${
                    tier.id === 'pro' ? 'border-violet-300/45' : ''
                  } ${isActive ? 'ring-2 ring-sky-300/70' : ''}`}
                >
                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <h2 className="!mb-0 text-xl font-bold text-white">{tier.title}</h2>
                      <span className="text-sm font-semibold text-sky-200 tabular-nums">
                        {tier.price}
                      </span>
                    </div>
                    <div className="mt-1.5 text-xs font-medium text-[#c5d7ff] tabular-nums">
                      {tier.quota}
                    </div>
                    <p className="mt-2.5 text-xs text-[#b5c6eb] leading-relaxed">
                      {tier.description}
                    </p>

                    <ul className="mt-4 space-y-2 text-xs text-[#e5efff]">
                      {tier.highlights.map((feat) => (
                        <li key={feat} className="flex items-center gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-sky-300 shrink-0" aria-hidden="true" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    disabled={Boolean(selectingPlan)}
                    onClick={() => void choosePlanAndEnter(tier.id)}
                    className={`w-full py-3 px-4 rounded-full text-sm font-semibold text-white transition-all cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2 ${
                      tier.id === 'plus' || tier.id === 'pro'
                        ? 'lasse-cta-btn'
                        : 'bg-white/14 hover:bg-white/24 border border-white/30'
                    }`}
                  >
                    <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>
                      {isBusy
                        ? 'Wird aktiviert ...'
                        : `${tier.title} wählen & Chat starten`}
                    </span>
                  </button>
                </article>
              );
            })}
          </div>

          {error && (
            <div className="image-error !mt-0" role="alert">
              {error}
            </div>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="lasse-images max-w-5xl mx-auto w-full flex flex-col">
      <div className="image-heading justify-between flex-wrap">
        <div className="flex items-center gap-5">
          <div className="image-symbol" aria-hidden="true">
            <MessageSquare className="w-7 h-7 text-white" />
          </div>
          <div>
            <div className="image-eyebrow">LASSE KI STUDIOS</div>
            <h1>
              Dein <span>KI-Chat</span>
            </h1>
            <p className="tabular-nums">
              {coreHealth
                ? `${coreHealth.name || 'LASSE AI'} v${coreHealth.version || '1.0.0'} · ${
                    coreHealth.engine ? `${coreHealth.engine} (${coreHealth.model})` : 'Lokales Modell'
                  }`
                : 'Eigenes Sprachmodell LASSE AI v1.0.0'}
              {usage && (
                <>
                  {' · '}
                  {usage.plan.toUpperCase()}:{' '}
                  {usage.limit === null
                    ? 'Unbegrenzt'
                    : `${usage.remaining} / ${usage.limit} verbleibend (3 Std.)`}
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setPlanEntered(false)}
            className="liquid-glass-item inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm text-[#dce5ff] hover:text-white cursor-pointer whitespace-nowrap"
          >
            <Crown className="w-4 h-4 text-amber-300" aria-hidden="true" />
            <span>Tarif: {(usage?.plan || 'free').toUpperCase()} · Wechseln</span>
          </button>

          <button
            type="button"
            onClick={() => void resetChat()}
            className="liquid-glass-item inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm text-[#dce5ff] hover:text-white cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>Neuer Chat</span>
          </button>
        </div>
      </div>

      <div className="image-glass flex flex-col gap-5">
        <div className="flex flex-col gap-4 max-h-[52vh] min-h-[320px] overflow-y-auto pr-1">
          {messages.map((msg) => (
            <article
              key={msg.id}
              className={`rounded-2xl p-4 backdrop-blur-2xl border ${
                msg.role === 'user'
                  ? 'ml-auto max-w-[82%] bg-gradient-to-br from-[#398bff]/30 to-[#8759ed]/25 border-white/35 border-t-white/55 text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.35)]'
                  : 'mr-auto max-w-[88%] bg-white/[0.08] border-white/20 border-t-white/40 text-[#eef3ff] shadow-[inset_0_1px_1px_rgba(255,255,255,0.25)]'
              }`}
            >
              <div className="flex items-center justify-between gap-4 mb-1.5 text-xs text-[#b5c6eb]">
                <span className="font-medium text-white/90">
                  {msg.role === 'user' ? (userCallName || 'Du') : msg.model || 'LASSE AI'}
                </span>
                <span className="tabular-nums">{msg.timestamp}</span>
              </div>

              <div className="text-[15px] leading-relaxed whitespace-pre-wrap">{msg.content}</div>

              {msg.webSearch && msg.sources && msg.sources.length > 0 && (
                <div className="mt-3 pt-2.5 border-t border-white/10 space-y-1.5">
                  <div className="text-[11px] font-semibold text-sky-200">
                    Websuche · Gefundene Quellen
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {msg.sources.map((src, sIdx) => (
                      <a
                        key={`${src.url}-${sIdx}`}
                        href={src.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-[11px] text-[#dce8ff] hover:text-white transition-colors"
                      >
                        <span className="truncate max-w-[220px]">{src.title}</span>
                        <ArrowUpRight className="w-3 h-3 shrink-0" aria-hidden="true" />
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {msg.neuralPrediction && (
                <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-sky-200/90">
                  <Cpu className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Neural Core Vorhersage: „{msg.neuralPrediction}“</span>
                </div>
              )}

              {msg.role === 'assistant' && msg.id !== 'welcome' && (
                <div className="mt-3 pt-2.5 border-t border-white/10 flex flex-wrap items-center gap-4 text-xs">
                  <button
                    type="button"
                    onClick={() => void copyText(msg.id, msg.content)}
                    className="inline-flex items-center gap-1.5 text-[#b9d1ff] hover:text-white cursor-pointer"
                  >
                    {copiedId === msg.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
                        <span>Kopiert</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Kopieren</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenImageStudio('search', msg.content.slice(0, 80))}
                    className="inline-flex items-center gap-1 text-[#b9d1ff] hover:text-white cursor-pointer"
                  >
                    <span>Im Bildstudio nutzen</span>
                    <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}
            </article>
          ))}

          {loading && (
            <div className="mr-auto max-w-[75%] rounded-2xl p-4 bg-white/[0.07] border border-white/15 text-sm text-[#c7d6f5]">
              LASSE AI formuliert eine Antwort ...
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#b8c7ea]">
          <span className="text-[#8fa3d4]">Schnellstart:</span>
          {STARTER_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => void sendMessage(prompt)}
              className="text-left text-[#c7d8ff] hover:text-white underline underline-offset-4 decoration-white/25 hover:decoration-white/70 transition-colors cursor-pointer"
            >
              {prompt}
            </button>
          ))}
        </div>

        {limitReachedMsg && (
          <div
            className="rounded-2xl border border-amber-300/40 bg-amber-500/15 px-4 py-3 text-sm text-amber-100 flex flex-wrap items-center justify-between gap-3"
            role="alert"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
              <span>{limitReachedMsg}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPlanEntered(false)}
                className="px-3.5 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
              >
                Tarif wechseln
              </button>
              {onOpenFinance && (
                <button
                  type="button"
                  onClick={onOpenFinance}
                  className="px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                >
                  Tarif-Übersicht
                </button>
              )}
            </div>
          </div>
        )}

        {error && (
          <div className="image-error" role="alert">
            {error}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage();
          }}
          className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end"
        >
          <div className="flex-1">
            <label htmlFor="lasse-chat-input" className="sr-only">
              Nachricht an LASSE AI
            </label>
            <textarea
              ref={textareaRef}
              id="lasse-chat-input"
              rows={3}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void sendMessage();
                }
              }}
              placeholder="Schreibe eine Nachricht an LASSE AI ... (Enter zum Senden, Shift+Enter für neue Zeile)"
              className="image-prompt !min-h-[76px] !max-h-[160px] !resize-none overflow-y-auto"
            />
          </div>

          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="image-action !mt-0 sm:!w-auto sm:px-6 inline-flex items-center justify-center gap-2 shrink-0"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            <span>Senden</span>
          </button>
        </form>
      </div>
    </section>
  );
}
