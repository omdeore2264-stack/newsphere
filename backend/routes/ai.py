import traceback
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from backend.dependencies import get_current_user
from backend.models.user import User
from backend.services.ai_service import summarize_article

router = APIRouter(prefix="/ai", tags=["NewsSphere AI"])


class SummaryRequest(BaseModel):
    title: str = Field(min_length=1, max_length=500)
    content: str = Field(min_length=50, max_length=12000)
    language: str = Field(default="English", pattern="^(English|Marathi|Hindi)$")


class SummaryResponse(BaseModel):
    summary: str
    language: str


@router.post("/summarize", response_model=SummaryResponse)
def summarize_news(
    data: SummaryRequest,
    current_user: User = Depends(get_current_user)
):
    try:
        summary = summarize_article(
            title=data.title,
            content=data.content,
            language=data.language
        )
        return {"summary": summary, "language": data.language}

    except ValueError as error:
        raise HTTPException(status_code=503, detail=str(error))

    except Exception:
        print("GEMINI API ERROR:")
        traceback.print_exc()
        raise HTTPException(
            status_code=502,
            detail="AI summarization failed. Check backend terminal."
        )
