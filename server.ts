import 'dotenv/config';
import express, { Request, Response } from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { registerLasseCore } from './lasseCore';
import { lasseNeuralCore } from './lasseNeuralCore';
import { formatSearchResults, searchWeb } from './lasseWebSearch';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const MODEL_NAME = process.env.LASSE_MODEL_NAME?.trim() || 'LASSE KI';
const IMAGE_MODEL_URL = process.env.LASSE_IMAGE_API_URL?.trim() || '';
const IMAGE_MODEL_KEY = process.env.LASSE_IMAGE_API_KEY?.trim() || '';
const CHAT_MODEL_URL = process.env.LASSE_CHAT_API_URL?.trim() || '';
const CHAT_MODEL_KEY = process.env.LASSE_CHAT_API_KEY?.trim() || '';

interface WikimediaImage {
  title: string;
  display_title: string;
  thumbnail: string;
  image_url: string;
  source: string;
  license?: string;
}

interface WikimediaPage {
  title?: string;
  imageinfo?: Array<{
    url?: string;
    thumburl?: string;
    extmetadata?: {
      LicenseShortName?: { value?: string };
    };
  }>;
}

async function searchImages(query: string): Promise<WikimediaImage[]> {
  if (!query.trim()) {
    return [];
  }

  const params = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrsearch: `filetype:bitmap ${query}`,
    gsrnamespace: '6',
    gsrlimit: '12',
    prop: 'imageinfo',
    iiprop: 'url|extmetadata',
    iiurlwidth: '600',
    format: 'json',
  });

  const url = `https://commons.wikimedia.org/w/api.php?${params.toString()}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);

  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'LasseKIStudios/0.1 (image search)',
        Accept: 'application/json',
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Wikimedia Commons antwortete mit Status ${response.status}`);
    }

    const result = (await response.json()) as {
      query?: { pages?: Record<string, WikimediaPage> };
    };

    const pages = result.query?.pages ?? {};
    const images: WikimediaImage[] = [];

    for (const page of Object.values(pages)) {
      const info = page.imageinfo?.[0];
      if (!info?.url) {
        continue;
      }

      const rawTitle = page.title || 'Bild';
      const displayTitle = rawTitle
        .replace(/^File:/i, '')
        .replace(/\.[^.]+$/, '')
        .replace(/_/g, ' ');
      const license = info.extmetadata?.LicenseShortName?.value;

      images.push({
        title: rawTitle,
        display_title: displayTitle,
        thumbnail: info.thumburl || info.url,
        image_url: info.url,
        source: `https://commons.wikimedia.org/wiki/${encodeURIComponent(rawTitle.replace(/ /g, '_'))}`,
        license,
      });
    }

    return images;
  } finally {
    clearTimeout(timeout);
  }
}

async function generateLasseImage(prompt: string): Promise<string> {
  if (!IMAGE_MODEL_URL) {
    throw new Error(
      'Noch kein Bildgenerierungsmodell verbunden. LASSE_IMAGE_API_URL muss eingerichtet werden.'
    );
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(IMAGE_MODEL_URL);
  } catch {
    throw new Error('LASSE_IMAGE_API_URL ist keine gültige URL.');
  }

  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    throw new Error('LASSE_IMAGE_API_URL muss mit http:// oder https:// beginnen.');
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (IMAGE_MODEL_KEY) {
    headers['Authorization'] = `Bearer ${IMAGE_MODEL_KEY}`;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 180000);

  try {
    const response = await fetch(IMAGE_MODEL_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        prompt,
        model: 'LASSE IMAGE',
        width: 768,
        height: 768,
      }),
      signal: controller.signal,
    });

    const data = (await response.json().catch(() => ({}))) as {
      image_url?: string;
      url?: string;
      error?: string;
      data?: Array<{ url?: string; b64_json?: string }>;
    };

    if (!response.ok) {
      throw new Error(data.error || `Bildmodell-Fehler (Status ${response.status})`);
    }

    const imageUrl =
      data.image_url ||
      data.url ||
      data.data?.[0]?.url ||
      (data.data?.[0]?.b64_json ? `data:image/png;base64,${data.data[0].b64_json}` : '');

    if (!imageUrl) {
      throw new Error('Das Bildmodell hat keine image_url zurückgegeben.');
    }

    return imageUrl;
  } finally {
    clearTimeout(timeout);
  }
}

