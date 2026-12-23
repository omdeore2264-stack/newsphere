# NewsSphere 4.0 • Emerald Luxe

Extract the whole ZIP to a new directory. Keep your original project separate.
On Windows with Python 3.12 on PATH, double-click Start.cmd. The first run needs internet for dependencies.
The app opens at http://127.0.0.1:5500/ with the API at http://127.0.0.1:8000/.
Stop with Ctrl+C. Close any older local servers using those ports first.

For manual setup, create and activate a virtual environment, then run

    python -m pip install -r requirements.txt
    python run_local.py

The launcher creates a private .env on first run and imports the included historical events into an empty archive.
Optional provider keys go in that local .env under GEMINI_API_KEY and CRICKET_API_KEY. Restart after changing them.
RSS needs an internet connection. Home search filters the currently loaded stories.
This local development build starts with a fresh SQLite database. It excludes previous accounts, database backups, media uploads, logs and old design snapshots.
Keep your .env private. The launcher serves only frontend/ as a static site.

## Checks

Run python -m pytest -q in a separate test copy after setup.
This release uses the existing API contracts with an added optional cricket configuration field.
