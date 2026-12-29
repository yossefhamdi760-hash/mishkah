import React from 'react'

interface BrandLogoProps {
  compact?: boolean
  className?: string
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ compact = false, className = '' }) => {
  return (
    <div className={`inline-flex items-center gap-3 select-none ${className}`}>
      <span
        className="relative flex items-center justify-center w-10 h-10 rounded-xl shrink-0"
        style={{
          background: 'linear-gradient(145deg, var(--accent-primary-soft), transparent)',
          border: '1px solid var(--border-strong)',
          boxShadow: '0 6px 20px -10px var(--accent-primary-glow)',
        }}
      >
        <svg viewBox="0 0 36 36" className="w-6 h-6" fill="none" aria-hidden="true">
          <path
            d="M18 5C12.2 5 8.5 10.6 8.5 17.6V29h19V17.6C27.5 10.6 23.8 5 18 5Z"
            stroke="var(--accent-primary)"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <path
            d="M18 12.2c-2.8 3.2-4.2 5.7-4.2 8a4.2 4.2 0 1 0 8.4 0c0-2.3-1.4-4.8-4.2-8Z"
            fill="var(--accent-primary)"
            fillOpacity="0.9"
          />
          <circle cx="18" cy="20.4" r="1.5" fill="var(--bg-canvas)" />
          <path d="M12.5 29h11" stroke="var(--accent-primary)" strokeWidth="1.5" strokeLinecap="round" opacity="0.7" />
        </svg>
      </span>
      {!compact && (
        <div className="flex flex-col items-start min-w-0 leading-tight">
          <span className="font-reading text-[22px] font-bold leading-none" style={{ color: 'var(--text-primary)' }}>
            مِشكاة
          </span>
          <span
            dir="ltr"
            className="inline-block text-[10px] font-semibold uppercase tracking-[0.14em] leading-normal mt-0.5 px-0.5"
            style={{ color: 'var(--accent-primary)' }}
          >
            MISHKAH
          </span>
        </div>
      )}
    </div>
  )
}
