import traceback
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from backend.dependencies import get_current_user
from backend.models.user import User
from backend.services.chat_service import generate_chat_response


router = APIRouter(prefix="/chat", tags=["NewsSphere Chatbot"])


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=4000)


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    history: list[ChatMessage] = Field(default_factory=list, max_length=20)
    language: Literal["Auto", "English", "Marathi", "Hindi"] = "Auto"


class ChatResponse(BaseModel):
    reply: str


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

        reply = generate_chat_response(
            message=data.message,
            history=history,
            language=data.language
        )

        return {"reply": reply}

    except ValueError as error:
        raise HTTPException(status_code=503, detail=str(error))

    except Exception:
        print("NEWSSPHERE CHATBOT ERROR:")
        traceback.print_exc()

        raise HTTPException(
            status_code=502,
            detail="AI response failed. Please try again."
        )
