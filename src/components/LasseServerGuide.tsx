import React, { useEffect, useState } from 'react';
import {
  Brain,
  Check,
  Code2,
  Copy,
  Download,
  Play,
  Server,
  Sparkles,
} from 'lucide-react';

const LASSE_API = import.meta.env.VITE_LASSE_API || '';

interface HealthState {
  ok: boolean;
  model: string;
  imageModelConfigured: boolean;
  chatModelConfigured: boolean;
}

interface LasseCoreHealth {
  online: boolean;
  name?: string;
  version?: string;
  engine?: string;
  model?: string;
  modelOnline?: boolean;
  status?: string;
  providerConfigured?: boolean;
}

interface NeuralStatus {
  initialized: boolean;
  trained: boolean;
  isTraining: boolean;
  epochsTrained: number;
  lastLoss: number | null;
  lastAccuracy: number | null;
  vocabSize: number;
  labels: string[];
}

interface NeuralPrediction {
  label: string;
  confidence: number;
  scores: Array<{ label: string; score: number }>;
}

const PYTHON_SNIPPET = `# ============================================================
# LASSE IMAGE SYSTEM (Python LasseServer)
# Bildersuche + Bildgenerierungs-Schnittstelle
# ============================================================

import json
import os
import urllib.parse
import urllib.request

IMAGE_MODEL_URL = os.environ.get("LASSE_IMAGE_API_URL", "")
IMAGE_MODEL_KEY = os.environ.get("LASSE_IMAGE_API_KEY", "")


def search_images(query):
    """Sucht frei auffindbare Bilder auf Wikimedia Commons."""
    if not query.strip():
        return []

    params = {
        "action": "query",
        "generator": "search",
        "gsrsearch": "filetype:bitmap " + query,
        "gsrnamespace": 6,
        "gsrlimit": 12,
        "prop": "imageinfo",
        "iiprop": "url",
        "iiurlwidth": 600,
        "format": "json",
    }

    url = "https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode(params)
    request = urllib.request.Request(
        url,
        headers={"User-Agent": "LasseKIStudios/0.1 (image search)"},
    )

    with urllib.request.urlopen(request, timeout=20) as response:
        result = json.loads(response.read().decode("utf-8"))

    pages = result.get("query", {}).get("pages", {})
    images = []

    for page in pages.values():
        info = page.get("imageinfo", [{}])[0]
        if not info.get("url"):
            continue
        images.append({
            "title": page.get("title", "Bild"),
            "thumbnail": info.get("thumburl", info["url"]),
            "image_url": info["url"],
            "source": "https://commons.wikimedia.org/wiki/" + urllib.parse.quote(page.get("title", "")),
        })

    return images


def generate_image(prompt):
    """Verbindet LASSE mit einem separaten Bildmodell (POST -> {"image_url": "..."})."""
    if not IMAGE_MODEL_URL:
        raise RuntimeError(
            "Noch kein Bildgenerierungsmodell verbunden. "
            "LASSE_IMAGE_API_URL muss eingerichtet werden."
        )

    payload = json.dumps({
        "prompt": prompt,
        "model": "LASSE IMAGE",
        "width": 768,
        "height": 768,
    }).encode("utf-8")

    headers = {"Content-Type": "application/json"}
    if IMAGE_MODEL_KEY:
        headers["Authorization"] = "Bearer " + IMAGE_MODEL_KEY

    request = urllib.request.Request(IMAGE_MODEL_URL, data=payload, headers=headers, method="POST")
    with urllib.request.urlopen(request, timeout=180) as response:
        result = json.loads(response.read().decode("utf-8"))

    image_url = result.get("image_url")
    if not image_url:
        raise RuntimeError("Das Bildmodell hat keine image_url zurückgegeben.")
    return image_url`;

const NEURAL_PRESETS = [
  'Hallo Lasse, wer hat dich entwickelt?',
  'Rechne 24 * 15',
  'Wie funktioniert ein Server mit API?',
  'Suche Bilder vom Weltraum',
];