function safeEvaluateSimpleMath(expr: string): number | null {
  const cleaned = expr.replace(/,/g, '.').trim();
  if (!/^[0-9+\-*/().\s]+$/.test(cleaned)) {
    return null;
  }
  const tokens = cleaned.match(/\d+(?:\.\d+)?|[+\-*/()]/g);
  if (!tokens || tokens.length === 0) return null;

  let index = 0;

  function parseExpression(): number {
    let value = parseTerm();
    while (index < tokens!.length && (tokens![index] === '+' || tokens![index] === '-')) {
      const op = tokens![index++];
      const right = parseTerm();
      value = op === '+' ? value + right : value - right;
    }
    return value;
  }

  function parseTerm(): number {
    let value = parseFactor();
    while (index < tokens!.length && (tokens![index] === '*' || tokens![index] === '/')) {
      const op = tokens![index++];
      const right = parseFactor();
      if (op === '/' && right === 0) {
        throw new Error('Division durch Null');
      }
      value = op === '*' ? value * right : value / right;
    }
    return value;
  }

  function parseFactor(): number {
    const token = tokens![index];
    if (token === '(') {
      index++;
      const value = parseExpression();
      if (tokens![index] !== ')') throw new Error('Klammer fehlt');
      index++;
      return value;
    }
    if (token === '-') {
      index++;
      return -parseFactor();
    }
    if (token === '+') {
      index++;
      return parseFactor();
    }
    const num = Number(token);
    if (Number.isNaN(num)) throw new Error('Ungültige Zahl');
    index++;
    return num;
  }

  try {
    const result = parseExpression();
    if (index !== tokens.length || !Number.isFinite(result)) return null;
    return result;
  } catch {
    return null;
  }
}

