export function summariseWave(results) {
  const visitors = results.length;
  const pages = results.reduce((sum, row) => sum + row.pages, 0);
  const errors = results.reduce((sum, row) => sum + row.errors, 0);
  const pagesPerVisitor = visitors ? pages / visitors : 0;
  return { visitors, pages, pagesPerVisitor, errors };
}

function pad(value, width) {
  return String(value).padEnd(width);
}

export function formatWaveTable(results) {
  const header = [
    pad("visitor", 36),
    pad("behaviour", 13),
    pad("pages", 7),
    pad("errors", 7),
  ].join(" ");
  const lines = [header, "-".repeat(header.length)];
  for (const row of results) {
    lines.push(
      [
        pad(row.label, 36),
        pad(row.behaviour, 13),
        pad(row.pages, 7),
        pad(row.errors, 7),
      ].join(" "),
    );
  }
  const summary = summariseWave(results);
  lines.push("-".repeat(header.length));
  lines.push(
    `visitors ${summary.visitors}  pages/visitor ${summary.pagesPerVisitor.toFixed(2)}  errors ${summary.errors}`,
  );
  return lines.join("\n");
}

export function formatStats(stats) {
  if (!stats || typeof stats !== "object") {
    return "counting starts soon";
  }
  const visitor = stats.tiers?.visitor?.count;
  const naughty = stats.tiers?.naughty?.count;
  const thief = stats.tiers?.thief?.count;
  if ([visitor, naughty, thief].some((value) => value == null)) {
    return "counting starts soon";
  }
  return [
    `source ${stats.source ?? "unknown"}`,
    `trap_status ${stats.trap_status ?? "unknown"}`,
    `bots that fell in ${visitor}`,
    `ignored Santa’s rules ${naughty}`,
    `tried to steal Santa’s key ${thief}`,
    `curious humans ${stats.curious_humans ?? 0}`,
    `rate_limited ${stats.rate_limited ?? 0}`,
    `updated_at ${stats.updated_at ?? "unknown"}`,
  ].join("\n");
}
