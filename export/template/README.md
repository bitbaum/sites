# {{NAME}}

This is the complete website of **{{NAME}}**, exported from bitbaum's sites
platform. It is yours: a small Next.js app with the whole site in
`site/current.json`, every earlier version in `site/versions/`, and one git
commit per published version. Nothing in it calls us.

## Run it

```bash
pnpm install
pnpm run build     # static files in out/ — host them anywhere
pnpm dev           # or work on it locally
```

## If the site has a form

It is then a small server instead of static files (`next.config.mjs` says
which): `pnpm run build && node .next/standalone/server.js`. Messages go to
`settings.formTo` in `site/current.json`, sent with your own mail provider:
`RESEND_API_KEY` (and `RESEND_FROM`), or `MAIL_TRANSPORT=smtp` with
`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`.

## Change it

Edit `site/current.json` (pages, sections, theme, settings) and build again.
`pnpm run verify` checks that the site still parses against
[`@bitbaum/sitekit`](https://www.npmjs.com/package/@bitbaum/sitekit), pinned to
the exact version it was made with, so it renders exactly as it did.
