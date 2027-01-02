import React, { useId } from 'react'

interface BrandLogoProps {
  compact?: boolean
  className?: string
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ compact = false, className = '' }) => {
  const reactId = useId()
  const gradId = `mishkah-logo-gold-${reactId.replace(/:/g, '')}`
  return (
    <div className={`inline-flex items-center gap-3 select-none ${className}`}>
      <span
        className="relative flex items-center justify-center w-10 h-10 rounded-xl shrink-0 overflow-hidden"
        style={{
          background: 'linear-gradient(145deg, rgba(229, 193, 88, 0.22), rgba(28, 59, 112, 0.9))',
          border: '1px solid var(--gold-border)',
          boxShadow: '0 8px 22px -10px rgba(229, 193, 88, 0.5)',
        }}
      >
        <svg viewBox="0 0 40 40" className="w-7 h-7" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#F5DA7C" />
              <stop offset="50%" stopColor="#E5C158" />
              <stop offset="100%" stopColor="#C89B3C" />
            </linearGradient>
          </defs>
          {/* Minimalist 8-point geometric star echo */}
          <g transform="translate(20 20)" opacity="0.34">
            <rect x="-11" y="-11" width="22" height="22" rx="2" stroke={`url(#${gradId})`} strokeWidth="0.9" />
            <rect x="-11" y="-11" width="22" height="22" rx="2" stroke={`url(#${gradId})`} strokeWidth="0.9" transform="rotate(45)" />
          </g>
          {/* Pointed Islamic arch niche */}
          <path
            d="M20 5.5C16.2 8.4 11.8 12.6 11.8 19.2V30.5C11.8 31.4 12.5 32.1 13.4 32.1H26.6C27.5 32.1 28.2 31.4 28.2 30.5V19.2C28.2 12.6 23.8 8.4 20 5.5Z"
            stroke={`url(#${gradId})`}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {/* Hanging chain */}
          <line x1="20" y1="7.8" x2="20" y2="14.2" stroke={`url(#${gradId})`} strokeWidth="1.1" strokeLinecap="round" />
          {/* Lantern cap */}
          <path d="M17.2 17c.9-1.8 2-2.2 2.8-2.2s1.9.4 2.8 2.2Z" fill={`url(#${gradId})`} opacity="0.95" />
          {/* Luminous flame */}
          <path
            d="M20 18.2c-2 2.7-3.4 4.5-3.4 6.8a3.4 3.4 0 0 0 6.8 0c0-2.3-1.4-4.1-3.4-6.8Z"
            fill={`url(#${gradId})`}
          />
          <circle cx="20" cy="25" r="1.25" fill="#FFF9EC" opacity="0.95" />
          {/* Celestial jewel */}
          <circle cx="20" cy="29.9" r="0.9" fill="#B8D7FF" />
          {/* Pedestal */}
          <path d="M10.2 34.4h19.6" stroke={`url(#${gradId})`} strokeWidth="1.35" strokeLinecap="round" opacity="0.88" />
        </svg>
      </span>
      {!compact && (
        <div className="flex flex-col items-start min-w-0 leading-tight">
          <span className="font-reading text-[23px] font-bold leading-none mishkah-gold-text">
            مِشكاة
          </span>
          <span
            dir="ltr"
            className="inline-block text-[9.5px] font-semibold uppercase tracking-[0.18em] leading-normal mt-0.5 px-0.5"
            style={{ color: 'var(--sky-accent)' }}
          >
            MISHKAH
          </span>
        </div>
      )}
    </div>
  )
}
