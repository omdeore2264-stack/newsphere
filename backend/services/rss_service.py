import feedparser
import re
import ipaddress
from urllib.parse import urlsplit
import requests
from html import unescape
from concurrent.futures import ThreadPoolExecutor, as_completed


# ==========================================
# NEWSSPHERE RSS SOURCES
# Total: 18 RSS Feeds
# ==========================================

RSS_FEEDS = [

    # BBC NEWS
    ("World", "BBC World", "https://feeds.bbci.co.uk/news/world/rss.xml"),
    ("Technology", "BBC Technology", "https://feeds.bbci.co.uk/news/technology/rss.xml"),
    ("Business", "BBC Business", "https://feeds.bbci.co.uk/news/business/rss.xml"),
    ("Sports", "BBC Sport", "https://feeds.bbci.co.uk/sport/rss.xml"),
    ("Science", "BBC Science", "https://feeds.bbci.co.uk/news/science_and_environment/rss.xml"),

    # NDTV NEWS
    ("India", "NDTV Top Stories", "https://feeds.feedburner.com/ndtvnews-top-stories"),
    ("India", "NDTV India", "https://feeds.feedburner.com/ndtvnews-india-news"),
    ("Business", "NDTV Business", "https://feeds.feedburner.com/ndtvprofit-latest"),
    ("Sports", "NDTV Sports", "https://feeds.feedburner.com/ndtvsports-latest"),
    ("India", "NDTV Hindi", "https://feeds.feedburner.com/ndtvkhabar-latest"),

    # GADGETS 360
    ("Technology", "Gadgets 360", "https://feeds.feedburner.com/gadgets360-latest"),

    # THE HINDU
    ("India", "The Hindu", "https://www.thehindu.com/feeder/default.rss"),

    # INDIAN EXPRESS
    ("India", "Indian Express", "https://indianexpress.com/section/india/feed/"),

    # INDIA TODAY
    ("India", "India Today", "https://www.indiatoday.in/rss/home"),

    # TIMES OF INDIA
    ("India", "Times of India", "https://timesofindia.indiatimes.com/rssfeedstopstories.cms"),

    # AL JAZEERA
    ("World", "Al Jazeera", "https://www.aljazeera.com/xml/rss/all.xml"),

    # THE GUARDIAN
    ("World", "The Guardian", "https://www.theguardian.com/world/rss"),

    # BUSINESS STANDARD
    ("Business", "Business Standard", "https://www.business-standard.com/rss/home_page_top_stories.rss"),

]



def safe_external_url(value):
    """Accept only HTTP(S) URLs with a valid public-style host."""
    if not isinstance(value, str):
        return None

    value = unescape(value.strip())
    if not value or len(value) > 2048:
        return None

    try:
        parsed = urlsplit(value)
        if parsed.scheme.lower() not in ("http", "https"):
            return None
        if not parsed.hostname or parsed.username or parsed.password:
            return None

        host = parsed.hostname.rstrip(".").lower()
        if host == "localhost" or host.endswith(".localhost") or host.endswith(".local"):
            return None

        try:
            address = ipaddress.ip_address(host)
            if not address.is_global:
                return None
        except ValueError:
            if not re.fullmatch(r"[a-z0-9.-]+", host):
                return None
            if "." not in host:
                return None

        return value
    except (ValueError, TypeError):
        return None


# ==========================================
# IMAGE EXTRACTION
# ==========================================

def extract_image(entry):

    thumbnails = entry.get("media_thumbnail", [])

    if thumbnails and thumbnails[0].get("url"):
        return safe_external_url(thumbnails[0]["url"])

    for item in entry.get("media_content", []):
        if item.get("url"):
            return safe_external_url(item["url"])

    for item in entry.get("enclosures", []):
        if item.get("href") and "image" in item.get("type", ""):
            return safe_external_url(item["href"])

    match = re.search(
        r'<img[^>]+src=["\']([^"\']+)["\']',
        entry.get("summary", ""),
        re.IGNORECASE
    )

    return safe_external_url(match.group(1)) if match else None


# ==========================================
# FETCH SINGLE RSS FEED
# ==========================================

def fetch_one_feed(feed_info):

    category, source, url = feed_info

    try:

        response = requests.get(
            url,
            timeout=8,
            headers={"User-Agent": "NewsSphere/1.0"}
        )

        response.raise_for_status()

        feed = feedparser.parse(response.content)

        results = []

        for entry in feed.entries[:40 if url in REGIONAL_URLS else 15]:

            article_url = safe_external_url(entry.get("link", ""))

            if not article_url:
                continue

            item = {

                "title": entry.get("title", "Untitled"),

                "description": entry.get("summary", ""),

                "url": article_url,

                "image_url": extract_image(entry),

                "source": source,

                "category": category,

                "published_at": entry.get("published") or entry.get("updated", "")

            }
            item = normalise(item,feed_info,entry)
            if item: results.append(item)

        return results

    except Exception as error:

        print(f"RSS ERROR [{source}]: {error}")

        return []


# ==========================================
# FETCH NEWS FROM ALL RSS SOURCES
# ==========================================

def _previous_fetch_news(category: str | None = None):

    feeds = [

        item for item in RSS_FEEDS

        if not category or item[0].lower() == category.lower()

    ]

    articles = []

    seen_urls = set()

    with ThreadPoolExecutor(
        max_workers=min(len(feeds) or 1, 18)
    ) as executor:

        futures = [

            executor.submit(fetch_one_feed, feed)

            for feed in feeds

        ]

        for future in as_completed(futures):

            try:

                for article in future.result():

                    if article["url"] not in seen_urls:

                        seen_urls.add(article["url"])

                        articles.append(article)

            except Exception as error:

                print("FEED PROCESSING ERROR:", error)

    return articles

from backend.services.regional import REGIONAL, REGIONAL_URLS, normalise, select_feeds
RSS_FEEDS.extend(REGIONAL)

def fetch_news(category: str | None = None):
    return select_feeds(category, RSS_FEEDS, fetch_one_feed)
