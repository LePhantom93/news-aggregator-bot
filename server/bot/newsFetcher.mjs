/**
 * News fetcher module for aggregating news from RSS feeds
 * Handles fetching, parsing, and storing news articles
 */

import axios from 'axios';
import FeedParser from 'feedparser';
import { Readable } from 'stream';

export class NewsArticle {
  constructor(title, link, description, source, publishedDate, guid = null) {
    this.title = title;
    this.link = link;
    this.description = description;
    this.source = source;
    this.publishedDate = publishedDate;
    this.guid = guid || link;
    this.fullText = null;
    this.translatedTitle = null;
    this.translatedText = null;
  }

  toJSON() {
    return {
      title: this.title,
      link: this.link,
      description: this.description,
      source: this.source,
      publishedDate: this.publishedDate.toISOString(),
      guid: this.guid,
      fullText: this.fullText,
      translatedTitle: this.translatedTitle,
      translatedText: this.translatedText,
    };
  }
}

export class NewsFetcher {
  constructor(timeout = 10000) {
    this.timeout = timeout;
  }

  /**
   * Fetch articles from an RSS feed
   * @param {string} feedUrl - URL of the RSS feed
   * @param {string} sourceName - Name of the news source
   * @param {number} maxArticles - Maximum number of articles to fetch
   * @returns {Promise<NewsArticle[]>} List of NewsArticle objects
   */
  async fetchFeed(feedUrl, sourceName, maxArticles = 10) {
    try {
      const response = await axios.get(feedUrl, {
        timeout: this.timeout,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        },
      });

      const articles = [];
      const parser = new FeedParser();

      return new Promise((resolve, reject) => {
        const stream = Readable.from([response.data]);

        stream.pipe(parser);

        parser.on('readable', function () {
          let item;
          while ((item = this.read())) {
            if (articles.length >= maxArticles) break;

            try {
              const title = item.title || 'بدون عنوان';
              const link = item.link || '';
              const description = item.description || item.summary || '';
              const guid = item.guid || link;

              let publishedDate = new Date();
              if (item.pubdate) {
                publishedDate = new Date(item.pubdate);
              } else if (item.date) {
                publishedDate = new Date(item.date);
              }

              const article = new NewsArticle(
                title,
                link,
                description,
                sourceName,
                publishedDate,
                guid
              );

              articles.push(article);
            } catch (error) {
              console.warn(`Error parsing entry from ${sourceName}:`, error.message);
            }
          }
        });

        parser.on('end', () => {
          console.log(`Fetched ${articles.length} articles from ${sourceName}`);
          resolve(articles);
        });

        parser.on('error', (error) => {
          console.error(`Error parsing feed from ${sourceName}:`, error.message);
          resolve(articles); // Return partial results if available
        });
      });
    } catch (error) {
      console.error(`Error fetching feed from ${sourceName}:`, error.message);
      return [];
    }
  }

  /**
   * Get the latest news from all sources within a specified time period
   * @param {Object} feeds - Dictionary of source_name -> feed_url
   * @param {number} hours - Number of hours to look back
   * @param {number} maxArticlesPerSource - Max articles to fetch from each source
   * @returns {Promise<NewsArticle[]>} List of NewsArticle objects sorted by date
   */
  async getLatestNews(feeds, hours = 1, maxArticlesPerSource = 10) {
    const allArticles = [];
    const cutoffTime = new Date(Date.now() - hours * 60 * 60 * 1000);

    // Fetch from all sources in parallel
    const fetchPromises = Object.entries(feeds).map(([sourceName, feedUrl]) =>
      this.fetchFeed(feedUrl, sourceName, maxArticlesPerSource)
    );

    const results = await Promise.all(fetchPromises);

    // Combine and filter articles
    for (const articles of results) {
      for (const article of articles) {
        if (article.publishedDate >= cutoffTime) {
          allArticles.push(article);
        }
      }
    }

    // Sort by date (newest first)
    allArticles.sort((a, b) => b.publishedDate - a.publishedDate);

    return allArticles;
  }

  /**
   * Fetch the full text of an article from its URL
   * @param {string} url - URL of the article
   * @returns {Promise<string|null>} Full article text or null if error
   */
  async fetchArticleFullText(url) {
    try {
      const response = await axios.get(url, {
        timeout: this.timeout,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        },
      });

      // Simple extraction - return first 2000 chars as preview
      // In production, use a library like cheerio for better extraction
      return response.data.substring(0, 2000);
    } catch (error) {
      console.warn(`Error fetching full text from ${url}:`, error.message);
      return null;
    }
  }
}
