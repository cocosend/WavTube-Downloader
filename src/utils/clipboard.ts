export interface ClipboardReadResult {
  ok: boolean;
  text: string;
  reason?: 'unsupported' | 'denied' | 'empty';
}

export async function readClipboardText(): Promise<ClipboardReadResult> {
  if (typeof navigator === 'undefined' || !navigator.clipboard?.readText) {
    return { ok: false, text: '', reason: 'unsupported' };
  }

  try {
    const text = await navigator.clipboard.readText();
    if (!text.trim()) {
      return { ok: false, text: '', reason: 'empty' };
    }
    return { ok: true, text: text.trim() };
  } catch {
    return { ok: false, text: '', reason: 'denied' };
  }
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy textarea fallback (iOS Safari / restricted iframe)
    }
  }

  if (typeof document === 'undefined') {
    return false;
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);

    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);

    const copied = document.execCommand('copy');
    document.body.removeChild(textarea);
    return copied;
  } catch {
    return false;
  }
}
