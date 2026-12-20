#!/usr/bin/env python3
"""
LASSE AI Server (lasse_ai.py)
Starten mit: python3 lasse_ai.py serve
"""

from __future__ import annotations

import argparse
import html
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import parse_qs, quote_plus, unquote, urlparse
from urllib.request import Request, urlopen

MODEL_NAME = "LASSE AI"
HOST = "127.0.0.1"
PORT = 8765
BASE_DIR = Path(__file__).resolve().parent
MODEL_JSON_PATH = BASE_DIR / "lasse_model.json"


# ================================================
# LASSE WEBSUCHE
# ================================================


class SearchParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.results: list[dict[str, str]] = []
        self.current: dict[str, str] | None = None
        self.capture: str | None = None

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attr_map = dict(attrs)
        classes = (attr_map.get("class") or "").split()

        if tag == "a" and "result__a" in classes:
            self.current = {
                "title": "",
                "url": attr_map.get("href") or "",
                "snippet": "",
            }
            self.capture = "title"
        elif self.current and "result__snippet" in classes:
            self.capture = "snippet"

    def handle_data(self, data: str) -> None:
        if self.current and self.capture:
            self.current[self.capture] += data

    def handle_endtag(self, tag: str) -> None:
        if tag == "a" and self.capture == "title":
            self.capture = None
            if self.current and self.current["title"].strip():
                self.results.append(self.current)
                self.current = None
        elif tag in ("td", "div") and self.capture == "snippet":
            self.capture = None


def clean_search_url(url: str) -> str:
    try:
        parsed = urlparse(url)
        if "duckduckgo.com" in parsed.netloc:
            target = parse_qs(parsed.query).get("uddg")
            if target:
                return unquote(target[0])
        return url
    except Exception:
        return url


def search_web(query: str, maximum: int = 6) -> list[dict[str, str]]:
    if not isinstance(query, str) or not query.strip():
        return []

    clean_query = query.strip()[:300]
    url = "https://html.duckduckgo.com/html/?q=" + quote_plus(clean_query)

    request = Request(
        url,
        headers={
            "User-Agent": (
                "Mozilla/5.0 (Macintosh; Intel Mac OS X) "
                "AppleWebKit/537.36 Chrome/120 Safari/537.36"
            )
        },
    )

    with urlopen(request, timeout=15) as response:
        page = response.read().decode("utf-8", errors="replace")

    parser = SearchParser()
    parser.feed(page)

    results: list[dict[str, str]] = []
    for item in parser.results[:maximum]:
        title = html.unescape(item["title"]).strip()
        snippet = html.unescape(item["snippet"]).strip()
        link = clean_search_url(item["url"])
        if title and link.startswith("http"):
            results.append({
                "title": title,
                "url": link,
                "snippet": snippet,
            })

    return results


def needs_web_search(message: str) -> bool:
    keywords = [
        "aktuell",
        "heute",
        "gestern",
        "morgen",
        "neuest",
        "neuesten",
        "aktuelle",
        "2026",
        "nachrichten",
        "im internet",
        "im web",
        "online suchen",
        "suche im internet",
        "recherchiere",
        "was ist passiert",
        "preis aktuell",
        "wetter",
        "öffnungszeiten",
    ]
    text = message.lower()
    return any(word in text for word in keywords)


def format_search_results(query: str, results: list[dict[str, str]]) -> str:
    if not results:
        return (
            "Ich konnte gerade keine passenden Suchergebnisse "
            "finden. Bitte versuche eine andere Suchanfrage."
        )

    lines = [
        "Ich habe im Internet gesucht.",
        f"Suchanfrage: {query}",
        "",
        "Gefundene Quellen:",
    ]

    for index, item in enumerate(results, 1):
        lines.append(
            f"{index}. {item['title']}\n"
            f"{item['snippet']}\n"
            f"Quelle: {item['url']}"
        )

    return "\n\n".join(lines)


def answer_local_chat(message: str) -> str:
    if MODEL_JSON_PATH.exists():
        try:
            from train_lasse import predict_local

            model = json.loads(MODEL_JSON_PATH.read_text(encoding="utf-8"))
            answer, _score, _topic = predict_local(model, message)
            return answer
        except Exception:
            pass

    return (
        "Ich bin LASSE AI. Bitte führe zuerst `python3 train_lasse.py` aus "
        "oder stelle eine aktuelle Frage für die Websuche."
    )


class LasseHandler(BaseHTTPRequestHandler):
    def send_json(self, status: int, payload: dict) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self) -> None:
        if self.path not in ("/chat", "/search"):
            self.send_json(404, {"error": "Nicht gefunden"})
            return

        try:
            length = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(length).decode("utf-8")
            data = json.loads(raw) if raw else {}
        except Exception:
            self.send_json(400, {"error": "Ungültiges JSON."})
            return

        if self.path == "/search":
            query = str(data.get("query", "")).strip()
            try:
                results = search_web(query)
                self.send_json(200, {
                    "query": query,
                    "results": results,
                    "answer": format_search_results(query, results),
                })
            except Exception as err:
                self.send_json(503, {
                    "error": "Die Websuche ist gerade nicht erreichbar.",
                    "details": str(err),
                })
            return

        message = str(data.get("message", "")).strip()
        session = str(data.get("sessionId", "default"))
        if not message:
            self.send_json(400, {"error": "Bitte gib eine Nachricht ein."})
            return

        if needs_web_search(message):
            try:
                results = search_web(message)
                answer = format_search_results(message, results)
                self.send_json(200, {
                    "model": MODEL_NAME,
                    "answer": answer,
                    "webSearch": True,
                    "sources": results,
                    "sessionId": session,
                })
                return
            except Exception as err:
                print("WEB-SUCHFEHLER:", err)

        self.send_json(200, {
            "model": MODEL_NAME,
            "answer": answer_local_chat(message),
            "webSearch": False,
            "sessionId": session,
        })


def main() -> None:
    parser = argparse.ArgumentParser(description="LASSE AI Python Server")
    parser.add_argument("command", nargs="?", default="serve", help="serve")
    parser.add_argument("--port", type=int, default=PORT)
    args = parser.parse_args()

    if args.command not in ("serve", "dienen"):
        raise SystemExit(f"Unbekannter Befehl: {args.command}. Nutze: python3 lasse_ai.py serve")

    server = ThreadingHTTPServer((HOST, args.port), LasseHandler)
    print(f"LASSE AI Server läuft auf http://{HOST}:{args.port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServer beendet.")
        server.server_close()


if __name__ == "__main__":
    main()
