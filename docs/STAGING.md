# Environment setup

- Production uses Worker routes on the proxied apex and www DNS records. Keep both records proxied. The production Worker redirects www navigation to the apex. Staging uses only staging.shecstrangers.online as a custom domain, with workers.dev and previews disabled. Keep staging password protected.
- Both D1 databases have all three migrations. Use node scripts/shec-wrangler.cjs for the dedicated Cloudflare profile. Keep DB and ROOMS isolated across environments.
- Register a separate Turnstile widget for staging.shecstrangers.online. Staging admin navigation currently redirects to production. The production Google callback is https://shecstrangers.online/admin/callback.
- Local Windows DPAPI files under .wrangler are excluded from Git. Production SUPPORT_FORWARD is the owner's Gmail. Local files do not automatically become Worker secrets.
- Before enabling mail, verify the destination with Cloudflare Email Routing and route support@shecstrangers.online to the production Worker. Test forwarding and retention with a non-sensitive test message.
- Before launch, verify secret bindings, staff sign-in, quota headroom, scheduled cleanup, moderation and rollback plans.
