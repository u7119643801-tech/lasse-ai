import React, { useEffect, useState } from 'react';
import { CheckCircle2, CreditCard, Shield, Wallet } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const LASSE_API = import.meta.env.VITE_LASSE_API || '';

interface UsageInfo {
  plan: 'free' | 'plus' | 'pro';
  planSelected?: boolean;
  limit: number | null;
  count: number;
  remaining: number | null;
  resetsAt: number;
}

interface LasseFinanceProps {
  onOpenAuth?: () => void;
}

export function LasseFinance({ onOpenAuth }: LasseFinanceProps) {
  const { user, emailVerified, signInWithGoogle } = useAuth();
  const [usage, setUsage] = useState<UsageInfo | null>(null);
  const [switchingPlan, setSwitchingPlan] = useState<string | null>(null);

  useEffect(() => {
    if (!user || !emailVerified) {
      setUsage(null);
      return;
    }

    const activeUser = user;
    async function loadUsage() {
      try {
        const token = await activeUser.getIdToken();
        const res = await fetch(`${LASSE_API}/api/lasse/usage`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = (await res.json()) as UsageInfo;
          setUsage(data);
        }
      } catch {
        // ignore
      }
    }

    void loadUsage();
  }, [user, emailVerified]);

  async function selectPlan(plan: 'free' | 'plus' | 'pro') {
    if (!user || !emailVerified) {
      if (onOpenAuth) {
        onOpenAuth();
      } else {
        await signInWithGoogle();
      }
      return;
    }
    setSwitchingPlan(plan);
    try {
      const token = await user.getIdToken();
      const res = await fetch(`${LASSE_API}/api/lasse/plan`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ plan }),
      });
      if (res.ok) {
        const data = (await res.json()) as UsageInfo;
        setUsage(data);
      }
    } finally {
      setSwitchingPlan(null);
    }
  }

  return (
    <section className="lasse-images max-w-6xl mx-auto w-full space-y-8">
      <div className="image-heading">
        <div className="image-symbol" aria-hidden="true">
          <Wallet className="w-7 h-7 text-white" />
        </div>
        <div>
          <div className="image-eyebrow">LASSE KI STUDIOS</div>
          <h1>
            Mitgliedschaften &amp; <span>Tarife</span>
          </h1>
          <p>
            Serverseitig geprüfte Kontingente und Tarifauswahl für LASSE KI STUDIOS.
          </p>
        </div>
      </div>

      {/* Membership Tiers + Server-Verified Current Usage */}
      <div className="image-glass space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="!mb-1 text-lg font-semibold text-white">Mitgliedschafts-Stufen</h2>
            <p className="text-xs text-[#c2cff0]">
              {user
                ? usage
                  ? `Aktueller Server-Tarif: ${usage.plan.toUpperCase()} · ${
                      usage.limit === null
                        ? 'Unbegrenzt'
                        : `${usage.remaining} / ${usage.limit} verbleibend in 3 Std.`
                    }`
                  : 'Tarifstatus wird geladen ...'
                : 'Melde dich an, um zwischen Free, Plus und Pro zu wählen.'}
            </p>
          </div>
          <div className="inline-flex items-center gap-2 text-xs text-sky-200">
            <Shield className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
            <span>Serverseitige Tarifprüfung aktiv</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[
            {
              id: 'free' as const,
              title: 'Free',
              price: '0 €',
              limit: '20 Nachrichten / 3 Stunden',
              features: [
                'LASSE AI v1.0.0 Chat & Gedächtnis',
                'Wikimedia Bildersuche & Websuche',
                'Client-Bildanalyse & Sprachausgabe',
              ],
            },
            {
              id: 'plus' as const,
              title: 'Plus',
              price: '9,90 € / Monat',
              limit: '100 Nachrichten / 3 Stunden',
              features: [
                '5x höheres 3-Stunden-Kontingent',
                'Gespeicherte Chats & Galerie im Konto',
                'Priorisierte LASSE IMAGE Anfragen',
              ],
            },
            {
              id: 'pro' as const,
              title: 'Pro',
              price: '24,90 € / Monat',
              limit: 'Kein festes Nachrichtenlimit',
              features: [
                'Unbegrenzte Chat-Nachrichten',
                'Technischer Überlastungsschutz',
                'Voller Zugriff auf alle Studio-Tools',
              ],
            },
          ].map((tier) => {
            const isCurrent = Boolean(user && usage?.planSelected && usage?.plan === tier.id);
            return (
              <article
                key={tier.id}
                className={`liquid-glass-item rounded-2xl p-5 flex flex-col justify-between gap-4 ${
                  isCurrent ? 'border-sky-300/70 bg-white/[0.15]' : ''
                }`}
              >
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-lg font-bold text-white">{tier.title}</h3>
                    <span className="text-sm font-semibold text-sky-200 tabular-nums">
                      {tier.price}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-[#b5c6eb] tabular-nums">{tier.limit}</div>

                  <ul className="mt-4 space-y-2 text-xs text-[#e2ecff]">
                    {tier.features.map((feat) => (
                      <li key={feat} className="flex items-center gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-sky-300 shrink-0" aria-hidden="true" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-3 border-t border-white/15 flex items-center justify-between gap-2 text-xs">
                  {isCurrent ? (
                    <span className="text-emerald-300 font-semibold">Aktiver Tarif</span>
                  ) : (
                    <button
                      type="button"
                      disabled={Boolean(switchingPlan)}
                      onClick={() => void selectPlan(tier.id)}
                      className="text-sky-200 hover:text-white font-semibold cursor-pointer"
                    >
                      {switchingPlan === tier.id
                        ? 'Wird gewechselt ...'
                        : user
                          ? `${tier.title} auswählen`
                          : 'Anmelden & wählen'}
                    </button>
                  )}
                  <CreditCard className="w-4 h-4 text-white/50" aria-hidden="true" />
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
