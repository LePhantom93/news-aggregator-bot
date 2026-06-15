# بات تلگرام اخبار سیاسی - راهنمای Replit

## مراحل نصب:

### 1. ساخت حساب Replit
- به https://replit.com بروید
- ثبت‌نام کنید (GitHub یا Email)

### 2. Import پروژه
- روی "Create" کلیک کنید
- "Import from GitHub" را انتخاب کنید
- URL repository را وارد کنید

### 3. تنظیم Environment Variables
- روی "Secrets" (قفل) کلیک کنید
- این متغیرها را اضافه کنید:

```
TELEGRAM_BOT_TOKEN=8691901037:AAE16l2CbY5Q6FvQ2MgPMMHjVZzFv_ozJe0
TELEGRAM_RECIPIENT_USER_ID=209793822
```

### 4. نصب Dependencies
```bash
npm install
```

### 5. شروع بات
```bash
node server/bot/index.mjs
```

بات حالا 24/7 فعال خواهد بود!

## نکات:
- Replit **رایگان** است
- بات **هرگز خاموش نمی‌شود**
- اگر پروژه خاموش شود، خودکار شروع می‌شود
