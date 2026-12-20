#!/usr/bin/env bash
set -euo pipefail
MODEL_PATH="${1:-./models/lasse-local.gguf}"
if ! command -v llama-server >/dev/null 2>&1; then
  echo "llama-server wurde nicht gefunden. Installiere llama.cpp zuerst." >&2
  exit 1
fi
if [[ ! -f "$MODEL_PATH" ]]; then
  echo "Modell-Datei fehlt: $MODEL_PATH" >&2
  echo "Lege eine GGUF-Modell-Datei unter ./models/ ab und starte das Skript erneut." >&2
  exit 1
fi
exec llama-server -m "$MODEL_PATH" --host 127.0.0.1 --port 8080 -c 8192
