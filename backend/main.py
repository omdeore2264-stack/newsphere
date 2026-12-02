
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from backend.config import settings
from backend.database import Base, engine

from backend.models.user import User
from backend.models.article import Article
from backend.models.category import Category
from backend.models.bookmark import Bookmark
from backend.models.post import Post
from backend.models.comment import Comment
from backend.models.post_like import PostLike
from backend.models.user_preference import UserPreference
from backend.models.story import Story
from backend.models.story_article import StoryArticle

from backend.routes import auth, users, news, posts, ai, bookmarks, categories, chat
from backend.routes import (
    preferences,
    recommendations,
    profile,
    cricket,
    storyscope,
    time_machine
)

Base.metadata.create_all(bind=engine)

app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    debug=settings.DEBUG
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)

app.include_router(auth.router, prefix="/api")
app.include_router(users.router, prefix="/api")
app.include_router(news.router, prefix="/api")
app.include_router(posts.router, prefix="/api")
app.include_router(ai.router, prefix="/api")
app.include_router(chat.router, prefix="/api")
app.include_router(preferences.router, prefix="/api")
app.include_router(recommendations.router, prefix="/api")
app.include_router(bookmarks.router, prefix="/api")
app.include_router(categories.router, prefix="/api")
app.include_router(profile.router, prefix="/api")
app.include_router(cricket.router, prefix="/api")
app.include_router(storyscope.router, prefix="/api")
app.include_router(time_machine.router, prefix="/api")


@app.get("/")
def home():
    return {
        "message": "Welcome to NewsSphere API!",
        "version": settings.APP_VERSION,
        "status": "Running"
    }


@app.get("/health")
def health():
    return {"status": "healthy"}


# Static image folders
app.mount(
    "/uploads/profile_pictures",
    StaticFiles(directory="uploads/profile_pictures"),
    name="profile_pictures"
)

app.mount(
    "/uploads/community_posts",
    StaticFiles(directory="uploads/community_posts"),
    name="community_posts"
)
