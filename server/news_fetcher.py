"""
News fetcher module for aggregating news from RSS feeds.
Handles fetching, parsing, and storing news articles.
"""

import feedparser
import requests
from datetime import datetime, timedelta
from typing import List, Dict, Optional
import logging

logger = logging.getLogger(__name__)

class NewsArticle:
    """Represents a single news article."""
    
    def __init__(self, title: str, link: str, description: str, source: str, 
                 published_date: datetime, guid: Optional[str] = None):
        self.title = title
        self.link = link
        self.description = description
        self.source = source
        self.published_date = published_date
        self.guid = guid or link
        self.full_text = None
        self.translated_title = None
        self.translated_text = None
    
    def to_dict(self) -> Dict:
        """Convert article to dictionary."""
        return {
            "title": self.title,
            "link": self.link,
            "description": self.description,
            "source": self.source,
            "published_date": self.published_date.isoformat(),
            "guid": self.guid,
            "full_text": self.full_text,
            "translated_title": self.translated_title,
            "translated_text": self.translated_text
        }

class NewsFetcher:
    """Fetches news from RSS feeds."""
    
    def __init__(self, timeout: int = 10):
        self.timeout = timeout
    
    def fetch_feed(self, feed_url: str, source_name: str, max_articles: int = 10) -> List[NewsArticle]:
        """
        Fetch articles from an RSS feed.
        
        Args:
            feed_url: URL of the RSS feed
            source_name: Name of the news source
            max_articles: Maximum number of articles to fetch
            
        Returns:
            List of NewsArticle objects
        """
        try:
            # Set user agent to avoid being blocked
            headers = {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
            }
            response = requests.get(feed_url, timeout=self.timeout, headers=headers)
            response.raise_for_status()
            
            feed = feedparser.parse(response.content)
            articles = []
            
            for entry in feed.entries[:max_articles]:
                try:
                    title = entry.get('title', 'No title')
                    link = entry.get('link', '')
                    description = entry.get('summary', entry.get('description', ''))
                    
                    # Parse published date
                    published_date = datetime.now()
                    if hasattr(entry, 'published_parsed') and entry.published_parsed:
                        published_date = datetime(*entry.published_parsed[:6])
                    elif hasattr(entry, 'updated_parsed') and entry.updated_parsed:
                        published_date = datetime(*entry.updated_parsed[:6])
                    
                    guid = entry.get('id', link)
                    
                    article = NewsArticle(
                        title=title,
                        link=link,
                        description=description,
                        source=source_name,
                        published_date=published_date,
                        guid=guid
                    )
                    articles.append(article)
                    
                except Exception as e:
                    logger.warning(f"Error parsing entry from {source_name}: {e}")
                    continue
            
            logger.info(f"Fetched {len(articles)} articles from {source_name}")
            return articles
            
        except requests.RequestException as e:
            logger.error(f"Error fetching feed from {source_name}: {e}")
            return []
        except Exception as e:
            logger.error(f"Unexpected error fetching feed from {source_name}: {e}")
            return []
    
    def fetch_article_full_text(self, url: str) -> Optional[str]:
        """
        Fetch the full text of an article from its URL.
        Uses a simple approach - extracts text from the page.
        
        Args:
            url: URL of the article
            
        Returns:
            Full article text or None if unable to fetch
        """
        try:
            headers = {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
            }
            response = requests.get(url, timeout=self.timeout, headers=headers)
            response.raise_for_status()
            
            # Simple extraction - in production, use a library like newspaper3k or trafilatura
            # For now, we'll return a placeholder that indicates we need proper extraction
            return response.text[:2000]  # Return first 2000 chars as preview
            
        except Exception as e:
            logger.warning(f"Error fetching full text from {url}: {e}")
            return None
    
    def get_latest_news(self, feeds: Dict[str, str], hours: int = 1, 
                       max_articles_per_source: int = 10) -> List[NewsArticle]:
        """
        Get the latest news from all sources within a specified time period.
        
        Args:
            feeds: Dictionary of source_name -> feed_url
            hours: Number of hours to look back
            max_articles_per_source: Max articles to fetch from each source
            
        Returns:
            List of NewsArticle objects sorted by date (newest first)
        """
        all_articles = []
        cutoff_time = datetime.now() - timedelta(hours=hours)
        
        for source_name, feed_url in feeds.items():
            articles = self.fetch_feed(feed_url, source_name, max_articles_per_source)
            
            # Filter articles from the last N hours
            recent_articles = [
                article for article in articles 
                if article.published_date >= cutoff_time
            ]
            all_articles.extend(recent_articles)
        
        # Sort by date (newest first)
        all_articles.sort(key=lambda x: x.published_date, reverse=True)
        
        return all_articles
