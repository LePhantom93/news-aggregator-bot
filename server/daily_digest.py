"""
Daily digest scheduler for sending automated news summaries.
Sends a summary at 10:00 AM Tehran time (UTC+3:30).
"""

import os
import logging
from datetime import datetime, time
import schedule
import pytz
from typing import Optional

from telegram import Bot, ParseMode
from news_sources import NEWS_SOURCES
from news_fetcher import NewsFetcher
from llm_service import LLMService

logger = logging.getLogger(__name__)

class DailyDigestScheduler:
    """Handles daily digest scheduling and sending."""
    
    def __init__(self, bot_token: str, recipient_user_id: int):
        """
        Initialize the daily digest scheduler.
        
        Args:
            bot_token: Telegram bot token
            recipient_user_id: Telegram user ID to receive daily digest
        """
        self.bot = Bot(token=bot_token)
        self.recipient_user_id = recipient_user_id
        self.fetcher = NewsFetcher()
        self.llm = LLMService()
        self.tehran_tz = pytz.timezone('Asia/Tehran')
    
    async def send_daily_digest(self) -> None:
        """
        Fetch top 3 articles from each source and send as digest.
        """
        logger.info("Starting daily digest generation...")
        
        try:
            # Build feeds dictionary
            feeds = {NEWS_SOURCES[key]["name"]: NEWS_SOURCES[key]["url"] 
                    for key in NEWS_SOURCES.keys()}
            
            # Fetch articles from each source
            digest_articles = {}
            for source_name, feed_url in feeds.items():
                articles = self.fetcher.fetch_feed(feed_url, source_name, max_articles=3)
                if articles:
                    digest_articles[source_name] = articles[:3]
            
            if not digest_articles:
                logger.warning("No articles found for daily digest")
                await self.bot.send_message(
                    chat_id=self.recipient_user_id,
                    text="❌ متأسفانه نتوانستیم اخبار امروز را دریافت کنیم."
                )
                return
            
            # Build digest message
            message_text = "📰 *جدیدترین اخبار برای امیر آقا*\n\n"
            message_text += f"📅 {datetime.now(self.tehran_tz).strftime('%Y-%m-%d %H:%M')}\n\n"
            message_text += "=" * 50 + "\n\n"
            
            article_count = 1
            for source_name, articles in digest_articles.items():
                message_text += f"🔹 *{source_name}*\n\n"
                
                for article in articles:
                    # Translate title if needed
                    title = article.title
                    if source_name in ["رویترز", "آکسیوس", "نیویورک تایمز"]:
                        translated_title = self.llm.translate_to_persian(article.title)
                        if translated_title:
                            title = translated_title
                    
                    message_text += f"{article_count}. {title}\n"
                    article_count += 1
                
                message_text += "\n"
            
            message_text += "=" * 50 + "\n"
            message_text += "برای اطلاعات بیشتر، بات را شروع کنید: /start"
            
            # Send message
            await self.bot.send_message(
                chat_id=self.recipient_user_id,
                text=message_text,
                parse_mode=ParseMode.MARKDOWN
            )
            
            logger.info(f"Daily digest sent to user {self.recipient_user_id}")
            
        except Exception as e:
            logger.error(f"Error sending daily digest: {e}")
            try:
                await self.bot.send_message(
                    chat_id=self.recipient_user_id,
                    text=f"❌ خطا در ارسال خلاصه روزانه: {str(e)}"
                )
            except Exception as send_error:
                logger.error(f"Error sending error message: {send_error}")
    
    def schedule_daily_digest(self) -> None:
        """
        Schedule the daily digest to run at 10:00 AM Tehran time.
        """
        # Calculate time until 10:00 AM Tehran time
        now = datetime.now(self.tehran_tz)
        target_time = now.replace(hour=10, minute=0, second=0, microsecond=0)
        
        # If it's already past 10:00 AM, schedule for tomorrow
        if now >= target_time:
            target_time = target_time.replace(day=target_time.day + 1)
        
        logger.info(f"Daily digest scheduled for {target_time.strftime('%Y-%m-%d %H:%M:%S %Z')}")
        
        # Schedule using schedule library
        # Note: This needs to be run in an async context
        schedule.every().day.at("10:00").do(self.send_daily_digest)
    
    def get_next_digest_time(self) -> datetime:
        """
        Get the next scheduled digest time.
        
        Returns:
            datetime object for next digest time in Tehran timezone
        """
        now = datetime.now(self.tehran_tz)
        target_time = now.replace(hour=10, minute=0, second=0, microsecond=0)
        
        if now >= target_time:
            # Add one day
            from datetime import timedelta
            target_time += timedelta(days=1)
        
        return target_time
