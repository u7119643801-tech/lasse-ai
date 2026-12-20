import React, { useEffect, useState } from 'react';
import { LogIn, Mic, Pause, Play, RotateCcw, Send, Volume2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const LASSE_API = import.meta.env.VITE_LASSE_API || '';

const VOICE_PRESETS = [
  'Hallo LASSE.',
  'Was ist Python?',
  'Was ist künstliche Intelligenz?',
  'Rechne 24 * 15',
];

interface LasseVoiceProps {
  onOpenAuth?: () => void;
}

export function LasseVoice({ onOpenAuth }: LasseVoiceProps) {
  const { user, profile, emailVerified, authLoading, signInWithGoogle } = useAuth();
  const rawName = (profile?.displayName || user?.displayName || '').trim();
  const userCallName =
    rawName &&
    rawName.toLowerCase() !== 'lasse nutzer' &&
    !/^\+?\d[\d\s\-().]{5,}$/.test(rawName)
      ? rawName
      : '';
  const defaultSpoken = userCallName
    ? `Hallo ${userCallName}, willkommen im Sprachstudio von LASSE KI Studios! Tippe oder wähle eine Frage und lass sie von LASSE AI beantworten und vorlesen.`
    : 'Willkommen im Sprachstudio von LASSE KI Studios. Tippe oder wähle eine Frage und lass sie von LASSE AI beantworten und vorlesen.';

  const [prompt, setPrompt] = useState('Hallo LASSE.');
  const [spokenText, setSpokenText] = useState(defaultSpoken);
  const [hasCustomAnswer, setHasCustomAnswer] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [loading, setLoading] = useState(false);
  const [rate, setRate] = useState(1.0);
  const [error, setError] = useState('');

  const speechSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    if (!hasCustomAnswer) {
      setSpokenText(defaultSpoken);
    }
  }, [defaultSpoken, hasCustomAnswer]);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  function speakText(text: string) {
    if (!speechSupported) {
      setError('Sprachausgabe wird in diesem Browser nicht unterstützt.');
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'de-DE';
    utterance.rate = rate;
    utterance.onstart = () => setSpeaking(true);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(utterance);
  }

  function stopSpeaking() {
    if (speechSupported) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  }

  async function askAndSpeak(overridePrompt?: string) {
    const activePrompt = (overridePrompt ?? prompt).trim();
    if (!activePrompt || loading) return;

    if (!user || !emailVerified) {
      setError('Bitte melde dich zuerst an, um das Sprachstudio mit LASSE AI zu nutzen.');
      onOpenAuth?.();
      return;
    }

    if (overridePrompt !== undefined) {
      setPrompt(overridePrompt);
    }

    setLoading(true);
    setError('');

    try {
      const token = await user.getIdToken();
      const response = await fetch(`${LASSE_API}/api/lasse/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          message: activePrompt,
          userName: userCallName,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Sprach-Anfrage fehlgeschlagen.');
      }

      const answer = data.answer || '';
      setHasCustomAnswer(true);
      setSpokenText(answer);
      if (speechSupported && answer) {
        speakText(answer);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Verbindung zu LASSE AI fehlgeschlagen.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="lasse-images max-w-4xl mx-auto w-full">
      <div className="image-heading">
        <div className="image-symbol" aria-hidden="true">
          <Mic className="w-7 h-7 text-white" />
        </div>
        <div>
          <div className="image-eyebrow">LASSE KI STUDIOS</div>
          <h1>
            Dein <span>Sprachstudio</span>
          </h1>
          <p>Lasse Antworten von LASSE AI v1.0.0 direkt per Sprachausgabe vorlesen.</p>
        </div>
      </div>

      <div className="image-glass space-y-6">
        <div className="liquid-glass-item rounded-2xl p-6 flex flex-col items-center gap-5">
          <div className="flex items-end justify-center gap-2 h-24 w-full max-w-md" aria-hidden="true">
            {[40, 75, 55, 92, 68, 100, 78, 88, 52, 82, 60, 44].map((baseHeight, idx) => (
              <div
                key={idx}
                className={`w-2.5 sm:w-3 rounded-full bg-gradient-to-t from-sky-400 via-blue-400 to-fuchsia-400 transition-all duration-300 ${
                  speaking ? 'animate-pulse' : 'opacity-75'
                }`}
                style={{
                  height: speaking ? `${Math.min(100, baseHeight + ((idx % 3) * 12))}%` : `${baseHeight * 0.65}%`,
                }}
              />
            ))}
          </div>

          <p className="text-center text-sm sm:text-base text-[#eef4ff] max-w-xl leading-relaxed">
            „{spokenText}“
          </p>

          <div className="flex flex-wrap items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => (speaking ? stopSpeaking() : speakText(spokenText))}
              className="w-12 h-12 rounded-full bg-gradient-to-br from-[#398bff] to-[#8759ed] border border-white/35 grid place-items-center text-white shadow-lg hover:brightness-110 transition-all cursor-pointer"
              aria-label={speaking ? 'Wiedergabe stoppen' : 'Text vorlesen'}
            >
              {speaking ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
            </button>

            <button
              type="button"
              onClick={stopSpeaking}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs text-white cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Stopp</span>
            </button>

            <label className="inline-flex items-center gap-2.5 text-xs text-[#c7d6f5]">
              <Volume2 className="w-4 h-4 text-sky-300" aria-hidden="true" />
              <span>Tempo</span>
              <input
                type="range"
                min="0.7"
                max="1.4"
                step="0.1"
                value={rate}
                onChange={(e) => setRate(Number(e.target.value))}
                className="w-24 accent-sky-400 cursor-pointer"
              />
              <span className="tabular-nums w-8">{rate.toFixed(1)}x</span>
            </label>
          </div>
        </div>

        {!user || !emailVerified ? (
          <div className="rounded-2xl border border-white/15 bg-white/[0.05] p-5 flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-[#d4e2ff]">
              Melde dich an (mit Google oder E-Mail) und wähle im Chat deinen Tarif (Free, Plus oder Pro), um LASSE AI per Sprache zu fragen.
            </p>
            <button
              type="button"
              disabled={authLoading}
              onClick={() => (onOpenAuth ? onOpenAuth() : void signInWithGoogle())}
              className="lasse-cta-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold text-white cursor-pointer"
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              <span>{authLoading ? 'Lädt ...' : 'Anmelden'}</span>
            </button>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void askAndSpeak();
            }}
            className="space-y-3"
          >
            <label htmlFor="lasse-voice-prompt" className="image-label">
              Eingabe für LASSE AI
            </label>
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                id="lasse-voice-prompt"
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="z. B. Hallo LASSE oder Rechne 24 * 15 ..."
                className="flex-1 px-4 py-3.5 rounded-2xl bg-[#050a1e]/40 border border-white/25 text-white placeholder:text-white/45 outline-none focus:border-[#92baff]"
              />
              <button
                type="submit"
                disabled={loading || !prompt.trim()}
                className="image-action !mt-0 sm:!w-auto sm:px-6 inline-flex items-center justify-center gap-2 shrink-0"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                <span>{loading ? 'Lädt ...' : 'Generieren & Sprechen'}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#b8c7ea]">
              <span className="text-[#8fa3d4]">Vorschläge:</span>
              {VOICE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => void askAndSpeak(preset)}
                  className="text-[#c7d8ff] hover:text-white underline underline-offset-4 decoration-white/25 hover:decoration-white/70 cursor-pointer"
                >
                  {preset}
                </button>
              ))}
            </div>
          </form>
        )}

        {error && (
          <div className="image-error" role="alert">
            {error}
          </div>
        )}
      </div>
    </section>
  );
}
