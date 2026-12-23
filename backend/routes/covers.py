"""Authenticated profile banners. Only the signed-in owner's banner can be changed."""
from io import BytesIO
from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile
from PIL import Image, UnidentifiedImageError
from sqlalchemy import Column, Integer, ForeignKey, LargeBinary
from sqlalchemy.orm import Session
from backend.database import Base
from backend.dependencies import get_current_user, get_db
from backend.models.user import User

router = APIRouter(prefix='/profile/cover', tags=['Profile cover'])


class ProfileCover(Base):
    __tablename__ = 'profile_covers'
    user_id = Column(Integer, ForeignKey('users.id', ondelete='CASCADE'), primary_key=True)
    jpeg = Column(LargeBinary, nullable=False)


@router.get('/{owner}')
def read_cover(owner: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if owner == 'me':
        uid = user.id
    elif owner.isascii() and owner.isdigit() and len(owner) <= 18:
        uid = int(owner)
        if not db.query(User.id).filter(User.id == uid, User.is_active.is_(True)).first():
            raise HTTPException(404, 'Profile unavailable.')
    else:
        raise HTTPException(404, 'Profile unavailable.')
    row = db.get(ProfileCover, uid)
    headers = {'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff'}
    if not row:
        return Response(status_code=204, headers=headers)
    return Response(row.jpeg, media_type='image/jpeg', headers=headers)


@router.post('/me')
def save_cover(file: UploadFile = File(...), db: Session = Depends(get_db),
               user: User = Depends(get_current_user)):
    limit = 3 * 1024 * 1024
    data = file.file.read(limit + 1)
    if len(data) > limit:
        raise HTTPException(413, 'Cover is too large.')
    try:
        with Image.open(BytesIO(data), formats=['JPEG']) as picture:
            if picture.size != (1920, 600):
                raise HTTPException(400, 'Use the cover editor to crop this photo.')
            picture.load()
            # Save just the rendered pixels. Discard metadata and appended data.
            output = BytesIO()
            picture.convert('RGB').save(output, format='JPEG', quality=92)
    except (OSError, ValueError, UnidentifiedImageError, Image.DecompressionBombError):
        raise HTTPException(400, 'Invalid cover file.')
    db.merge(ProfileCover(user_id=user.id, jpeg=output.getvalue()))
    db.commit()
    return {'saved': True}


@router.post('/reset')
def reset_cover(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    db.query(ProfileCover).filter_by(user_id=user.id).delete()
    db.commit()
    return {'reset': True}
