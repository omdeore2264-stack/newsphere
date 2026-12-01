from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from backend.dependencies import get_db
from backend.models.category import Category

router = APIRouter(prefix="/categories", tags=["Categories"])

DEFAULT_CATEGORIES = [
    {"name": "Technology", "slug": "technology"},
    {"name": "Business", "slug": "business"},
    {"name": "Sports", "slug": "sports"},
    {"name": "Science", "slug": "science"},
    {"name": "World", "slug": "world"},
    {"name": "India", "slug": "india"}
]


@router.get("/")
def get_categories(db: Session = Depends(get_db)):
    categories = db.query(Category).order_by(Category.name.asc()).all()

    if categories:
        return [
            {
                "id": item.id,
                "name": item.name,
                "slug": item.slug,
                "description": item.description
            }
            for item in categories
        ]

    return [
        {
            "id": None,
            "name": item["name"],
            "slug": item["slug"],
            "description": None
        }
        for item in DEFAULT_CATEGORIES
    ]