function lasseLocalChat(message: string): string {
  const text = message.trim();
  const lower = text.toLowerCase();

  if (/^(hallo|hi|hey|moin|servus|guten tag|guten morgen|guten abend)\b/.test(lower)) {
    return (
      'Hallo! Ich bin LASSE KI, dein eigenständiges Studio ohne Anbindung an fremde Cloud-KI-Dienste. ' +
      'Du kannst im Bildstudio sofort frei lizenzierte Fotos über Wikimedia Commons suchen oder deinen eigenen lokalen Bild- und Sprachmodell-Server verbinden.'
    );
  }

  if (lower.includes('wer bist du') || lower.includes('was bist du') || lower.includes('was kannst du')) {
    return (
      'Ich bin LASSE KI (LASSE KI Studios). Dieses System läuft komplett eigenständig:\n' +
      '• Bildersuche über die offene Wikimedia-Commons-API\n' +
      '• Bildgenerierung über deinen eigenen Endpunkt (LASSE_IMAGE_API_URL)\n' +
      '• Sprachmodell-Anbindung über deinen eigenen Server (LASSE_CHAT_API_URL, z. B. Ollama oder ein lokaler Python-Server).'
    );
  }

  if (lower.includes('uhrzeit') || lower.includes('wie spät') || lower.includes('datum') || lower.includes('welcher tag')) {
    const now = new Date();
    const formatted = now.toLocaleString('de-DE', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    return `Aktuelle Serverzeit: ${formatted}.`;
  }

  if (lower.includes('prompt') || lower.includes('bildidee') || lower.includes('bild erstellen')) {
    return (
      'Für starke Ergebnisse in „Bild erstellen“ empfiehlt sich ein klarer Aufbau:\n' +
      '1. Motiv & Perspektive (z. B. „Weitwinkel-Aufnahme einer verschneiten Berghütte“)\n' +
      '2. Licht & Atmosphäre („warmes Abendlicht, Nebel im Tal“)\n' +
      '3. Material & Stil („35mm-Dokumentarfotografie, natürliche Farben“)\n\n' +
      'Wechsle einfach ins Bildstudio, um den Prompt direkt zu testen oder ähnliche Motive auf Wikimedia Commons zu suchen.'
    );
  }

  if (lower.includes('python') || lower.includes('server') || lower.includes('api') || lower.includes('verbinden')) {
    return (
      'Die Server-Schnittstelle unterstützt drei Routen:\n' +
      '• POST /api/images/search — Sucht freie Bilder auf Wikimedia Commons\n' +
      '• POST /api/images/generate — Sendet Prompts an LASSE_IMAGE_API_URL\n' +
      '• POST /api/chat — Verbindet sich mit LASSE_CHAT_API_URL (z. B. Ollama oder OpenAI-kompatible lokale Modelle).\n\n' +
      'Den vollständigen Python-Servercode findest du auch im Tab „Server-Code“.'
    );
  }

  const mathCandidate = text
    .replace(/^(was ist|rechne|berechne|=)\s*/i, '')
    .replace(/\?+$/, '')
    .trim();
  const mathResult = safeEvaluateSimpleMath(mathCandidate);
  if (mathResult !== null) {
    return `Ergebnis: ${mathCandidate} = ${Number.isInteger(mathResult) ? mathResult : mathResult.toFixed(4).replace(/\.?0+$/, '')}`;
  }

  return (
    `Deine Nachricht „${text.slice(0, 120)}${text.length > 120 ? '…' : ''}“ wurde vom lokalen LASSE-Kern verarbeitet. ` +
    'Für vollständige freie KI-Dialoge hinterlege auf dem Server die Umgebungsvariable LASSE_CHAT_API_URL ' +
    '(z. B. dein lokales Ollama- oder Python-Modell). Die Bildersuche auf Wikimedia Commons steht im Bildstudio jederzeit direkt bereit.'
  );
}

async function lasseChat(
  message: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }> = []
): Promise<string> {
  if (!CHAT_MODEL_URL) {
    return lasseLocalChat(message);
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(CHAT_MODEL_URL);
  } catch {
    throw new Error('LASSE_CHAT_API_URL ist keine gültige URL.');
  }

  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    throw new Error('LASSE_CHAT_API_URL muss mit http:// oder https:// beginnen.');
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (CHAT_MODEL_KEY) {
    headers['Authorization'] = `Bearer ${CHAT_MODEL_KEY}`;
  }

  const cleanHistory = history.slice(-10).map((item) => ({
    role: item.role,
    content: String(item.content || '').slice(0, 2000),
  }));

  const isOllamaChat = CHAT_MODEL_URL.includes('/api/chat');
  const isOpenAIChat = CHAT_MODEL_URL.includes('/chat/completions');

  const payload = isOllamaChat
    ? {
        model: MODEL_NAME,
        messages: [...cleanHistory, { role: 'user', content: message }],
        stream: false,
      }
    : isOpenAIChat
      ? {
          model: MODEL_NAME,
          messages: [...cleanHistory, { role: 'user', content: message }],
        }
      : {
          message,
          history: cleanHistory,
          model: MODEL_NAME,
        };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 120000);

  try {
    const response = await fetch(CHAT_MODEL_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const data = (await response.json().catch(() => ({}))) as {
      answer?: string;
      response?: string;
      message?: { content?: string };
      choices?: Array<{ message?: { content?: string } }>;
      error?: string;
    };

    if (!response.ok) {
      throw new Error(data.error || `Sprachmodell-Fehler (Status ${response.status})`);
    }

    const answer =
      data.answer ||
      data.response ||
      data.message?.content ||
      data.choices?.[0]?.message?.content;

    if (!answer) {
      throw new Error('Das Sprachmodell hat keine Antwort zurückgegeben.');
    }

    return answer;
  } finally {
    clearTimeout(timeout);
  }
}

