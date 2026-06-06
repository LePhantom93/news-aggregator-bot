/**
 * Telegram Bot Extensions - New features for favorites, search, and briefing
 * Import these functions into telegramBot.mjs
 */

import { saveFavorite, removeFavorite, getUserFavorites, isFavorited, formatFavoritesForDisplay } from './favoritesManager.mjs';
import { searchArticles, saveSearchQuery, formatSearchResults } from './searchManager.mjs';
import { generateSummary, formatArticleWithSummary } from './summaryGenerator.mjs';
import { generateDailyBriefing, generatePoliticalAnalysis, formatBriefing } from './briefingGenerator.mjs';
import { Markup } from 'telegraf';

/**
 * Handle /search command
 */
export async function handleSearch(ctx) {
  const userId = ctx.from.id;
  const query = ctx.message.text.replace('/search ', '').trim();

  if (!query) {
    await ctx.reply('لطفاً کلمات کلیدی جستجو را وارد کنید:\n\n/search ایران\n/search اقتصاد');
    return;
  }

  try {
    await ctx.reply('🔍 در حال جستجو...');
    const results = await searchArticles(query);
    await saveSearchQuery(userId, query, results.length);

    const formattedResults = formatSearchResults(results, query);
    
    const keyboard = Markup.inlineKeyboard([
      [Markup.button.callback('🔙 بازگشت', 'back_to_sources')],
    ]);

    await ctx.reply(formattedResults, {
      parse_mode: 'Markdown',
      ...keyboard,
    });
  } catch (error) {
    console.error('[Bot] Error searching:', error);
    await ctx.reply('❌ خطا در جستجو');
  }
}

/**
 * Handle /favorites command
 */
export async function handleFavorites(ctx) {
  const userId = ctx.from.id;

  try {
    const favorites = await getUserFavorites(userId);
    const formattedFavorites = formatFavoritesForDisplay(favorites);

    const keyboard = Markup.inlineKeyboard([
      [Markup.button.callback('🔙 بازگشت', 'back_to_sources')],
    ]);

    await ctx.reply(formattedFavorites, {
      parse_mode: 'Markdown',
      ...keyboard,
    });
  } catch (error) {
    console.error('[Bot] Error fetching favorites:', error);
    await ctx.reply('❌ خطا در دریافت مورد علاقه‌ها');
  }
}

/**
 * Handle /briefing command
 */
export async function handleBriefing(ctx) {
  const userId = ctx.from.id;

  try {
    await ctx.reply('📺 در حال تهیهٔ مشروح اخبار...');

    const briefing = await generateDailyBriefing();
    if (!briefing) {
      await ctx.reply('❌ متأسفانه نتوانستیم مشروح اخبار را تهیه کنیم.');
      return;
    }

    const politicalAnalysis = await generatePoliticalAnalysis(
      briefing.articles || []
    );
    const formattedBriefing = formatBriefing(briefing.text, politicalAnalysis);

    const keyboard = Markup.inlineKeyboard([
      [Markup.button.callback('🔙 بازگشت', 'back_to_sources')],
    ]);

    // Split if too long
    if (formattedBriefing.length > 3500) {
      const parts = formattedBriefing.split('═'.repeat(40));
      for (const part of parts) {
        if (part.trim()) {
          await ctx.reply(part.trim(), {
            parse_mode: 'Markdown',
            ...keyboard,
          });
        }
      }
    } else {
      await ctx.reply(formattedBriefing, {
        parse_mode: 'Markdown',
        ...keyboard,
      });
    }
  } catch (error) {
    console.error('[Bot] Error generating briefing:', error);
    await ctx.reply('❌ خطا در تهیهٔ مشروح اخبار');
  }
}

/**
 * Handle favorite toggle
 */
export async function handleToggleFavorite(ctx) {
  const userId = ctx.from.id;
  const data = ctx.match[0];
  const [, articleLink] = data.split('_');

  try {
    const isFav = await isFavorited(userId, articleLink);

    if (isFav) {
      await removeFavorite(userId, articleLink);
      await ctx.answerCbQuery('✅ از مورد علاقه‌ها حذف شد');
    } else {
      await saveFavorite(userId, { link: articleLink });
      await ctx.answerCbQuery('⭐ به مورد علاقه‌ها اضافه شد');
    }
  } catch (error) {
    console.error('[Bot] Error toggling favorite:', error);
    await ctx.answerCbQuery('❌ خطا');
  }
}

/**
 * Handle summary display
 */
export async function handleShowSummary(ctx) {
  const data = ctx.match[0];
  const [, articleIndex] = data.split('_');

  try {
    const summary = await generateSummary(
      this.currentArticles[parseInt(articleIndex)]
    );
    await ctx.reply(summary, { parse_mode: 'Markdown' });
  } catch (error) {
    console.error('[Bot] Error showing summary:', error);
    await ctx.reply('❌ خطا در نمایش خلاصه');
  }
}

/**
 * Handle text messages for search
 */
export async function handleTextMessage(ctx) {
  const text = ctx.message.text;

  // If it starts with / it's a command, skip
  if (text.startsWith('/')) return;

  // Auto-search if message looks like a search query
  if (text.length > 2 && text.length < 50) {
    await handleSearch.call(this, { ...ctx, message: { text: `/search ${text}` } });
  }
}

export default {
  handleSearch,
  handleFavorites,
  handleBriefing,
  handleToggleFavorite,
  handleShowSummary,
  handleTextMessage,
};
