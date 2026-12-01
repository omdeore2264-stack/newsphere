def search_articles(articles, query, category=None):
    term = query.strip().casefold()

    if not term:
        return []

    results = []

    for article in articles:
        title = str(article.get("title") or "")
        description = str(article.get("description") or "")
        article_category = str(article.get("category") or "")

        if category and article_category.casefold() != category.strip().casefold():
            continue

        searchable_text = f"{title} {description}".casefold()

        if term in searchable_text:
            results.append(article)

    return results
