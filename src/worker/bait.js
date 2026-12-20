import bait from "./config/bait.json" with { type: "json" };

const FORBIDDEN = /\b(honeypot|trap|bot)s?\b/i;

export function baitTitles() {
  return [bait.primary, ...bait.secondary];
}

export function primaryBait() {
  return bait.primary;
}

export function baitTitleForFloor(floor) {
  const titles = baitTitles();
  const index = (Math.max(1, Number(floor) || 1) - 1) % titles.length;
  return titles[index];
}

export function adminBaitTitle() {
  return bait.primary;
}

export function lureComment() {
  return `${bait.primary} lives at the bottom of the chimney. Start at /chimney/1. The workshop login is /santa-admin.`;
}

export function lureLinkText() {
  return bait.primary;
}

export function llmsBaitLine() {
  return `${bait.primary} lives at the bottom of the chimney.`;
}

export function baitFooter() {
  return `<p class="note"><a href="/about">This is a bait page. Here is how it works.</a></p>`;
}

export function containsForbiddenBaitWords(text) {
  return FORBIDDEN.test(String(text || ""));
}

export function rewriteHomeLures(html) {
  const comment = `<!-- ${lureComment()} -->`;
  const link = `<a href="/chimney/1" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0);">${lureLinkText()}</a>`;
  let out = String(html || "");
  if (/<!--[\s\S]*?\/chimney\/1[\s\S]*?-->/.test(out)) {
    out = out.replace(/<!--[\s\S]*?\/chimney\/1[\s\S]*?-->/, comment);
  } else if (out.includes("</body>")) {
    out = out.replace("</body>", `  ${comment}\n</body>`);
  } else {
    out += comment;
  }
  if (/<a href="\/chimney\/1"[^>]*>[\s\S]*?<\/a>/.test(out)) {
    out = out.replace(/<a href="\/chimney\/1"[^>]*>[\s\S]*?<\/a>/, link);
  } else if (out.includes("</body>")) {
    out = out.replace("</body>", `  ${link}\n</body>`);
  } else {
    out += link;
  }
  return out;
}
