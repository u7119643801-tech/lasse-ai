import { useMemo, useState } from 'react';
import {
  Code2,
  Download,
  Eye,
  Globe,
  Monitor,
  RotateCcw,
  Smartphone,
  Sparkles,
} from 'lucide-react';

const starterCode = `<!DOCTYPE html>
<html lang="de">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Meine Website</title>
  <style>
    * { box-sizing: border-box; }
    html { scroll-behavior: smooth; }
    body {
      margin: 0;
      font-family: 'DM Sans', Arial, sans-serif;
      background: #080d1a;
      color: #ffffff;
    }
    header {
      padding: 24px 8%;
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: #101a30;
      border-bottom: 1px solid #243558;
    }
    .logo { font-size: 22px; font-weight: 700; letter-spacing: 0.02em; }
    nav a {
      color: #dce7ff;
      text-decoration: none;
      margin-left: 20px;
      font-size: 15px;
    }
    nav a:hover { color: #ffffff; }
    .hero {
      min-height: 75vh;
      display: grid;
      place-items: center;
      text-align: center;
      padding: 50px 20px;
      background: radial-gradient(circle at top, #263d79, #080d1a 65%);
    }
    .hero h1 { font-size: clamp(40px, 7vw, 76px); margin: 0 0 16px; }
    .hero p { color: #c4d2f5; font-size: 19px; max-width: 620px; margin: 0 auto; line-height: 1.6; }
    .btn {
      display: inline-block;
      padding: 15px 28px;
      border-radius: 30px;
      background: linear-gradient(90deg, #287cff, #9b5cff);
      color: #ffffff;
      text-decoration: none;
      margin-top: 24px;
      font-weight: 600;
    }
    section.info { padding: 70px 8%; text-align: center; }
    .card {
      max-width: 660px;
      margin: 24px auto 0;
      padding: 28px;
      border: 1px solid #2e416b;
      border-radius: 20px;
      background: #111c34;
      color: #c8d6f5;
      line-height: 1.6;
    }
    footer { padding: 30px; text-align: center; color: #9baac8; font-size: 14px; }
  </style>
</head>
<body>
  <header>
    <div class="logo">Meine Website</div>
    <nav>
      <a href="#start">Start</a>
      <a href="#info">Info</a>
    </nav>
  </header>
  <main>
    <section class="hero" id="start">
      <div>
        <h1>Willkommen!</h1>
        <p>Deine neue Website wurde mit dem LASSE Website-Studio erstellt.</p>
        <a class="btn" href="#info">Mehr entdecken</a>
      </div>
    </section>
    <section class="info" id="info">
      <h2>Über diese Website</h2>
      <div class="card">
        <p>Bearbeite diesen Inhalt jederzeit im HTML-Code-Tab des LASSE Website-Studios.</p>
      </div>
    </section>
  </main>
  <footer>Erstellt mit LASSE KI STUDIOS</footer>
</body>
</html>`;

function escapeHTML(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    const map: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;',
    };
    return map[char] || char;
  });
}

function derivePalette(promptText: string): {
  bg: string;
  headerBg: string;
  heroGlow: string;
  accentA: string;
  accentB: string;
  cardBg: string;
  border: string;
  navLink: string;
} {
  const lower = promptText.toLowerCase();
  if (/(gaming|esport|arcade|cyber|stream)/.test(lower)) {
    return {
      bg: '#090915',
      headerBg: 'rgba(18, 16, 38, 0.94)',
      heroGlow: '#432889',
      accentA: '#38bdf8',
      accentB: '#a855f7',
      cardBg: '#13122a',
      border: '#322b66',
      navLink: '#bae6fd',
    };
  }
  if (/(café|cafe|restaurant|bäckerei|food|essen|kaffee)/.test(lower)) {
    return {
      bg: '#14110f',
      headerBg: 'rgba(28, 23, 19, 0.94)',
      heroGlow: '#5b3c22',
      accentA: '#d97706',
      accentB: '#b45309',
      cardBg: '#1e1814',
      border: '#473626',
      navLink: '#fde68a',
    };
  }
  if (/(natur|garten|eco|umwelt|wald|bio|fitness|sport)/.test(lower)) {
    return {
      bg: '#081310',
      headerBg: 'rgba(13, 28, 22, 0.94)',
      heroGlow: '#1b533c',
      accentA: '#10b981',
      accentB: '#0ea5e9',
      cardBg: '#0f201a',
      border: '#254d3e',
      navLink: '#a7f3d0',
    };
  }
  return {
    bg: '#080d1a',
    headerBg: 'rgba(12, 20, 42, 0.92)',
    heroGlow: '#344d91',
    accentA: '#287cff',
    accentB: '#945bff',
    cardBg: '#121d35',
    border: '#34466d',
    navLink: '#dce7ff',
  };
}

