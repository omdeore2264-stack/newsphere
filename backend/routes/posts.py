
from io import BytesIO
from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, File, UploadFile
from sqlalchemy.orm import Session, joinedload
from PIL import Image, UnidentifiedImageError

from backend.dependencies import get_db, get_current_user
from backend.models.post import Post
from backend.models.comment import Comment
from backend.models.post_like import PostLike
from backend.models.user import User
from backend.schemas.post import (
    PostCreate,
    PostResponse,
    CommentCreate,
    CommentResponse
)

router = APIRouter(prefix="/posts", tags=["Community Posts"])

# COMMUNITY IMAGE SETTINGS
POST_IMAGE_DIR = Path("uploads/community_posts")
MAX_POST_IMAGE_SIZE = 2 * 1024 * 1024
ALLOWED_POST_IMAGE_FORMATS = {"JPEG", "PNG", "WEBP"}
MAX_IMAGE_PIXELS = 16_000_000


def format_post(post, current_user_id):
    return {
        "id": post.id,
        "user_id": post.user_id,
        "content": post.content,
        "image_url": post.image_url,
        "created_at": post.created_at,
        "likes_count": len(post.likes),
        "comments_count": len(post.comments),
        "liked_by_me": any(
            like.user_id == current_user_id for like in post.likes
        )
    }


# =====================================
# UPLOAD COMMUNITY POST IMAGE
# =====================================

@router.post("/image")
async def upload_post_image(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user)
):
    contents = await file.read(MAX_POST_IMAGE_SIZE + 1)
    await file.close()

    if not contents:
        raise HTTPException(
            status_code=400,
            detail="Empty image file"
        )

    if len(contents) > MAX_POST_IMAGE_SIZE:
        raise HTTPException(
            status_code=413,
            detail="Image must be 2 MB or smaller"
        )

    try:
        with Image.open(BytesIO(contents)) as image:

            if image.format not in ALLOWED_POST_IMAGE_FORMATS:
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

            POST_IMAGE_DIR.mkdir(
                parents=True,
                exist_ok=True
            )

            filename = f"{uuid4().hex}.jpg"
            destination = POST_IMAGE_DIR / filename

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

    return {
        "message": "Post image uploaded successfully",
        "image_url": f"/uploads/community_posts/{filename}"
    }


# =====================================
# CREATE POST
# =====================================

