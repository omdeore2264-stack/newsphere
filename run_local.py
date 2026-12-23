"""Local-only development launcher for both NewsSphere servers."""
import os
import secrets
import threading
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import uvicorn

def main():
    os.chdir(Path(__file__).resolve().parent)
    for folder in ("database", "uploads/profile_pictures", "uploads/community_posts"):
        Path(folder).mkdir(parents=True, exist_ok=True)
    if not Path(".env").exists():
        with open(".env", "x", encoding="utf-8") as env:
            env.write("SECRET_KEY=" + secrets.token_urlsafe(48) + "\nGEMINI_API_KEY=\nCRICKET_API_KEY=\n")
    from backend.main import app
    from backend.config import settings
    if not settings.SECRET_KEY.strip():
        raise RuntimeError("Set SECRET_KEY in .env before startup")
    from backend.database import SessionLocal
    from backend.models.historical_event import HistoricalEvent
    from backend.seed_historical_events import load_events
    with SessionLocal() as db:
        empty = db.query(HistoricalEvent.id).first() is None
    if empty:
        load_events()
    handler = partial(SimpleHTTPRequestHandler, directory="frontend")
    with ThreadingHTTPServer(("127.0.0.1", 5500), handler) as site:
        threading.Thread(target=site.serve_forever, daemon=True).start()
        print("Open http://127.0.0.1:5500/  |  Ctrl+C to stop", flush=True)
        if os.environ.get("NS_NO_BROWSER") != "1":
            threading.Timer(1.5, webbrowser.open, args=("http://127.0.0.1:5500/",)).start()
        try:
            uvicorn.run(app, host="127.0.0.1", port=8000)
        finally:
            site.shutdown()

if __name__ == "__main__":
    main()
