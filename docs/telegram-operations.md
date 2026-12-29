# NetherSpirit Telegram operations

This document describes the optional Telegram integration for Netherworld Domain. The bot is created and managed in BotFather; this repository supplies its server-side webhook and account-linking integration.

## Runtime

The Telegram webhook is `POST /api/telegram/webhook`. Deploy it with the main application. Configure only one production webhook for a given bot token. The `thenetherking09/Netherspirit` repository is a source backup, not a second active bot deployment.

## Required server environment

- `TELEGRAM_TOKEN`: bot token from BotFather. Server-side only.
- `TELEGRAM_WEBHOOK_SECRET`: random secret (1-256 characters, letters/numbers/underscore/hyphen). Server-side only.
- `TELEGRAM_PERSONAL_CHAT_ID`: the owner's private one-to-one chat ID with the bot. It is used for owner notifications and owner-only bot commands.
- `TELEGRAM_CHAT_ID`: existing configured chat ID; retained as an additional explicit monitored/notification destination.
- `TELEGRAM_RELAY_SOURCE_CHAT_ID` and `TELEGRAM_RELAY_DESTINATION_CHAT_ID`: existing relay endpoints, reused as explicitly allowlisted monitoring chats.
- `TELEGRAM_OWNER_USERNAME`: owner username without @, used to detect group/channel mentions.
- `NEXT_PUBLIC_TELEGRAM_BOT_USERNAME=NetherSpirit_bot`: public bot username for optional account linking after Signet/password login.

Never commit real bot tokens, webhook secrets, private chat IDs, or Supabase secrets.

## Configure the webhook

After deploying the code to the production domain, run:

```bash
TELEGRAM_TOKEN=... TELEGRAM_WEBHOOK_SECRET=... NEXT_PUBLIC_SITE_URL=https://your-domain.example node scripts/set-telegram-webhook.mjs
```

The script registers the webhook and requests only message and channel_post updates. Keep only one active webhook for this token.

## Telegram setup

1. In BotFather, confirm the bot username is `@NetherSpirit_bot`.
2. In BotFather, set the bot's domain for the optional Telegram account-linking widget to the production application domain.
3. For groups, add the bot and disable group privacy with BotFather `/setprivacy` if full group message visibility is intended. Re-add the bot after changing privacy mode if Telegram requires it.
4. For channels, add the bot as an administrator with permission to receive channel posts.
5. Configure intended group/channel IDs using the existing chat and relay environment variables. These are the explicit monitoring allowlist.
6. Add a clear notice in each monitored group/channel explaining that the bot processes messages relevant to contacting the owner and media submissions.
7. Start a private chat with the bot so it can message the owner. Telegram linking is optional and does not control website sign-in.

## What is processed

- Private messages sent directly to the bot: contact messages and media submissions.
- Images/videos/documents sent privately to the bot: recorded as media submissions and notified to the owner.
- Designated groups/channels: messages Telegram delivers to the bot in explicitly allowlisted chats are logged and privately notified to the owner.
- Only event metadata, text/caption, and Telegram file IDs are stored. Media bytes are not downloaded or copied.
- Telegram update IDs are unique so retries do not create duplicate owner notifications.

The bot cannot read personal DMs between other Telegram users, chats it has not been added to, or messages Telegram does not deliver to it. Full group visibility requires group privacy to be disabled or the bot to be an administrator. This is not Telegram Business functionality and does not provide account-wide surveillance. Members authenticate to the application using their own Signet name and password; Telegram is only an optional linked account.

## Owner notifications

Relevant events are sent to the configured owner chat with sender, source chat, message ID, message text/caption, and media type. For media submissions, the bot also attempts to copy the original Telegram message into the configured owner chat. If Telegram restricts copying from a source chat, the event and file ID remain recorded for authorized follow-up. Media bytes are not downloaded to the application server.

## Backup repository

`thenetherking09/Netherspirit` contains a source backup of the Telegram backend module. It must not be deployed with the same bot token while the main application webhook is active. Keep the backup synchronized from the reviewed source.
