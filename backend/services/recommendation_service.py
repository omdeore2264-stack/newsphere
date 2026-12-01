from collections import Counter


def recommend_news(articles, preferred_categories):
    if not articles:
        return []

    preferences = {
        category.lower()
        for category in preferred_categories
    }

    def calculate_score(article):
        category = str(article.get("category", "")).lower()
        title = str(article.get("title", "")).lower()
        description = str(article.get("description", "")).lower()

        score = 0

        if category in preferences:
            score += 100

        for preferred in preferences:
            if preferred in title:
                score += 15
            if preferred in description:
                score += 5

        return score

    ranked_articles = sorted(
        articles,
        key=calculate_score,
        reverse=True
    )

    return ranked_articles
