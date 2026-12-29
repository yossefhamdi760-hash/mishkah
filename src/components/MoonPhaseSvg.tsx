import React from 'react'

interface MoonPhaseSvgProps {
  hijriDay: number
  size?: number
  className?: string
}

/**
 * Renders an authentic, luminous SVG moon phase for any Hijri day (1–30).
 * Uses dual-arc terminator math for crisp crescent, quarter, gibbous, and full moon rendering.
 */
export const MoonPhaseSvg: React.FC<MoonPhaseSvgProps> = ({
  hijriDay,
  size = 112,
  className = '',
}) => {
  const clamped = Math.max(1, Math.min(30, hijriDay))
  // Synodic phase angle in radians: 0 = new moon, PI = full moon, 2PI = next new moon
  const phase = ((clamped - 1) / 29.53) * 2 * Math.PI
  const r = 42
  const cx = 50
  const cy = 50

  // Horizontal radius of inner terminator ellipse
  const cosP = Math.cos(phase)
  const rx = Math.abs(cosP) * r
  const waxing = phase <= Math.PI

  // Build SVG path for the illuminated region
  // Outer semicircle is on the right (waxing) or left (waning)
  let litPath = ''
  if (clamped >= 14 && clamped <= 16) {
    // Full moon
    litPath = `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx} ${cy + r} A ${r} ${r} 0 1 1 ${cx} ${cy - r} Z`
  } else if (clamped === 1 || clamped >= 30) {
    // Thin new crescent hint
    litPath = `M ${cx} ${cy - r} A ${r} ${r} 0 0 1 ${cx} ${cy + r} A ${r * 0.94} ${r} 0 0 0 ${cx} ${cy - r} Z`
  } else if (waxing) {
    // Right semicircle outer arc; inner ellipse sweeps inward if crescent (cosP > 0), outward if gibbous (cosP < 0)
    const sweepInner = cosP > 0 ? 0 : 1
    litPath = `M ${cx} ${cy - r} A ${r} ${r} 0 0 1 ${cx} ${cy + r} A ${rx} ${r} 0 0 ${sweepInner} ${cx} ${cy - r} Z`
  } else {
    // Left semicircle outer arc; inner ellipse sweeps inward if crescent (cosP > 0), outward if gibbous (cosP < 0)
    const sweepInner = cosP > 0 ? 1 : 0
    litPath = `M ${cx} ${cy - r} A ${r} ${r} 0 0 0 ${cx} ${cy + r} A ${rx} ${r} 0 0 ${sweepInner} ${cx} ${cy - r} Z`
  }

  const gradId = `moon-lit-${clamped}`
  const glowId = `moon-glow-${clamped}`

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={`select-none ${className}`}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={glowId} cx="50%" cy="50%" r="50%">
          <stop offset="45%" stopColor="#E6DCC8" stopOpacity="0.22" />
          <stop offset="75%" stopColor="#D4AF37" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#D4AF37" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={gradId} cx="38%" cy="32%" r="72%">
          <stop offset="0%" stopColor="#FFFDF8" />
          <stop offset="55%" stopColor="#ECE3D0" />
          <stop offset="100%" stopColor="#CBBBA0" />
        </radialGradient>
      </defs>

      {/* Soft celestial corona */}
      <circle cx={cx} cy={cy} r="50" fill={`url(#${glowId})`} />

      {/* Dark side sphere */}
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="#171B24"
        stroke="rgba(255,255,255,0.09)"
        strokeWidth="0.7"
      />

      {/* Illuminated lunar surface */}
      <path d={litPath} fill={`url(#${gradId})`} />

      {/* Delicate lunar maria texture clipped softly inside lit area */}
      <g clipPath={`path('${litPath}')`} opacity="0.16" fill="#7D7260">
        <circle cx="42" cy="36" r="6" />
        <circle cx="58" cy="48" r="9" />
        <circle cx="38" cy="60" r="5" />
        <circle cx="52" cy="68" r="4" />
      </g>

      {/* Crisp fine rim */}
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="none"
        stroke="rgba(212, 175, 55, 0.22)"
        strokeWidth="0.6"
      />
    </svg>
  )
}
