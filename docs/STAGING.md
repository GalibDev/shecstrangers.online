# Environment setup

- Create dedicated production and staging Workers with separate D1 databases and MatchShard namespaces. Replace the placeholder IDs in both Wrangler files and apply the three schema migrations to empty databases.
- Set the new staging hostname, confirm the www redirect and apex routing, and configure separate Turnstile widgets and secrets. Keep staging gated.
- Generate independent session secrets, staging password and TOTP seeds. Configure new Google OAuth credentials and the callback at https://shecstrangers.online/admin/callback. Set the owner and admin email allowlists and test sign-in, recovery and revocation.
- Configure support@shecstrangers.online and SUPPORT_FORWARD. Test inbound mail, reports, moderation and retention before publishing.
- Verify the Cloudflare account and Worker names before using scripts/sync-quotas.mjs. Check quota headroom, cron schedules and closed admission before enabling public traffic. Record fresh rollback versions and database bookmarks.