@router.post("/", response_model=PostResponse)
def create_post(
    data: PostCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    content = data.content.strip()

    if not content and not data.image_url:
        raise HTTPException(
            status_code=400,
            detail="Write something or select an image"
        )

    image_url = data.image_url

    if image_url:
        prefix = "/uploads/community_posts/"

        filename = image_url.removeprefix(prefix)

        if (
            not image_url.startswith(prefix)
            or not filename
            or Path(filename).name != filename
        ):
            raise HTTPException(
                status_code=400,
                detail="Invalid community image URL"
            )

        image_path = POST_IMAGE_DIR / filename

        if not image_path.is_file():
            raise HTTPException(
                status_code=400,
                detail="Uploaded image not found"
            )

    post = Post(
        user_id=current_user.id,
        content=content,
        image_url=image_url
    )

    db.add(post)
    db.commit()
    db.refresh(post)

    return format_post(post, current_user.id)


# =====================================
# GET COMMUNITY FEED
# =====================================

@router.get("/feed", response_model=list[PostResponse])
def get_feed(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    posts = (
        db.query(Post)
        .options(
            joinedload(Post.likes),
            joinedload(Post.comments)
        )
        .order_by(Post.created_at.desc())
        .limit(100)
        .all()
    )

    return [
        format_post(post, current_user.id)
        for post in posts
    ]


# =====================================
# GET POSTS BY USER ID - PUBLIC PROFILE
# =====================================

@router.get("/user/{user_id}", response_model=list[PostResponse])
def get_user_posts(
    user_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    user = db.query(User).filter(
        User.id == user_id,
        User.is_active.is_(True)
    ).first()

    if not user:
        raise HTTPException(
            status_code=404,
            detail="User not found"
        )

    posts = (
        db.query(Post)
        .filter(Post.user_id == user_id)
        .options(
            joinedload(Post.likes),
            joinedload(Post.comments)
        )
        .order_by(Post.created_at.desc())
        .limit(100)
        .all()
    )

    return [
        format_post(post, current_user.id)
        for post in posts
    ]


# =====================================
# DELETE POST
# =====================================

@router.delete("/{post_id}")
def delete_post(
    post_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    post = db.query(Post).filter(
        Post.id == post_id
    ).first()

    if not post:
        raise HTTPException(
            status_code=404,
            detail="Post not found"
        )

    if post.user_id != current_user.id:
        raise HTTPException(
            status_code=403,
            detail="Not your post"
        )

    image_url = post.image_url

    db.delete(post)
    db.commit()

    # Remove the associated community image
    if image_url and image_url.startswith(
        "/uploads/community_posts/"
    ):
        filename = image_url.rsplit("/", 1)[-1]

        if filename and Path(filename).name == filename:
            (POST_IMAGE_DIR / filename).unlink(missing_ok=True)

    return {
        "message": "Post deleted successfully"
    }


# =====================================
# LIKE POST
# =====================================

@router.post("/{post_id}/like")
def like_post(
    post_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    post = db.query(Post).filter(
        Post.id == post_id
    ).first()

    if not post:
        raise HTTPException(
            status_code=404,
            detail="Post not found"
        )

    existing = db.query(PostLike).filter(
        PostLike.post_id == post_id,
        PostLike.user_id == current_user.id
    ).first()

    if not existing:
        db.add(
            PostLike(
                post_id=post_id,
                user_id=current_user.id
            )
        )
        db.commit()

    return {"message": "Post liked"}


# =====================================
# UNLIKE POST
# =====================================

@router.delete("/{post_id}/like")
def unlike_post(
    post_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    existing = db.query(PostLike).filter(
        PostLike.post_id == post_id,
        PostLike.user_id == current_user.id
    ).first()

    if existing:
        db.delete(existing)
        db.commit()

    return {"message": "Like removed"}


# =====================================
# ADD COMMENT
# =====================================

@router.post(
    "/{post_id}/comments",
    response_model=CommentResponse
)
def add_comment(
    post_id: int,
    data: CommentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    post = db.query(Post).filter(
        Post.id == post_id
    ).first()

    if not post:
        raise HTTPException(
            status_code=404,
            detail="Post not found"
        )

    content = data.content.strip()

    if not content:
        raise HTTPException(
            status_code=400,
            detail="Comment cannot be empty"
        )

    comment = Comment(
        post_id=post_id,
        user_id=current_user.id,
        content=content
    )

    db.add(comment)
    db.commit()
    db.refresh(comment)

    return comment


# =====================================
# GET COMMENTS
# =====================================

@router.get(
    "/{post_id}/comments",
    response_model=list[CommentResponse]
)
def get_comments(
    post_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    post = db.query(Post).filter(
        Post.id == post_id
    ).first()

    if not post:
        raise HTTPException(
            status_code=404,
            detail="Post not found"
        )

    return (
        db.query(Comment)
        .filter(Comment.post_id == post_id)
        .order_by(Comment.created_at.asc())
        .all()
    )


# =====================================
# DELETE COMMENT
# =====================================

@router.delete("/comments/{comment_id}")
def delete_comment(
    comment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    comment = db.query(Comment).filter(
        Comment.id == comment_id
    ).first()

    if not comment:
        raise HTTPException(
            status_code=404,
            detail="Comment not found"
        )

    if comment.user_id != current_user.id:
        raise HTTPException(
            status_code=403,
            detail="Not your comment"
        )

    db.delete(comment)
    db.commit()

    return {
        "message": "Comment deleted successfully"
    }
