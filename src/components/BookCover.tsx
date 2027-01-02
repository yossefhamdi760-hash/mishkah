import React, { useEffect, useRef, useState } from 'react'
import { MoreVertical, Trash2, BookOpen } from 'lucide-react'
import type { Book, CoverPattern } from '../types'

interface BookCoverProps {
  book: Book
  size?: 'sm' | 'md' | 'lg'
  onClick?: () => void
  onDelete?: (book: Book) => void
  showMenu?: boolean
  showProgress?: boolean
}

const CoverPatternSvg: React.FC<{ pattern: CoverPattern; accent: string }> = ({ pattern, accent }) => {
  if (pattern === 'arch') {
    return (
      <svg className="absolute inset-0 w-full h-full opacity-[0.16] pointer-events-none" viewBox="0 0 200 280" preserveAspectRatio="none">
        <path
          d="M32 250V108C32 62 66 36 100 24c34 12 68 38 68 84v142"
          fill="none"
          stroke={accent}
          strokeWidth="1.2"
        />
        <path
          d="M46 250V114c0-36 26-58 54-68 28 10 54 32 54 68v136"
          fill="none"
          stroke={accent}
          strokeWidth="0.7"
          strokeDasharray="3 4"
        />
        <circle cx="100" cy="76" r="14" fill="none" stroke={accent} strokeWidth="0.9" />
      </svg>
    )
  }
  if (pattern === 'star') {
    return (
      <svg className="absolute inset-0 w-full h-full opacity-[0.14] pointer-events-none" viewBox="0 0 200 280">
        <g transform="translate(100 100)" stroke={accent} fill="none" strokeWidth="0.9">
          <rect x="-42" y="-42" width="84" height="84" />
          <rect x="-42" y="-42" width="84" height="84" transform="rotate(45)" />
          <circle r="66" strokeDasharray="2 4" />
          <circle r="24" />
        </g>
        <line x1="28" y1="242" x2="172" y2="242" stroke={accent} strokeWidth="0.7" />
      </svg>
    )
  }
  if (pattern === 'rings') {
    return (
      <svg className="absolute inset-0 w-full h-full opacity-[0.15] pointer-events-none" viewBox="0 0 200 280">
        <g stroke={accent} fill="none" strokeWidth="0.85">
          <circle cx="100" cy="112" r="34" />
          <circle cx="100" cy="112" r="56" />
          <circle cx="100" cy="112" r="78" strokeDasharray="4 4" />
          <circle cx="100" cy="112" r="102" opacity="0.5" />
        </g>
      </svg>
    )
  }
  if (pattern === 'lattice') {
    return (
      <svg className="absolute inset-0 w-full h-full opacity-[0.11] pointer-events-none" viewBox="0 0 200 280">
        <defs>
          <pattern id="mishkah-diamond" width="28" height="28" patternUnits="userSpaceOnUse">
            <path d="M14 0 L28 14 L14 28 L0 14 Z" fill="none" stroke={accent} strokeWidth="0.7" />
          </pattern>
        </defs>
        <rect x="14" y="14" width="172" height="252" fill="url(#mishkah-diamond)" />
      </svg>
    )
  }
  return (
    <svg className="absolute inset-0 w-full h-full opacity-[0.14] pointer-events-none" viewBox="0 0 200 280">
      <rect x="18" y="18" width="164" height="244" fill="none" stroke={accent} strokeWidth="1" />
      <rect x="26" y="26" width="148" height="228" fill="none" stroke={accent} strokeWidth="0.6" />
      <line x1="60" y1="74" x2="140" y2="74" stroke={accent} strokeWidth="0.9" />
      <line x1="78" y1="210" x2="122" y2="210" stroke={accent} strokeWidth="0.9" />
    </svg>
  )
}

const FORMAT_BADGE: Record<Book['format'], string> = {
  seed: 'مختارات',
  epub: 'EPUB',
  md: 'MD',
  txt: 'TXT',
}

