/**
 * Search Manager - Handle article search and filtering
 */

import { newsFetcher } from './newsFetcher.mjs';
import { getDb } from '../db.js';
import { searchHistory } from '../../drizzle/schema.ts';
import { invokeLLM } from '../_core/llm.js';

/**
 * Search articles by keywords
 */
export async function searchArticles(query, source = null) {
  try {
    // Fetch all articles from the specified source or all sources
    let articles = [];

    if (source) {
      articles = await newsFetcher.fetchArticles(source, 20);
    } else {
      // Fetch from all sources
      const sources = ['bbc_persian', 'dw_persian', 'nyt', 'bbc_world', 'guardian', 'cnn'];
      for (const src of sources) {
        const srcArticles = await newsFetcher.fetchArticles(src, 5);
        articles = articles.concat(srcArticles);
      }
    }

    // Filter articles by keyword
    const keywords = query.toLowerCase().split(' ');
    const filtered = articles.filter((article) => {
      const titleLower = article.title.toLowerCase();
      return keywords.some((keyword) => titleLower.includes(keyword));
    });

    return filtered.slice(0, 10); // Return top 10 results
  } catch (error) {
    console.error('[Search] Error searching articles:', error);
    return [];
  }
}

/**
 * Save search query to history
 */
export async function saveSearchQuery(telegramUserId, query, resultsCount) {
  const db = await getDb();
  if (!db) {
    console.warn('[Search] Database not available');
    return false;
  }

  try {
    await db.insert(searchHistory).values({
      telegramUserId: String(telegramUserId),
      query,
      resultsCount,
    });
    return true;
  } catch (error) {
    console.error('[Search] Error saving search query:', error);
    return false;
  }
}

/**
 * Get search suggestions based on user's search history
 */
export async function getSearchSuggestions(telegramUserId) {
  const db = await getDb();
  if (!db) {
    console.warn('[Search] Database not available');
    return [];
  }

  try {
    const result = await db
      .select()
      .from(searchHistory)
      .where(eq(searchHistory.telegramUserId, String(telegramUserId)))
      .orderBy((sh) => sh.searchedAt)
      .limit(5);

    return result ? result.map((r) => r.query) : [];
  } catch (error) {
    console.error('[Search] Error fetching search suggestions:', error);
    return [];
  }
}

/**
 * Format search results for display
 */
export function formatSearchResults(results, query) {
  if (!results || results.length === 0) {
    return `❌ نتیجه‌ای برای "*${query}*" پیدا نشد.`;
  }

  let text = `🔍 *نتایج جستجو برای: "${query}"* (${results.length})\n\n`;

  results.forEach((article, index) => {
    text += `${index + 1}. *${article.title}*\n`;
    text += `   📍 ${article.source}\n\n`;
  });

  return text;
}

/**
 * Advanced search with AI-powered filtering
 */
export async function advancedSearch(query, filters = {}) {
  try {
    let articles = await searchArticles(query, filters.source);

    // Filter by date if specified
    if (filters.dateRange) {
      const now = new Date();
      const daysAgo = new Date(now.getTime() - filters.dateRange * 24 * 60 * 60 * 1000);

      articles = articles.filter((article) => {
        const pubDate = new Date(article.pubDate || article.published);
        return pubDate >= daysAgo;
      });
    }

    // Use AI to rank results by relevance
    if (articles.length > 0) {
      const prompt = `رتبه‌بندی این مقالات بر اساس ارتباط با جستجوی "${query}" (از 1 تا 10):
${articles.map((a, i) => `${i + 1}. ${a.title}`).join('\n')}

فقط شماره‌های مقالات را به ترتیب اهمیت برگردان.`;

      const response = await invokeLLM({
        messages: [{ role: 'user', content: prompt }],
      });

      // Parse the response and reorder articles
      const order = response.choices[0].message.content
        .match(/\d+/g)
        .map((n) => parseInt(n) - 1);

      articles = order.map((idx) => articles[idx]).filter((a) => a);
    }

    return articles;
  } catch (error) {
    console.error('[Search] Error in advanced search:', error);
    return [];
  }
}
