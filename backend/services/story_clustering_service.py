import re
import math
from collections import Counter
from datetime import datetime, timezone


STOPWORDS = {
    "the", "is", "are", "was", "were", "a", "an", "and",
    "or", "of", "to", "in", "on", "for", "with", "by",
    "as", "at", "from", "after", "before", "has", "have",
    "had", "its", "it", "this", "that", "their", "his",
    "her", "they", "he", "she", "who", "what", "when",
    "का", "की", "के", "में", "से", "को", "और", "है",
    "हैं", "था", "थी", "थे", "पर", "एक", "यह", "वह",
    "ने", "भी", "तो", "लिए", "तक", "अपने", "अपनी"
}


def tokenize(value):
    value = str(value or "").lower()
    value = re.sub(r"https?://\S+|www\.\S+", " ", value)
    value = re.sub(r"<[^>]+>", " ", value)
    value = re.sub(r"[^\w\s]", " ", value, flags=re.UNICODE)
    return [
        word for word in value.split()
        if len(word) > 1 and word not in STOPWORDS
    ]


def cosine_similarity(a, b):
    if not a or not b:
        return 0.0

    common = set(a) & set(b)
    dot = sum(a[x] * b[x] for x in common)
    mag_a = math.sqrt(sum(x * x for x in a.values()))
    mag_b = math.sqrt(sum(x * x for x in b.values()))

    return dot / (mag_a * mag_b) if mag_a and mag_b else 0.0


def make_vectors(documents):
    tokens = [tokenize(x) for x in documents]
    df = Counter()

    for words in tokens:
        df.update(set(words))

    total = max(len(tokens), 1)
    vectors = []

    for words in tokens:
        counts = Counter(words)
        vector = {}

        for word, count in counts.items():
            tf = count / len(words) if words else 0
            idf = math.log((1 + total) / (1 + df[word])) + 1
            vector[word] = tf * idf

        vectors.append(vector)

    return vectors


def parse_date(value):
    if not value:
        return None

    if isinstance(value, datetime):
        return value.replace(tzinfo=None)

    try:
        return datetime.fromisoformat(
            str(value).replace("Z", "+00:00")
        ).replace(tzinfo=None)
    except (ValueError, TypeError):
        return None


def calculate_similarity_matrix(articles):
    count = len(articles)

    if not count:
        return []

    titles = [a.get("title", "") or "" for a in articles]
    descriptions = [
        (a.get("title", "") or "") + " " +
        (a.get("description", "") or "")
        for a in articles
    ]

    vectors = make_vectors(titles + descriptions)
    matrix = [[0.0] * count for _ in range(count)]

    for i in range(count):
        matrix[i][i] = 1.0

        for j in range(i + 1, count):
            title_score = cosine_similarity(vectors[i], vectors[j])
            content_score = cosine_similarity(
                vectors[count + i], vectors[count + j]
            )

            score = 0.70 * title_score + 0.30 * content_score

            a, b = articles[i], articles[j]

            # Category compatibility
            cat_a = a.get("category_id")
            cat_b = b.get("category_id")

            if cat_a is not None and cat_b is not None and cat_a != cat_b:
                score *= 0.70

            # Avoid grouping stories far apart in time
            date_a = parse_date(a.get("published_at"))
            date_b = parse_date(b.get("published_at"))

            if date_a and date_b:
                hours = abs((date_a - date_b).total_seconds()) / 3600
                if hours > 72:
                    score = 0.0

            matrix[i][j] = round(score, 4)
            matrix[j][i] = matrix[i][j]

    return matrix


def group_articles_into_stories(articles, threshold=0.36):
    """
    Conservative complete-link grouping.
    Every new article must match every member of a group.
    """
    if not articles:
        return []

    matrix = calculate_similarity_matrix(articles)
    groups = []
    group_indices = []

    for index, article in enumerate(articles):
        best_group_index = None
        best_score = 0.0

        for g_index, members in enumerate(group_indices):
            scores = [matrix[index][member] for member in members]

            # Complete-link: reject weak links
            group_score = min(scores) if scores else 0.0

            if group_score >= threshold and group_score > best_score:
                best_score = group_score
                best_group_index = g_index

        if best_group_index is None:
            groups.append([article])
            group_indices.append([index])
        else:
            groups[best_group_index].append(article)
            group_indices[best_group_index].append(index)

    return [
        group for group in groups if len(group) >= 2
    ]


def group_articles_with_scores(articles, threshold=0.40):
    """Return conservative story groups with their actual weakest pair score."""
    if not articles:
        return []

    matrix = calculate_similarity_matrix(articles)
    groups = []
    group_indices = []

    for index, article in enumerate(articles):
        best_group_index = None
        best_score = 0.0

        for g_index, members in enumerate(group_indices):
            group_score = min(matrix[index][member] for member in members)

            if group_score >= threshold and group_score > best_score:
                best_score = group_score
                best_group_index = g_index

        if best_group_index is None:
            groups.append([article])
            group_indices.append([index])
        else:
            groups[best_group_index].append(article)
            group_indices[best_group_index].append(index)

    results = []

    for group, indices in zip(groups, group_indices):
        if len(group) < 2:
            continue

        pair_scores = [
            matrix[indices[i]][indices[j]]
            for i in range(len(indices))
            for j in range(i + 1, len(indices))
        ]

        results.append((group, round(min(pair_scores), 4)))

    return results