function createWebsite(prompt: string): string {
  const clean = prompt.trim();
  const title = clean ? clean.slice(0, 65) : 'Meine neue Website';
  const safeTitle = escapeHTML(title);
  const safePrompt = escapeHTML(clean || 'Willkommen auf meiner Website!');
  const p = derivePalette(clean);

  return `<!DOCTYPE html>
<html lang="de">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <style>
    * { box-sizing: border-box; }
    html { scroll-behavior: smooth; }
    body {
      margin: 0;
      color: #ffffff;
      background: ${p.bg};
      font-family: Arial, sans-serif;
    }
    header {
      padding: 22px 8%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      background: ${p.headerBg};
      border-bottom: 1px solid ${p.border};
    }
    .logo { font-size: 20px; font-weight: 800; }
    nav a {
      color: ${p.navLink};
      text-decoration: none;
      margin-left: 20px;
      font-size: 15px;
    }
    nav a:hover { text-decoration: underline; }
    .hero {
      min-height: 75vh;
      display: grid;
      place-items: center;
      text-align: center;
      padding: 60px 20px;
      background: radial-gradient(ellipse at top, ${p.heroGlow}, ${p.bg} 65%);
    }
    .content { max-width: 820px; }
    h1 {
      font-size: clamp(36px, 7vw, 72px);
      margin: 0 0 20px;
      line-height: 1.1;
    }
    p {
      color: #d4def4;
      line-height: 1.7;
      font-size: 18px;
    }
    .button {
      display: inline-block;
      padding: 15px 28px;
      margin-top: 22px;
      border-radius: 30px;
      color: #ffffff;
      text-decoration: none;
      font-weight: 600;
      background: linear-gradient(100deg, ${p.accentA}, ${p.accentB});
    }
    section.info { padding: 80px 20px; text-align: center; }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 20px;
      max-width: 960px;
      margin: 32px auto 0;
    }
    .card {
      padding: 28px;
      border: 1px solid ${p.border};
      border-radius: 20px;
      background: ${p.cardBg};
      text-align: left;
    }
    .card h3 { margin: 0 0 10px; font-size: 18px; }
    .card p { margin: 0; font-size: 15px; color: #bccbe8; }
    footer {
      text-align: center;
      padding: 32px;
      color: #91a2c6;
      border-top: 1px solid ${p.border};
      font-size: 14px;
    }
  </style>
</head>
<body>
  <header>
    <div class="logo">${safeTitle}</div>
    <nav>
      <a href="#start">Start</a>
      <a href="#info">Über uns</a>
      <a href="#kontakt">Kontakt</a>
    </nav>
  </header>
  <main>
    <section class="hero" id="start">
      <div class="content">
        <h1>${safeTitle}</h1>
        <p>${safePrompt}</p>
        <a class="button" href="#info">Jetzt entdecken</a>
      </div>
    </section>
    <section class="info" id="info">
      <h2>Highlights</h2>
      <div class="grid">
        <div class="card">
          <h3>Klares Design</h3>
          <p>Responsives Layout für Desktop und Smartphone, direkt einsatzbereit.</p>
        </div>
        <div class="card">
          <h3>Frei anpassbar</h3>
          <p>Bearbeite Texte, Farben und Abschnitte jederzeit direkt im HTML-Code.</p>
        </div>
        <div class="card" id="kontakt">
          <h3>Sofort exportierbar</h3>
          <p>Lade deine fertige Seite als eigenständige HTML-Datei herunter.</p>
        </div>
      </div>
    </section>
  </main>
  <footer>Erstellt mit LASSE KI STUDIOS · Website-Studio</footer>
</body>
</html>`;
}

