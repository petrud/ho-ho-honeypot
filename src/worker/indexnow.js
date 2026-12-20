import indexnow from "./config/indexnow.json" with { type: "json" };

export const INDEXNOW_KEY = indexnow.key;
export const INDEXNOW_KEY_PATH = `/${INDEXNOW_KEY}.txt`;

export function indexNowKeyFile() {
  return `${INDEXNOW_KEY}\n`;
}

export function isIndexNowKeyPath(path) {
  return path === INDEXNOW_KEY_PATH;
}
