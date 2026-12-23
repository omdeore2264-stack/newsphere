"""Run from the NewsSphere project root with python -m backend.refresh_stories."""
import json
from datetime import date
from pathlib import Path
from backend.database import Base, engine, SessionLocal
from backend.models.historical_event import HistoricalEvent
from backend.models.article import Article
from backend.models.story import Story
from backend.models.story_article import StoryArticle
from backend.services.article_service import save_articles_to_db
from backend.services.live_stories import sync_recent
from backend.services.rss_service import fetch_news


def install_archive(db):
    path = Path(__file__).parent / 'data' / 'year_highlights.json'
    items = json.loads(path.read_text(encoding='utf8'))
    assert {item['year'] for item in items} == set(range(1900,2027))
    original = path.with_name('historical_events.json')
    if original.exists():
        seeds = json.loads(original.read_text(encoding='utf-8-sig'))
        # Keep the original detailed Bengal entry instead of adding it twice.
        seed_dates = {item['event_date'] for item in seeds}
        items = seeds + [r for r in items if r['event_date'] not in seed_dates]
    known = {s for s, in db.query(HistoricalEvent.slug).all()}
    for item in items:
        if item['slug'] in known:
            continue
        item['event_date'] = date.fromisoformat(item['event_date'])
        if item['event_date'].year != item['year']:
            raise ValueError('Year mismatch')
        if item.get('end_date'):
            item['end_date'] = date.fromisoformat(item['end_date'])
        db.add(HistoricalEvent(**item))
        known.add(item['slug'])
    db.commit()
    return db.query(HistoricalEvent.year).filter(HistoricalEvent.year.between(1900,2026)).distinct().count()


def report(db):
    print('Articles:', db.query(Article).count(), '| Stories:', db.query(Story).count(),
          '| Stories with dates:', db.query(StoryArticle.story_id).join(
          Article, Article.id==StoryArticle.article_id).filter(
          Article.published_at.isnot(None)).distinct().count())


def main():
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        print('Before:')
        report(db)
        print('Archive years:', install_archive(db), '/ 127')
        print('Existing articles linked:', sync_recent(db))
        print('Refreshing RSS feeds...')
        news = fetch_news()
        print('Feed reports received:', len(news))
        if news:
            print(save_articles_to_db(news, db))
        sync_recent(db)
        print('After:')
        report(db)
        if not news:
            print('No live reports received. Check the RSS connection. Existing stories are retained.')


if __name__ == '__main__':
    main()
