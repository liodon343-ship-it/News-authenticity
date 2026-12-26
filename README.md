# Verity — News Authenticity Intelligence Dashboard

**Verity** is a zero-dependency web dashboard styled after the **Dashdark X** dark analytics UI that verifies news headlines, full articles, URLs, and social media screenshots with structured claim-by-claim forensics and live web cross-checking.

## Features
- **Dashdark X Dark Analytics Dashboard**: Deep navy surfaces (`#081028` / `#0B1739`), neon violet & cyan accents (`#CB3CFF` / `#00C2FF`), fixed sidebar navigation, 4-card KPI overview strip, interactive report panel, and searchable Recent Verifications table.
- **3 Verification Modes**:
  1. **Text & Claims** — Paste any headline, article, or viral forward (includes quick sample stories).
  2. **Article URL** — Auto-extract readable text via the included local Python server (`server.py`).
  3. **Screenshot Lab** — Drag, drop, upload, or paste (`Ctrl+V`) a screenshot of a news post for multimodal verification.
- **Structured Forensic Report**: Animated 0–100 authenticity gauge, verdict badge, 4 credibility signal bars, claim-by-claim breakdown, manipulation red flags, live web sources consulted, independent verification checklist, and Markdown/JSON export.
- **Server-Side Proxy**: Keeps API credentials in `.env` on the server and abstracts backend implementation details away from the browser.

## Quick Start
Requires Python 3 (no `pip install` needed):

1. Copy `.env.example` to `.env` and add your API key.
2. Start the local server:
   ```bash
   python server.py
   ```
3. Open **http://127.0.0.1:8000** in your browser.
