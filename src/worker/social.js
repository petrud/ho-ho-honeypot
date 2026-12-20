const HOME = {
  title: "Ho Ho Honeypot",
  description:
    "A Christmas game where you steer Santa down a chimney, with a live counter on the start screen.",
  path: "/",
};

const ABOUT = {
  title: "About this page",
  description:
    "A short note about this page. The names, files and keys mentioned here are made up.",
  path: "/about",
};

export function socialPage(path) {
  if (path === "/about" || path === "/about/" || path === "/about/index.html") {
    return ABOUT;
  }
  return HOME;
}

export function isAboutPath(path) {
  return path === "/about" || path === "/about/" || path === "/about/index.html";
}

export function isHomeSocialPath(path) {
  return (
    path === "/" ||
    path === "/index.html" ||
    path === "/title" ||
    path === "/title/" ||
    path === "/title/index.html"
  );
}

function escapeAttr(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;");
}

export function socialTags(origin, path) {
  const page = socialPage(path);
  const base = String(origin || "").replace(/\/$/, "");
  const url = `${base}${page.path === "/" ? "/" : page.path}`;
  const image = `${base}/og.png`;
  return [
    `<meta name="description" content="${escapeAttr(page.description)}">`,
    `<meta property="og:title" content="${escapeAttr(page.title)}">`,
    `<meta property="og:description" content="${escapeAttr(page.description)}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:url" content="${escapeAttr(url)}">`,
    `<meta property="og:image" content="${escapeAttr(image)}">`,
  ].join("\n");
}

export function applySocialMeta(html, origin, path) {
  let out = String(html || "");
  out = out.replace(/<meta\s+name="description"[^>]*>\s*/gi, "");
  out = out.replace(/<meta\s+property="og:[^"]+"[^>]*>\s*/gi, "");
  const tags = `${socialTags(origin, path)}\n`;
  if (out.includes("</head>")) return out.replace("</head>", `${tags}</head>`);
  return `${tags}${out}`;
}
