/**
 * Favorites Manager - Handle user's saved articles
 */

import { getDb } from '../db.js';
import { favorites } from '../../drizzle/schema.ts';
import { eq, and } from 'drizzle-orm';

/**
 * Save an article to favorites
 */
export async function saveFavorite(telegramUserId, article) {
  const db = await getDb();
  if (!db) {
    console.warn('[Favorites] Database not available');
    return false;
  }

  try {
    await db.insert(favorites).values({
      telegramUserId: String(telegramUserId),
      articleTitle: article.title,
      articleLink: article.link,
      articleSource: article.source,
      articleSummary: article.summary || null,
    });
    return true;
  } catch (error) {
    console.error('[Favorites] Error saving favorite:', error);
    return false;
  }
}

/**
 * Remove an article from favorites
 */
export async function removeFavorite(telegramUserId, articleLink) {
  const db = await getDb();
  if (!db) {
    console.warn('[Favorites] Database not available');
    return false;
  }

  try {
    await db
      .delete(favorites)
      .where(
        and(
          eq(favorites.telegramUserId, String(telegramUserId)),
          eq(favorites.articleLink, articleLink)
        )
      );
    return true;
  } catch (error) {
    console.error('[Favorites] Error removing favorite:', error);
    return false;
  }
}

/**
 * Get all favorites for a user
 */
export async function getUserFavorites(telegramUserId) {
  const db = await getDb();
  if (!db) {
    console.warn('[Favorites] Database not available');
    return [];
  }

  try {
    const result = await db
      .select()
      .from(favorites)
      .where(eq(favorites.telegramUserId, String(telegramUserId)))
      .orderBy((f) => f.savedAt);

    return result || [];
  } catch (error) {
    console.error('[Favorites] Error fetching favorites:', error);
    return [];
  }
}

/**
 * Check if an article is favorited
 */
export async function isFavorited(telegramUserId, articleLink) {
  const db = await getDb();
  if (!db) {
    console.warn('[Favorites] Database not available');
    return false;
  }

  try {
    const result = await db
      .select()
      .from(favorites)
      .where(
        and(
          eq(favorites.telegramUserId, String(telegramUserId)),
          eq(favorites.articleLink, articleLink)
        )
      )
      .limit(1);

    return result && result.length > 0;
  } catch (error) {
    console.error('[Favorites] Error checking favorite:', error);
    return false;
  }
}

/**
 * Format favorites for display
 */
export function formatFavoritesForDisplay(favs) {
  if (!favs || favs.length === 0) {
    return '❌ هنوز هیچ مقاله‌ای را ذخیره نکرده‌اید.';
  }

  let text = `⭐ *مقالات ذخیره‌شده شما* (${favs.length})\n\n`;

  favs.forEach((fav, index) => {
    text += `${index + 1}. *${fav.articleTitle}*\n`;
    text += `   📍 ${fav.articleSource}\n`;
    text += `   💾 ذخیره شده: ${new Date(fav.savedAt).toLocaleDateString('fa-IR')}\n\n`;
  });

  return text;
}
