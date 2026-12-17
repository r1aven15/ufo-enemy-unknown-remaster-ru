import React from 'react';

export function RetroButton({
  children,
  onClick,
  active,
  disabled,
  danger,
  className = '',
  title,
  testId
}: {
  children: React.ReactNode;
  onClick?: () => void;
  active?: boolean;
  disabled?: boolean;
  danger?: boolean;
  className?: string;
  title?: string;
  testId?: string;
}) {
  return (
    <button
      type="button"
      data-active={active ? 'true' : 'false'}
      data-testid={testId}
      disabled={disabled}
      title={title}
      onClick={onClick}
      className={`btn-retro ${danger ? 'btn-danger' : ''} ${className}`}
    >
      {children}
    </button>
  );
}

export function StatBar({
  value,
  max,
  color = '#5ce08a',
  label,
  compact
}: {
  value: number;
  max: number;
  color?: string;
  label?: string;
  compact?: boolean;
}) {
  const pct = Math.max(0, Math.min(100, (value / Math.max(1, max)) * 100));
  return (
    <div className={compact ? '' : 'w-full'}>
      {label && (
        <div className="flex justify-between text-[9px] uppercase tracking-wider text-ufo-dim">
          <span>{label}</span>
          <span className="text-ufo-text">
            {Math.round(value)}/{max}
          </span>
        </div>
      )}
      <div className="stat-bar">
        <i style={{ width: `${pct}%`, background: `linear-gradient(90deg, ${color}99, ${color})` }} />
      </div>
    </div>
  );
}

/** Силуэты оружия (SVG) для HUD и инвентаря. */
export function WeaponSilhouette({ sprite, size = 64 }: { sprite: string; size?: number }) {
  const common = {
    fill: 'none',
    stroke: '#9fe8c4',
    strokeWidth: 1.6,
    strokeLinejoin: 'round' as const,
    strokeLinecap: 'round' as const
  };
  const shapes: Record<string, React.ReactNode> = {
    rifle: (
      <g {...common}>
        <path d="M4 20 L44 20 L44 24 L30 24 L30 27 L22 27 L22 24 L4 24 Z" />
        <path d="M30 24 L36 34 L32 34 L27 25" />
        <path d="M18 24 L18 30" />
        <path d="M44 21 L52 21 L52 23 L44 23" />
      </g>
    ),
    pistol: (
      <g {...common}>
        <path d="M10 18 L38 18 L38 23 L22 23 L22 32 L16 32 L16 23 L10 23 Z" />
        <path d="M12 23 L12 27" />
      </g>
    ),
    cannon: (
      <g {...common}>
        <path d="M2 18 L40 18 L40 26 L26 26 L26 30 L16 30 L16 26 L2 26 Z" />
        <path d="M40 20 L56 20 L56 24 L40 24" />
        <path d="M20 26 L24 36 L18 36 L14 26" />
      </g>
    ),
    rocket: (
      <g {...common}>
        <path d="M4 16 L40 16 L40 26 L4 26 Z" />
        <path d="M40 17 L54 21 L40 25" />
        <path d="M18 26 L22 34 L16 34" />
      </g>
    ),
    plasma: (
      <g {...common}>
        <path d="M6 20 L34 20 L40 16 L46 16 L46 24 L34 24 L34 28 L22 28 L22 24 L6 24 Z" />
        <path d="M30 24 L34 32 L28 32" />
        <circle cx="41" cy="20" r="3" fill="#7dffc0" fillOpacity="0.5" />
      </g>
    ),
    plasma_pistol: (
      <g {...common}>
        <path d="M12 18 L34 18 L38 15 L42 15 L42 21 L32 21 L32 30 L24 30 L24 21 L12 21 Z" />
        <circle cx="39" cy="18" r="2" fill="#7dffc0" fillOpacity="0.5" />
      </g>
    ),
    heavy_plasma: (
      <g {...common}>
        <path d="M2 16 L30 16 L38 12 L48 12 L48 22 L30 22 L30 28 L18 28 L18 22 L2 22 Z" />
        <path d="M26 22 L30 34 L24 34" />
        <circle cx="42" cy="17" r="3.5" fill="#7dffc0" fillOpacity="0.55" />
      </g>
    ),
    laser: (
      <g {...common}>
        <path d="M6 19 L38 19 L38 25 L24 25 L24 28 L14 28 L14 25 L6 25 Z" />
        <path d="M38 20 L56 22 L38 24" stroke="#7dffc0" />
      </g>
    ),
    grenade: (
      <g {...common}>
        <ellipse cx="26" cy="24" rx="10" ry="12" />
        <path d="M20 13 L32 13 L32 16 L20 16 Z" />
        <path d="M32 14 L40 10" />
        <path d="M16 22 L36 22 M16 28 L36 28" strokeOpacity="0.5" />
      </g>
    ),
    medkit: (
      <g {...common}>
        <rect x="12" y="16" width="28" height="22" rx="2" />
        <path d="M26 20 L26 34 M19 27 L33 27" stroke="#7dffc0" />
      </g>
    ),
    armor: (
      <g {...common}>
        <path d="M20 8 L40 8 L46 14 L44 22 L40 22 L40 36 L20 36 L20 22 L16 22 L14 14 Z" />
        <path d="M26 14 L34 14 L34 22 L26 22 Z" strokeOpacity="0.55" />
        <path d="M20 26 L40 26" strokeOpacity="0.45" />
      </g>
    ),
    ammo: (
      <g {...common}>
        <rect x="16" y="14" width="20" height="20" rx="2" />
        <path d="M21 18 L21 30 M26 18 L26 30 M31 18 L31 30" strokeOpacity="0.6" />
        <path d="M16 22 L36 22" strokeOpacity="0.4" />
      </g>
    )
  };
  return (
    <svg width={size} height={size * 0.62} viewBox="0 0 60 40" aria-hidden="true">
      {shapes[sprite] ?? shapes.rifle}
    </svg>
  );
}

export function Modal({
  title,
  onClose,
  children,
  wide,
  footer,
  testId
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
  footer?: React.ReactNode;
  testId?: string;
}) {
  return (
    <div
      className="absolute inset-0 z-40 flex items-center justify-center bg-black/70 p-2 safe-x"
      data-testid={testId}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`hud-panel relative flex max-h-[94vh] w-full flex-col ${wide ? 'max-w-[980px]' : 'max-w-[680px]'}`}
      >
        <div className="flex items-center justify-between border-b border-ufo-line/70 px-3 py-2">
          <h2 className="text-sm uppercase tracking-[0.18em] text-ufo-accent title-glow">{title}</h2>
          <RetroButton onClick={onClose} className="px-3 py-1" testId="close-modal">
            ✕
          </RetroButton>
        </div>
        <div className="panel-scroll flex-1 px-3 py-3 text-[12px] leading-relaxed">{children}</div>
        {footer && <div className="border-t border-ufo-line/60 px-3 py-2">{footer}</div>}
      </div>
    </div>
  );
}

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-1 mt-3 border-l-2 border-ufo-accent/70 pl-2 text-[11px] uppercase tracking-[0.16em] text-ufo-accent/90 first:mt-0">
      {children}
    </div>
  );
}

export function KeyValue({ k, v, accent }: { k: string; v: React.ReactNode; accent?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-2 border-b border-ufo-line2/50 py-[3px]">
      <span className="text-[11px] uppercase tracking-wide text-ufo-dim">{k}</span>
      <span className={`text-[12px] ${accent ? 'text-ufo-accent' : 'text-ufo-text'}`}>{v}</span>
    </div>
  );
}
