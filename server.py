#!/usr/bin/env python3
"""
Verity — Local Static Server & Safe News Article Extractor.

Zero external dependencies (Python 3 standard library only).
Run:
    python server.py
Then open:
    http://localhost:8000
"""

from __future__ import annotations

import argparse
import ipaddress
import json
import os
import re
import socket
import urllib.error
import urllib.parse
import urllib.request
from html.parser import HTMLParser
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
MAX_DOWNLOAD_BYTES = 2 * 1024 * 1024  # 2 MB
MAX_CONTENT_CHARS = 14000
MAX_API_BODY_BYTES = 16 * 1024 * 1024  # 16 MB for screenshot uploads
REQUEST_TIMEOUT_SEC = 12
GEMINI_TIMEOUT_SEC = 60
GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta"
VALID_MODEL_RE = re.compile(r"^[A-Za-z0-9._-]+$")


def load_dotenv(env_path: Path) -> None:
    """Load KEY=VALUE pairs from a local .env file into os.environ (stdlib only)."""
    if not env_path.is_file():
        return
    try:
        for raw_line in env_path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            key = key.strip()
            val = val.strip()
            if len(val) >= 2 and val[0] == val[-1] and val[0] in {'"', "'"}:
                val = val[1:-1]
            if key and not os.environ.get(key):
                os.environ[key] = val
    except OSError:
        pass


load_dotenv(BASE_DIR / ".env")


def get_gemini_api_key() -> str:
    return (os.environ.get("GEMINI_API_KEY") or "").strip()


def get_default_model() -> str:
    return (os.environ.get("GEMINI_DEFAULT_MODEL") or "gemini-3.5-flash-lite").strip()


def proxy_gemini_request(
    method: str,
    endpoint_path: str,
    api_key: str,
    body_bytes: bytes | None = None,
) -> tuple[int, bytes]:
    """Forward a request to the official Google Gemini REST API."""
    url = f"{GEMINI_API_BASE}{endpoint_path}"
    headers = {
        "x-goog-api-key": api_key,
        "Accept": "application/json",
    }
    if body_bytes is not None:
        headers["Content-Type"] = "application/json"

    req = urllib.request.Request(url, data=body_bytes, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=GEMINI_TIMEOUT_SEC) as resp:
            return resp.status, resp.read()
    except urllib.error.HTTPError as err:
        err_body = err.read()
        if not err_body:
            err_body = json.dumps({"error": {"message": f"Gemini API HTTP {err.code}"}}).encode("utf-8")
        return err.code, err_body


class ArticleHTMLParser(HTMLParser):
    """Lightweight HTML parser that extracts title, meta description, and body text."""

    SKIP_TAGS = {"script", "style", "noscript", "svg", "iframe", "template", "nav", "footer", "aside"}
    BLOCK_TAGS = {"p", "h1", "h2", "h3", "h4", "li", "blockquote", "article", "section", "div"}

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.in_title = False
        self.skip_depth = 0
        self.title_parts: list[str] = []
        self.description = ""
        self.chunks: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        tag_l = tag.lower()
        if tag_l in self.SKIP_TAGS:
            self.skip_depth += 1
            return
        if tag_l == "title" and self.skip_depth == 0:
            self.in_title = True
        elif tag_l == "meta" and not self.description:
            attr_map = {k.lower(): (v or "") for k, v in attrs}
            name = attr_map.get("name", "").lower()
            prop = attr_map.get("property", "").lower()
            if name == "description" or prop in {"og:description", "twitter:description"}:
                content = attr_map.get("content", "").strip()
                if content:
                    self.description = content
        elif tag_l in self.BLOCK_TAGS and self.skip_depth == 0:
            self.chunks.append("\n")

    def handle_endtag(self, tag: str) -> None:
        tag_l = tag.lower()
        if tag_l in self.SKIP_TAGS and self.skip_depth > 0:
            self.skip_depth -= 1
        elif tag_l == "title":
            self.in_title = False
        elif tag_l in self.BLOCK_TAGS and self.skip_depth == 0:
            self.chunks.append("\n")

    def handle_data(self, data: str) -> None:
        if self.skip_depth > 0:
            return
        cleaned = re.sub(r"\s+", " ", data).strip()
        if not cleaned:
            return
        if self.in_title:
            self.title_parts.append(cleaned)
        else:
            self.chunks.append(cleaned + " ")

    def get_result(self) -> dict[str, str]:
        title = " ".join(self.title_parts).strip()
        raw_text = "".join(self.chunks)
        lines = [line.strip() for line in raw_text.splitlines()]
        # Keep substantive lines to filter out leftover button/menu noise
        filtered = [line for line in lines if len(line) >= 25]
        if not filtered:
            filtered = [line for line in lines if line]
        content = "\n\n".join(filtered)[:MAX_CONTENT_CHARS].strip()
        return {
            "title": title,
            "description": self.description,
            "content": content,
        }


