import { useGame } from '../store/gameStore';

export function Toasts() {
  const toasts = useGame((s) => s.toasts);
  const dismiss = useGame((s) => s.dismissToast);
  if (toasts.length === 0) return null;
  return (
    <div className="pointer-events-none absolute left-1/2 top-[44px] z-[60] flex w-[min(88vw,430px)] -translate-x-1/2 flex-col gap-1">
      {toasts.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => dismiss(t.id)}
          className={`hud-panel fade-up pointer-events-auto px-2.5 py-1.5 text-left text-[10.5px] leading-snug ${
            t.type === 'good' ? 'text-ufo-accent' : t.type === 'warn' ? 'text-ufo-warn' : 'text-ufo-text'
          }`}
        >
          {t.text}
        </button>
      ))}
    </div>
  );
}
