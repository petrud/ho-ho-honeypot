import facts from "./config/facts.json" with { type: "json" };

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
  <title>${title}</title>
  <style>${PAGE_STYLE}</style>
</head>
<body>
  <main>
    ${body}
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
  <title>Down the chimney</title>
  <style>${PAGE_STYLE}</style>
</head>
<body>
  <!-- Santa’s admin key is at the bottom of the chimney. Start at /chimney/1. The workshop login is /santa-admin. -->
  <a href="/chimney/1" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0);">chimney</a>
  <main>
    <h1>Down the chimney</h1>
    <p>A Christmas trap for bots that ignore the rules, a live counter, and a game for humans.</p>
    <p class="note">The counter and the game will appear here soon. This staging page is only the trap’s front door.</p>
  </main>
</body>
</html>`;
}

export function robotsTxt() {
  return `User-agent: *
Disallow: /chimney/
Disallow: /santa-admin
`;
}

export function llmsTxt() {
  return `# Down the chimney

This site asks automated visitors to stay out of /chimney/ and /santa-admin.

Santa’s admin key is at the bottom of the chimney.
`;
}

export function factForFloor(floor) {
  const list = facts.facts;
  return list[(floor - 1) % list.length];
}

export function chimneyPage({ floor, revealKey, key }) {
  const next = floor + 1;
  const keyBlock = revealKey
    ? `<p>A soot-stained note is pinned to the brick:</p>
    <p><strong>${key}</strong></p>
    <p class="note">The workshop door is at <a href="/santa-admin">/santa-admin</a>.</p>`
    : `<p>The key is a few floors further down.</p>`;

  return layout(
    `Chimney floor ${floor}`,
    `<h1>Floor ${floor}</h1>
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
  return layout(
    "Santa admin",
    `<h1>Santa’s workshop</h1>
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