export const BookCover: React.FC<BookCoverProps> = ({
  book,
  size = 'md',
  onClick,
  onDelete,
  showMenu = false,
  showProgress = false,
}) => {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [menuOpen])

  const { coverStyle } = book
  const sizeClass =
    size === 'sm'
      ? 'w-20 sm:w-24 aspect-[2/3]'
      : size === 'lg'
        ? 'w-28 sm:w-36 md:w-40 aspect-[2/3]'
        : 'w-full aspect-[2/3]'

  return (
    <div
      className={`relative book-cover-3d overflow-visible select-none ${sizeClass} ${onClick ? 'cursor-pointer' : ''}`}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onClick()
              }
            }
          : undefined
      }
      style={{
        background: `linear-gradient(155deg, ${coverStyle.from} 0%, ${coverStyle.via} 52%, ${coverStyle.to} 100%)`,
      }}
    >
      {/* Inner clipped art layer */}
      <div className="absolute inset-0 overflow-hidden rounded-[4px_13px_13px_4px]">
        {/* Soft cloth/linen micro texture & diagonal cover sheen */}
        <div className="book-cover-texture" />
        <div className="book-cover-sheen" />

        {book.coverImage ? (
          <>
            <img
              src={book.coverImage}
              alt={book.title}
              className="w-full h-full object-cover"
              loading="lazy"
            />
            <div
              className="absolute inset-0"
              style={{
                background: 'linear-gradient(to top, rgba(8,10,13,0.72) 0%, transparent 45%, rgba(8,10,13,0.18) 100%)',
              }}
            />
          </>
        ) : (
          <>
            {/* Ambient radial sheen */}
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background: `radial-gradient(circle at 28% 20%, ${coverStyle.accent}24 0%, transparent 56%)`,
              }}
            />
            <CoverPatternSvg pattern={coverStyle.pattern} accent={coverStyle.accent} />

            {/* Delicate inner hairline border */}
            {size !== 'sm' && (
              <div
                className="absolute inset-2.5 sm:inset-3 rounded-[2px_8px_8px_2px] pointer-events-none"
                style={{ border: `1px solid ${coverStyle.accent}38` }}
              />
            )}

            {/* Cover typography */}
            <div
              className={`relative z-10 h-full flex flex-col justify-between text-center ${
                size === 'sm' ? 'p-2.5 pr-3.5' : 'p-4 pr-6 sm:p-5 sm:pr-7'
              }`}
            >
              <div className="flex items-center justify-center">
                {size === 'sm' ? (
                  <span
                    className="w-4 h-[1px] rounded-full opacity-70"
                    style={{ backgroundColor: coverStyle.accent }}
                  />
                ) : (
                  <span
                    className="text-[9px] sm:text-[10px] font-medium tracking-[0.14em] px-2 py-0.5 rounded-full"
                    style={{
                      color: coverStyle.accent,
                      backgroundColor: `${coverStyle.accent}18`,
                      border: `1px solid ${coverStyle.accent}38`,
                    }}
                  >
                    {FORMAT_BADGE[book.format]}
                  </span>
                )}
              </div>

              <div className="my-auto px-0.5">
                <h3
                  className={`font-reading font-bold leading-[1.35] line-clamp-3 ${
                    size === 'sm' ? 'text-[11px]' : size === 'lg' ? 'text-base sm:text-lg' : 'text-[17px] sm:text-[20px]'
                  }`}
                  style={{ color: coverStyle.ink, textShadow: '0 2px 10px rgba(0,0,0,0.45)' }}
                >
                  {book.title}
                </h3>
                {size !== 'sm' && (
                  <div
                    className="w-8 h-[1.5px] mx-auto my-2.5 rounded-full opacity-80"
                    style={{ backgroundColor: coverStyle.accent }}
                  />
                )}
                {size !== 'sm' && (
                  <p
                    className="text-[11px] sm:text-xs line-clamp-1 font-normal"
                    style={{ color: `${coverStyle.ink}B8` }}
                  >
                    {book.author}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-center">
                <span
                  className={`text-[9px] tracking-[0.22em] opacity-65 ${size === 'sm' ? 'hidden' : 'inline'}`}
                  style={{ color: coverStyle.accent }}
                >
                  مِشكاة
                </span>
              </div>
            </div>
          </>
        )}

        {/* Bottom mini progress bar */}
        {showProgress && book.progressPercent > 0 && (
          <div className="absolute bottom-0 inset-x-0 h-1 bg-black/45">
            <div
              className="h-full transition-all duration-500"
              style={{
                width: `${book.progressPercent}%`,
                background: `linear-gradient(to left, ${coverStyle.accent}, #3B9B7E)`,
              }}
            />
          </div>
        )}
      </div>

      {/* Discreet 3-dot kebab menu in top-left corner (RTL safe opposite spine) */}
      {showMenu && onDelete && (
        <div
          ref={menuRef}
          className="absolute top-2 left-2 z-20"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            aria-label="خيارات الكتاب"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="w-7 h-7 rounded-full flex items-center justify-center transition-all duration-200 cursor-pointer hover:scale-105"
            style={{
              backgroundColor: 'rgba(13, 15, 18, 0.88)',
              color: '#F3ECE0',
              border: '1px solid rgba(255, 255, 255, 0.14)',
            }}
          >
            <MoreVertical className="w-3.5 h-3.5" />
          </button>

          {menuOpen && (
            <div
              className="absolute top-9 left-0 min-w-[148px] rounded-xl p-1.5 animate-scale-in origin-top-left z-30"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                border: '1px solid var(--border-strong)',
                boxShadow: 'var(--shadow-float)',
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false)
                  onClick?.()
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer"
                style={{ color: 'var(--text-primary)' }}
              >
                <BookOpen className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary-text)' }} />
                <span>فتح للقراءة</span>
              </button>
              <div className="my-1 h-px" style={{ backgroundColor: 'var(--border-subtle)' }} />
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false)
                  onDelete(book)
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer text-rose-400 hover:bg-rose-500/10"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>حذف من المكتبة</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
