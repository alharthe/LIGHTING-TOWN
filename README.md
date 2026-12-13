# LIGHTING TOWN BOT

Discord.js v14 bot for the LIGHTING TOWN roleplay server.

## Deploy on Railway

1. Connect this repository to the Railway service.
2. Set these Railway Variables:
   - `DISCORD_TOKEN`: Discord bot token.
   - `SUPABASE_URL`: Supabase project URL.
   - `SUPABASE_SECRET_KEY`: Supabase **service_role** secret key (never place it in GitHub).
   - `GUILD_ID` (recommended): Discord server ID. This registers slash commands to that server immediately; if omitted, commands are registered globally and may take longer to appear.
3. In Supabase SQL Editor, run `supabase/setup.sql` once.
4. In the Discord Developer Portal, enable **Server Members Intent** and **Message Content Intent** if you intend to use the legacy `-تفعيل` prefix command. Slash commands do not need Message Content Intent.
5. Invite the bot with the required permissions: Manage Roles, Manage Channels, View Channels, Send Messages, Embed Links, Read Message History, and Use Application Commands. Keep the bot's highest role above roles it must assign.

## Important

- Never commit `DISCORD_TOKEN` or the Supabase service-role key.
- The Supabase service-role key is server-only and must be stored in Railway Variables.
- Run `/setup` once as a Discord administrator, then `/panels` to publish the service panels.
- Local `database.json` is only a fallback cache. Supabase is required for durable hosting persistence, identities, and banking.
