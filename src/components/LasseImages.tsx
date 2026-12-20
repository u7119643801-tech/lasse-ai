import React, { useEffect, useState } from 'react';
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
  Bookmark,
  Check,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Image as ImageIcon,
  ScanEye,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { db, handleFirestoreError, OperationType } from '../firebase';

const LASSE_API = import.meta.env.VITE_LASSE_API || '';

export type StudioImageMode = 'search' | 'generate' | 'web' | 'analyze' | 'saved';

export interface ImageSearchResult {
  id?: string;
  title: string;
  display_title?: string;
  thumbnail: string;
  image_url: string;
  source: string;
  license?: string;
  createdAtMs?: number;
}

interface WebSearchResult {
  title: string;
  snippet: string;
  url: string;
  wordcount?: number;
}

interface ImageAnalysisResult {
  fileName: string;
  fileSizeKb: number;
  mimeType: string;
  width: number;
  height: number;
  aspectRatio: string;
  orientation: 'Querformat' | 'Hochformat' | 'Quadratisch';
  brightnessPct: number;
  contrastLabel: 'Niedrig' | 'Ausgewogen' | 'Hoch';
  temperatureLabel: 'Warm' | 'Neutral' | 'Kühl';
  dominantColors: Array<{ hex: string; pct: number }>;
  previewUrl: string;
}

interface LasseImagesProps {
  initialMode?: StudioImageMode;
  initialQuery?: string;
  onOpenAuth?: () => void;
}

const SEARCH_EXAMPLES = [
  'Weltraum Nebel',
  'Polarlichter Norwegen',
  'Alpen Sonnenuntergang',
  'Historische Bibliothek',
];

const GENERATE_EXAMPLES = [
  'Eine futuristische Küstenstadt bei Nacht, weiches Regenlicht, 35mm-Fotografie',
  'Minimalistisches Architekturstudio aus Glas und hellem Beton am Meer',
  'Astronaut vor einem leuchtenden Eisplaneten, kinoreife Lichtstimmung',
];

const WEB_EXAMPLES = [
  'Künstliche Intelligenz',
  'TypeScript',
  'Neuronales Netz',
  'Sonnensystem',
];

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function formatAspectRatio(w: number, h: number): string {
  if (!w || !h) return '1:1';
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const divisor = gcd(w, h);
  const rw = Math.round(w / divisor);
  const rh = Math.round(h / divisor);
  if (rw > 32 || rh > 32) {
    return `${(w / h).toFixed(2)}:1`;
  }
  return `${rw}:${rh}`;
}

