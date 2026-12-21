# Environment setup

- Production uses shecstrangers.online. The staging Worker has only staging.shecstrangers.online as a custom domain, with workers.dev and previews disabled. Keep staging password protected. Configure www redirection separately before launch.
- Both D1 databases have all three migrations. Use node scripts/shec-wrangler.cjs for the dedicated Cloudflare profile. Keep DB and ROOMS isolated across environments.
- Register a separate Turnstile widget for staging.shecstrangers.online. Staging admin navigation currently redirects to production. The production Google callback is https://shecstrangers.online/admin/callback.
- Local Windows DPAPI files under .wrangler are excluded from Git. Production SUPPORT_FORWARD is the owner's Gmail. Local files do not automatically become Worker secrets.
- Before enabling mail, verify the destination with Cloudflare Email Routing and route support@shecstrangers.online to the production Worker. Test forwarding and retention with a non-sensitive test message.
- Before launch, verify secret bindings, staff sign-in, quota headroom, scheduled cleanup, moderation and rollback plans.