export function LasseServerGuide() {
  const [health, setHealth] = useState<HealthState | null>(null);
  const [coreHealth, setCoreHealth] = useState<LasseCoreHealth | null>(null);
  const [neuralStatus, setNeuralStatus] = useState<NeuralStatus | null>(null);
  const [neuralEpochs, setNeuralEpochs] = useState(30);
  const [trainingBusy, setTrainingBusy] = useState(false);
  const [predictInput, setPredictInput] = useState('Hallo Lasse, was ist künstliche Intelligenz?');
  const [prediction, setPrediction] = useState<NeuralPrediction | null>(null);
  const [neuralError, setNeuralError] = useState('');

  const [sourceFiles, setSourceFiles] = useState<string[]>([]);
  const [selectedFile, setSelectedFile] = useState<string>('lasseCore.ts');
  const [sourceContent, setSourceContent] = useState<string>('');
  const [loadingSource, setLoadingSource] = useState(false);
  const [copiedSource, setCopiedSource] = useState(false);
  const [copiedPython, setCopiedPython] = useState(false);
  const [showPython, setShowPython] = useState(false);

  async function fetchNeuralStatus() {
    try {
      const res = await fetch(`${LASSE_API}/api/lasse/neural/status`);
      if (res.ok) {
        const data = (await res.json()) as NeuralStatus;
        setNeuralStatus(data);
      }
    } catch {
      // ignore
    }
  }

  async function fetchSourceFile(fileKey: string) {
    setSelectedFile(fileKey);
    setLoadingSource(true);
    try {
      const res = await fetch(
        `${LASSE_API}/api/lasse/source?file=${encodeURIComponent(fileKey)}`
      );
      if (res.ok) {
        const data = (await res.json()) as { file: string; content: string };
        setSourceContent(data.content || '');
      }
    } catch {
      setSourceContent('// Datei konnte nicht geladen werden.');
    } finally {
      setLoadingSource(false);
    }
  }

  useEffect(() => {
    fetch(`${LASSE_API}/api/health`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) setHealth(data as HealthState);
      })
      .catch(() => {
        // ignore
      });

    fetch(`${LASSE_API}/api/lasse/health`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) setCoreHealth(data as LasseCoreHealth);
      })
      .catch(() => {
        // ignore
      });

    void fetchNeuralStatus();

    fetch(`${LASSE_API}/api/lasse/source`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { files?: string[] } | null) => {
        if (data?.files && data.files.length > 0) {
          setSourceFiles(data.files);
          const initial = data.files.includes('lasseCore.ts') ? 'lasseCore.ts' : data.files[0];
          void fetchSourceFile(initial);
        }
      })
      .catch(() => {
        // ignore
      });
  }, []);

  async function handleTrainNeural() {
    setTrainingBusy(true);
    setNeuralError('');
    try {
      const res = await fetch(`${LASSE_API}/api/lasse/neural/train`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ epochs: neuralEpochs }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Training fehlgeschlagen.');
      }
      if (data.status) {
        setNeuralStatus(data.status as NeuralStatus);
      } else {
        await fetchNeuralStatus();
      }
    } catch (err) {
      setNeuralError(err instanceof Error ? err.message : 'Training fehlgeschlagen.');
    } finally {
      setTrainingBusy(false);
    }
  }

  async function handlePredict(e?: React.FormEvent) {
    if (e) e.preventDefault();
    const input = predictInput.trim();
    if (!input) return;

    setNeuralError('');
    try {
      const res = await fetch(`${LASSE_API}/api/lasse/neural/predict`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Vorhersage fehlgeschlagen.');
      }
      setPrediction(data as NeuralPrediction);
      await fetchNeuralStatus();
    } catch (err) {
      setNeuralError(err instanceof Error ? err.message : 'Vorhersage fehlgeschlagen.');
    }
  }

  async function copySource() {
    if (!sourceContent) return;
    try {
      await navigator.clipboard.writeText(sourceContent);
      setCopiedSource(true);
      setTimeout(() => setCopiedSource(false), 1800);
    } catch {
      // ignore
    }
  }

  function downloadSource() {
    if (!sourceContent) return;
    const blob = new Blob([sourceContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = selectedFile.split('/').pop() || 'lasse-code.txt';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  async function copyPython() {
    try {
      await navigator.clipboard.writeText(PYTHON_SNIPPET);
      setCopiedPython(true);
      setTimeout(() => setCopiedPython(false), 1800);
    } catch {
      // ignore
    }
  }

  return (
    <section className="lasse-images max-w-6xl mx-auto w-full">
      <div className="image-heading">
        <div className="image-symbol" aria-hidden="true">
          <Server className="w-7 h-7 text-white" />
        </div>
        <div>
          <div className="image-eyebrow">LASSE KI STUDIOS</div>
          <h1>
            Neural Core &amp; <span>Website-Code</span>
          </h1>
          <p>
            Prüfe den KI-Status, teste den Neural Core und sieh dir den Projektcode an.
          </p>
        </div>
      </div>

      <div className="image-glass space-y-8">
        {/* Server Endpoints Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="liquid-glass-item rounded-2xl p-4">
            <div className="text-xs text-[#a7c7ff]">LASSE Sprachkern</div>
            <div className="mt-1 text-base font-semibold text-white">
              {coreHealth
                ? `${coreHealth.name || 'LASSE AI'} v${coreHealth.version || '1.0.0'}`
                : 'LASSE AI v1.0.0'}
            </div>
            <div className="mt-1 text-xs text-[#c2cff0] tabular-nums">
              {coreHealth
                ? `${coreHealth.model || 'LASSE lokaler Kern'} · ${
                    coreHealth.providerConfigured ? 'Modellserver verbunden' : 'Lokaler Kern aktiv'
                  }`
                : 'Aktiv · POST /api/lasse/chat'}
            </div>
          </div>

          <div className="rounded-2xl border border-white/15 bg-white/[0.06] p-4">
            <div className="text-xs text-[#a7c7ff]">Bildersuche &amp; Websuche</div>
            <div className="mt-1 text-base font-semibold text-white">Wikimedia + Wikipedia DE</div>
            <div className="mt-1 text-xs text-[#c2cff0]">
              /api/images/search · /api/web/search
            </div>
          </div>

          <div className="rounded-2xl border border-white/15 bg-white/[0.06] p-4">
            <div className="text-xs text-[#a7c7ff]">Bildmodell (LASSE IMAGE)</div>
            <div className="mt-1 text-base font-semibold text-white">
              {health?.imageModelConfigured ? 'Verbunden' : 'Nicht konfiguriert'}
            </div>
            <div className="mt-1 text-xs text-[#c2cff0]">
              {health?.chatModelConfigured
                ? 'Externes Chat-Modell aktiv'
                : 'Umgebungsvariable: LASSE_IMAGE_API_URL'}
            </div>
          </div>
        </div>

        {/* Interactive LASSE NEURAL CORE */}
        <div className="rounded-3xl border border-white/20 bg-white/[0.05] p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-sky-500/20 border border-sky-300/30 grid place-items-center shrink-0">
                <Brain className="w-5 h-5 text-sky-300" aria-hidden="true" />
              </div>
              <div>
                <h2 className="!mb-0 text-base font-semibold text-white">
                  LASSE NEURAL CORE (@tensorflow/tfjs)
                </h2>
                <p className="text-xs text-[#b5c6eb]">
                  Eigenes neuronales Intent-Netz · trainiert direkt auf dem Server
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={neuralEpochs}
                onChange={(e) => setNeuralEpochs(Number(e.target.value))}
                aria-label="Trainings-Epochen"
                className="px-3 py-2 rounded-xl bg-[#070f28]/80 border border-white/20 text-xs text-white outline-none focus:border-sky-400 cursor-pointer"
              >
                <option value={20}>20 Epochen</option>
                <option value={30}>30 Epochen</option>
                <option value={50}>50 Epochen</option>
              </select>

              <button
                type="button"
                disabled={trainingBusy || neuralStatus?.isTraining}
                onClick={() => void handleTrainNeural()}
                className="lasse-cta-btn inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {trainingBusy || neuralStatus?.isTraining
                    ? 'Training läuft ...'
                    : 'Neuronales Netz trainieren'}
                </span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border border-white/15 bg-black/25 p-3">
              <div className="text-[11px] text-[#9fb4e4]">Status</div>
              <div className="mt-1 text-sm font-semibold text-white">
                {neuralStatus?.trained
                  ? 'Trainiert'
                  : neuralStatus?.initialized
                    ? 'Initialisiert'
                    : 'Wird geladen'}
              </div>
            </div>
            <div className="rounded-xl border border-white/15 bg-black/25 p-3">
              <div className="text-[11px] text-[#9fb4e4]">Trainierte Epochen</div>
              <div className="mt-1 text-sm font-semibold text-white tabular-nums">
                {neuralStatus?.epochsTrained ?? 0}
              </div>
            </div>
            <div className="rounded-xl border border-white/15 bg-black/25 p-3">
              <div className="text-[11px] text-[#9fb4e4]">Genauigkeit (Accuracy)</div>
              <div className="mt-1 text-sm font-semibold text-emerald-300 tabular-nums">
                {neuralStatus?.lastAccuracy !== null && neuralStatus?.lastAccuracy !== undefined
                  ? `${Math.round(neuralStatus.lastAccuracy * 100)} %`
                  : '–'}
              </div>
            </div>
            <div className="rounded-xl border border-white/15 bg-black/25 p-3">
              <div className="text-[11px] text-[#9fb4e4]">Loss / Vokabular</div>
              <div className="mt-1 text-sm font-semibold text-white tabular-nums">
                {neuralStatus?.lastLoss !== null && neuralStatus?.lastLoss !== undefined
                  ? neuralStatus.lastLoss.toFixed(3)
                  : '–'}{' '}
                · {neuralStatus?.vocabSize ?? 0} Wörter
              </div>
            </div>
          </div>

          <form onSubmit={(e) => void handlePredict(e)} className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={predictInput}
                onChange={(e) => setPredictInput(e.target.value)}
                placeholder="Satz zum Testen des neuronalen Netzes eingeben ..."
                className="flex-1 px-4 py-2.5 rounded-xl bg-[#050a1e]/60 border border-white/20 text-sm text-white placeholder:text-white/45 outline-none focus:border-sky-400"
              />
              <button
                type="submit"
                disabled={!predictInput.trim()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Vorhersage testen</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#9eb3e2]">
              <span>Beispiele:</span>
              {NEURAL_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setPredictInput(preset)}
                  className="text-[#c7d8ff] hover:text-white underline underline-offset-4 decoration-white/25 cursor-pointer"
                >
                  {preset}
                </button>
              ))}
            </div>
          </form>

          {prediction && (
            <div className="rounded-2xl border border-sky-300/25 bg-sky-500/10 p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-[#b9d2ff]">
                  Erkannte Kategorie:{' '}
                  <strong className="text-white font-semibold">{prediction.label}</strong>
                </div>
                <span className="text-xs font-semibold text-emerald-300 tabular-nums">
                  Sicherheit: {Math.round(prediction.confidence * 100)} %
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {prediction.scores.slice(0, 4).map((item) => (
                  <div
                    key={item.label}
                    className="rounded-lg bg-black/30 border border-white/10 px-2.5 py-1.5 flex items-center justify-between text-[11px]"
                  >
                    <span className="text-[#d6e3ff] truncate">{item.label}</span>
                    <span className="text-sky-300 font-mono tabular-nums ml-2">
                      {Math.round(item.score * 100)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {neuralError && (
            <div className="image-error" role="alert">
              {neuralError}
            </div>
          )}
        </div>

        {/* Vollständiger Website-Code Explorer */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Code2 className="w-5 h-5 text-sky-300" aria-hidden="true" />
              <h2 className="!mb-0 text-base font-semibold text-white">
                Vollständiger Website-Code ({sourceFiles.length} Dateien)
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void copySource()}
                disabled={!sourceContent}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                {copiedSource ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
                    <span>Kopiert</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Datei kopieren</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={downloadSource}
                disabled={!sourceContent}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Herunterladen</span>
              </button>
            </div>
          </div>

          {sourceFiles.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {sourceFiles.map((fileKey) => {
                const active = selectedFile === fileKey;
                return (
                  <button
                    key={fileKey}
                    type="button"
                    onClick={() => void fetchSourceFile(fileKey)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-mono transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-sky-500/30 text-white border border-sky-300/50'
                        : 'bg-white/[0.06] text-[#bfd1f7] hover:text-white border border-white/15'
                    }`}
                  >
                    {fileKey}
                  </button>
                );
              })}
            </div>
          )}

          <div className="rounded-2xl border border-white/15 bg-[#050914]/80 overflow-hidden">
            <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between text-xs text-[#9db4e6]">
              <span className="font-mono">{selectedFile}</span>
              <span className="tabular-nums">
                {loadingSource
                  ? 'Lädt ...'
                  : `${sourceContent.split('\n').length} Zeilen · ${sourceContent.length.toLocaleString('de-DE')} Zeichen`}
              </span>
            </div>
            <pre className="p-4 overflow-x-auto max-h-[520px] text-xs leading-relaxed text-[#d7e3ff] font-mono">
              <code>{loadingSource ? '// Lade Quelltext ...' : sourceContent}</code>
            </pre>
          </div>
        </div>

        {/* Python Reference Section */}
        <div className="pt-2 border-t border-white/15">
          <div className="flex items-center justify-between gap-4 mb-3">
            <button
              type="button"
              onClick={() => setShowPython((prev) => !prev)}
              className="text-sm font-semibold text-[#c9daff] hover:text-white cursor-pointer"
            >
              {showPython
                ? '▼ Python-Server-Code (LasseServer) ausblenden'
                : '▶ Python-Server-Code (LasseServer) anzeigen'}
            </button>
            {showPython && (
              <button
                type="button"
                onClick={() => void copyPython()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                {copiedPython ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
                    <span>Kopiert</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Python kopieren</span>
                  </>
                )}
              </button>
            )}
          </div>

          {showPython && (
            <pre className="rounded-2xl border border-white/15 bg-[#050914]/70 p-4 overflow-x-auto text-xs leading-relaxed text-[#d7e3ff] font-mono">
              <code>{PYTHON_SNIPPET}</code>
            </pre>
          )}
        </div>
      </div>
    </section>
  );
}
