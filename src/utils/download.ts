export function normalizeApiUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';

  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    return `${parsed.origin}${cleanPath}`;
  } catch {
    return '';
  }
}

export function buildYtDlpCommand(cleanUrl: string): string {
  const safeUrl = cleanUrl.replace(/["`$\\]/g, '');
  return `yt-dlp -x --audio-format wav -o "%(title)s.%(ext)s" "${safeUrl}"`;
}

export function sanitizeFileName(name: string, fallback = 'audio'): string {
  const cleaned = name
    .replace(/[\r\n\t\0]/g, ' ')
    .replace(/[<>:"/\\|?*]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim();

  const base = cleaned || fallback;
  return base.toLowerCase().endsWith('.wav') ? base : `${base}.wav`;
}

export function parseContentDispositionFilename(
  header: string | null | undefined,
  fallbackTitle = 'audio'
): string {
  if (header) {
    // 1. Prefer RFC 5987 UTF-8 filename*=UTF-8''...
    const utf8Match = header.match(/filename\*\s*=\s*(?:UTF-8|utf-8)''([^;\r\n]+)/i);
    if (utf8Match?.[1]) {
      try {
        const decoded = decodeURIComponent(utf8Match[1].trim().replace(/^"(.*)"$/, '$1'));
        if (decoded) {
          return sanitizeFileName(decoded, fallbackTitle);
        }
      } catch {
        // Fall through to standard filename parameter
      }
    }

    // 2. Quoted filename="..."
    const quotedMatch = header.match(/filename\s*=\s*"([^"\r\n]+)"/i);
    if (quotedMatch?.[1]) {
      return sanitizeFileName(quotedMatch[1], fallbackTitle);
    }

    // 3. Unquoted filename=...
    const unquotedMatch = header.match(/filename\s*=\s*([^;\r\n]+)/i);
    if (unquotedMatch?.[1]) {
      return sanitizeFileName(unquotedMatch[1].trim(), fallbackTitle);
    }
  }

  return sanitizeFileName(fallbackTitle, 'audio');
}

export function formatFileSize(bytes: number | undefined): string {
  if (!bytes || bytes <= 0 || !Number.isFinite(bytes)) return '';
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} КБ`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}

export function formatTimestamp(timestamp: number): string {
  const date = new Date(timestamp);
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}
