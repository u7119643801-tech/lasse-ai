export interface WebSearchItem {
  title: string;
  url: string;
  snippet: string;
  wordcount?: number;
}

const HTML_ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&lt;': '<',
  '&gt;': '>',
  '&nbsp;': ' ',
};

function decodeHtml(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(amp|quot|#39|apos|lt|gt|nbsp);/g, (m) => HTML_ENTITIES[m] ?? m)
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/\s+/g, ' ')
    .trim();
}

export function cleanSearchUrl(rawUrl: string): string {
  try {
    const normalized = rawUrl.startsWith('//') ? `https:${rawUrl}` : rawUrl;
    const parsed = new URL(normalized);
    if (parsed.hostname.includes('duckduckgo.com')) {
      const target = parsed.searchParams.get('uddg');
      if (target) {
        const decoded = decodeURIComponent(target);
        if (/^https?:\/\//i.test(decoded)) {
          return decoded;
        }
      }
    }
    return /^https?:\/\//i.test(parsed.toString()) ? parsed.toString() : '';
  } catch {
    return '';
  }
}

async function searchDuckDuckGo(
  query: string,
  maximum = 6
): Promise<WebSearchItem[]> {
  const cleanQuery = query.trim().slice(0, 300);
  if (!cleanQuery) return [];

  const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(cleanQuery)}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);

  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      return [];
    }

    const html = await response.text();
    const results: WebSearchItem[] = [];

    const linkRegex =
      /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    const snippetRegex =
      /<(?:a|div|span)[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/(?:a|div|span)>/gi;

    const links: Array<{ url: string; title: string; index: number }> = [];
    let match: RegExpExecArray | null;
    while ((match = linkRegex.exec(html)) !== null) {
      const cleanedUrl = cleanSearchUrl(match[1]);
      const title = decodeHtml(match[2]);
      if (title && cleanedUrl) {
        links.push({ url: cleanedUrl, title, index: match.index });
      }
      if (links.length >= maximum * 2) break;
    }

    const snippets: Array<{ text: string; index: number }> = [];
    while ((match = snippetRegex.exec(html)) !== null) {
      snippets.push({ text: decodeHtml(match[1]), index: match.index });
    }

    for (let i = 0; i < links.length && results.length < maximum; i++) {
      const link = links[i];
      const nextLinkIdx = links[i + 1]?.index ?? Number.MAX_SAFE_INTEGER;
      const matchedSnippet = snippets.find(
        (s) => s.index > link.index && s.index < nextLinkIdx
      );
      results.push({
        title: link.title,
        url: link.url,
        snippet: matchedSnippet?.text || '',
      });
    }

    return results;
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

async function searchWikipediaFallback(
  query: string,
  maximum = 6
): Promise<WebSearchItem[]> {
  const params = new URLSearchParams({
    action: 'query',
    list: 'search',
    srsearch: query.trim().slice(0, 200),
    srlimit: String(Math.max(1, Math.min(maximum, 10))),
    utf8: '1',
    format: 'json',
  });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const response = await fetch(
      `https://de.wikipedia.org/w/api.php?${params.toString()}`,
      {
        headers: {
          'User-Agent': 'LasseKIStudios/1.0 (web search)',
          Accept: 'application/json',
        },
        signal: controller.signal,
      }
    );

    if (!response.ok) return [];

    const data = (await response.json()) as {
      query?: {
        search?: Array<{
          title: string;
          snippet?: string;
          wordcount?: number;
        }>;
      };
    };

    return (data.query?.search ?? []).map((item) => ({
      title: item.title,
      snippet: decodeHtml(item.snippet || ''),
      url: `https://de.wikipedia.org/wiki/${encodeURIComponent(
        item.title.replace(/ /g, '_')
      )}`,
      wordcount: item.wordcount ?? 0,
    }));
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

export async function searchWeb(
  query: string,
  maximum = 6
): Promise<{ results: WebSearchItem[]; engine: 'DuckDuckGo' | 'Wikipedia DE' }> {
  const ddg = await searchDuckDuckGo(query, maximum);
  if (ddg.length > 0) {
    return { results: ddg, engine: 'DuckDuckGo' };
  }

  const wiki = await searchWikipediaFallback(query, maximum);
  return { results: wiki, engine: 'Wikipedia DE' };
}

export function needsWebSearch(message: string): boolean {
  const keywords = [
    'aktuell',
    'heute',
    'gestern',
    'morgen',
    'neuest',
    'neuesten',
    'aktuelle',
    '2026',
    'nachrichten',
    'im internet',
    'im web',
    'online suchen',
    'suche im internet',
    'recherchiere',
    'was ist passiert',
    'preis aktuell',
    'wetter',
    'öffnungszeiten',
  ];

  const text = message.toLowerCase();
  return keywords.some((word) => text.includes(word));
}

export function formatSearchResults(
  query: string,
  results: WebSearchItem[]
): string {
  if (!results.length) {
    return (
      'Ich konnte gerade keine passenden Suchergebnisse finden. ' +
      'Bitte versuche eine andere Suchanfrage.'
    );
  }

  const lines = [
    'Ich habe im Internet gesucht.',
    `Suchanfrage: ${query}`,
    '',
    'Gefundene Quellen:',
  ];

  results.forEach((item, index) => {
    lines.push(
      `${index + 1}. ${item.title}\n` +
        `${item.snippet || 'Keine Vorschau verfügbar.'}\n` +
        `Quelle: ${item.url}`
    );
  });

  return lines.join('\n\n');
}
