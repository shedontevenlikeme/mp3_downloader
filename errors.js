/**
 * Ordered classification rules for yt-dlp stderr lines.
 * More specific patterns (like HTTP 429 or auth challenges) sit above
 * broad fallbacks (like generic network errors).
 */
const ERROR_RULES = [
  // --- Retryable: Rate limits & transient HTTP failures ---
  {
    code: 'RATE_LIMITED',
    category: 'retryable',
    retryable: true,
    suggestedDelayMs: 30_000,
    pattern:
      /\bHTTP Error 429\b|too many requests|rate[- ]limit/i,
  },
  {
    code: 'SERVER_ERROR',
    category: 'retryable',
    retryable: true,
    suggestedDelayMs: 5_000,
    pattern:
      /\bHTTP Error (?:500|502|503|504)\b|service unavailable|bad gateway|gateway time-?out/i,
  },
  {
    code: 'TIMEOUT',
    category: 'retryable',
    retryable: true,
    suggestedDelayMs: 4_000,
    pattern:
      /timed out|read timeout|connect timeout|operation timed out/i,
  },
  {
    code: 'NETWORK_TRANSIENT',
    category: 'retryable',
    retryable: true,
    suggestedDelayMs: 3_000,
    pattern:
      /connection reset|connection refused|network is unreachable|temporary failure in name resolution|unable to download webpage|incomplete read|fragment \d+ not found/i,
  },

  // --- Auth / session intervention (not fixed by blind retry) ---
  {
    code: 'BOT_CHECK',
    category: 'auth',
    retryable: false,
    suggestedDelayMs: null,
    pattern:
      /sign in to confirm you['’]re not a bot|confirm your age|age[- ]restricted/i,
  },
  {
    code: 'MEMBERS_ONLY',
    category: 'auth',
    retryable: false,
    suggestedDelayMs: null,
    pattern:
      /members[- ]only|join this channel|requires payment|purchase required/i,
  },

  // --- Permanent: Unavailable, removed, private, or geo-restricted ---
  {
    code: 'PRIVATE_VIDEO',
    category: 'permanent',
    retryable: false,
    suggestedDelayMs: null,
    pattern: /private video|this video is private/i,
  },
  {
    code: 'DELETED_OR_UNAVAILABLE',
    category: 'permanent',
    retryable: false,
    suggestedDelayMs: null,
    pattern:
      /video unavailable|has been removed|account associated with this video has been terminated|copyright claim|no longer available|\bHTTP Error (?:404|410)\b/i,
  },
  {
    code: 'GEO_BLOCKED',
    category: 'permanent',
    retryable: false,
    suggestedDelayMs: null,
    pattern:
      /not available in your country|uploader has not made this video available in your country|geo[- ]?restrict/i,
  },
  {
    code: 'UNSUPPORTED_URL',
    category: 'permanent',
    retryable: false,
    suggestedDelayMs: null,
    pattern: /unsupported url|no suitable extractor/i,
  },
  {
    code: 'DRM_PROTECTED',
    category: 'permanent',
    retryable: false,
    suggestedDelayMs: null,
    pattern: /\bdrm\b|protected by drm/i,
  },
];

const EXTRACTOR_LINE_RE =
  /^(?:ERROR:\s*)?\[([^\]]+)\]\s+([a-zA-Z0-9_-]{6,}):\s*(.+)$/;

/**
 * Parses and classifies a single yt-dlp stderr error line.
 * @param {string} rawLine
 * @param {string | null} [fallbackVideoId=null]
 */
export function classifyYtDlpError(
  rawLine,
  fallbackVideoId = null,
) {
  const cleaned = String(rawLine ?? '')
    .trim()
    .replace(/^ERROR:\s*/i, '');
  const match = cleaned.match(EXTRACTOR_LINE_RE);

  const extractor = match ? match[1] : null;
  const videoId = match ? match[2] : fallbackVideoId;
  const reason = match ? match[3].trim() : cleaned;

  const rule = ERROR_RULES.find((entry) =>
    entry.pattern.test(reason),
  );

  if (!rule) {
    return {
      code: 'UNKNOWN_ERROR',
      category: 'unknown',
      retryable: false,
      suggestedDelayMs: null,
      extractor,
      videoId,
      reason,
      raw: String(rawLine ?? '').trim(),
    };
  }

  return {
    code: rule.code,
    category: rule.category,
    retryable: rule.retryable,
    suggestedDelayMs: rule.suggestedDelayMs,
    extractor,
    videoId,
    reason,
    raw: String(rawLine ?? '').trim(),
  };
}
