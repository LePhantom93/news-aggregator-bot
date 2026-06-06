/**
 * Summary Generator - Auto-summarize articles using LLM
 */

import { invokeLLM } from '../_core/llm.js';
import { getDb } from '../db.js';
import { articleCache } from '../../drizzle/schema.ts';
import { eq } from 'drizzle-orm';

/**
 * Generate a concise summary for an article
 */
export async function generateSummary(article, language = 'fa') {
  try {
    const text = article.content || article.description || article.title;

    const prompt =
      language === 'fa'
        ? `این مقاله را در 1-2 جملهٔ کوتاه و روان فارسی خلاصه کن:

"${text}"

فقط خلاصه را بنویس، بدون توضیح اضافی.`
        : `Summarize this article in 1-2 short English sentences:

"${text}"

Only write the summary, no extra explanation.`;

    const response = await invokeLLM({
      messages: [{ role: 'user', content: prompt }],
    });

    return response.choices[0].message.content.trim();
  } catch (error) {
    console.error('[Summary] Error generating summary:', error);
    return null;
  }
}

/**
 * Generate summaries for multiple articles
 */
export async function generateBatchSummaries(articles, language = 'fa') {
  const summaries = [];

  for (const article of articles) {
    const summary = await generateSummary(article, language);
    summaries.push({
      ...article,
      summary: summary || article.description || 'خلاصه‌ای دردسترس نیست',
    });
  }

  return summaries;
}

/**
 * Cache article summary
 */
export async function cacheSummary(article, summary) {
  const db = await getDb();
  if (!db) {
    console.warn('[Summary] Database not available');
    return false;
  }

  try {
    await db.insert(articleCache).values({
      source: article.source,
      title: article.title,
      link: article.link,
      summary: summary,
      content: article.content,
      publishedAt: article.pubDate ? new Date(article.pubDate) : null,
    });
    return true;
  } catch (error) {
    console.error('[Summary] Error caching summary:', error);
    return false;
  }
}

/**
 * Get cached summary
 */
export async function getCachedSummary(articleLink) {
  const db = await getDb();
  if (!db) {
    console.warn('[Summary] Database not available');
    return null;
  }

  try {
    const result = await db
      .select()
      .from(articleCache)
      .where(eq(articleCache.link, articleLink))
      .limit(1);

    return result && result.length > 0 ? result[0].summary : null;
  } catch (error) {
    console.error('[Summary] Error fetching cached summary:', error);
    return null;
  }
}

/**
 * Format article with summary for display
 */
export function formatArticleWithSummary(article) {
  const summary = article.summary || 'خلاصه‌ای دردسترس نیست';
  return `*${article.title}*\n\n📝 ${summary}\n\n📍 ${article.source}`;
}

/**
 * Generate detailed summary for briefing
 */
export async function generateDetailedSummary(articles, topic = 'اخبار روز') {
  try {
    const articlesList = articles
      .slice(0, 10)
      .map((a, i) => `${i + 1}. ${a.title}`)
      .join('\n');

    const prompt = `بر اساس این 10 خبر مهم، یک خلاصهٔ جامع و تحلیلی برای "${topic}" بنویس. 
متن باید:
- به زبان روان و تخصصی فارسی باشد
- شامل تحلیل تأثیر اخبار بر جهان و ایران باشد
- مثل یک تحلیلگر خبره نوشته شده باشد
- 3-5 پاراگراف باشد

اخبار:
${articlesList}`;

    const response = await invokeLLM({
      messages: [{ role: 'user', content: prompt }],
    });

    return response.choices[0].message.content.trim();
  } catch (error) {
    console.error('[Summary] Error generating detailed summary:', error);
    return null;
  }
}
