#!/usr/bin/env python3
"""
LASSE KI STUDIOS – Trainings-Skript (train_lasse.py)

Liest den Trainingskorpus aus `lasse_training_data.txt`, trainiert ein
eigenständiges TF-IDF- & Dialog-Modell (`lasse_model.json`) und erzeugt
gleichzeitig ein fertiges Ollama-`Modelfile` für `qwen2.5:1.5b`.
"""

from __future__ import annotations

import argparse
import json
import math
import re
import shutil
import subprocess
import unicodedata
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
TRAINING_FILE = BASE_DIR / "lasse_training_data.txt"
MODEL_OUTPUT = BASE_DIR / "lasse_model.json"
MODELFILE_OUTPUT = BASE_DIR / "Modelfile"
BASE_OLLAMA_MODEL = "qwen2.5:1.5b"

STOPWORDS = {
    "der", "die", "das", "ein", "eine", "einer", "eines", "einem", "einen",
    "und", "oder", "ist", "sind", "war", "werden", "wird", "mit", "von",
    "zu", "zum", "zur", "im", "in", "an", "am", "auf", "aus", "für", "bei",
    "als", "wie", "was", "wer", "wo", "wann", "man", "auch", "wenn", "dass",
    "sich", "es", "ihr", "ihre", "du", "ich", "kann", "können", "über",
}


def normalize(text: str) -> str:
    lowered = text.lower()
    decomposed = unicodedata.normalize("NFD", lowered)
    without_accents = "".join(
        ch for ch in decomposed if unicodedata.category(ch) != "Mn"
    )
    cleaned = re.sub(r"[^\w\s]", " ", without_accents)
    return re.sub(r"\s+", " ", cleaned).strip()


def tokenize(text: str) -> list[str]:
    tokens = normalize(text).split()
    return [tok for tok in tokens if len(tok) > 1 and tok not in STOPWORDS]


def parse_training_corpus(raw_text: str) -> dict:
    lines = [line.strip() for line in raw_text.splitlines() if line.strip()]
    system_lines: list[str] = []
    facts: list[dict[str, str]] = []
    dialogs: list[dict[str, str]] = []
    behaviors: list[str] = []

    current_topic: str | None = None
    pending_question: str | None = None

    for line in lines:
        if line.startswith("THEMA:"):
            current_topic = line.split("THEMA:", 1)[1].strip()
            pending_question = None
            continue

        if current_topic is None:
            system_lines.append(line)
            continue

        if current_topic == "DIALOG":
            if line.startswith("Frage:"):
                pending_question = line.split("Frage:", 1)[1].strip()
            elif line.startswith("Antwort:") and pending_question:
                answer = line.split("Antwort:", 1)[1].strip()
                dialogs.append({
                    "topic": current_topic,
                    "question": pending_question,
                    "answer": answer,
                })
                pending_question = None
            continue

        if current_topic == "LERNVERHALTEN":
            behaviors.append(line)
            continue

        facts.append({
            "topic": current_topic,
            "text": line,
        })

    return {
        "system_prompt": " ".join(system_lines),
        "facts": facts,
        "dialogs": dialogs,
        "behaviors": behaviors,
    }


def build_tfidf_model(corpus: dict) -> dict:
    documents: list[dict] = []

    for item in corpus["dialogs"]:
        doc_tokens = tokenize(item["question"])
        documents.append({
            "type": "dialog",
            "topic": item["topic"],
            "prompt": item["question"],
            "answer": item["answer"],
            "tokens": doc_tokens,
        })

    for item in corpus["facts"]:
        doc_tokens = tokenize(item["text"])
        documents.append({
            "type": "fact",
            "topic": item["topic"],
            "prompt": item["text"],
            "answer": item["text"],
            "tokens": doc_tokens,
        })

    doc_freq: Counter[str] = Counter()
    for doc in documents:
        for token in set(doc["tokens"]):
            doc_freq[token] += 1

    total_docs = max(1, len(documents))
    idf: dict[str, float] = {
        token: round(math.log((total_docs + 1) / (df + 1)) + 1.0, 6)
        for token, df in sorted(doc_freq.items())
    }

    trained_docs: list[dict] = []
    for doc in documents:
        tf = Counter(doc["tokens"])
        token_count = max(1, len(doc["tokens"]))
        weights = {
            token: round((count / token_count) * idf.get(token, 1.0), 6)
            for token, count in tf.items()
        }
        norm = math.sqrt(sum(val * val for val in weights.values())) or 1.0
        trained_docs.append({
            "type": doc["type"],
            "topic": doc["topic"],
            "prompt": doc["prompt"],
            "answer": doc["answer"],
            "weights": weights,
            "norm": round(norm, 6),
        })

    return {
        "model_name": "LASSE AI",
        "version": "1.0.0",
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "system_prompt": corpus["system_prompt"],
        "behaviors": corpus["behaviors"],
        "vocab_size": len(idf),
        "idf": idf,
        "documents": trained_docs,
    }


