/**
 * Test to validate Telegram bot token and recipient ID
 */

import { describe, it, expect } from 'vitest';
import axios from 'axios';

describe('Telegram Bot Validation', () => {
  it('should validate the Telegram bot token by fetching bot info', async () => {
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    const recipientUserId = process.env.TELEGRAM_RECIPIENT_USER_ID;

    expect(botToken).toBeDefined();
    expect(recipientUserId).toBeDefined();

    if (!botToken) {
      throw new Error('TELEGRAM_BOT_TOKEN not set');
    }

    try {
      const response = await axios.get(
        `https://api.telegram.org/bot${botToken}/getMe`,
        { timeout: 10000 }
      );

      expect(response.status).toBe(200);
      expect(response.data.ok).toBe(true);
      expect(response.data.result).toBeDefined();
      expect(response.data.result.is_bot).toBe(true);

      console.log(`✅ Telegram bot token is valid. Bot: @${response.data.result.username}`);
    } catch (error: any) {
      throw new Error(`Invalid Telegram bot token: ${error.message}`);
    }
  });

  it('should validate the recipient user ID', () => {
    const recipientUserId = process.env.TELEGRAM_RECIPIENT_USER_ID;

    expect(recipientUserId).toBeDefined();

    if (!recipientUserId) {
      throw new Error('TELEGRAM_RECIPIENT_USER_ID not set');
    }

    const userId = parseInt(recipientUserId);
    expect(isNaN(userId)).toBe(false);
    expect(userId > 0).toBe(true);

    console.log(`✅ Recipient user ID is valid: ${userId}`);
  });
});