async function startServer() {
  const app = express();

  app.use(express.json({ limit: '64kb' }));
  registerLasseCore(app);

  app.get('/api/lasse/neural/status', (_req: Request, res: Response) => {
    res.json(lasseNeuralCore.getStatus());
  });

  app.post('/api/lasse/neural/train', async (req: Request, res: Response) => {
    try {
      const epochs = Number(req.body?.epochs ?? 30);
      const result = await lasseNeuralCore.train(Number.isFinite(epochs) ? epochs : 30);
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Training fehlgeschlagen.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/lasse/neural/predict', async (req: Request, res: Response) => {
    try {
      const input = String(req.body?.input ?? '').trim();
      if (!input) {
        res.status(400).json({ error: 'Bitte einen Eingabetext angeben.' });
        return;
      }
      const prediction = await lasseNeuralCore.predictDetailed(input);
      res.json(prediction);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Vorhersage fehlgeschlagen.';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      model: MODEL_NAME,
      imageModelConfigured: Boolean(IMAGE_MODEL_URL),
      chatModelConfigured: Boolean(CHAT_MODEL_URL),
    });
  });

  app.post('/api/images/search', async (req: Request, res: Response) => {
    try {
      const query = String(req.body?.query ?? '').trim();
      if (!query) {
        res.status(400).json({ error: 'Bitte einen Suchbegriff eingeben.' });
        return;
      }

      const images = await searchImages(query);
      res.status(200).json({
        images,
        count: images.length,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Bildersuche fehlgeschlagen.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/images/generate', async (req: Request, res: Response) => {
    try {
      const prompt = String(req.body?.prompt ?? '').trim();
      if (!prompt) {
        res.status(400).json({ error: 'Bitte eine Bildbeschreibung eingeben.' });
        return;
      }

      const imageUrl = await generateLasseImage(prompt);
      res.status(200).json({
        image_url: imageUrl,
        model: 'LASSE IMAGE',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Bildgenerierung fehlgeschlagen.';
      const status = message.includes('LASSE_IMAGE_API_URL muss eingerichtet werden') ? 503 : 500;
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/chat', async (req: Request, res: Response) => {
    try {
      const message = String(req.body?.message ?? '').trim();
      if (!message) {
        res.status(400).json({ error: 'Leere Nachricht' });
        return;
      }

      const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
      const history = rawHistory
        .filter(
          (item: unknown): item is { role: 'user' | 'assistant'; content: string } =>
            typeof item === 'object' &&
            item !== null &&
            ('role' in item ? item.role === 'user' || item.role === 'assistant' : false) &&
            'content' in item &&
            typeof item.content === 'string'
        );

      const answer = await lasseChat(message, history);
      res.status(200).json({
        model: MODEL_NAME,
        answer,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Anfrage fehlgeschlagen.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/web/search', async (req: Request, res: Response) => {
    try {
      const q = String(req.body?.query ?? '').trim();
      if (!q) {
        res.status(400).json({ error: 'Bitte einen Suchbegriff eingeben.' });
        return;
      }
      if (q.length > 300) {
        res.status(400).json({ error: 'Suchbegriff ist zu lang.' });
        return;
      }

      const { results, engine } = await searchWeb(q, 8);
      res.json({
        query: q,
        results,
        count: results.length,
        engine,
        answer: formatSearchResults(q, results),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Websuche fehlgeschlagen.';
      res.status(503).json({
        error: 'Die Websuche ist gerade nicht erreichbar.',
        details: message,
      });
    }
  });

  app.post('/api/search', async (req: Request, res: Response) => {
    try {
      const q = String(req.body?.query ?? '').trim();
      if (!q) {
        res.status(400).json({ error: 'Bitte einen Suchbegriff eingeben.' });
        return;
      }
      const { results, engine } = await searchWeb(q, 6);
      res.json({
        query: q,
        results,
        engine,
        answer: formatSearchResults(q, results),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Websuche fehlgeschlagen.';
      res.status(503).json({
        error: 'Die Websuche ist gerade nicht erreichbar.',
        details: message,
      });
    }
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`LASSE KI STUDIOS server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start LASSE server:', err);
  process.exit(1);
});
