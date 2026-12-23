from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from backend.dependencies import get_current_user
from backend.models.user import User
from backend.services.chat_service import generate_chat_response
from backend.security_logging import security_logger


router = APIRouter(prefix="/chat", tags=["NewsSphere Chatbot"])


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=4000)


# newsphere_rss_v1
from backend.services.live_news import news_answer
from backend.services.chat_service import MODEL_NAME
from backend.config import settings
from google import genai


def news_summary(prompt):
    if not settings.GEMINI_API_KEY:
        return ""
    response = genai.Client(api_key=settings.GEMINI_API_KEY).models.generate_content(
        model=MODEL_NAME, contents=prompt)
    return response.text or ""


class ChatRequest(BaseModel):
    news_refs: list[str] = Field(default_factory=list, max_length=8)
    message: str = Field(min_length=1, max_length=4000)
    history: list[ChatMessage] = Field(default_factory=list, max_length=20)
    language: Literal["Auto", "English", "Marathi", "Hindi"] = "Auto"


class ChatResponse(BaseModel):
    reply: str
    sources: list[dict] = Field(default_factory=list)


@router.post("/message", response_model=ChatResponse)
def chat_message(
    data: ChatRequest,
    current_user: User = Depends(get_current_user)
):
    try:
        history = [
            item.model_dump()
            for item in data.history
        ]

        news = news_answer(data.message, history, data.language, data.news_refs, news_summary)
        if news is not None:
            return news

        reply = generate_chat_response(
            message=data.message,
            history=history,
            language=data.language
        )

        return {"reply": reply}

    except ValueError:
        security_logger.error("chat_service_unavailable")
        raise HTTPException(
            status_code=503,
            detail="Chat service is currently unavailable"
        )

    except Exception:
        security_logger.error("chat_response_failed")
        raise HTTPException(
            status_code=502,
            detail="AI response failed. Please try again."
        )
