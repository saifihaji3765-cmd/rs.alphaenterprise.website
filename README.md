# RS Alpha Enterprise — Public Website

Source repository for the RS ALPHA ENTERPRISE public website.

## Structure

- `apps/public-site/` — static website source (HTML, CSS and client-side JavaScript)
- `scripts/build-public-site.mjs` — builds `apps/public-site/dist/` with runtime configuration, redirects, headers, `robots.txt` and `sitemap.xml`
- `netlify.toml` — Netlify build/publish configuration

Build output (`apps/public-site/dist/`) is generated and intentionally not committed.

## Build

Requires Node.js 22+.

```bash
PUBLIC_API_URL=https://your-public-api-origin.example \
PUBLIC_SITE_URL=https://your-live-site-origin.example \
node scripts/build-public-site.mjs
```

`PUBLIC_API_URL` must be an HTTPS origin that serves the RS ALPHA ENTERPRISE public API and allows the website origin. `PUBLIC_SITE_URL` is optional for local builds and is used for `robots.txt` and `sitemap.xml`.

## Deployment notes

`netlify.toml` is configured with the live `PUBLIC_API_URL` and `PUBLIC_SITE_URL` for the Netlify site `rs-alphaenterprise-website`. Update these values if the API origin or site domain changes before rebuilding.

## Security

- Never commit `.env`, API keys, tokens, private keys or local databases.
- The frontend uses only same-origin/site conversation tokens for client conversations; no server credentials belong in this repository.