def build_ollama_modelfile(corpus: dict) -> str:
    behavior_block = " ".join(corpus["behaviors"])
    fact_lines = "\n".join(
        f"- [{item['topic']}] {item['text']}" for item in corpus["facts"]
    )
    full_system = (
        f"{corpus['system_prompt']}\n\n"
        f"Verhaltensregeln:\n{behavior_block}\n\n"
        f"Trainiertes Basiswissen:\n{fact_lines}"
    )

    lines = [
        f"FROM {BASE_OLLAMA_MODEL}",
        "PARAMETER temperature 0.7",
        "PARAMETER num_ctx 4096",
        'SYSTEM """',
        full_system,
        '"""',
        "",
    ]

    for item in corpus["dialogs"]:
        q = item["question"].replace('"', '\\"')
        a = item["answer"].replace('"', '\\"')
        lines.append(f'MESSAGE user "{q}"')
        lines.append(f'MESSAGE assistant "{a}"')

    lines.append("")
    return "\n".join(lines)


def predict_local(model: dict, query: str) -> tuple[str, float, str]:
    tokens = tokenize(query)
    if not tokens:
        return (
            "Bitte formuliere deine Frage etwas genauer, damit ich dir helfen kann.",
            0.0,
            "UNKLAR",
        )

    idf = model["idf"]
    tf = Counter(tokens)
    q_weights = {
        tok: (count / len(tokens)) * idf.get(tok, 1.2)
        for tok, count in tf.items()
        if tok in idf
    }
    q_norm = math.sqrt(sum(val * val for val in q_weights.values()))
    if q_norm == 0:
        return (
            "Dazu habe ich in meinen aktuellen Trainingsdaten noch keine sichere Antwort. "
            "Bitte erkläre mir kurz, worum es geht.",
            0.0,
            "UNBEKANNT",
        )

    best_score = 0.0
    best_doc = None
    for doc in model["documents"]:
        dot = sum(
            weight * doc["weights"].get(tok, 0.0)
            for tok, weight in q_weights.items()
        )
        score = dot / (q_norm * (doc["norm"] or 1.0))
        if doc["type"] == "dialog":
            score *= 1.15
        if score > best_score:
            best_score = score
            best_doc = doc

    if best_doc and best_score >= 0.22:
        return best_doc["answer"], round(min(1.0, best_score), 3), best_doc["topic"]

    return (
        "Ich bin mir bei dieser Frage nicht sicher. "
        "Wenn du sie genauer erklärst, kann ich gezielter helfen.",
        round(best_score, 3),
        "UNSICHER",
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Trainiert das LASSE KI Modell.")
    parser.add_argument(
        "--test",
        type=str,
        default="",
        help="Testet nach dem Training direkt eine Beispiel-Frage.",
    )
    parser.add_argument(
        "--ollama",
        action="store_true",
        help="Erstellt automatisch das Ollama-Modell `lasse`, falls Ollama installiert ist.",
    )
    args = parser.parse_args()

    if not TRAINING_FILE.exists():
        raise FileNotFoundError(f"Trainingsdatei nicht gefunden: {TRAINING_FILE}")

    raw_text = TRAINING_FILE.read_text(encoding="utf-8")
    corpus = parse_training_corpus(raw_text)
    model = build_tfidf_model(corpus)
    modelfile_content = build_ollama_modelfile(corpus)

    MODEL_OUTPUT.write_text(
        json.dumps(model, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    MODELFILE_OUTPUT.write_text(modelfile_content, encoding="utf-8")

    print("=== LASSE KI TRAINING ABGESCHLOSSEN ===")
    print(f"Wissenssätze:   {len(corpus['facts'])}")
    print(f"Dialogpaare:    {len(corpus['dialogs'])}")
    print(f"Lernregeln:     {len(corpus['behaviors'])}")
    print(f"Vokabulargröße: {model['vocab_size']} Tokens")
    print(f"Modell-Datei:   {MODEL_OUTPUT.name}")
    print(f"Ollama-Datei:   {MODELFILE_OUTPUT.name}")

    if args.test:
        answer, score, topic = predict_local(model, args.test)
        print(f"\n[Test] Frage:   {args.test}")
        print(f"[Test] Thema:   {topic} (Score: {score})")
        print(f"[Test] Antwort: {answer}")

    if args.ollama:
        ollama_bin = shutil.which("ollama")
        if ollama_bin:
            print("\nErstelle Ollama-Modell `lasse` ...")
            subprocess.run(
                [ollama_bin, "create", "lasse", "-f", str(MODELFILE_OUTPUT)],
                check=True,
            )
        else:
            print("\nHinweis: `ollama` CLI wurde lokal nicht gefunden.")
            print("Sobald Ollama installiert ist, ausführen: ollama create lasse -f Modelfile")


if __name__ == "__main__":
    main()
