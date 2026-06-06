"""
News sources configuration for the Telegram news aggregator bot.
Each source contains the RSS feed URL and metadata.
"""

NEWS_SOURCES = {
    "bbc_persian": {
        "name": "بی‌بی‌سی فارسی",
        "url": "https://feeds.bbci.co.uk/persian/rss.xml",
        "language": "fa",
        "emoji": "🔴"
    },
    "radio_zamaneh": {
        "name": "رادیو زمانه",
        "url": "https://www.radiozamaneh.com/feed/",
        "language": "fa",
        "emoji": "📻"
    },
    "voa_persian": {
        "name": "صدای آمریکا فارسی",
        "url": "https://ir.voanews.com/rss/all.xml",
        "language": "fa",
        "emoji": "🗽"
    },
    "dw_persian": {
        "name": "دویچه‌وله فارسی",
        "url": "https://rss.dw.com/xml/rss-fa-all",
        "language": "fa",
        "emoji": "🇩🇪"
    },
    "reuters": {
        "name": "رویترز",
        "url": "https://www.reutersagency.com/feed/?best-topics=world-news&post_type=best",
        "language": "en",
        "emoji": "📰"
    },
    "axios": {
        "name": "آکسیوس",
        "url": "https://www.axios.com/feeds/feed.rss",
        "language": "en",
        "emoji": "⚡"
    },
    "nyt": {
        "name": "نیویورک تایمز",
        "url": "https://rss.nytimes.com/services/xml/rss/nyt/World.xml",
        "language": "en",
        "emoji": "🗽"
    }
}

# Sources that require translation from English to Persian
ENGLISH_SOURCES = ["reuters", "axios", "nyt"]

# Sources that are already in Persian
PERSIAN_SOURCES = ["bbc_persian", "radio_zamaneh", "voa_persian", "dw_persian"]

# Get source name by key
def get_source_name(source_key: str) -> str:
    """Get the Persian name of a news source."""
    return NEWS_SOURCES.get(source_key, {}).get("name", source_key)

# Get all source keys
def get_all_source_keys() -> list:
    """Get all available source keys."""
    return list(NEWS_SOURCES.keys())

# Get all source names
def get_all_source_names() -> list:
    """Get all available source names in Persian."""
    return [NEWS_SOURCES[key]["name"] for key in NEWS_SOURCES.keys()]
