import React, { useEffect, useState } from 'react';

const DEFAULT_API_URL = 'https://wavyoutube-downloader.onrender.com';
const API_STORAGE_KEY = 'wavepull_api_url';
const HISTORY_STORAGE_KEY = 'wavepull_history_v1';

type BitDepth = 16 | 24;
type SampleRate = 44100 | 48000;

interface HistoryEntry {
  id: string;
  title: string;
  url: string;
  bitDepth: BitDepth;
  sampleRate: SampleRate;
  ok: boolean;
  time: string;
}

function cleanYouTubeUrl(raw: string): { cleaned: string; removedSi: boolean } {
  const trimmed = raw.trim();
  if (!trimmed) return { cleaned: '', removedSi: false };
  try {
    const parsed = new URL(trimmed);
    const removedSi = parsed.searchParams.has('si');
    if (removedSi) {
      parsed.searchParams.delete('si');
    }
    return { cleaned: parsed.toString(), removedSi };
  } catch {
    return { cleaned: trimmed, removedSi: false };
  }
}

function sanitizeFileName(raw: string): string {
  const cleaned = raw
    .replace(/[<>:"/\\|?*\u0000-\u001f]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);
  return cleaned || 'track';
}

export default function App() {
  const [apiUrl, setApiUrl] = useState<string>(() => {
    try {
      return (localStorage.getItem(API_STORAGE_KEY) || DEFAULT_API_URL)
        .trim()
        .replace(/\/+$/, '');
    } catch {
      return DEFAULT_API_URL;
    }
  });

  const [urlInput, setUrlInput] = useState('');
  const [siRemoved, setSiRemoved] = useState(false);
  const [bitDepth, setBitDepth] = useState<BitDepth>(16);
  const [sampleRate, setSampleRate] = useState<SampleRate>(44100);
  const [loading, setLoading] = useState(false);
  const [statusText, setStatusText] = useState('');
  const [statusType, setStatusType] = useState<'idle' | 'ok' | 'err'>('idle');
  const [serverOnline, setServerOnline] = useState<'checking' | 'online' | 'offline'>('checking');

  const [history, setHistory] = useState<HistoryEntry[]>(() => {
    try {
      const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as HistoryEntry[]) : [];
    } catch {
      return [];
    }
  });

  const pingServer = async (targetBase: string) => {
    setServerOnline('checking');
    try {
      const res = await fetch(`${targetBase}/api/health`, { cache: 'no-store' });
      setServerOnline(res.ok ? 'online' : 'offline');
    } catch {
      setServerOnline('offline');
    }
  };

  useEffect(() => {
    void pingServer(apiUrl);
  }, [apiUrl]);

  const handleUrlChange = (value: string) => {
    const { cleaned, removedSi } = cleanYouTubeUrl(value);
    setUrlInput(cleaned);
    setSiRemoved(removedSi);
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      handleUrlChange(text);
    } catch {
      setStatusType('err');
      setStatusText('Вставь ссылку долгим нажатием в поле ввода');
    }
  };

  const handleSaveApi = () => {
    const normalized = (apiUrl.trim() || DEFAULT_API_URL).replace(/\/+$/, '');
    setApiUrl(normalized);
    try {
      localStorage.setItem(API_STORAGE_KEY, normalized);
    } catch {
      // ignore storage errors
    }
    void pingServer(normalized);
    setStatusType('ok');
    setStatusText(`Сервер сохранён: ${normalized}`);
  };

  const pushHistory = (entry: HistoryEntry) => {
    setHistory((prev) => {
      const next = [entry, ...prev].slice(0, 15);
      try {
        localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleDownload = async () => {
    const { cleaned } = cleanYouTubeUrl(urlInput);
    if (!cleaned) {
      setStatusType('err');
      setStatusText('Вставь ссылку на YouTube или YouTube Music');
      return;
    }

    setLoading(true);
    setStatusType('idle');
    setStatusText('Скачиваю и конвертирую в WAV...');

    const timeNow = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });

    try {
      const res = await fetch(`${apiUrl}/api/download`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: cleaned,
          bitDepth,
          sampleRate,
        }),
      });

      if (!res.ok) {
        let message = `Ошибка сервера (${res.status})`;
        try {
          const data = (await res.json()) as { error?: string; detail?: string };
          message = data.detail || data.error || message;
        } catch {
          // ignore non-json error response
        }
        throw new Error(message);
      }

      const blob = await res.blob();
      const encodedTitle = res.headers.get('X-Track-Title');
      const decodedTitle = encodedTitle ? decodeURIComponent(encodedTitle) : 'track';
      const fileName = `${sanitizeFileName(decodedTitle)}.wav`;

      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 15000);

      setStatusType('ok');
      setStatusText(`Готово: ${fileName}`);
      pushHistory({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: fileName,
        url: cleaned,
        bitDepth,
        sampleRate,
        ok: true,
        time: timeNow,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Не удалось скачать трек';
      setStatusType('err');
      setStatusText(msg);
      pushHistory({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: msg,
        url: cleaned,
        bitDepth,
        sampleRate,
        ok: false,
        time: timeNow,
      });
    } finally {
      setLoading(false);
    }
  };

  const clearHistory = () => {
    setHistory([]);
    try {
      localStorage.removeItem(HISTORY_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  };

  return (
    <div className="min-h-screen bg-[#0b0d12] text-[#f3f5f8] px-4 py-5 font-sans">
      <div className="max-w-lg mx-auto space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold tracking-tight">WavePull</h1>
          <span
            className={`text-xs px-2.5 py-1 rounded-full border border-white/10 bg-[#141821] ${
              serverOnline === 'online'
                ? 'text-emerald-400'
                : serverOnline === 'offline'
                  ? 'text-rose-400'
                  : 'text-slate-400'
            }`}
          >
            {serverOnline === 'online'
              ? 'Сервер онлайн'
              : serverOnline === 'offline'
                ? 'Сервер недоступен'
                : 'Проверка...'}
          </span>
        </div>

        <div className="rounded-2xl bg-[#141821] border border-white/10 p-4 space-y-3">
          <label className="block text-xs text-slate-400">
            Ссылка на YouTube или YouTube Music
          </label>
          <div className="flex gap-2">
            <input
              type="url"
              value={urlInput}
              onChange={(e) => handleUrlChange(e.target.value)}
              placeholder="https://youtu.be/... или youtube.com/watch?v=..."
              className="flex-1 min-w-0 rounded-xl bg-[#1b2130] border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
            />
            <button
              type="button"
              onClick={() => void handlePaste()}
              className="rounded-xl bg-[#1b2130] hover:bg-[#242c40] px-3.5 py-2.5 text-sm font-semibold text-white shrink-0"
            >
              Вставить
            </button>
          </div>
          {siRemoved && (
            <p className="text-xs text-slate-400">Ссылка очищена (параметр si удалён)</p>
          )}

          <div className="pt-1">
            <span className="block text-xs text-slate-400 mb-2">Качество WAV</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setBitDepth(16);
                  setSampleRate(44100);
                }}
                className={`rounded-xl border p-2.5 text-left transition ${
                  bitDepth === 16 && sampleRate === 44100
                    ? 'border-blue-500 bg-blue-500/15'
                    : 'border-white/10 bg-[#1b2130]'
                }`}
              >
                <div className="text-sm font-semibold">16-bit / 44.1 kHz</div>
                <div className="text-xs text-slate-400">Стандарт CD</div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setBitDepth(24);
                  setSampleRate(48000);
                }}
                className={`rounded-xl border p-2.5 text-left transition ${
                  bitDepth === 24 && sampleRate === 48000
                    ? 'border-blue-500 bg-blue-500/15'
                    : 'border-white/10 bg-[#1b2130]'
                }`}
              >
                <div className="text-sm font-semibold">24-bit / 48 kHz</div>
                <div className="text-xs text-slate-400">Студийный PCM</div>
              </button>
            </div>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void handleDownload()}
            className="w-full rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 py-3.5 text-base font-semibold text-white transition"
          >
            {loading ? 'Обработка...' : 'Скачать WAV'}
          </button>

          {statusText && (
            <p
              className={`text-xs break-words ${
                statusType === 'ok'
                  ? 'text-emerald-400'
                  : statusType === 'err'
                    ? 'text-rose-400'
                    : 'text-slate-300'
              }`}
            >
              {statusText}
            </p>
          )}
        </div>

        <div className="rounded-2xl bg-[#141821] border border-white/10 p-4 space-y-2">
          <label className="block text-xs text-slate-400">URL бэкенда</label>
          <div className="flex gap-2">
            <input
              type="text"
              value={apiUrl}
              onChange={(e) => setApiUrl(e.target.value)}
              className="flex-1 min-w-0 rounded-xl bg-[#1b2130] border border-white/10 px-3.5 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
            />
            <button
              type="button"
              onClick={handleSaveApi}
              className="rounded-xl bg-[#1b2130] hover:bg-[#242c40] px-3.5 py-2 text-sm font-semibold text-white shrink-0"
            >
              Сохранить
            </button>
          </div>
        </div>

        <div className="rounded-2xl bg-[#141821] border border-white/10 p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400">История</span>
            {history.length > 0 && (
              <button
                type="button"
                onClick={clearHistory}
                className="text-xs text-slate-400 hover:text-white"
              >
                Очистить
              </button>
            )}
          </div>
          {history.length === 0 ? (
            <p className="text-xs text-slate-500">Пока пусто</p>
          ) : (
            <div className="divide-y divide-white/10">
              {history.map((item) => (
                <div key={item.id} className="py-2 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div
                      className={`text-xs truncate ${
                        item.ok ? 'text-slate-100' : 'text-rose-400'
                      }`}
                    >
                      {item.title}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {item.bitDepth}-bit / {item.sampleRate} Hz
                    </div>
                  </div>
                  <span className="text-[11px] text-slate-500 shrink-0">{item.time}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
