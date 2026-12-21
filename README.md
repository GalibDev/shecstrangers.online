# SHEC Strangers

Same Campus. New Connections.

Independent 18+ community for Shyamoli Engineering College students. The college does not operate this service. Student status is unverified.

## Local development

Use Node 24 and run `npm ci`, then `npm run dev`. Open http://127.0.0.1:8787 in two independent browser profiles. Local development applies D1 migrations locally and uses the loopback-only verification test mode.

Run `npm run build` before `npm test`. With the local server running, use `npm run test:browser` for the two-session browser suite.

## Cloud setup pending

The target domain is shecstrangers.online. Neither Wrangler configuration is provisioned. The release file enables matchmaking and must stay offline until setup and review are complete. See [environment setup](docs/STAGING.md).