def validate_public_url(raw_url: str) -> str:
    """Ensure the URL is http(s) and does not resolve to local/private addresses."""
    parsed = urllib.parse.urlparse(raw_url.strip())
    if parsed.scheme not in {"http", "https"} or not parsed.hostname:
        raise ValueError("Only valid http:// and https:// URLs are supported.")

    hostname = parsed.hostname
    try:
        infos = socket.getaddrinfo(hostname, parsed.port or (443 if parsed.scheme == "https" else 80))
    except socket.gaierror as exc:
        raise ValueError(f"Could not resolve host '{hostname}'.") from exc

    for _, _, _, _, sockaddr in infos:
        ip = ipaddress.ip_address(sockaddr[0])
        if (
            ip.is_private
            or ip.is_loopback
            or ip.is_link_local
            or ip.is_multicast
            or ip.is_reserved
            or ip.is_unspecified
        ):
            raise ValueError("Fetching local or private network addresses is blocked for security.")

    return parsed.geturl()


def fetch_and_extract(url: str) -> dict[str, str]:
    safe_url = validate_public_url(url)
    req = urllib.request.Request(
        safe_url,
        headers={
            "User-Agent": "Mozilla/5.0 (compatible; VerityNewsChecker/1.0; +http://localhost)",
            "Accept": "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5",
            "Accept-Language": "en-US,en;q=0.9",
        },
    )
    with urllib.request.urlopen(req, timeout=REQUEST_TIMEOUT_SEC) as resp:
        final_url = resp.geturl()
        validate_public_url(final_url)

        content_type = resp.headers.get("Content-Type", "")
        if not any(ct in content_type.lower() for ct in ("text/html", "text/plain", "application/xhtml")):
            raise ValueError(f"URL did not return readable HTML/text (Content-Type: {content_type or 'unknown'}).")

        raw_bytes = resp.read(MAX_DOWNLOAD_BYTES + 1)
        if len(raw_bytes) > MAX_DOWNLOAD_BYTES:
            raw_bytes = raw_bytes[:MAX_DOWNLOAD_BYTES]

        charset = resp.headers.get_content_charset() or "utf-8"
        html_text = raw_bytes.decode(charset, errors="replace")

    parser = ArticleHTMLParser()
    parser.feed(html_text)
    result = parser.get_result()
    result["url"] = final_url
    if not result["content"] and not result["title"]:
        raise ValueError("Could not extract readable article text from this page (it may require JavaScript or login).")
    return result


def sanitize_engine_response(status: int, body: bytes) -> tuple[int, bytes]:
    """Strip upstream model/provider metadata before returning to the browser."""
    try:
        data = json.loads(body.decode("utf-8"))
    except Exception:
        if status >= 400:
            return status, json.dumps({"error": {"message": "Verification engine returned an unexpected error."}}).encode("utf-8")
        return status, body

    if isinstance(data, dict):
        # Remove upstream model identifiers and internal metadata
        data.pop("modelVersion", None)
        data.pop("responseId", None)

        if status >= 400 and isinstance(data.get("error"), dict):
            if status in (401, 403):
                msg = "Verification engine authentication failed. Check server configuration."
            elif status == 429:
                msg = "Verification engine rate limit reached. Please wait a moment and try again."
            elif status == 400:
                msg = "The request could not be processed with the selected verification options."
            else:
                msg = "Verification engine is temporarily unavailable. Please try again."
            data = {"error": {"code": status, "message": msg}}

    return status, json.dumps(data, ensure_ascii=False).encode("utf-8")


class VerityRequestHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(BASE_DIR), **kwargs)

    def _is_hidden_path(self, raw_path: str) -> bool:
        decoded = urllib.parse.unquote(urllib.parse.urlparse(raw_path).path)
        parts = [p for p in decoded.replace("\\", "/").split("/") if p]
        return any(part.startswith(".") for part in parts)

    def send_json(self, status: int, payload: dict) -> None:
        encoded = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_raw_json(status, encoded)

    def send_raw_json(self, status: int, encoded: bytes) -> None:
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(encoded)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(encoded)

    def do_HEAD(self) -> None:
        if self._is_hidden_path(self.path):
            self.send_error(HTTPStatus.NOT_FOUND, "Not found")
            return
        super().do_HEAD()

    def do_GET(self) -> None:
        if self._is_hidden_path(self.path):
            self.send_error(HTTPStatus.NOT_FOUND, "Not found")
            return

        parsed = urllib.parse.urlparse(self.path)

        if parsed.path == "/api/health":
            self.send_json(
                HTTPStatus.OK,
                {
                    "status": "ok",
                    "service": "verity-local-server",
                    "engineReady": bool(get_gemini_api_key()),
                },
            )
            return

        if parsed.path == "/api/fetch-url":
            params = urllib.parse.parse_qs(parsed.query)
            target_url = (params.get("url") or [""])[0].strip()
            if not target_url:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Missing 'url' query parameter."})
                return
            try:
                extracted = fetch_and_extract(target_url)
                self.send_json(HTTPStatus.OK, extracted)
            except ValueError as err:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": str(err)})
            except urllib.error.HTTPError as err:
                self.send_json(
                    HTTPStatus.BAD_GATEWAY,
                    {"error": f"Remote site returned HTTP {err.code}. You can still paste the article text manually."},
                )
            except Exception as err:
                self.send_json(
                    HTTPStatus.BAD_GATEWAY,
                    {"error": f"Unable to fetch URL: {err}"},
                )
            return

        super().do_GET()

    def do_POST(self) -> None:
        parsed = urllib.parse.urlparse(self.path)

        if parsed.path == "/api/analyze":
            api_key = get_gemini_api_key()
            if not api_key:
                self.send_json(
                    HTTPStatus.SERVICE_UNAVAILABLE,
                    {"error": {"message": "Verification engine is not configured on the server."}},
                )
                return

            try:
                content_length = int(self.headers.get("Content-Length") or "0")
            except ValueError:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": {"message": "Invalid Content-Length header."}})
                return

            if content_length <= 0 or content_length > MAX_API_BODY_BYTES:
                self.send_json(
                    HTTPStatus.REQUEST_ENTITY_TOO_LARGE if content_length > MAX_API_BODY_BYTES else HTTPStatus.BAD_REQUEST,
                    {"error": {"message": "Invalid or oversized request payload."}},
                )
                return

            try:
                raw_body = self.rfile.read(content_length)
                req_data = json.loads(raw_body.decode("utf-8"))
            except Exception:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": {"message": "Request body must be valid JSON."}})
                return

            payload = req_data.get("payload")
            if not isinstance(payload, dict):
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": {"message": "Missing analysis 'payload' object."}})
                return

            model = get_default_model()
            if not VALID_MODEL_RE.match(model):
                self.send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"error": {"message": "Invalid server engine configuration."}})
                return

            try:
                encoded_payload = json.dumps(payload, ensure_ascii=False).encode("utf-8")
                status, body = proxy_gemini_request(
                    "POST",
                    f"/models/{urllib.parse.quote(model, safe='')}:generateContent",
                    api_key,
                    encoded_payload,
                )
                clean_status, clean_body = sanitize_engine_response(status, body)
                self.send_raw_json(clean_status, clean_body)
            except Exception:
                self.send_json(
                    HTTPStatus.BAD_GATEWAY,
                    {"error": {"message": "Unable to reach the verification engine. Please try again."}},
                )
            return

        self.send_json(HTTPStatus.NOT_FOUND, {"error": {"message": "Endpoint not found."}})

    def log_message(self, format: str, *args) -> None:
        # Clean concise console log
        print(f"[Verity] {self.address_string()} - {format % args}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Run Verity News Authenticity Checker locally.")
    parser.add_argument("--host", default="127.0.0.1", help="Bind host (default: 127.0.0.1)")
    parser.add_argument("--port", type=int, default=int(os.environ.get("PORT", "8000")), help="Port (default: 8000)")
    args = parser.parse_args()

    server = ThreadingHTTPServer((args.host, args.port), VerityRequestHandler)
    engine_status = "Ready" if get_gemini_api_key() else "Not configured (set key in .env)"
    print(f"Verity is running at http://{args.host}:{args.port}")
    print(f"Verification Engine: {engine_status}")
    print("Press Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down Verity server...")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
