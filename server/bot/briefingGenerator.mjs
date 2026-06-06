/**
 * Briefing Generator - Comprehensive news briefing with expert analysis
 */

import { newsFetcher } from './newsFetcher.mjs';
import { invokeLLM } from '../_core/llm.js';

/**
 * Generate comprehensive news briefing for the day
 */
export async function generateDailyBriefing() {
  try {
    console.log('[Briefing] Generating daily briefing...');

    // Fetch latest news from all sources
    const sources = ['bbc_persian', 'dw_persian', 'nyt', 'bbc_world', 'guardian', 'cnn'];
    let allArticles = [];

    for (const source of sources) {
      try {
        const articles = await newsFetcher.fetchArticles(source, 3);
        allArticles = allArticles.concat(articles);
      } catch (error) {
        console.warn(`[Briefing] Error fetching from ${source}:`, error.message);
      }
    }

    if (allArticles.length === 0) {
      return null;
    }

    // Remove duplicates
    const uniqueArticles = Array.from(
      new Map(allArticles.map((item) => [item.title, item])).values()
    ).slice(0, 15);

    // Generate comprehensive analysis
    const briefing = await generateBriefingAnalysis(uniqueArticles);

    return briefing;
  } catch (error) {
    console.error('[Briefing] Error generating briefing:', error);
    return null;
  }
}

/**
 * Generate briefing analysis with expert commentary
 */
export async function generateBriefingAnalysis(articles) {
  try {
    const articlesList = articles
      .map(
        (a, i) =>
          `${i + 1}. ${a.title} (منبع: ${a.source})`
      )
      .join('\n');

    const prompt = `تو یک تحلیلگر خبره و باتجربهٔ بین‌المللی هستی. بر اساس این اخبار مهم روز، یک مشروح و تحلیل جامع بنویس:

اخبار روز:
${articlesList}

لطفاً:
1. اخبار را به صورت تفصیلی و روان فارسی توضیح بده
2. تأثیر هر خبر را بر جهان و ایران تحلیل کن
3. ارتباط میان اخبار را نشان بده
4. پیش‌بینی‌های احتمالی را بیان کن
5. نقطه‌نظر یک تحلیلگر خبره را بیان کن

متن باید:
- 5-8 پاراگراف باشد
- به زبان تخصصی و روان فارسی نوشته شود
- شامل نقل‌قول‌های فرضی از متخصصان باشد
- ساختار منطقی داشته باشد`;

    const response = await invokeLLM({
      messages: [{ role: 'user', content: prompt }],
    });

    return response.choices[0].message.content.trim();
  } catch (error) {
    console.error('[Briefing] Error generating analysis:', error);
    return null;
  }
}

/**
 * Generate political analysis for briefing
 */
export async function generatePoliticalAnalysis(articles) {
  try {
    const articlesList = articles
      .map((a, i) => `${i + 1}. ${a.title}`)
      .join('\n');

    const prompt = `بر اساس این اخبار، دو تحلیل سیاسی متضاد بنویس:

اخبار:
${articlesList}

1️⃣ تحلیل از دیدگاه محافظه‌کار (راست):
- چگونه این اخبار نظم جهانی را تهدید می‌کند
- نقش ایران و قدرت‌های بزرگ
- توصیه‌های سیاسی

2️⃣ تحلیل از دیدگاه مارکسیستی (چپ):
- چگونه این اخبار نتیجهٔ تضادهای سرمایه‌داری است
- نقش امپریالیسم و استثمار
- جایگاه مردم و طبقات کارگر

هر تحلیل باید 2-3 پاراگراف باشد.`;

    const response = await invokeLLM({
      messages: [{ role: 'user', content: prompt }],
    });

    const text = response.choices[0].message.content.trim();

    // Parse the response to separate the two analyses
    const parts = text.split(/1️⃣|2️⃣/);
    return {
      conservative: parts[1] ? parts[1].trim() : text,
      marxist: parts[2] ? parts[2].trim() : text,
    };
  } catch (error) {
    console.error('[Briefing] Error generating political analysis:', error);
    return {
      conservative: 'تحلیل دردسترس نیست',
      marxist: 'تحلیل دردسترس نیست',
    };
  }
}

/**
 * Format briefing for Telegram
 */
export function formatBriefing(briefingText, politicalAnalysis = null) {
  let text = `📺 *مشروح اخبار روز*\n`;
  text += `${'═'.repeat(40)}\n\n`;
  text += `${briefingText}\n\n`;

  if (politicalAnalysis) {
    text += `${'═'.repeat(40)}\n\n`;
    text += `🔴 *تحلیل محافظه‌کار (راست)*\n\n`;
    text += `${politicalAnalysis.conservative}\n\n`;

    text += `${'═'.repeat(40)}\n\n`;
    text += `🔴 *تحلیل مارکسیستی (چپ)*\n\n`;
    text += `${politicalAnalysis.marxist}`;
  }

  // Truncate if too long
  if (text.length > 3500) {
    text = text.substring(0, 3500) + '\n\n... (متن کامل بسیار طولانی است)';
  }

  return text;
}

/**
 * Generate audio narration for briefing (optional)
 */
export async function generateAudioNarration(briefingText) {
  try {
    // This would integrate with a text-to-speech service
    // For now, just return the text
    console.log('[Briefing] Audio narration feature (placeholder)');
    return null;
  } catch (error) {
    console.error('[Briefing] Error generating audio:', error);
    return null;
  }
}
