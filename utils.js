'use strict';

const path   = require('path');
const crypto = require('crypto');

/** Pause for `ms` milliseconds */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Sanitize a string so it can be used as a filesystem name.
 * Preserves Bengali characters (U+0980–U+09FF).
 */
const sanitizeFilename = (str) => {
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

/**
 * Extract the file extension from a URL, defaulting to `.jpg`.
 */
const getExtFromUrl = (url) => {
  try {
    const pathname = new URL(url).pathname;
    const ext = path.extname(pathname).split('?')[0].toLowerCase();
    const valid = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp'];
    return valid.includes(ext) ? ext : '.jpg';
  } catch {
    return '.jpg';
  }
};

/**
 * Short deterministic hash of a URL — used as the filename prefix so
 * duplicate URLs are never downloaded twice.
 */
const hashUrl = (url) =>
  crypto.createHash('md5').update(url).digest('hex').substring(0, 10);

/** Human-readable byte size */
const formatBytes = (bytes) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1_048_576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1_048_576).toFixed(1)} MB`;
};

module.exports = { sleep, sanitizeFilename, getExtFromUrl, hashUrl, formatBytes };
