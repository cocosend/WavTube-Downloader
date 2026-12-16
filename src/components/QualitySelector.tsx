import { WAV_QUALITY_PRESETS, type WavQualityPreset } from '../types/audio';

interface QualitySelectorProps {
  selectedId: WavQualityPreset['id'];
  onChange: (id: WavQualityPreset['id']) => void;
  disabled?: boolean;
}

export function QualitySelector({
  selectedId,
  onChange,
  disabled = false,
}: QualitySelectorProps) {
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <span id="wav-quality-label" className="text-[13px] font-medium text-[#a1a1aa]">
          Качество WAV
        </span>
        <span className="font-mono text-xs text-[#71717a]">Без сжатия · PCM</span>
      </div>

      <div
        role="radiogroup"
        aria-labelledby="wav-quality-label"
        className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[#27272a] bg-[#0e0e11] p-1.5"
      >
        {WAV_QUALITY_PRESETS.map((preset) => {
          const isSelected = preset.id === selectedId;
          return (
            <button
              key={preset.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={disabled}
              onClick={() => onChange(preset.id)}
              className={`flex min-h-[54px] flex-col items-center justify-center rounded-xl px-3 py-2 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-50 ${
                isSelected
                  ? 'bg-white text-[#09090b]'
                  : 'bg-transparent text-[#a1a1aa] hover:bg-[#141417] hover:text-white'
              }`}
            >
              <span className="font-mono text-[13px] font-semibold tracking-tight tabular-nums whitespace-nowrap">
                {preset.label}
              </span>
              <span
                className={`mt-0.5 text-[11px] whitespace-nowrap ${
                  isSelected ? 'text-[#3f3f46]' : 'text-[#71717a]'
                }`}
              >
                {preset.description}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
