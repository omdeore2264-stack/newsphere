from io import BytesIO
from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from PIL import Image, UnidentifiedImageError
from sqlalchemy.orm import Session

from backend.dependencies import get_db, get_current_user
from backend.models.user import User


router = APIRouter(prefix="/profile", tags=["Profile"])

UPLOAD_DIR = Path("uploads/profile_pictures")
MAX_FILE_SIZE = 2 * 1024 * 1024
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}
MAX_IMAGE_PIXELS = 16_000_000


@router.post("/picture")
async def upload_profile_picture(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    contents = await file.read(MAX_FILE_SIZE + 1)
    await file.close()

    if not contents:
        raise HTTPException(status_code=400, detail="Empty image file")

    if len(contents) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=413,
            detail="Image must be 2 MB or smaller"
        )

    try:
        with Image.open(BytesIO(contents)) as image:
            if image.format not in ALLOWED_FORMATS:
                raise HTTPException(
                    status_code=400,
                    detail="Only JPEG, PNG and WebP images are allowed"
                )

            if image.width * image.height > MAX_IMAGE_PIXELS:
                raise HTTPException(
                    status_code=400,
                    detail="Image dimensions are too large"
                )

            image.verify()

        with Image.open(BytesIO(contents)) as image:
            image.load()
            clean_image = image.convert("RGB")

            UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

            filename = f"{uuid4().hex}.jpg"
            destination = UPLOAD_DIR / filename

            clean_image.save(
                destination,
                format="JPEG",
                quality=90,
                optimize=True
            )

    except HTTPException:
        raise
    except (
        UnidentifiedImageError,
        OSError,
        Image.DecompressionBombError,
        Image.DecompressionBombWarning
    ):
        raise HTTPException(
            status_code=400,
            detail="Invalid or unsupported image"
        )

    old_picture = current_user.profile_picture
    current_user.profile_picture = f"/uploads/profile_pictures/{filename}"

    try:
        db.commit()
        db.refresh(current_user)
    except Exception:
        db.rollback()
        destination.unlink(missing_ok=True)
        raise HTTPException(
            status_code=500,
            detail="Could not save profile picture"
        )

    if old_picture and old_picture.startswith("/uploads/profile_pictures/"):
        old_filename = old_picture.rsplit("/", 1)[-1]

        if old_filename and Path(old_filename).name == old_filename:
            old_file = UPLOAD_DIR / old_filename
            old_file.unlink(missing_ok=True)

    return {
        "message": "Profile picture uploaded successfully",
        "profile_picture": current_user.profile_picture
    }
