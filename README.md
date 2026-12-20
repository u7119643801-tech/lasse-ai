# LASSE KI STUDIOS – plattformübergreifend & ohne Gemini

LASSE ist für **Windows 10/11, macOS und Linux** vorbereitet. Die Anwendung enthält Chat, Gesprächsspeicher, Websuche, Bildersuche, Sprachfunktionen und die Anbindung an ein lokal betriebenes Sprach- und Bildmodell. Es gibt keine Gemini- oder Ollama-Abhängigkeit.

## Schnellstart

1. ZIP entpacken.
2. Node.js 20 oder neuer, Python 3.10–3.12, Git und `llama.cpp` (mit `llama-server`) installieren.
   - Node.js: https://nodejs.org
   - Python: https://www.python.org/downloads/
   - Git: https://git-scm.com/downloads
   - llama.cpp: https://github.com/ggml-org/llama.cpp
3. Den passenden Starter öffnen:
   - **Windows:** `START_LASSE_WINDOWS.bat` (oder PowerShell-Skript)
   - **macOS:** `START_LASSE_MAC.command`
   - **Linux:** `START_LASSE.sh`
4. Beim ersten Start lädt LASSE automatisch das Sprachmodell (ca. 2 GB), ComfyUI und das Bildmodell (mehrere GB) herunter und installiert die Projekt-Abhängigkeiten. Das kann je nach Internetverbindung und Hardware dauern.
5. LASSE öffnet sich unter http://localhost:3000. Das Terminal-/PowerShell-Fenster muss geöffnet bleiben.

## Voraussetzungen und Hinweise

- Empfohlen: mindestens 16 GB freier Speicherplatz; für lokale KI-Modelle sind 16 GB RAM oder mehr hilfreich. Kleinere Geräte können langsam sein oder Modelle nicht laden.
- Die Starter benötigen eine aktive Internetverbindung für die erstmalige Einrichtung.
- `llama-server` muss vor dem Start im Systempfad verfügbar sein. Der Starter prüft das und nennt bei Fehlen die Installationsseite. Die Installation von llama.cpp unterscheidet sich je nach Betriebssystem und Hardware; sie wird daher nicht mit einem unsicheren Ein-Klick-Installer erzwungen.
- ComfyUI wird in einem eigenen Ordner im Benutzerverzeichnis eingerichtet. Die Bildgenerierung läuft lokal. Auf Windows/Linux kann die PyTorch-Installation je nach GPU-Treiber zunächst CPU-basiert sein; das ist kompatibler, aber langsamer.
- Die Modellgewichte sind nicht Bestandteil dieser ZIP und werden beim ersten Start heruntergeladen.
- Die lokale Modellqualität und Geschwindigkeit hängen von der Hardware ab. Ein kleines lokales Modell ist nicht so leistungsfähig wie ChatGPT/GPT-6.

## Technischer Betrieb

- Sprachmodell: `llama.cpp` mit lokalem OpenAI-kompatiblem Endpunkt auf `127.0.0.1:8080`.
- Bildgenerierung: ComfyUI auf `127.0.0.1:8188`.
- LASSE-Backend: Node.js/Express; Weboberfläche: React/Vite.
- Konfiguration: `.env` wird beim ersten Start aus `.env.example` angelegt.

Manuell lässt sich das Backend nach Installation der Voraussetzungen mit `npm install` und `npm run dev` starten. Ein Produktions-Build erfolgt mit `npm run build`.

## Hosting

Ein statischer Hoster wie Netlify kann die lokalen Modellprozesse nicht selbst ausführen. Für lokale KI müssen Backend, `llama-server` und ComfyUI auf einem Rechner oder Server laufen, der die Modelle ausführen kann.
