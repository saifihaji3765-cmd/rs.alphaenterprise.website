#!/usr/bin/env node
/**
 * Build the static public website for Netlify.
 *
 * Source:  apps/public-site
 * Output:  apps/public-site/dist
 *
 * Required for a real deployment:
 *   PUBLIC_API_URL=https://<public-api-origin>
 * Optional:
 *   PUBLIC_SITE_URL=https://<live-site-origin>
 */
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
const sourceDir = join(repoRoot, "apps", "public-site");
const outDir = join(sourceDir, "dist");

function cleanOrigin(raw, label) {
  const value = String(raw ?? "").trim().replace(/\/+$/, "");
  if (!value) return "";
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${label} is not a valid URL: ${value}`);
  }
  if (url.protocol !== "https:") throw new Error(`${label} must be an https origin`);
  return url.origin;
}

function readPublicApiUrl() {
  const fromEnv = process.env.PUBLIC_API_URL || process.env.ACOS_PUBLIC_API_URL || "";
  if (fromEnv.trim()) return cleanOrigin(fromEnv, "PUBLIC_API_URL");
  const runtimeFile = join(repoRoot, "storage", "runtime", "public-api-url.txt");
  if (existsSync(runtimeFile)) return cleanOrigin(readFileSync(runtimeFile, "utf8"), "public-api-url.txt");
  throw new Error("PUBLIC_API_URL is required (for example PUBLIC_API_URL=https://your-api.example.com)");
}

function readPublicSiteUrl() {
  const fromEnv = process.env.PUBLIC_SITE_URL || "";
  if (fromEnv.trim()) return cleanOrigin(fromEnv, "PUBLIC_SITE_URL");
  const runtimeFile = join(repoRoot, "storage", "runtime", "public-site-url.txt");
  if (existsSync(runtimeFile)) return cleanOrigin(readFileSync(runtimeFile, "utf8"), "public-site-url.txt");
  return "";
}

const apiOrigin = readPublicApiUrl();
const siteOrigin = readPublicSiteUrl();

if (existsSync(outDir)) rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

function copyTree(from, to) {
  for (const entry of readdirSync(from)) {
    if (entry === "dist") continue;
    const src = join(from, entry);
    const dst = join(to, entry);
    const st = statSync(src);
    if (st.isDirectory()) {
      mkdirSync(dst, { recursive: true });
      copyTree(src, dst);
    } else if (st.isFile()) {
      cpSync(src, dst);
    }
  }
}
copyTree(sourceDir, outDir);

// Runtime site configuration. The frontend reads window.ACOS_CONFIG and falls
// back to same-origin relative API paths when served directly by the API.
// dist/config.js is the required site config artifact; the HTML loads
// /client-conversation/assets/config.js so the same file also works on the
// API-served same-origin site (which serves assets from apps/public-site/assets).
const configSource = `window.ACOS_CONFIG = Object.freeze(${JSON.stringify({ apiUrl: apiOrigin, ceoApiUrl: apiOrigin }, null, 2)});\n`;
writeFileSync(join(outDir, "config.js"), configSource, "utf8");
mkdirSync(join(outDir, "assets"), { recursive: true });
writeFileSync(join(outDir, "assets", "config.js"), configSource, "utf8");

// Clean URLs and the single approved enquiry route. The classic form path is
// redirected and is not part of the deployed site flow.
writeFileSync(
  join(outDir, "_redirects"),
  [
    "/site /index.html 200",
    "/rs-alpha-enterprise /index.html 200",
    "/contact /contact.html 200",
    "/contact/ /contact 301",
    "/client-conversation /client-conversation.html 200",
    "/privacy /privacy.html 200",
    "/client-conversation/assets/* /assets/:splat 200",
    "/client-requirements /client-conversation 301",
    "/client-requirements.html /client-conversation 301",
    "/client-requirements/* /client-conversation 301",
    "",
  ].join("\n"),
  "utf8"
);

writeFileSync(
  join(outDir, "_headers"),
  [
    "/*",
    "  X-Content-Type-Options: nosniff",
    "  X-Frame-Options: DENY",
    "  Referrer-Policy: no-referrer",
    "  Permissions-Policy: geolocation=(), microphone=(), camera=()",
    `  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ${apiOrigin}; font-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'`,
    "",
  ].join("\n"),
  "utf8"
);

const robots = readFileSync(join(sourceDir, "robots.txt"), "utf8");
const sitemap = readFileSync(join(sourceDir, "sitemap.xml"), "utf8");
if (siteOrigin) {
  writeFileSync(join(outDir, "robots.txt"), robots.replaceAll("__PUBLIC_SITE_URL__", siteOrigin), "utf8");
  writeFileSync(join(outDir, "sitemap.xml"), sitemap.replaceAll("__PUBLIC_SITE_URL__", siteOrigin), "utf8");
} else {
  writeFileSync(
    join(outDir, "robots.txt"),
    robots.replace(/^Sitemap:.*\n?/m, "# Sitemap line is enabled once PUBLIC_SITE_URL (https origin) is configured.\n"),
    "utf8"
  );
  writeFileSync(
    join(outDir, "sitemap.xml"),
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><!-- PUBLIC_SITE_URL is not configured for this build. --></urlset>\n',
    "utf8"
  );
}

console.log(`Built public site: ${relative(repoRoot, outDir)}`);
console.log(`PUBLIC_API_URL=${apiOrigin}`);
console.log(`PUBLIC_SITE_URL=${siteOrigin || "(not set)"}`);
