"""NewsSphere Maharashtra edition. No precise location or tracking needed."""
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone, timedelta
from email.utils import parsedate_to_datetime
from html import unescape
from urllib.parse import quote_plus
from functools import lru_cache
from threading import Lock
import re, time

LOCAL = ('Maharashtra','Nashik','Malegaon','Mumbai','Pune','Nagpur')
TOPICS = ('Agriculture','Education','Entertainment','Politics')
ALIAS = {
 'Maharashtra':'maharashtra maharashtr maharashtratil maharashtrachya maharashtrat maharashtrachi maharsahtra maharastra महाराष्ट्र महाराष्ट्रात महाराष्ट्राच्या महाराष्ट्रातील महाराष्ट्राची महाराष्ट्राच्या महाराष्ट्रातल्या राज्यातील',
 'Nashik':'nashik nasik nashikchya nashikchi nashikmadhe नाशिक नाशिकची नाशिकच्या नाशिकमध्ये नाशिकमधील नाशिकला नाशिकमधल्या नाशिक',
 'Malegaon':'malegaon malegav malegaonav malegaonchya malegaonchi malegaonmadhe मालेगाव मालेगावची मालेगावच्या मालेगावात मालेगावातील मालेगावमध्ये मालेगावमधील',
 'Mumbai':'mumbai bombay मुंबई मुंबईत मुंबईच्या मुंबईतील मुंबईची',
 'Pune':'pune पुणे पुण्यात पुण्यातील पुण्याच्या पुण्याची',
 'Nagpur':'nagpur नागपूर नागपुरात नागपूरच्या नागपूरमधील',
 'Agriculture':'agriculture farming farmers sheti शेती शेतकरी कृषी शेतीच्या',
 'Education':'education शिक्षण शैक्षणिक शिक्षणाच्या',
 'Entertainment':'entertainment bollywood मनोरंजन चित्रपट मनोरंजनाच्या',
 'Politics':'politics political राजकारण राजकीय राजकारणाच्या'
}
def search(q):
    return 'https://news.google.com/rss/search?q='+quote_plus(q)+'&hl=mr&gl=IN&ceid=IN:mr'
REGIONAL = [
 ('Maharashtra','TV9 Marathi','https://www.tv9marathi.com/maharashtra/feed'),
 ('Nashik','TV9 Marathi Nashik','https://www.tv9marathi.com/maharashtra/nashik/feed'),
 ('Malegaon','Google News · Malegaon',search('मालेगाव नाशिक when:7d')),
 ('Nashik','Google News · Nashik',search('नाशिक when:3d'))
]
REGIONAL += [(c,'ABP Majha · '+c,'https://marathi.abplive.com/'+slug+'/feed')
             for c,slug in [('Maharashtra','news/maharashtra'),('Nashik','news/nashik'),
             ('Mumbai','news/mumbai'),('Pune','news/pune'),('Nagpur','news/nagpur'),
             ('Agriculture','agriculture'),('Education','education'),('Politics','news/politics'),
             ('Entertainment','entertainment'),('Technology','technology'),('Sports','sports'),
             ('Business','business'),('India','news/india')]]
REGIONAL_URLS={f[2] for f in REGIONAL}
def timestamp(a):
    try:
        d=parsedate_to_datetime(a['published_at'])
        if d and d.tzinfo:return d.timestamp()
    except (ValueError,TypeError,IndexError,KeyError,OverflowError):
        pass
    return 0
def clean(text):
    text=unescape(unescape(str(text or '')[:15000]))
    return ' '.join(re.sub(r'<[^>]+>',' ',text).split())
def normalise(item, feed, entry):
    if feed[2] not in REGIONAL_URLS:return item
    item['title']=clean(item['title'])[:500]
    item['description']=clean(item['description'])[:550]
    if not item['title'] or len(item['url'])>1000:return None
    if feed[1].startswith('Google News'):
        title=item['title']
        if feed[0]=='Malegaon' and (not re.search('मालेगाव|malegaon',title,re.I) or 'वाशीम' in title or 'वाशिम' in title):return None
        if feed[0]=='Nashik' and not re.search('नाशिक|nashik|nasik',title,re.I):return None
        publisher=clean((entry.get('source') or {}).get('title'))[:85]
        if publisher:
            item['source']=publisher+' · Google News'
            item['title']=title.removesuffix(' - '+publisher)
        item['description']='मूळ बातमी वाचण्यासाठी प्रकाशकाची लिंक उघडा.'
    stamp=timestamp(item)
    age=time.time()-stamp
    if not stamp or age< -300 or age>7*86400:return None
    return item

@lru_cache(maxsize=64)
def _lock(feed):return Lock()
_cache={}
def _fetch(f,fetch):
    with _lock(f):
        expires,rows=_cache.get(f,(0,[]))
        if time.monotonic()<expires:return rows
        rows=fetch(f)
        if rows: rows=sorted(rows,key=timestamp,reverse=True)
        _cache[f]=(time.monotonic()+(120 if rows else 20),rows)
        return rows

def select_feeds(category,feeds,fetch):
    key=(category or '').casefold().strip()
    allowed={key}
    if key=='maharashtra':allowed={s.lower() for s in LOCAL}
    if key=='nashik':allowed.add('malegaon')
    chosen=[f for f in feeds if not key or f[0].casefold() in allowed]
    rows=[]
    with ThreadPoolExecutor(max_workers=min(18,len(chosen) or 1)) as pool:
        futures=[pool.submit(_fetch,f,fetch) for f in chosen]
        for result in as_completed(futures):
            try:rows.extend(result.result())
            except Exception:continue
    rows.sort(key=lambda r:(-timestamp(r),r['url']))
    found=[];urls=set();titles=set()
    for row in rows:
        title=' '.join(row['title'].casefold().split())
        if row['url'] in urls or title in titles:continue
        urls.add(row['url']);titles.add(title);found.append(row)
    if key:return found
    # Reserve a few early positions for local coverage without changing dates.
    for index,region in [(0,'Maharashtra'),(2,'Nashik'),(4,'Malegaon')]:
        match=next((a for a in found if a['category']==region and time.time()-timestamp(a)<=48*3600),None)
        if match and found.index(match)>index:
            found.remove(match);found.insert(index,match)
    return found

def local_filter(terms, categories):
    if 'Malegaon' in categories:return {'Malegaon'}
    if 'Nashik' in categories:return {'Nashik','Malegaon'}
    specific=categories.intersection(set(LOCAL[3:])|set(TOPICS))
    if specific:return specific
    if 'Maharashtra' in categories:return set(LOCAL)
    return set()
