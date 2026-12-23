"""Link recent feed items without rewriting existing story assignments."""
from threading import Lock
from datetime import datetime, timezone
from sqlalchemy.exc import IntegrityError
from backend.models.article import Article
from backend.models.category import Category
from backend.models.story import Story
from backend.models.story_article import StoryArticle
from backend.services.story_clustering_service import calculate_similarity_matrix

_lock = Lock()


def sync_recent(db):
    with _lock:
        try:
            return _sync(db)
        except IntegrityError:
            db.rollback()
            return _sync(db)


def _sync(db):
    # Newest dated material plus recent undated reports for StoryScope only.
    rows = []
    for dated, limit in [(True, 240), (False, 30)]:
        q = db.query(Article, StoryArticle.story_id).outerjoin(
            StoryArticle, Article.id == StoryArticle.article_id)
        if dated:
            q = q.filter(Article.published_at.isnot(None)).order_by(
                Article.published_at.desc(), Article.id.desc())
        else:
            q = q.filter(Article.published_at.is_(None)).order_by(Article.id.desc())
        rows.extend(q.limit(limit).all())
    pending = [i for i, (_, sid) in enumerate(rows) if sid is None]
    if not pending:
        return 0
    categories = {c.id:c.name for c in db.query(Category).all()}
    fields = ('title','description','category_id','published_at')
    scores = calculate_similarity_matrix([{k:getattr(a,k) for k in fields} for a,_ in rows])
    groups = {}
    for i, (_, sid) in enumerate(rows):
        if sid is not None:
            groups.setdefault(sid, []).append(i)
    touched = set()
    for i in pending:
        a = rows[i][0]
        best, chosen = 0.0, None
        if a.published_at:
            for sid, members in groups.items():
                dated = [j for j in members if rows[j][0].published_at]
                if not dated:
                    continue
                score = min(scores[i][j] for j in dated)
                if score >= .40 and score > best:
                    best, chosen = score, sid
        if chosen is None:
            story = Story(headline=a.title, summary=a.description,
                          category=categories.get(a.category_id, 'News'))
            db.add(story)
            db.flush()
            chosen = story.id
            groups[chosen] = []
        groups[chosen].append(i)
        touched.add(chosen)
        db.add(StoryArticle(story_id=chosen, article_id=a.id, match_score=best or None))
    db.flush()
    for sid in sorted(touched, key=lambda sid: min(groups[sid]), reverse=True):
        db.get(Story, sid).updated_at = datetime.now(timezone.utc)
    db.commit()
    return len(pending)