export function LasseImages({
  initialMode = 'search',
  initialQuery = '',
  onOpenAuth,
}: LasseImagesProps) {
  const { user, isFirebaseUser, authReady } = useAuth();
  const [mode, setMode] = useState<StudioImageMode>(initialMode);
  const [queryText, setQueryText] = useState(initialQuery);
  const [results, setResults] = useState<ImageSearchResult[]>([]);
  const [webResults, setWebResults] = useState<WebSearchResult[]>([]);
  const [webEngine, setWebEngine] = useState<string>('DuckDuckGo');
  const [hasWebSearched, setHasWebSearched] = useState(false);
  const [savedImages, setSavedImages] = useState<ImageSearchResult[]>([]);
  const [savingUrl, setSavingUrl] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [generated, setGenerated] = useState('');
  const [analysis, setAnalysis] = useState<ImageAnalysisResult | null>(null);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectedImage, setSelectedImage] = useState<ImageSearchResult | null>(null);
  const [failedThumbnails, setFailedThumbnails] = useState<Record<string, boolean>>({});
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    if (initialQuery) {
      setQueryText(initialQuery);
    }
  }, [initialQuery]);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    return () => {
      if (analysis?.previewUrl) {
        URL.revokeObjectURL(analysis.previewUrl);
      }
    };
  }, [analysis]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setSelectedImage(null);
      }
    }
    if (selectedImage) {
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    }
  }, [selectedImage]);

  useEffect(() => {
    if (!authReady) return;
    if (!user || !isFirebaseUser) {
      if (!user) {
        setSavedImages([]);
      }
      return;
    }

    const uid = user.uid;
    const savedPath = `users/${uid}/savedImages`;

    async function loadSavedImages() {
      try {
        const q = query(
          collection(db, 'users', uid, 'savedImages'),
          where('ownerId', '==', uid),
          limit(50)
        );
        const snap = await getDocs(q);
        const items: ImageSearchResult[] = snap.docs
          .map((d) => {
            const data = d.data() as {
              title?: string;
              imageUrl?: string;
              thumbnailUrl?: string;
              sourceUrl?: string;
              license?: string;
              createdAt?: Timestamp | null;
            };
            const ms = data.createdAt ? data.createdAt.toMillis() : 0;
            return {
              id: d.id,
              title: data.title || 'Gespeichertes Bild',
              display_title: data.title || 'Gespeichertes Bild',
              image_url: data.imageUrl || '',
              thumbnail: data.thumbnailUrl || data.imageUrl || '',
              source: data.sourceUrl || data.imageUrl || '',
              license: data.license,
              createdAtMs: ms,
            };
          })
          .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));

        setSavedImages(items);
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.LIST, savedPath);
        } catch (wrapped) {
          setError(
            wrapped instanceof Error
              ? wrapped.message
              : 'Gespeicherte Bilder konnten nicht geladen werden.'
          );
        }
      }
    }

    void loadSavedImages();
  }, [authReady, user, isFirebaseUser]);

  async function saveImageToAccount(image: ImageSearchResult) {
    if (!user || !user.emailVerified) {
      onOpenAuth?.();
      return;
    }

    if (savedImages.some((item) => item.image_url === image.image_url)) {
      return;
    }

    const title = (image.display_title || image.title || 'LASSE Bild').slice(0, 300);
    const imageUrl = image.image_url.slice(0, 1000);
    const thumbnailUrl = (image.thumbnail || image.image_url).slice(0, 1000);
    const sourceUrl = (image.source || image.image_url).slice(0, 1000);

    if (
      !/^https?:\/\//i.test(imageUrl) ||
      !/^https?:\/\//i.test(thumbnailUrl) ||
      !/^https?:\/\//i.test(sourceUrl)
    ) {
      setError('Nur gültige HTTP/HTTPS-Bildlinks können im Konto gespeichert werden.');
      return;
    }

    if (!isFirebaseUser) {
      setSavedImages((prev) => [
        {
          id: `local-${Date.now()}`,
          title,
          display_title: title,
          image_url: imageUrl,
          thumbnail: thumbnailUrl,
          source: sourceUrl,
          license: image.license,
          createdAtMs: Date.now(),
        },
        ...prev,
      ]);
      return;
    }

    setSavingUrl(image.image_url);
    const savedPath = `users/${user.uid}/savedImages`;
    try {
      const payload: Record<string, unknown> = {
        ownerId: user.uid,
        title,
        imageUrl,
        thumbnailUrl,
        sourceUrl,
        createdAt: serverTimestamp(),
      };
      if (image.license) {
        payload.license = image.license.slice(0, 100);
      }
      const ref = await addDoc(collection(db, 'users', user.uid, 'savedImages'), payload);
      setSavedImages((prev) => [
        {
          id: ref.id,
          title,
          display_title: title,
          image_url: imageUrl,
          thumbnail: thumbnailUrl,
          source: sourceUrl,
          license: image.license,
          createdAtMs: Date.now(),
        },
        ...prev,
      ]);
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.CREATE, savedPath);
      } catch (wrapped) {
        setError(
          wrapped instanceof Error ? wrapped.message : 'Bild konnte nicht gespeichert werden.'
        );
      }
    } finally {
      setSavingUrl(null);
    }
  }

  async function removeSavedImage(image: ImageSearchResult) {
    if (!user || !image.id) return;
    if (!isFirebaseUser) {
      setSavedImages((prev) => prev.filter((item) => item.id !== image.id));
      if (selectedImage?.id === image.id) {
        setSelectedImage(null);
      }
      return;
    }
    const savedPath = `users/${user.uid}/savedImages/${image.id}`;
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'savedImages', image.id));
      setSavedImages((prev) => prev.filter((item) => item.id !== image.id));
      if (selectedImage?.id === image.id) {
        setSelectedImage(null);
      }
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, savedPath);
      } catch (wrapped) {
        setError(
          wrapped instanceof Error ? wrapped.message : 'Bild konnte nicht entfernt werden.'
        );
      }
    }
  }

  async function search(overrideQuery?: string) {
    const activeQuery = (overrideQuery ?? queryText).trim();
    if (!activeQuery) return;

    if (overrideQuery !== undefined) {
      setQueryText(overrideQuery);
    }

    setLoading(true);
    setError('');
    setResults([]);
    setHasSearched(true);
    setFailedThumbnails({});

    try {
      const response = await fetch(`${LASSE_API}/api/images/search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: activeQuery }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Bildersuche fehlgeschlagen.');
      }

      setResults(Array.isArray(data.images) ? data.images : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Bildersuche fehlgeschlagen.');
    } finally {
      setLoading(false);
    }
  }

  async function searchWeb(overrideQuery?: string) {
    const activeQuery = (overrideQuery ?? queryText).trim();
    if (!activeQuery) return;

    if (overrideQuery !== undefined) {
      setQueryText(overrideQuery);
    }

    setLoading(true);
    setError('');
    setWebResults([]);
    setHasWebSearched(true);

    try {
      const response = await fetch(`${LASSE_API}/api/web/search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: activeQuery }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Websuche fehlgeschlagen.');
      }

      setWebResults(Array.isArray(data.results) ? data.results : []);
      if (typeof data.engine === 'string' && data.engine) {
        setWebEngine(data.engine);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Websuche fehlgeschlagen.');
    } finally {
      setLoading(false);
    }
  }

  async function createImage(overridePrompt?: string) {
    const activePrompt = (overridePrompt ?? queryText).trim();
    if (!activePrompt) return;

    if (overridePrompt !== undefined) {
      setQueryText(overridePrompt);
    }

    setLoading(true);
    setError('');
    setGenerated('');

    try {
      const response = await fetch(`${LASSE_API}/api/images/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: activePrompt }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Bildgenerierung fehlgeschlagen.');
      }

      setGenerated(data.image_url || '');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Bildgenerierung fehlgeschlagen.');
    } finally {
      setLoading(false);
    }
  }

  function analyzeLocalImage(file: File) {
    if (!file.type.startsWith('image/')) {
      setError('Bitte wähle eine gültige Bilddatei aus (PNG, JPG, WebP, GIF).');
      return;
    }

    setError('');
    setLoading(true);
    const previewUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      try {
        const sampleW = Math.min(120, Math.max(1, img.naturalWidth));
        const sampleH = Math.min(120, Math.max(1, img.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = sampleW;
        canvas.height = sampleH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          throw new Error('Canvas-Analyse wird von diesem Browser nicht unterstützt.');
        }

        ctx.drawImage(img, 0, 0, sampleW, sampleH);
        const { data } = ctx.getImageData(0, 0, sampleW, sampleH);

        let totalLuma = 0;
        let sumSqLuma = 0;
        let totalR = 0;
        let totalB = 0;
        let pixelCount = 0;
        const buckets = new Map<string, { r: number; g: number; b: number; count: number }>();

        for (let i = 0; i < data.length; i += 4) {
          const alpha = data[i + 3];
          if (alpha < 40) continue;

          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];

          const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          totalLuma += luma;
          sumSqLuma += luma * luma;
          totalR += r;
          totalB += b;
          pixelCount += 1;

          // Quantize into 24-step buckets for crisp dominant color clustering
          const qr = Math.round(r / 24) * 24;
          const qg = Math.round(g / 24) * 24;
          const qb = Math.round(b / 24) * 24;
          const key = `${qr},${qg},${qb}`;
          const existing = buckets.get(key);
          if (existing) {
            existing.r += r;
            existing.g += g;
            existing.b += b;
            existing.count += 1;
          } else {
            buckets.set(key, { r, g, b, count: 1 });
          }
        }

        const safePixels = Math.max(1, pixelCount);
        const meanLuma = totalLuma / safePixels;
        const variance = Math.max(0, sumSqLuma / safePixels - meanLuma * meanLuma);
        const stdDev = Math.sqrt(variance);

        const brightnessPct = Math.round((meanLuma / 255) * 100);
        const contrastLabel: 'Niedrig' | 'Ausgewogen' | 'Hoch' =
          stdDev < 38 ? 'Niedrig' : stdDev > 68 ? 'Hoch' : 'Ausgewogen';

        const avgR = totalR / safePixels;
        const avgB = totalB / safePixels;
        const tempDiff = avgR - avgB;
        const temperatureLabel: 'Warm' | 'Neutral' | 'Kühl' =
          tempDiff > 14 ? 'Warm' : tempDiff < -14 ? 'Kühl' : 'Neutral';

        const sortedBuckets = Array.from(buckets.values())
          .sort((a, b) => b.count - a.count)
          .slice(0, 5)
          .map((bucket) => ({
            hex: rgbToHex(bucket.r / bucket.count, bucket.g / bucket.count, bucket.b / bucket.count),
            pct: Math.max(1, Math.round((bucket.count / safePixels) * 100)),
          }));

        const orientation: 'Querformat' | 'Hochformat' | 'Quadratisch' =
          img.naturalWidth > img.naturalHeight * 1.05
            ? 'Querformat'
            : img.naturalHeight > img.naturalWidth * 1.05
              ? 'Hochformat'
              : 'Quadratisch';

        setAnalysis({
          fileName: file.name,
          fileSizeKb: Math.max(1, Math.round(file.size / 1024)),
          mimeType: file.type || 'image/*',
          width: img.naturalWidth,
          height: img.naturalHeight,
          aspectRatio: formatAspectRatio(img.naturalWidth, img.naturalHeight),
          orientation,
          brightnessPct,
          contrastLabel,
          temperatureLabel,
          dominantColors: sortedBuckets,
          previewUrl,
        });
      } catch (err) {
        URL.revokeObjectURL(previewUrl);
        setError(err instanceof Error ? err.message : 'Bildanalyse fehlgeschlagen.');
      } finally {
        setLoading(false);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(previewUrl);
      setLoading(false);
      setError('Das ausgewählte Bild konnte nicht geladen werden.');
    };

    img.src = previewUrl;
  }

  function handleKeyPress(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (!loading && queryText.trim()) {
        if (mode === 'search') {
          void search();
        } else if (mode === 'generate') {
          void createImage();
        } else if (mode === 'web') {
          void searchWeb();
        }
      }
    }
  }

  async function copyImageUrl(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  }

  async function copyHexColor(hex: string) {
    try {
      await navigator.clipboard.writeText(hex);
      setCopiedHex(hex);
      setTimeout(() => setCopiedHex(null), 1500);
    } catch {
      // ignore
    }
  }

  const isSaved = (imageUrl: string) =>
    savedImages.some((item) => item.image_url === imageUrl);

  const activeExamples =
    mode === 'search'
      ? SEARCH_EXAMPLES
      : mode === 'web'
        ? WEB_EXAMPLES
        : GENERATE_EXAMPLES;

  return (
    <section className="lasse-images max-w-6xl mx-auto w-full">
      <div className="image-heading">
        <div className="image-symbol" aria-hidden="true">
          {mode === 'web' ? (
            <Globe className="w-7 h-7 text-white" />
          ) : mode === 'analyze' ? (
            <ScanEye className="w-7 h-7 text-white" />
          ) : (
            '✧'
          )}
        </div>
        <div>
          <div className="image-eyebrow">LASSE KI STUDIOS</div>
          <h1>
            {mode === 'web' ? (
              <>
                Deine <span>Websuche</span>
              </>
            ) : mode === 'analyze' ? (
              <>
                Lokale <span>Bildanalyse</span>
              </>
            ) : (
              <>
                Dein <span>Bildstudio</span>
              </>
            )}
          </h1>
          <p>
            {mode === 'web'
              ? 'Durchsuche offenes Wissen direkt über die deutsche Wikipedia-Schnittstelle.'
              : mode === 'analyze'
                ? 'Analysiere Auflösung, Helligkeit, Kontrast und Farbpalette lokal im Browser.'
                : 'Entdecke Bilder, analysiere Motive oder erschaffe eigene Ideen.'}
          </p>
        </div>
      </div>

      <div className="image-glass">
        <div className="image-tabs" role="tablist" aria-label="Studio-Modi">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'search'}
            className={mode === 'search' ? 'active' : ''}
            onClick={() => {
              setMode('search');
              setError('');
            }}
          >
            <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Bildersuche</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode === 'generate'}
            className={mode === 'generate' ? 'active' : ''}
            onClick={() => {
              setMode('generate');
              setError('');
            }}
          >
            <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Bild erstellen</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode === 'web'}
            className={mode === 'web' ? 'active' : ''}
            onClick={() => {
              setMode('web');
              setError('');
            }}
          >
            <Globe className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Websuche</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode === 'analyze'}
            className={mode === 'analyze' ? 'active' : ''}
            onClick={() => {
              setMode('analyze');
              setError('');
            }}
          >
            <ScanEye className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Bildanalyse</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode === 'saved'}
            className={mode === 'saved' ? 'active' : ''}
            onClick={() => {
              setMode('saved');
              setError('');
            }}
          >
            <Bookmark className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              Gespeichert{user && savedImages.length > 0 ? ` (${savedImages.length})` : ''}
            </span>
          </button>
        </div>

        {(mode === 'search' || mode === 'generate' || mode === 'web') && (
          <>
            <label htmlFor="lasse-image-prompt" className="image-label">
              {mode === 'search'
                ? 'Wonach möchtest du suchen?'
                : mode === 'web'
                  ? 'Welches Thema möchtest du recherchieren?'
                  : 'Was soll LASSE erschaffen?'}
            </label>

            <textarea
              id="lasse-image-prompt"
              className="image-prompt"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              onKeyDown={handleKeyPress}
              placeholder={
                mode === 'search'
                  ? 'Zum Beispiel: Weltraum, Sonnenuntergang ...'
                  : mode === 'web'
                    ? 'Zum Beispiel: Künstliche Intelligenz, Quantenphysik ...'
                    : 'Zum Beispiel: Eine futuristische Stadt bei Nacht ...'
              }
            />

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#b8c7ea]">
              <span className="text-[#8fa3d4]">Vorschläge:</span>
              {activeExamples.map((example) => (
                <button
                  key={example}
                  type="button"
                  onClick={() => {
                    if (mode === 'search') {
                      void search(example);
                    } else if (mode === 'web') {
                      void searchWeb(example);
                    } else {
                      setQueryText(example);
                    }
                  }}
                  className="text-left text-[#c7d8ff] hover:text-white underline underline-offset-4 decoration-white/25 hover:decoration-white/70 transition-colors cursor-pointer"
                >
                  {example}
                </button>
              ))}
            </div>

            <button
              type="button"
              className="image-action flex items-center justify-center gap-2"
              disabled={loading || !queryText.trim()}
              onClick={() => {
                if (mode === 'search') void search();
                else if (mode === 'web') void searchWeb();
                else void createImage();
              }}
            >
              {loading ? (
                <span>LASSE arbeitet ...</span>
              ) : mode === 'search' ? (
                <>
                  <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Bilder suchen</span>
                </>
              ) : mode === 'web' ? (
                <>
                  <Globe className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Im Web suchen</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Bild generieren</span>
                </>
              )}
            </button>
          </>
        )}

        {mode === 'analyze' && (
          <div className="space-y-5">
            <label className="liquid-glass-item flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-white/30 p-8 text-center cursor-pointer">
              <div className="w-12 h-12 rounded-2xl bg-sky-500/20 border border-sky-300/30 grid place-items-center">
                <Upload className="w-5 h-5 text-sky-300" aria-hidden="true" />
              </div>
              <div>
                <div className="text-sm font-semibold text-white">
                  Bild für lokale Analyse auswählen
                </div>
                <p className="text-xs text-[#b8c7ea] mt-1">
                  100 % lokal im Browser per HTML5 Canvas · Keine externen KI-Dienste
                </p>
              </div>
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) analyzeLocalImage(file);
                }}
              />
            </label>

            {analysis && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-5 rounded-2xl overflow-hidden border border-white/20 bg-black/35 p-2">
                  <img
                    src={analysis.previewUrl}
                    alt={analysis.fileName}
                    className="w-full max-h-80 object-contain rounded-xl"
                  />
                </div>

                <div className="lg:col-span-7 space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <div className="rounded-xl border border-white/15 bg-white/[0.06] p-3">
                      <div className="text-[11px] text-[#9fb4e4]">Auflösung</div>
                      <div className="mt-1 text-sm font-semibold text-white tabular-nums">
                        {analysis.width} × {analysis.height} px
                      </div>
                    </div>

                    <div className="rounded-xl border border-white/15 bg-white/[0.06] p-3">
                      <div className="text-[11px] text-[#9fb4e4]">Format &amp; Verhältnis</div>
                      <div className="mt-1 text-sm font-semibold text-white tabular-nums">
                        {analysis.orientation} ({analysis.aspectRatio})
                      </div>
                    </div>

                    <div className="rounded-xl border border-white/15 bg-white/[0.06] p-3">
                      <div className="text-[11px] text-[#9fb4e4]">Dateigröße</div>
                      <div className="mt-1 text-sm font-semibold text-white tabular-nums">
                        {analysis.fileSizeKb} KB
                      </div>
                    </div>

                    <div className="rounded-xl border border-white/15 bg-white/[0.06] p-3">
                      <div className="text-[11px] text-[#9fb4e4]">Helligkeit</div>
                      <div className="mt-1 text-sm font-semibold text-white tabular-nums">
                        {analysis.brightnessPct} %
                      </div>
                    </div>

                    <div className="rounded-xl border border-white/15 bg-white/[0.06] p-3">
                      <div className="text-[11px] text-[#9fb4e4]">Kontrast</div>
                      <div className="mt-1 text-sm font-semibold text-white">
                        {analysis.contrastLabel}
                      </div>
                    </div>

                    <div className="rounded-xl border border-white/15 bg-white/[0.06] p-3">
                      <div className="text-[11px] text-[#9fb4e4]">Farbstimmung</div>
                      <div className="mt-1 text-sm font-semibold text-white">
                        {analysis.temperatureLabel}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-white/15 bg-white/[0.06] p-4">
                    <div className="text-xs font-medium text-[#c8d8ff] mb-3">
                      Dominante Farbpalette (klicken zum Kopieren)
                    </div>
                    <div className="flex flex-wrap gap-2.5">
                      {analysis.dominantColors.map((color) => (
                        <button
                          key={color.hex}
                          type="button"
                          onClick={() => void copyHexColor(color.hex)}
                          className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-black/30 hover:bg-black/45 border border-white/15 text-xs text-white transition-colors cursor-pointer"
                        >
                          <span
                            className="w-4 h-4 rounded-full border border-white/40 shrink-0"
                            style={{ backgroundColor: color.hex }}
                            aria-hidden="true"
                          />
                          <span className="font-mono tabular-nums">{color.hex}</span>
                          <span className="text-[#9fb4e4] tabular-nums">{color.pct}%</span>
                          {copiedHex === color.hex && (
                            <Check className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {mode === 'saved' && (
          <div>
            {!user ? (
              <div className="rounded-2xl border border-white/15 bg-white/5 p-6 text-center space-y-3">
                <p className="text-sm text-[#d4e0ff]">
                  Melde dich an, um gefundene und generierte Bilder dauerhaft in deiner persönlichen Galerie zu speichern.
                </p>
                {onOpenAuth && (
                  <button
                    type="button"
                    onClick={onOpenAuth}
                    className="lasse-cta-btn px-6 py-2.5 rounded-full text-sm font-semibold text-white cursor-pointer"
                  >
                    Jetzt anmelden
                  </button>
                )}
              </div>
            ) : savedImages.length === 0 ? (
              <div className="rounded-2xl border border-white/15 bg-white/5 p-6 text-center">
                <p className="text-sm text-[#d4e0ff]">
                  Du hast noch keine Bilder gespeichert. Suche nach einem Motiv und klicke auf das Lesezeichen-Symbol.
                </p>
              </div>
            ) : (
              <div className="image-grid">
                {savedImages.map((image) => {
                  const label = image.display_title || image.title;
                  return (
                    <article className="image-result" key={image.id || image.image_url}>
                      <button
                        type="button"
                        onClick={() => setSelectedImage(image)}
                        className="block w-full text-left rounded-[13px] overflow-hidden focus-visible:outline-2 focus-visible:outline-[#92baff] cursor-pointer"
                        title="Vorschau vergrößern"
                      >
                        <img
                          src={image.thumbnail}
                          alt={label}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                        />
                      </button>

                      <p title={label}>{label}</p>

                      <div className="mt-auto flex items-center justify-between gap-2 text-[11px] text-[#b9d1ff]">
                        <a
                          href={image.source}
                          target="_blank"
                          rel="noreferrer"
                          className="truncate"
                        >
                          Quelle ↗
                        </a>
                        <button
                          type="button"
                          onClick={() => void removeSavedImage(image)}
                          className="inline-flex items-center gap-1 text-rose-200 hover:text-white cursor-pointer"
                          title="Aus Gespeichert entfernen"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Entfernen</span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {error && (
          <div className="image-error" role="alert">
            {error}
          </div>
        )}

        {mode === 'web' && !loading && hasWebSearched && webResults.length === 0 && !error && (
          <div className="mt-7 rounded-2xl border border-white/15 bg-white/5 p-6 text-center">
            <p className="text-sm text-[#d4e0ff]">
              Keine passenden Web-Treffer gefunden. Probiere einen anderen Suchbegriff.
            </p>
          </div>
        )}

        {mode === 'web' && !loading && webResults.length > 0 && (
          <div className="image-results space-y-3">
            <div className="flex items-baseline justify-between gap-4 mb-2">
              <h2 className="!mb-0">Web-Ergebnisse</h2>
              <span className="text-xs text-[#b5c6eb] tabular-nums">
                {webResults.length} Treffer · {webEngine}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {webResults.map((item) => {
                let hostname = '';
                try {
                  hostname = new URL(item.url).hostname.replace(/^www\./, '');
                } catch {
                  hostname = 'Quelle';
                }
                return (
                  <article
                    key={item.url}
                    className="liquid-glass-item rounded-2xl p-4 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <h3 className="text-base font-semibold text-white">{item.title}</h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#d2e0ff]">
                        {item.snippet ? item.snippet : 'Webseite im neuen Tab öffnen.'}
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/10 text-xs">
                      <span className="text-[#9cb4e6] truncate tabular-nums">
                        {item.wordcount && item.wordcount > 0
                          ? `${item.wordcount.toLocaleString('de-DE')} Wörter`
                          : hostname}
                      </span>
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-sky-300 hover:text-white font-medium shrink-0"
                      >
                        <span>Quelle öffnen</span>
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      </a>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}

        {mode === 'generate' && generated && (
          <div className="generated-image">
            <h2>Dein LASSE-Bild</h2>
            <div className="rounded-2xl overflow-hidden border border-white/20 bg-black/25 p-2">
              <img
                src={generated}
                alt="Von LASSE generiertes Bild"
                referrerPolicy="no-referrer"
              />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-4 text-sm">
              <a
                href={generated}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-[#b9d1ff] hover:text-white"
              >
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
                <span>Bild öffnen</span>
              </a>
              <a
                href={generated}
                download="lasse-bild.png"
                className="inline-flex items-center gap-1.5 text-[#b9d1ff] hover:text-white"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Herunterladen</span>
              </a>
            </div>
          </div>
        )}

        {mode === 'search' && loading && (
          <div className="image-results" aria-label="Suchergebnisse werden geladen">
            <h2>Suche läuft ...</h2>
            <div className="image-grid">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div key={idx} className="image-result animate-pulse">
                  <div className="w-full aspect-square rounded-[13px] bg-white/10" />
                  <div className="h-3.5 w-3/4 rounded bg-white/10 mt-1" />
                  <div className="h-3 w-1/2 rounded bg-white/10" />
                </div>
              ))}
            </div>
          </div>
        )}

        {mode === 'search' && !loading && hasSearched && results.length === 0 && !error && (
          <div className="mt-7 rounded-2xl border border-white/15 bg-white/5 p-6 text-center">
            <p className="text-sm text-[#d4e0ff]">
              Keine passenden Bilder auf Wikimedia Commons gefunden. Probiere einen allgemeineren Begriff wie „Weltraum“ oder „Berglandschaft“.
            </p>
          </div>
        )}

        {mode === 'search' && !loading && results.length > 0 && (
          <div className="image-results">
            <div className="flex items-baseline justify-between gap-4 mb-4">
              <h2 className="!mb-0">Suchergebnisse</h2>
              <span className="text-xs text-[#b5c6eb] tabular-nums">
                {results.length} Treffer · Wikimedia Commons
              </span>
            </div>

            <div className="image-grid">
              {results.map((image, index) => {
                const label = image.display_title || image.title;
                const isBroken = failedThumbnails[image.image_url];
                const saved = isSaved(image.image_url);
                return (
                  <article className="image-result" key={`${image.image_url}-${index}`}>
                    <button
                      type="button"
                      onClick={() => setSelectedImage(image)}
                      className="block w-full text-left rounded-[13px] overflow-hidden focus-visible:outline-2 focus-visible:outline-[#92baff] cursor-pointer"
                      title="Vorschau vergrößern"
                    >
                      {isBroken ? (
                        <div className="w-full aspect-square rounded-[13px] bg-gradient-to-br from-[#243d75]/60 to-[#44236d]/60 border border-white/15 flex flex-col items-center justify-center p-4 text-center gap-2">
                          <ImageIcon className="w-7 h-7 text-white/60" aria-hidden="true" />
                          <span className="text-xs text-white/75 line-clamp-2">{label}</span>
                        </div>
                      ) : (
                        <img
                          src={image.thumbnail}
                          alt={label}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedThumbnails((prev) => ({
                              ...prev,
                              [image.image_url]: true,
                            }))
                          }
                        />
                      )}
                    </button>

                    <p title={label}>{label}</p>

                    <div className="mt-auto flex items-center justify-between gap-2 text-[11px] text-[#b9d1ff]">
                      <a
                        href={image.source}
                        target="_blank"
                        rel="noreferrer"
                        className="truncate"
                      >
                        Quelle &amp; Lizenz ↗
                      </a>

                      <button
                        type="button"
                        disabled={savingUrl === image.image_url}
                        onClick={() => void saveImageToAccount(image)}
                        className={`inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors ${
                          saved ? 'text-emerald-300' : 'text-[#b9d1ff] hover:text-white'
                        }`}
                        title={user ? 'Im Konto speichern' : 'Zum Speichern anmelden'}
                      >
                        <Bookmark
                          className={`w-3.5 h-3.5 ${saved ? 'fill-emerald-300' : ''}`}
                          aria-hidden="true"
                        />
                        <span>{saved ? 'Gesichert' : 'Merken'}</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {selectedImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
          role="dialog"
          aria-modal="true"
          aria-label={selectedImage.display_title || selectedImage.title}
          onClick={() => setSelectedImage(null)}
        >
          <div
            className="glass-panel w-full max-w-3xl p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 mb-4">
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-white truncate">
                  {selectedImage.display_title || selectedImage.title}
                </h3>
                <p className="text-xs text-[#b5c6eb] mt-0.5">
                  Wikimedia Commons{selectedImage.license ? ` · ${selectedImage.license}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedImage(null)}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer shrink-0"
                aria-label="Vorschau schließen"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl overflow-hidden bg-black/40 border border-white/10 flex items-center justify-center max-h-[65vh]">
              <img
                src={selectedImage.image_url}
                alt={selectedImage.display_title || selectedImage.title}
                referrerPolicy="no-referrer"
                className="max-h-[65vh] w-auto object-contain"
              />
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <a
                  href={selectedImage.source}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-sm text-white transition-colors whitespace-nowrap"
                >
                  <ExternalLink className="w-4 h-4" aria-hidden="true" />
                  <span>Quelle und Lizenz ansehen</span>
                </a>
                <button
                  type="button"
                  onClick={() => void copyImageUrl(selectedImage.image_url)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-sm text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  {copiedUrl ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-300" aria-hidden="true" />
                      <span>URL kopiert</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" aria-hidden="true" />
                      <span>Bild-URL kopieren</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void saveImageToAccount(selectedImage)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-sm text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Bookmark
                    className={`w-4 h-4 ${isSaved(selectedImage.image_url) ? 'fill-emerald-300 text-emerald-300' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{isSaved(selectedImage.image_url) ? 'Gespeichert' : 'Speichern'}</span>
                </button>
              </div>

              <a
                href={selectedImage.image_url}
                target="_blank"
                rel="noreferrer"
                className="lasse-cta-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium text-white whitespace-nowrap"
              >
                <span>Originaldatei öffnen</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
