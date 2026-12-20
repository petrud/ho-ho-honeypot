const PROBE_PATHS = new Set([
  "/.env",
  "/wp-login.php",
  "/wp-admin",
  "/wp-admin/",
  "/phpmyadmin",
  "/phpmyadmin/",
  "/.git/config",
  "/admin",
  "/admin/",
]);

export function isProbePath(path) {
  return PROBE_PATHS.has(path);
}

export const PROBE_PATH_LIST = [...PROBE_PATHS];
