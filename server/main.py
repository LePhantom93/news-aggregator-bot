"""
Main entry point for the Telegram news aggregator bot.
Handles bot initialization and daily digest scheduling.
"""

import os
import asyncio
import logging
from dotenv import load_dotenv
import schedule
import time
from datetime import datetime
import pytz

# Load environment variables
load_dotenv()

# Set up logging
logging.basicConfig(
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    level=logging.INFO
)
logger = logging.getLogger(__name__)

from telegram_bot import NewsAggregatorBot
from daily_digest import DailyDigestScheduler

async def run_scheduler(digest_scheduler: DailyDigestScheduler):
    """
    Run the scheduler in a separate task.
    """
    tehran_tz = pytz.timezone('Asia/Tehran')
    
    # Schedule daily digest at 10:00 AM Tehran time
    schedule.every().day.at("10:00").do(
        lambda: asyncio.create_task(digest_scheduler.send_daily_digest())
    )
    
    logger.info("Scheduler started. Daily digest scheduled for 10:00 AM Tehran time.")
    
    while True:
        schedule.run_pending()
        await asyncio.sleep(60)  # Check every minute

async def main():
    """
    Main function to initialize and run the bot.
    """
    # Get configuration from environment
    bot_token = os.getenv("TELEGRAM_BOT_TOKEN")
    recipient_user_id = os.getenv("TELEGRAM_RECIPIENT_USER_ID")
    
    if not bot_token:
        logger.error("TELEGRAM_BOT_TOKEN environment variable not set")
        raise ValueError("TELEGRAM_BOT_TOKEN is required")
    
    if not recipient_user_id:
        logger.error("TELEGRAM_RECIPIENT_USER_ID environment variable not set")
        raise ValueError("TELEGRAM_RECIPIENT_USER_ID is required")
    
    try:
        recipient_user_id = int(recipient_user_id)
    except ValueError:
        logger.error("TELEGRAM_RECIPIENT_USER_ID must be a valid integer")
        raise
    
    # Initialize bot
    logger.info("Initializing Telegram bot...")
    bot = NewsAggregatorBot()
    
    # Initialize daily digest scheduler
    logger.info("Initializing daily digest scheduler...")
    digest_scheduler = DailyDigestScheduler(bot_token, recipient_user_id)
    
    # Create tasks
    bot_task = asyncio.create_task(bot.run())
    scheduler_task = asyncio.create_task(run_scheduler(digest_scheduler))
    
    # Run both tasks
    try:
        await asyncio.gather(bot_task, scheduler_task)
    except KeyboardInterrupt:
        logger.info("Bot stopped by user")
    except Exception as e:
        logger.error(f"Error running bot: {e}")
        raise

if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        logger.info("Bot shutdown complete")
    except Exception as e:
        logger.error(f"Fatal error: {e}")
        raise
