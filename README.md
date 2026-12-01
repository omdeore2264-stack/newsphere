# NewsSphere

AI-Powered Personalized News and Social Platform.

## Features
- RSS-based news aggregation
- Personalized news recommendations
- AI-powered news summaries and story analysis
- User authentication and profiles
- Bookmarks and community features
- Cricket live score dashboard
- StoryScope news clustering and analysis

## Technology Stack
- Frontend: HTML, CSS, JavaScript
- Backend: Python, FastAPI
- Database: SQLite, SQLAlchemy
- AI: Google Gemini API

## Setup
1. Create a virtual environment:
   python -m venv .venv

2. Activate it:
   .\.venv\Scripts\Activate.ps1

3. Install dependencies:
   python -m pip install -r requirements.txt

4. Copy environment settings:
   Copy-Item .env.example .env

5. Add your API keys and a secure SECRET_KEY to .env.

## Run Backend
python -m uvicorn backend.main:app --reload

Backend: http://127.0.0.1:8000

API Docs: http://127.0.0.1:8000/docs

## Run Frontend
python -m http.server 8001 --directory frontend

Frontend: http://127.0.0.1:8001

## Security
Never upload your .env file or real API keys.

## Status
Under active development.