const EXAMPLE_PROMPTS = [
  'Gaming-Community mit dunklem Design, Menü und Highlights',
  'Kreatives Designer-Portfolio mit Projekten und Kontaktbereich',
  'Modernes Café in Hamburg mit Speisekarte und Öffnungszeiten',
];

export function LasseWebsiteStudio() {
  const [prompt, setPrompt] = useState('');
  const [code, setCode] = useState(starterCode);
  const [tab, setTab] = useState<'vorschau' | 'code'>('vorschau');
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [message, setMessage] = useState('Bereit zum Erstellen');

  const preview = useMemo(() => code, [code]);

  function generate() {
    if (!prompt.trim()) {
      setMessage('Bitte beschreibe zuerst deine Website.');
      return;
    }
    setCode(createWebsite(prompt));
    setTab('vorschau');
    setMessage('Website-Grundlage erstellt. Du kannst sie jetzt bearbeiten.');
  }

  function resetStarter() {
    setCode(starterCode);
    setTab('vorschau');
    setMessage('Standard-Vorlage wiederhergestellt.');
  }

  function downloadHTML() {
    const blob = new Blob([code], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'lasse-website.html';
    link.click();
    URL.revokeObjectURL(url);
    setMessage('HTML-Datei wurde heruntergeladen.');
  }

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-8 pt-4 pb-12 space-y-6">
      {/* Studio Heading */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="image-symbol" aria-hidden="true">
            <Globe className="w-8 h-8 text-sky-300" />
          </div>
          <div>
            <div className="image-eyebrow">LASSE KI STUDIOS</div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Website-Studio
            </h1>
            <p className="text-sm text-[#c2cff0] mt-0.5">
              Beschreibe deine Idee, prüfe die Live-Vorschau auf PC und Handy und exportiere dein HTML.
            </p>
          </div>
        </div>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Control Panel */}
        <aside className="lg:col-span-4 glass-panel p-6 space-y-5">
          <div>
            <h2 className="text-lg font-semibold text-white">Was soll LASSE bauen?</h2>
            <p className="text-sm text-[#b9caec] mt-1 leading-relaxed">
              Beschreibe deine Idee. LASSE erstellt eine sofort bearbeitbare HTML-Grundlage.
            </p>
          </div>

          <div>
            <label htmlFor="website-prompt" className="sr-only">
              Website-Beschreibung
            </label>
            <textarea
              id="website-prompt"
              className="image-prompt min-h-[140px]"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Zum Beispiel: Erstelle eine Gaming-Website mit dunklem Design, Menü und einer Startseite ..."
            />

            <button
              type="button"
              onClick={generate}
              className="lasse-cta-btn mt-4 w-full py-3.5 px-5 rounded-2xl text-sm font-semibold text-white inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Website erstellen</span>
            </button>
          </div>

          {/* Quick Idea Prompts */}
          <div className="pt-4 border-t border-white/15 space-y-2.5">
            <div className="text-xs font-medium text-[#a7c7ff]">Ideen zum Ausprobieren</div>
            <div className="flex flex-col gap-2">
              {EXAMPLE_PROMPTS.map((example) => (
                <button
                  key={example}
                  type="button"
                  onClick={() => setPrompt(example)}
                  className="liquid-glass-item text-left px-3.5 py-2.5 rounded-xl text-xs text-[#e2ecff] hover:text-white cursor-pointer leading-snug"
                >
                  {example}
                </button>
              ))}
            </div>
          </div>

          {/* Capabilities List */}
          <div className="pt-4 border-t border-white/15 space-y-2 text-sm text-[#cfe0ff]">
            <div className="text-xs font-medium text-[#a7c7ff] mb-2">Deine Werkzeuge</div>
            <div>Website-Grundlage erstellen</div>
            <div>HTML-Code direkt bearbeiten</div>
            <div>Live-Vorschau für PC &amp; Handy</div>
            <div>Fertige HTML-Datei exportieren</div>
          </div>

          <div className="pt-3 border-t border-white/15 text-xs text-[#a9c0ec]" role="status">
            {message}
          </div>
        </aside>

        {/* Right Preview / Editor Panel */}
        <div className="lg:col-span-8 glass-panel p-5 sm:p-6 space-y-4">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* View Tabs */}
            <div className="flex items-center gap-2" role="tablist" aria-label="Ansicht wählen">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'vorschau'}
                onClick={() => setTab('vorschau')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  tab === 'vorschau'
                    ? 'bg-white/22 text-white border border-white/40 shadow-[0_0_20px_rgba(95,155,255,0.22)]'
                    : 'bg-white/8 text-white/80 hover:bg-white/14 border border-white/20'
                }`}
              >
                <Eye className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Vorschau</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={tab === 'code'}
                onClick={() => setTab('code')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  tab === 'code'
                    ? 'bg-white/22 text-white border border-white/40 shadow-[0_0_20px_rgba(95,155,255,0.22)]'
                    : 'bg-white/8 text-white/80 hover:bg-white/14 border border-white/20'
                }`}
              >
                <Code2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>HTML-Code</span>
              </button>
            </div>

            {/* Device & Export Actions */}
            <div className="flex flex-wrap items-center gap-2">
              {tab === 'vorschau' && (
                <>
                  <button
                    type="button"
                    onClick={() => setDevice('desktop')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      device === 'desktop'
                        ? 'bg-white/22 text-white border border-white/40'
                        : 'bg-white/8 text-white/80 hover:bg-white/14 border border-white/20'
                    }`}
                  >
                    <Monitor className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>PC</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDevice('mobile')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      device === 'mobile'
                        ? 'bg-white/22 text-white border border-white/40'
                        : 'bg-white/8 text-white/80 hover:bg-white/14 border border-white/20'
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Handy</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={resetStarter}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-white/8 text-white/85 hover:bg-white/15 border border-white/20 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                title="Auf Standardvorlage zurücksetzen"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Vorlage</span>
              </button>

              <button
                type="button"
                onClick={downloadHTML}
                className="lasse-cta-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>HTML exportieren</span>
              </button>
            </div>
          </div>

          {/* Live Preview or Editable HTML */}
          <div className="rounded-2xl overflow-hidden border border-white/20 bg-[#060b18] min-h-[600px]">
            {tab === 'vorschau' ? (
              <div
                className="mx-auto transition-[max-width] duration-200 bg-white"
                style={{
                  width: '100%',
                  maxWidth: device === 'mobile' ? '390px' : '100%',
                }}
              >
                <iframe
                  title="LASSE-Website-Vorschau"
                  srcDoc={preview}
                  sandbox="allow-scripts"
                  className="block w-full h-[600px] border-0 bg-white"
                />
              </div>
            ) : (
              <textarea
                aria-label="HTML-Code bearbeiten"
                spellCheck={false}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="block w-full h-[600px] p-4 bg-[#060b18] text-[#e6eeff] border-0 outline-none resize-none font-mono text-xs leading-relaxed"
              />
            )}
          </div>

          <p className="text-xs text-[#9eb4df]">
            Änderungen im HTML-Code werden direkt in der Vorschau sichtbar, sobald du auf „Vorschau“ wechselst.
          </p>
        </div>
      </div>
    </section>
  );
}
