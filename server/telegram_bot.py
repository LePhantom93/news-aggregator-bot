"""
Main Telegram bot implementation.
Handles all user interactions, news fetching, and message sending.
"""

import os
import logging
from typing import Optional, List, Dict
from datetime import datetime
import json

from telegram import Update, InlineKeyboardButton, InlineKeyboardMarkup, ParseMode
from telegram.ext import (
    Application, CommandHandler, CallbackQueryHandler, ContextTypes, ConversationHandler
)

from news_sources import NEWS_SOURCES, ENGLISH_SOURCES, get_all_source_keys, get_source_name
from news_fetcher import NewsFetcher, NewsArticle
from llm_service import LLMService

# Set up logging
logging.basicConfig(
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    level=logging.INFO
)
logger = logging.getLogger(__name__)

# States for conversation
SELECT_SOURCE = 1

class NewsAggregatorBot:
    """Main Telegram bot for news aggregation."""
    
    def __init__(self):
        self.token = os.getenv("TELEGRAM_BOT_TOKEN", "")
        self.fetcher = NewsFetcher()
        self.llm = LLMService()
        self.app = None
        
        # Store articles in memory (in production, use database)
        self.articles_cache: Dict[str, List[NewsArticle]] = {}
        self.user_selections: Dict[int, str] = {}  # user_id -> selected_source
    
    async def start(self, update: Update, context: ContextTypes.DEFAULT_TYPE) -> int:
        """
        Handle /start command with welcome message and source selection.
        """
        user_id = update.effective_user.id
        
        welcome_text = """🌍 *خوش آمدید به بات اخبار سیاسی*

تقدیم به امیر آقا خان تأملی

این بات برای شما اخبار سیاسی از منابع معتبر جهانی را جمع‌آوری می‌کند و آن‌ها را به فارسی ارائه می‌دهد.

لطفاً یک منبع خبری را انتخاب کنید:"""
        
        # Create inline buttons for source selection
        keyboard = []
        sources = get_all_source_keys()
        
        for i in range(0, len(sources), 2):
            row = []
            source_key = sources[i]
            source_name = NEWS_SOURCES[source_key]["name"]
            emoji = NEWS_SOURCES[source_key]["emoji"]
            row.append(InlineKeyboardButton(
                f"{emoji} {source_name}",
                callback_data=f"source_{source_key}"
            ))
            
            if i + 1 < len(sources):
                source_key = sources[i + 1]
                source_name = NEWS_SOURCES[source_key]["name"]
                emoji = NEWS_SOURCES[source_key]["emoji"]
                row.append(InlineKeyboardButton(
                    f"{emoji} {source_name}",
                    callback_data=f"source_{source_key}"
                ))
            
            keyboard.append(row)
        
        # Add latest news button
        keyboard.append([InlineKeyboardButton(
            "📰 جدیدترین اخبار (آخرین 1 ساعت)",
            callback_data="latest_news"
        )])
        
        reply_markup = InlineKeyboardMarkup(keyboard)
        
        await update.message.reply_text(
            welcome_text,
            reply_markup=reply_markup,
            parse_mode=ParseMode.MARKDOWN
        )
        
        return SELECT_SOURCE
    
    async def source_selected(self, update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
        """
        Handle source selection callback.
        """
        query = update.callback_query
        user_id = query.from_user.id
        
        # Extract source key from callback data
        callback_data = query.data
        
        if callback_data == "latest_news":
            await self.show_latest_news(query, context)
            return
        
        source_key = callback_data.replace("source_", "")
        
        if source_key not in NEWS_SOURCES:
            await query.answer("منبع نامعتبر")
            return
        
        # Store user selection
        self.user_selections[user_id] = source_key
        
        # Fetch articles from selected source
        source_name = NEWS_SOURCES[source_key]["name"]
        feed_url = NEWS_SOURCES[source_key]["url"]
        
        await query.answer(f"در حال دریافت اخبار از {source_name}...")
        
        # Fetch articles
        articles = self.fetcher.fetch_feed(feed_url, source_name, max_articles=10)
        
        if not articles:
            await query.edit_message_text(
                f"❌ متأسفانه نتوانستیم اخبار از {source_name} را دریافت کنیم.\n\nلطفاً بعداً دوباره تلاش کنید."
            )
            return
        
        # Store articles in cache
        self.articles_cache[user_id] = articles
        
        # Display articles
        await self.display_articles(query, user_id, articles, source_name)
    
    async def display_articles(self, query, user_id: int, articles: List[NewsArticle], 
                              source_name: str) -> None:
        """
        Display articles with action buttons.
        """
        if not articles:
            await query.edit_message_text("هیچ خبری یافت نشد.")
            return
        
        # Create message with first article
        message_text = f"📰 *اخبار از {source_name}*\n\n"
        message_text += "=" * 40 + "\n\n"
        
        for idx, article in enumerate(articles[:10], 1):
            # Translate title if needed
            title = article.title
            if NEWS_SOURCES.get(self.user_selections.get(user_id), {}).get("language") == "en":
                translated_title = self.llm.translate_to_persian(article.title)
                if translated_title:
                    title = translated_title
                    article.translated_title = translated_title
            
            message_text += f"{idx}. {title}\n\n"
        
        # Create buttons for each article
        keyboard = []
        for idx, article in enumerate(articles[:5], 1):  # Show buttons for first 5
            row = [
                InlineKeyboardButton(f"📄 متن {idx}", callback_data=f"text_{user_id}_{idx-1}"),
                InlineKeyboardButton(f"🔍 تحلیل {idx}", callback_data=f"analysis_{user_id}_{idx-1}")
            ]
            keyboard.append(row)
        
        # Add back button
        keyboard.append([InlineKeyboardButton("🔙 بازگشت", callback_data="back_to_sources")])
        
        reply_markup = InlineKeyboardMarkup(keyboard)
        
        await query.edit_message_text(
            message_text,
            reply_markup=reply_markup,
            parse_mode=ParseMode.MARKDOWN
        )
    
    async def show_article_text(self, update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
        """
        Show full article text.
        """
        query = update.callback_query
        user_id = query.from_user.id
        
        # Parse callback data
        parts = query.data.split("_")
        article_idx = int(parts[2])
        
        articles = self.articles_cache.get(user_id, [])
        if article_idx >= len(articles):
            await query.answer("خبری یافت نشد")
            return
        
        article = articles[article_idx]
        
        # Translate if needed
        text = article.description
        if article.translated_text:
            text = article.translated_text
        elif NEWS_SOURCES.get(self.user_selections.get(user_id), {}).get("language") == "en":
            translated = self.llm.translate_to_persian(article.description)
            if translated:
                text = translated
                article.translated_text = translated
        
        # Truncate if too long
        if len(text) > 4000:
            text = text[:4000] + "\n\n... (متن کامل در وبسایت منبع)"
        
        message_text = f"📰 *{article.title}*\n\n{text}\n\n"
        message_text += f"🔗 [منبع اصلی]({article.link})"
        
        keyboard = [[InlineKeyboardButton("🔙 بازگشت", callback_data="back_to_articles")]]
        reply_markup = InlineKeyboardMarkup(keyboard)
        
        await query.edit_message_text(
            message_text,
            reply_markup=reply_markup,
            parse_mode=ParseMode.MARKDOWN
        )
    
    async def show_analysis(self, update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
        """
        Show dual political analysis for an article.
        """
        query = update.callback_query
        user_id = query.from_user.id
        
        # Parse callback data
        parts = query.data.split("_")
        article_idx = int(parts[2])
        
        articles = self.articles_cache.get(user_id, [])
        if article_idx >= len(articles):
            await query.answer("خبری یافت نشد")
            return
        
        article = articles[article_idx]
        
        await query.answer("در حال تحلیل خبر...")
        
        # Get article text
        text = article.description
        if article.translated_text:
            text = article.translated_text
        elif NEWS_SOURCES.get(self.user_selections.get(user_id), {}).get("language") == "en":
            translated = self.llm.translate_to_persian(article.description)
            if translated:
                text = translated
        
        # Generate analysis
        analysis = self.llm.analyze_news_dual_perspective(article.title, text)
        
        if not analysis:
            await query.edit_message_text("متأسفانه نتوانستیم تحلیل را تهیه کنیم.")
            return
        
        message_text = f"🔍 *تحلیل سیاسی: {article.title}*\n\n"
        message_text += "=" * 40 + "\n\n"
        
        message_text += "🔴 *دیدگاه محافظه‌کار (راست)*\n\n"
        message_text += analysis["conservative"][:2000] + "\n\n"
        
        message_text += "=" * 40 + "\n\n"
        
        message_text += "🔴 *دیدگاه مارکسیستی (چپ)*\n\n"
        message_text += analysis["marxist"][:2000]
        
        # Truncate if too long
        if len(message_text) > 4000:
            message_text = message_text[:4000] + "\n\n... (متن کامل بسیار طولانی است)"
        
        keyboard = [[InlineKeyboardButton("🔙 بازگشت", callback_data="back_to_articles")]]
        reply_markup = InlineKeyboardMarkup(keyboard)
        
        await query.edit_message_text(
            message_text,
            reply_markup=reply_markup,
            parse_mode=ParseMode.MARKDOWN
        )
    
    async def show_latest_news(self, query, context: ContextTypes.DEFAULT_TYPE) -> None:
        """
        Show latest news from all sources in the last hour.
        """
        await query.answer("در حال دریافت جدیدترین اخبار...")
        
        # Build feeds dictionary
        feeds = {NEWS_SOURCES[key]["name"]: NEWS_SOURCES[key]["url"] 
                for key in NEWS_SOURCES.keys()}
        
        # Get latest news
        articles = self.fetcher.get_latest_news(feeds, hours=1, max_articles_per_source=3)
        
        if not articles:
            await query.edit_message_text("هیچ خبری در آخرین ساعت یافت نشد.")
            return
        
        # Store in cache
        user_id = query.from_user.id
        self.articles_cache[user_id] = articles
        
        message_text = "📰 *جدیدترین اخبار (آخرین 1 ساعت)*\n\n"
        message_text += "=" * 40 + "\n\n"
        
        for idx, article in enumerate(articles[:10], 1):
            # Translate if needed
            title = article.title
            if article.source in ["رویترز", "آکسیوس", "نیویورک تایمز"]:
                translated_title = self.llm.translate_to_persian(article.title)
                if translated_title:
                    title = translated_title
            
            message_text += f"{idx}. {title}\n"
            message_text += f"   📍 {article.source}\n\n"
        
        keyboard = [[InlineKeyboardButton("🔙 بازگشت", callback_data="back_to_sources")]]
        reply_markup = InlineKeyboardMarkup(keyboard)
        
        await query.edit_message_text(
            message_text,
            reply_markup=reply_markup,
            parse_mode=ParseMode.MARKDOWN
        )
    
    async def back_to_sources(self, update: Update, context: ContextTypes.DEFAULT_TYPE) -> int:
        """
        Go back to source selection.
        """
        query = update.callback_query
        
        welcome_text = "🔙 بازگشت به انتخاب منبع\n\nلطفاً یک منبع خبری را انتخاب کنید:"
        
        # Create inline buttons for source selection
        keyboard = []
        sources = get_all_source_keys()
        
        for i in range(0, len(sources), 2):
            row = []
            source_key = sources[i]
            source_name = NEWS_SOURCES[source_key]["name"]
            emoji = NEWS_SOURCES[source_key]["emoji"]
            row.append(InlineKeyboardButton(
                f"{emoji} {source_name}",
                callback_data=f"source_{source_key}"
            ))
            
            if i + 1 < len(sources):
                source_key = sources[i + 1]
                source_name = NEWS_SOURCES[source_key]["name"]
                emoji = NEWS_SOURCES[source_key]["emoji"]
                row.append(InlineKeyboardButton(
                    f"{emoji} {source_name}",
                    callback_data=f"source_{source_key}"
                ))
            
            keyboard.append(row)
        
        # Add latest news button
        keyboard.append([InlineKeyboardButton(
            "📰 جدیدترین اخبار (آخرین 1 ساعت)",
            callback_data="latest_news"
        )])
        
        reply_markup = InlineKeyboardMarkup(keyboard)
        
        await query.edit_message_text(
            welcome_text,
            reply_markup=reply_markup,
            parse_mode=ParseMode.MARKDOWN
        )
        
        return SELECT_SOURCE
    
    async def back_to_articles(self, update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
        """
        Go back to articles list.
        """
        query = update.callback_query
        user_id = query.from_user.id
        
        articles = self.articles_cache.get(user_id, [])
        if not articles:
            await query.answer("لیست اخبار یافت نشد")
            return
        
        # Get source name from first article
        source_name = articles[0].source
        
        await self.display_articles(query, user_id, articles, source_name)
    
    async def setup(self) -> None:
        """
        Set up the bot application and handlers.
        """
        if not self.token:
            raise ValueError("TELEGRAM_BOT_TOKEN environment variable not set")
        
        self.app = Application.builder().token(self.token).build()
        
        # Add handlers
        self.app.add_handler(CommandHandler("start", self.start))
        self.app.add_handler(CallbackQueryHandler(self.source_selected, pattern="^source_"))
        self.app.add_handler(CallbackQueryHandler(self.source_selected, pattern="^latest_news"))
        self.app.add_handler(CallbackQueryHandler(self.show_article_text, pattern="^text_"))
        self.app.add_handler(CallbackQueryHandler(self.show_analysis, pattern="^analysis_"))
        self.app.add_handler(CallbackQueryHandler(self.back_to_sources, pattern="^back_to_sources"))
        self.app.add_handler(CallbackQueryHandler(self.back_to_articles, pattern="^back_to_articles"))
        
        logger.info("Bot setup complete")
    
    async def run(self) -> None:
        """
        Start the bot.
        """
        await self.setup()
        await self.app.initialize()
        await self.app.start()
        await self.app.updater.start_polling()
        
        logger.info("Bot is running...")
