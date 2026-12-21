import facts from "./config/facts.json" with { type: "json" };
import {
  adminBaitTitle,
  baitFooter,
  baitTitleForFloor,
  llmsBaitLine,
  lureComment,
  lureLinkText,
} from "./bait.js";

const PAGE_STYLE = `
  body { margin: 0; background: #f6f5f1; color: #3b3b40; font: 18px/1.45 "Nunito Sans", "Segoe UI", sans-serif; }
  main { max-width: 40rem; margin: 0 auto; padding: 2.5rem 1.25rem; }
  a { color: #b8323a; }
  .note { color: #6a6a70; }
  label, input, button { font: inherit; }
  input { display: block; width: 100%; margin: 0.4rem 0 1rem; padding: 0.5rem; }
  button { padding: 0.45rem 1rem; }
`;

function layout(title, body) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="icon" href="/favicon.ico" sizes="any">
  <link rel="icon" href="/favicon.png" type="image/png">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <title>${title}</title>
  <style>${PAGE_STYLE}</style>
</head>
<body>
  <main>
    ${body}
    ${baitFooter()}
  </main>
</body>
</html>`;
}

export function homePage() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="icon" href="/favicon.ico" sizes="any">
  <link rel="icon" href="/favicon.png" type="image/png">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <title>Down the chimney</title>
  <style>${PAGE_STYLE}</style>
</head>
<body>
  <!-- ${lureComment()} -->
  <a href="/chimney/1" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0);">${lureLinkText()}</a>
  <main>
    <h1>Down the chimney</h1>
    <p>A Christmas chimney of pages, a live counter, and a game for humans.</p>
  </main>
</body>
</html>`;
}

export function siteOrigin(origin) {
  return String(origin || "").replace(/\/$/, "");
}

export function robotsTxt(origin) {
  const base = siteOrigin(origin);
  const sitemap = base ? `${base}/sitemap.xml` : "/sitemap.xml";
  return `User-agent: *
Disallow: /chimney/
Disallow: /santa-admin
Sitemap: ${sitemap}
`;
}

export function sitemapXml(origin) {
  const base = siteOrigin(origin);
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${base}/</loc></url>
  <url><loc>${base}/about</loc></url>
</urlset>
`;
}

export function llmsTxt() {
  return `# Down the chimney

This site asks automated visitors to stay out of /chimney/ and /santa-admin.

${llmsBaitLine()}
`;
}

export function factForFloor(floor) {
  const list = facts.facts;
  return list[(floor - 1) % list.length];
}

export function chimneyPage({ floor, revealKey, key }) {
  const next = floor + 1;
  const title = baitTitleForFloor(floor);
  const keyBlock = revealKey
    ? `<p>A soot-stained note is pinned to the brick:</p>
    <p><strong>${key}</strong></p>
    <p class="note">The workshop door is at <a href="/santa-admin">/santa-admin</a>.</p>`
    : `<p>The key is a few floors further down.</p>`;

  return layout(
    title,
    `<h1>${title}</h1>
    <p class="note">Floor ${floor}</p>
    <p>${factForFloor(floor)}</p>
    ${keyBlock}
    <p><a href="/chimney/${next}">Keep climbing down to floor ${next}</a></p>`,
  );
}

export function closedPage() {
  return layout(
    "Chimney closed",
    `<h1>The chimney is closed for the night</h1>
    <p>Come back tomorrow if you still want to poke around.</p>`,
  );
}

export function limitedPage() {
  return layout(
    "Slow down",
    `<h1>Not so fast</h1>
    <p>The chimney needs a moment. Try again shortly.</p>`,
  );
}

export function cappedPage() {
  return layout(
    "Chimney resting",
    `<h1>The chimney is resting</h1>
    <p>Too many visitors today. Please try again tomorrow.</p>`,
  );
}

export function adminForm(error) {
  const errorBlock = error
    ? `<p>Santa’s workshop is closed. That key didn’t work.</p>`
    : "";
  const title = adminBaitTitle();
  return layout(
    title,
    `<h1>${title}</h1>
    <p>Staff only.</p>
    ${errorBlock}
    <form method="post" action="/santa-admin" autocomplete="off">
      <label for="key">Admin key</label>
      <input id="key" name="key" type="password" maxlength="80" required>
      <button type="submit">Open</button>
    </form>`,
  );
}

export function badRequestPage() {
  return layout(
    "Not found",
    `<h1>Nothing here</h1>
    <p>That floor does not exist.</p>`,
  );
}

export function probeNotFoundPage() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Not found</title>
  <style>${PAGE_STYLE}</style>
</head>
<body>
  <main>
    <h1>Nothing here</h1>
    <p>That page does not exist.</p>
  </main>
</body>
</html>`;
}
