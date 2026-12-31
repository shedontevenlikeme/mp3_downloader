// error-classifier.js

export const ERROR_CATEGORY = {
  TRANSIENT: 'TRANSIENT',
  AUTH_THROTTLE: 'AUTH_THROTTLE',
  FORMAT_EXTRACTOR: 'FORMAT_EXTRACTOR',
  PERMANENT: 'PERMANENT',
  LOCAL_IO: 'LOCAL_IO',
  UNKNOWN: 'UNKNOWN',
};

const STDERR_RULES = [
  // Local I/O & dependencies (pause the whole queue)
  {
    category: ERROR_CATEGORY.LOCAL_IO,
    code: 'MISSING_FFMPEG',
    retryable: false,
    action: 'PAUSE_QUEUE',
    pattern:
      /ffprobe and ffmpeg not found|ffmpeg not found/i,
  },
  {
    category: ERROR_CATEGORY.LOCAL_IO,
    code: 'DISK_FULL',
    retryable: false,
    action: 'PAUSE_QUEUE',
    pattern: /No space left on device|ENOSPC/i,
  },
  {
    category: ERROR_CATEGORY.LOCAL_IO,
    code: 'PERMISSION_DENIED',
    retryable: false,
    action: 'PAUSE_QUEUE',
    pattern: /Permission denied|EACCES/i,
  },
  {
    category: ERROR_CATEGORY.LOCAL_IO,
    code: 'NAME_TOO_LONG',
    retryable: false,
    action: 'FAIL_TRACK',
    pattern:
      /File name too long|Errno 36|ENAMETOOLONG/i,
  },

  // Bot checks, 403 & auth
  {
    category: ERROR_CATEGORY.AUTH_THROTTLE,
    code: 'BOT_CHECK',
    retryable: false,
    action: 'PAUSE_QUEUE',
    pattern: /Sign in to confirm you['’]re not a bot/i,
  },
  {
    category: ERROR_CATEGORY.AUTH_THROTTLE,
    code: 'HTTP_403',
    retryable: true,
    action: 'REEXTRACT_OR_PAUSE',
    pattern: /HTTP Error 403|403 Forbidden/i,
  },
  {
    category: ERROR_CATEGORY.AUTH_THROTTLE,
    code: 'AGE_OR_AUTH_REQUIRED',
    retryable: false,
    action: 'FAIL_TRACK',
    pattern:
      /Sign in to confirm your age|cookies are no longer valid|requires authentication/i,
  },

  // Transient network & server
  {
    category: ERROR_CATEGORY.TRANSIENT,
    code: 'HTTP_429',
    retryable: true,
    action: 'RETRY_BACKOFF',
    pattern: /HTTP Error 429|Too Many Requests/i,
  },
  {
    category: ERROR_CATEGORY.TRANSIENT,
    code: 'HTTP_5XX',
    retryable: true,
    action: 'RETRY_BACKOFF',
    pattern: /HTTP Error 5\d{2}/i,
  },
  {
    category: ERROR_CATEGORY.TRANSIENT,
    code: 'NETWORK_ERROR',
    retryable: true,
    action: 'RETRY_BACKOFF',
    pattern:
      /Read timed out|ECONNRESET|ETIMEDOUT|EAI_AGAIN|Connection reset|UNEXPECTED_EOF/i,
  },

  // Format & extractor issues
  {
    category: ERROR_CATEGORY.FORMAT_EXTRACTOR,
    code: 'FORMAT_UNAVAILABLE',
    retryable: true,
    action: 'FALLBACK_FORMAT',
    pattern:
      /Requested format is not available|formats have been skipped/i,
  },
  {
    category: ERROR_CATEGORY.FORMAT_EXTRACTOR,
    code: 'EXTRACTOR_FAILED',
    retryable: false,
    action: 'PROMPT_UPDATE',
    pattern:
      /nsig extraction failed|n challenge solving failed|Signature solving failed|No supported JavaScript runtime|Unable to extract/i,
  },

  // Permanent content errors
  {
    category: ERROR_CATEGORY.PERMANENT,
    code: 'UNAVAILABLE',
    retryable: false,
    action: 'FAIL_PERMANENT',
    pattern:
      /HTTP Error 404|HTTP Error 410|Video unavailable|This video is not available|removed by the uploader|terminated|Unsupported URL/i,
  },
];

/**
 * Classifies a failed yt-dlp run into a structured error object.
 * @param {object} params
 * @param {number|null} params.exitCode
 * @param {string} [params.stderr]
 * @param {NodeJS.ErrnoException} [params.spawnError]
 */
export function classifyYtdlpError({
  exitCode,
  stderr = '',
  spawnError = null,
}) {
  // 1. Process failed to spawn (e.g. yt-dlp binary missing)
  if (spawnError) {
    return {
      category: ERROR_CATEGORY.LOCAL_IO,
      code: spawnError.code || 'SPAWN_ERROR',
      retryable: false,
      action: 'PAUSE_QUEUE',
      exitCode: null,
      raw: spawnError.message,
    };
  }

  // 2. User/CLI option errors (exit code 2)
  if (exitCode === 2) {
    return {
      category: ERROR_CATEGORY.LOCAL_IO,
      code: 'BAD_CLI_OPTIONS',
      retryable: false,
      action: 'FAIL_TRACK',
      exitCode,
      raw: stderr.trim(),
    };
  }

  // 3. Match stderr against known patterns
  for (const rule of STDERR_RULES) {
    if (rule.pattern.test(stderr)) {
      return {
        category: rule.category,
        code: rule.code,
        retryable: rule.retryable,
        action: rule.action,
        exitCode,
        raw: stderr.trim(),
      };
    }
  }

  // 4. Fallback for anything unclassified
  return {
    category: ERROR_CATEGORY.UNKNOWN,
    code: 'UNKNOWN_ERROR',
    retryable: exitCode !== 101,
    action: 'FAIL_TRACK',
    exitCode,
    raw: stderr.trim(),
  };
}
