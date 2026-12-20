#!/usr/bin/env bash
# Gemeinsamer Starter für macOS und Linux
set -Eeuo pipefail
cd "$(dirname "$0")"

MODEL_REPO="ggml-org/SmolLM3-3B-GGUF"
MODEL_QUANT="Q4_K_M"
COMFY_DIR="${LASSE_COMFY_DIR:-$HOME/LASSE-ComfyUI}"

say(){ printf '\n[LASSE] %s\n' "$*"; }
fail(){ say "$*"; exit 1; }

command -v node >/dev/null 2>&1 || fail "Node.js 20 oder neuer fehlt. Installiere Node.js von https://nodejs.org und starte erneut."
command -v npm >/dev/null 2>&1 || fail "npm fehlt. Bitte Node.js vollständig installieren."
command -v python3 >/dev/null 2>&1 || fail "Python 3 fehlt. Installiere Python 3.10–3.12 und starte erneut."
command -v git >/dev/null 2>&1 || fail "Git fehlt. Installiere Git von https://git-scm.com und starte erneut."
command -v llama-server >/dev/null 2>&1 || fail "llama.cpp fehlt. Installiere llama.cpp (llama-server) für dein Betriebssystem: https://github.com/ggml-org/llama.cpp"

NODE_MAJOR="$(node -p 'Number(process.versions.node.split(".")[0])')"
[ "$NODE_MAJOR" -ge 20 ] || fail "Node.js 20 oder neuer wird benötigt."

if [ ! -d node_modules ]; then say "Installiere LASSE-Abhängigkeiten …"; npm install; fi
[ -f .env ] || cp .env.example .env

# Lokale Modell- und Bildendpunkte in .env setzen, ohne andere Werte zu überschreiben.
python3 - <<'PY'
from pathlib import Path
p=Path('.env')
lines=p.read_text().splitlines() if p.exists() else []
updates={'LASSE_LOCAL_LLM_URL':'http://127.0.0.1:8080/v1/chat/completions','LASSE_LOCAL_LLM_MODEL':'ggml-org/SmolLM3-3B-GGUF:Q4_K_M','LASSE_COMFYUI_URL':'http://127.0.0.1:8188'}
seen=set(); out=[]
for line in lines:
    key=line.split('=',1)[0].strip() if '=' in line else ''
    if key in updates:
        if key not in seen: out.append(f'{key}="{updates[key]}"'); seen.add(key)
    else: out.append(line)
for key,value in updates.items():
    if key not in seen: out.append(f'{key}="{value}"')
p.write_text('\n'.join(out)+'\n')
PY

MODEL_PID=""; COMFY_PID=""
cleanup(){ [ -z "$MODEL_PID" ] || kill "$MODEL_PID" 2>/dev/null || true; [ -z "$COMFY_PID" ] || kill "$COMFY_PID" 2>/dev/null || true; }
trap cleanup EXIT INT TERM

if ! curl -fsS http://127.0.0.1:8080/health >/dev/null 2>&1; then
  say "Starte Sprachmodell (Download beim ersten Start, ca. 2 GB) …"
  llama-server -hf "${MODEL_REPO}:${MODEL_QUANT}" --host 127.0.0.1 --port 8080 -c 8192 & MODEL_PID=$!
fi

if ! curl -fsS http://127.0.0.1:8188/system_stats >/dev/null 2>&1; then
  if [ ! -d "$COMFY_DIR" ]; then say "Lade ComfyUI …"; git clone https://github.com/comfyanonymous/ComfyUI.git "$COMFY_DIR"; fi
  if [ ! -d "$COMFY_DIR/venv" ]; then python3 -m venv "$COMFY_DIR/venv"; fi
  # shellcheck disable=SC1091
  source "$COMFY_DIR/venv/bin/activate"
  if [ ! -f "$COMFY_DIR/.lasse-deps-installed" ]; then
    python -m pip install --upgrade pip
    python -m pip install torch torchvision torchaudio
    python -m pip install -r "$COMFY_DIR/requirements.txt"
    touch "$COMFY_DIR/.lasse-deps-installed"
  fi
  mkdir -p "$COMFY_DIR/models/checkpoints"
  IMAGE_MODEL="$COMFY_DIR/models/checkpoints/DreamShaper_8_pruned.safetensors"
  if [ ! -s "$IMAGE_MODEL" ]; then
    say "Lade lokales Bildmodell (mehrere GB) …"
    curl -L --fail --retry 3 "https://huggingface.co/Lykon/DreamShaper/resolve/main/DreamShaper_8_pruned.safetensors" -o "$IMAGE_MODEL"
  fi
  say "Starte lokale Bildengine …"
  (cd "$COMFY_DIR" && python main.py --listen 127.0.0.1 --port 8188) & COMFY_PID=$!
  deactivate
fi

say "Warte auf Sprachmodell …"
for i in $(seq 1 240); do curl -fsS http://127.0.0.1:8080/health >/dev/null 2>&1 && break; [ "$i" -lt 240 ] || fail "Sprachmodell konnte nicht gestartet werden."; sleep 2; done
say "Warte auf Bildengine …"
for i in $(seq 1 180); do curl -fsS http://127.0.0.1:8188/system_stats >/dev/null 2>&1 && break; [ "$i" -lt 180 ] || fail "ComfyUI konnte nicht gestartet werden."; sleep 2; done
say "LASSE startet unter http://localhost:3000 (Terminal geöffnet lassen)."
if command -v xdg-open >/dev/null 2>&1; then xdg-open http://localhost:3000 >/dev/null 2>&1 || true; elif command -v open >/dev/null 2>&1; then open http://localhost:3000 || true; fi
npm run dev
