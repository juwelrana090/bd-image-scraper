import path   from 'path';
import crypto from 'crypto';

/** Pause for `ms` milliseconds */
export const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Sanitize a string for use as a filesystem path component.
 * Preserves Bengali characters (U+0980–U+09FF).
 */
export const sanitizeFilename = (str: string | null | undefined): string => {
  if (!str) return 'untitled';
  return (
    str
      .replace(/[\\/:"*?<>|]/g, '_')
      .replace(/\s+/g, '_')
      .replace(/_+/g, '_')
      .substring(0, 80)
      .replace(/^_|_$/g, '') || 'untitled'
  );
};

/** Extract the file extension from a URL, defaulting to `.jpg`. */
export const getExtFromUrl = (url: string): string => {
  try {
    const pathname = new URL(url).pathname;
    const ext = path.extname(pathname).split('?')[0].toLowerCase();
    const valid: string[] = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp'];
    return valid.includes(ext) ? ext : '.jpg';
  } catch {
    return '.jpg';
  }
};

/**
 * Short deterministic MD5 hash of a URL.
 * Used as the filename prefix — ensures duplicate URLs are never downloaded twice.
 */
export const hashUrl = (url: string): string =>
  crypto.createHash('md5').update(url).digest('hex').substring(0, 10);

/** Human-readable byte size string */
export const formatBytes = (bytes: number): string => {
  if (bytes < 1_024) return `${bytes} B`;
  if (bytes < 1_048_576) return `${(bytes / 1_024).toFixed(1)} KB`;
  return `${(bytes / 1_048_576).toFixed(1)} MB`;
};

/**
 * Face-related keywords for detecting face/portrait images
 */
const FACE_KEYWORDS = [
  "portrait",
  "face",
  "headshot",
  "closeup",
  "close-up",
  "person",
  "people",
  "woman",
  "man",
  "girl",
  "boy",
  "individual",
  "identity",
  "bangladeshi",
  "bangladesh",
  "human",
  "smile",
  "profile",
  "selfie",
  "nid"
];

/**
 * Check if text contains face-related keywords
 * Used for face-only mode filtering
 */
export function isFaceRelated(text: string): boolean {
  const lower = text.toLowerCase();
  return FACE_KEYWORDS.some((kw) => lower.includes(kw));
}
