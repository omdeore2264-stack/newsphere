
from pydantic import BaseModel, ConfigDict, Field
from datetime import datetime


class PostCreate(BaseModel):
    content: str = Field(default="", max_length=5000)
    image_url: str | None = Field(default=None, max_length=1000)


class PostResponse(BaseModel):
    id: int
    user_id: int
    content: str
    image_url: str | None = None
    created_at: datetime
    likes_count: int = 0
    comments_count: int = 0
    liked_by_me: bool = False

    model_config = ConfigDict(from_attributes=True)


class CommentCreate(BaseModel):
    content: str = Field(min_length=1, max_length=2000)


class CommentResponse(BaseModel):
    id: int
    post_id: int
    user_id: int
    content: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
