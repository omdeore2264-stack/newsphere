from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.dependencies import get_db, get_current_user
from backend.models.user import User
from backend.models.user_preference import UserPreference

router = APIRouter(prefix="/preferences", tags=["User Preferences"])

ALLOWED_CATEGORIES = {
    "Technology", "Business", "Sports",
    "Science", "World", "India"
}


class PreferenceUpdate(BaseModel):
    categories: list[str] = Field(min_length=1, max_length=6)


@router.get("/")
def get_preferences(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    rows = db.query(UserPreference).filter(
        UserPreference.user_id == current_user.id
    ).all()

    return {"categories": [row.category for row in rows]}


@router.put("/")
def update_preferences(
    data: PreferenceUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    categories = list(dict.fromkeys(data.categories))

    if not categories:
        raise HTTPException(status_code=400, detail="Select at least one category")

    invalid = [c for c in categories if c not in ALLOWED_CATEGORIES]

    if invalid:
        raise HTTPException(
            status_code=422,
            detail=f"Invalid categories: {invalid}"
        )

    db.query(UserPreference).filter(
        UserPreference.user_id == current_user.id
    ).delete()

    for category in categories:
        db.add(UserPreference(
            user_id=current_user.id,
            category=category
        ))

    db.commit()

    return {
        "message": "Preferences updated successfully",
        "categories": categories
    }
