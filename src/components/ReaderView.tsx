import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlignJustify,
  AlignRight,
  ArrowRight,
  Bookmark,
  BookOpenText,
  Bot,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  Keyboard,
  List,
  MessageSquarePlus,
  Pause,
  Play,
  RotateCcw,
  ScrollText,
  SlidersHorizontal,
  Sparkles,
  Timer,
  Trash2,
  X,
} from 'lucide-react'
import type {
  AiLaunchPayload,
  Book,
  BookBlock,
  BookContent,
  Highlight,
  HighlightColor,
  ReaderSettings,
  StudioLaunchPayload,
} from '../types'
import { ThemeSwitcher } from './ThemeSwitcher'

interface ReaderViewProps {
  book: Book
  content: BookContent
  highlights: Highlight[]
  settings: ReaderSettings
  initialBlockIndex?: number
  pulseBlockId?: string | null
  onBack: () => void
  onUpdateSettings: (patch: Partial<ReaderSettings>) => void
  onSaveProgress: (bookId: string, blockIndex: number, percent: number) => void
  onCreateHighlight: (hl: Omit<Highlight, 'id' | 'createdAt' | 'updatedAt'>) => Promise<Highlight>
  onUpdateHighlight: (hl: Highlight) => Promise<void>
  onDeleteHighlight: (id: string) => Promise<void>
  onOpenQuoteStudio: (data: StudioLaunchPayload) => void
  onOpenAi: (data: AiLaunchPayload) => void
  onOpenVault: () => void
  onNotify: (message: string, tone?: 'success' | 'info' | 'error') => void
}

interface PendingSelection {
  blockId: string
  blockIndex: number
  startOffset: number
  endOffset: number
  quote: string
  chapterTitle?: string
  rect: { top: number; left: number; width: number }
}

const HIGHLIGHT_SWATCHES: Array<{ id: HighlightColor; label: string; hex: string }> = [
  { id: 'gold', label: 'ذهب', hex: '#D4AF37' },
  { id: 'emerald', label: 'زمرد', hex: '#3B9B7E' },
  { id: 'amber', label: 'عنبر', hex: '#D9823F' },
  { id: 'rose', label: 'ورد', hex: '#C46678' },
]

function makeGentleChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(528, ctx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(396, ctx.currentTime + 1.4)
    gain.gain.setValueAtTime(0.001, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.09, ctx.currentTime + 0.08)
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.8)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 1.9)
  } catch {
    // Ignore audio restrictions silently
  }
}

function findChapterTitle(blocks: BookBlock[], targetBlockIndex: number): string | undefined {
  for (let i = targetBlockIndex; i >= 0; i--) {
    const b = blocks[i]
    if (b && (b.type === 'h1' || b.type === 'h2' || b.type === 'h3')) {
      return b.text
    }
  }
  return undefined
}

/** Calculate text offset inside a block container element for selection anchoring */
function getSelectionOffsetWithin(root: HTMLElement, node: Node, offset: number): number {
  const range = document.createRange()
  range.setStart(root, 0)
  range.setEnd(node, offset)
  return range.toString().length
}

/** Renders block text with inline highlight spans cleanly without losing HTML when no highlights overlap */
function renderHighlightedSegments(
  block: BookBlock,
  blockHighlights: Highlight[],
  onClickHighlight: (hl: Highlight, e: React.MouseEvent) => void
): React.ReactNode {
  if (blockHighlights.length === 0) {
    if (block.html) {
      return <span dangerouslySetInnerHTML={{ __html: block.html }} />
    }
    return block.text
  }

  const text = block.text
  const sorted = [...blockHighlights]
    .map((hl) => ({
      hl,
      start: Math.max(0, Math.min(text.length, hl.startOffset)),
      end: Math.max(0, Math.min(text.length, hl.endOffset)),
    }))
    .filter((item) => item.end > item.start)
    .sort((a, b) => a.start - b.start || b.end - a.end)

  if (sorted.length === 0) {
    if (block.html) return <span dangerouslySetInnerHTML={{ __html: block.html }} />
    return text
  }

  const nodes: React.ReactNode[] = []
  let cursor = 0

  for (const { hl, start, end } of sorted) {
    if (end <= cursor) continue
    const safeStart = Math.max(start, cursor)
    if (safeStart > cursor) {
      nodes.push(<React.Fragment key={`t-${cursor}`}>{text.slice(cursor, safeStart)}</React.Fragment>)
    }
    nodes.push(
      <mark
        key={hl.id}
        data-hl-id={hl.id}
        onClick={(e) => {
          e.stopPropagation()
          onClickHighlight(hl, e)
        }}
        title={hl.note ? `هامش: ${hl.note}` : 'اضغط للتعديل أو صناعة بطاقة'}
        className={`mishkah-hl mishkah-hl-${hl.color} text-inherit`}
      >
        {text.slice(safeStart, end)}
      </mark>
    )
    cursor = end
  }

  if (cursor < text.length) {
    nodes.push(<React.Fragment key={`t-end-${cursor}`}>{text.slice(cursor)}</React.Fragment>)
  }

  return nodes
}

export const ReaderView: React.FC<ReaderViewProps> = ({
  book,
  content,
  highlights,
  settings,
  initialBlockIndex,
  pulseBlockId,
  onBack,
  onUpdateSettings,
  onSaveProgress,
  onCreateHighlight,
  onUpdateHighlight,
  onDeleteHighlight,
  onOpenQuoteStudio,
  onOpenAi,
  onOpenVault,
  onNotify,
}) => {
  const [chromeVisible, setChromeVisible] = useState(true)
  const [tocOpen, setTocOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [timerOpen, setTimerOpen] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)

  const [activeBlockIndex, setActiveBlockIndex] = useState(
    initialBlockIndex ?? book.progressBlockIndex ?? 0
  )
  const [progressPercent, setProgressPercent] = useState(book.progressPercent ?? 0)
  const [activeHighlight, setActiveHighlight] = useState<Highlight | null>(null)
  const [editingNoteText, setEditingNoteText] = useState('')
  const [pendingSelection, setPendingSelection] = useState<PendingSelection | null>(null)
  const [noteInputOpen, setNoteInputOpen] = useState(false)
  const [draftNote, setDraftNote] = useState('')
  const [draftColor, setDraftColor] = useState<HighlightColor>('gold')
  const [pulsingId, setPulsingId] = useState<string | null>(pulseBlockId ?? null)

  // Calm reading timer state
  const [timerSecondsLeft, setTimerSecondsLeft] = useState(settings.timerMinutes * 60)
  const [timerRunning, setTimerRunning] = useState(false)

  // Paginated reading state
  const [currentPage, setCurrentPage] = useState(0)
  const [pageTurnDir, setPageTurnDir] = useState<'next' | 'prev'>('next')

  const lastScrollY = useRef(0)
  const initialTargetBlockRef = useRef(initialBlockIndex ?? book.progressBlockIndex ?? 0)
  const saveTimeoutRef = useRef<number | null>(null)
  const articleRef = useRef<HTMLElement>(null)
  const blockRefs = useRef<Map<number, HTMLElement>>(new Map())

  const visibleBlocks = useMemo(
    () =>
      content.blocks.filter(
        (b, idx) => !(idx === 0 && b.type === 'h1' && b.text.trim() === book.title.trim())
      ),
    [content.blocks, book.title]
  )

  // Smart balanced page builder for Apple Books-style paginated reading
  const pages = useMemo(() => {
    const targetWeight = Math.max(
      420,
      Math.round(
        1020 * (21 / settings.fontSize) * (2.0 / settings.lineHeight) * (settings.maxWidth / 700)
      )
    )
    const buckets: BookBlock[][] = []
    let current: BookBlock[] = []
    let weight = 0

    for (const block of visibleBlocks) {
      if (block.type === 'hr') {
        if (current.length > 0) current.push(block)
        weight += 65
        continue
      }

      // Start a clean page if approaching weight limit or starting a major chapter heading late on a page
      const isChapterHeading = (block.type === 'h1' || block.type === 'h2') && current.length >= 2 && weight > targetWeight * 0.48
      const blockCost =
        block.text.length +
        (block.type === 'h1' || block.type === 'h2' ? 140 : block.type === 'blockquote' ? 110 : 75)

      if (current.length > 0 && (isChapterHeading || weight + blockCost > targetWeight)) {
        buckets.push(current)
        current = []
        weight = 0
      }

      current.push(block)
      weight += blockCost
    }

    if (current.length > 0) buckets.push(current)
    return buckets.length > 0 ? buckets : [[]]
  }, [visibleBlocks, settings.fontSize, settings.lineHeight, settings.maxWidth])

  const totalPages = pages.length
  const safePageIndex = Math.min(currentPage, Math.max(0, totalPages - 1))
  const blocksToRender = settings.readingMode === 'paginated' ? pages[safePageIndex] || [] : visibleBlocks

  const findPageForBlock = useCallback(
    (blockIdx: number) => {
      const idx = pages.findIndex((page) => page.some((b) => b.blockIndex === blockIdx))
      return idx >= 0 ? idx : 0
    },
    [pages]
  )

  // First chapter heading index so dividers only appear BETWEEN chapters, never before the opening heading
  const firstH2Index = useMemo(() => {
    const found = visibleBlocks.find((b) => b.type === 'h2')
    return found ? found.blockIndex : -1
  }, [visibleBlocks])

  const highlightsByBlock = useMemo(() => {
    const map = new Map<string, Highlight[]>()
    for (const hl of highlights) {
      if (hl.bookId !== book.id) continue
      const existing = map.get(hl.blockId)
      if (existing) existing.push(hl)
      else map.set(hl.blockId, [hl])
    }
    return map
  }, [highlights, book.id])

  const currentChapterTitle = useMemo(
    () => findChapterTitle(content.blocks, activeBlockIndex) || book.title,
    [content.blocks, activeBlockIndex, book.title]
  )

  const activeTocId = useMemo(() => {
    let matched = content.toc[0]?.id
    for (const item of content.toc) {
      if (item.blockIndex <= activeBlockIndex) matched = item.id
      else break
    }
    return matched
  }, [content.toc, activeBlockIndex])

  // Initial scroll / page restore (to deep-link block or saved progress)
  useEffect(() => {
    const targetIdx = initialTargetBlockRef.current
    if (settings.readingMode === 'paginated') {
      const pg = findPageForBlock(targetIdx)
      setCurrentPage(pg)
      window.scrollTo({ top: 0, behavior: 'auto' })
      return
    }
    const raf = requestAnimationFrame(() => {
      if (targetIdx > 0) {
        const el = blockRefs.current.get(targetIdx)
        if (el) {
          el.scrollIntoView({ behavior: 'auto', block: 'center' })
          lastScrollY.current = window.scrollY
        }
      } else {
        window.scrollTo({ top: 0, behavior: 'auto' })
        lastScrollY.current = 0
      }
    })
    return () => cancelAnimationFrame(raf)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book.id])

  // Clear pulse animation after 2.4s
  useEffect(() => {
    if (!pulseBlockId) return
    const t = window.setTimeout(() => setPulsingId(null), 2400)
    return () => window.clearTimeout(t)
  }, [pulseBlockId])

  // Timer countdown effect
  useEffect(() => {
    if (!timerRunning) return
    const id = window.setInterval(() => {
      setTimerSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false)
          makeGentleChime()
          onNotify('انتهت جلسة القراءة الهادئة — خذ نفساً عميقاً.', 'success')
          return settings.timerMinutes * 60
        }
        return prev - 1
      })
    }, 1000)
    return () => window.clearInterval(id)
  }, [timerRunning, settings.timerMinutes, onNotify])

  // Sync scroll -> auto-hide header + progress persistence + active block detection
  useEffect(() => {
    if (settings.readingMode === 'paginated') {
      return
    }
    const onScroll = () => {
      const y = window.scrollY
      const delta = y - lastScrollY.current

      if (y < 70) {
        setChromeVisible(true)
      } else if (delta > 12 && !tocOpen && !settingsOpen && !timerOpen) {
        setChromeVisible(false)
      } else if (delta < -10) {
        setChromeVisible(true)
      }
      lastScrollY.current = y

      const docHeight = document.documentElement.scrollHeight - window.innerHeight
      const pct = docHeight > 0 ? Math.min(100, Math.max(0, Math.round((y / docHeight) * 100))) : 100
      setProgressPercent(pct)

      // Determine block nearest the upper-middle reading line
      const probeY = window.innerHeight * 0.34
      let closestIdx = 0
      let minDist = Infinity
      blockRefs.current.forEach((el, idx) => {
        const rect = el.getBoundingClientRect()
        const dist = Math.abs(rect.top - probeY)
        if (dist < minDist) {
          minDist = dist
          closestIdx = idx
        }
      })

      if (!settings.focusMode) {
        setActiveBlockIndex(closestIdx)
      }

      if (saveTimeoutRef.current) window.clearTimeout(saveTimeoutRef.current)
      saveTimeoutRef.current = window.setTimeout(() => {
        onSaveProgress(book.id, closestIdx, pct)
      }, 450)
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (saveTimeoutRef.current) window.clearTimeout(saveTimeoutRef.current)
    }
  }, [book.id, onSaveProgress, tocOpen, settingsOpen, timerOpen, settings.focusMode, settings.readingMode])

  const goToPage = useCallback(
    (nextPage: number, direction?: 'next' | 'prev') => {
      const clamped = Math.max(0, Math.min(totalPages - 1, nextPage))
      if (clamped === safePageIndex) return
      setPageTurnDir(direction ?? (clamped > safePageIndex ? 'next' : 'prev'))
      setCurrentPage(clamped)
      const firstBlock = pages[clamped]?.[0]
      if (firstBlock) {
        setActiveBlockIndex(firstBlock.blockIndex)
      }
      const pct = totalPages > 1 ? Math.round((clamped / (totalPages - 1)) * 100) : 100
      setProgressPercent(pct)
      onSaveProgress(book.id, firstBlock?.blockIndex ?? 0, pct)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    },
    [totalPages, safePageIndex, pages, book.id, onSaveProgress]
  )

  const handleSwitchReadingMode = useCallback(
    (mode: 'scroll' | 'paginated') => {
      if (mode === settings.readingMode) return
      onUpdateSettings({ readingMode: mode })
      if (mode === 'paginated') {
        const pg = findPageForBlock(activeBlockIndex)
        setCurrentPage(pg)
        const pct = totalPages > 1 ? Math.round((pg / (totalPages - 1)) * 100) : 100
        setProgressPercent(pct)
        window.scrollTo({ top: 0, behavior: 'auto' })
      } else {
        requestAnimationFrame(() => {
          blockRefs.current.get(activeBlockIndex)?.scrollIntoView({ behavior: 'auto', block: 'center' })
        })
      }
    },
    [settings.readingMode, onUpdateSettings, findPageForBlock, activeBlockIndex, totalPages]
  )

  const jumpToBlock = useCallback((blockIndex: number) => {
    setTocOpen(false)
    if (settings.readingMode === 'paginated') {
      const pg = findPageForBlock(blockIndex)
      goToPage(pg, pg >= safePageIndex ? 'next' : 'prev')
      return
    }
    const el = blockRefs.current.get(blockIndex)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      setActiveBlockIndex(blockIndex)
      const pct =
        content.blocks.length > 1
          ? Math.round((blockIndex / (content.blocks.length - 1)) * 100)
          : 0
      setProgressPercent(pct)
      onSaveProgress(book.id, blockIndex, pct)
    }
  }, [book.id, content.blocks.length, onSaveProgress, settings.readingMode, findPageForBlock, goToPage, safePageIndex])

  // Handle text selection inside the reading article
  const handleSelectionCheck = useCallback(() => {
    const sel = window.getSelection()
    if (!sel || sel.isCollapsed || !articleRef.current) {
      return
    }
    const text = sel.toString().trim()
    if (text.length < 2) {
      return
    }
    const anchorNode = sel.anchorNode
    const focusNode = sel.focusNode
    if (!anchorNode || !focusNode || !articleRef.current.contains(anchorNode)) {
      return
    }

    const range = sel.getRangeAt(0)
    const startEl =
      range.startContainer.nodeType === Node.ELEMENT_NODE
        ? (range.startContainer as Element)
        : range.startContainer.parentElement
    const blockEl = startEl?.closest('[data-block-id]') as HTMLElement | null
    if (!blockEl) return

    const blockId = blockEl.getAttribute('data-block-id') || ''
    const blockIndex = Number(blockEl.getAttribute('data-block-index') || '0')
    const block = content.blocks[blockIndex]
    if (!block || block.type === 'hr') return

    // Anchor cleanly within the single block container
    let startOffset = 0
    let endOffset = 0
    try {
      const contentEl = (blockEl.querySelector('[data-block-text]') as HTMLElement) || blockEl
      if (contentEl.contains(range.startContainer) && contentEl.contains(range.endContainer)) {
        startOffset = getSelectionOffsetWithin(contentEl, range.startContainer, range.startOffset)
        endOffset = getSelectionOffsetWithin(contentEl, range.endContainer, range.endOffset)
      } else {
        const idx = block.text.indexOf(text)
        startOffset = idx >= 0 ? idx : 0
        endOffset = idx >= 0 ? idx + text.length : Math.min(text.length, block.text.length)
      }
    } catch {
      const idx = block.text.indexOf(text)
      startOffset = idx >= 0 ? idx : 0
      endOffset = idx >= 0 ? idx + text.length : Math.min(text.length, block.text.length)
    }

    const rect = range.getBoundingClientRect()
    const quote =
      endOffset > startOffset && block.text.slice(startOffset, endOffset).trim().length >= 2
        ? block.text.slice(startOffset, endOffset).trim()
        : text

    setActiveHighlight(null)
    setNoteInputOpen(false)
    setDraftNote('')
    setPendingSelection({
      blockId,
      blockIndex,
      startOffset: Math.min(startOffset, endOffset),
      endOffset: Math.max(startOffset, endOffset),
      quote,
      chapterTitle: findChapterTitle(content.blocks, blockIndex),
      rect: {
        top: rect.top,
        left: rect.left + rect.width / 2,
        width: rect.width,
      },
    })
  }, [content.blocks])

  useEffect(() => {
    const onPointerUp = () => {
      window.setTimeout(handleSelectionCheck, 35)
    }
    const onSelectionChange = () => {
      const sel = window.getSelection()
      if (sel && sel.isCollapsed && !noteInputOpen) {
        setPendingSelection(null)
      }
    }
    document.addEventListener('mouseup', onPointerUp)
    document.addEventListener('touchend', onPointerUp)
    document.addEventListener('selectionchange', onSelectionChange)
    return () => {
      document.removeEventListener('mouseup', onPointerUp)
      document.removeEventListener('touchend', onPointerUp)
      document.removeEventListener('selectionchange', onSelectionChange)
    }
  }, [handleSelectionCheck, noteInputOpen])

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const isTyping =
        target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.isContentEditable
      if (isTyping) {
        if (e.key === 'Escape') {
          setNoteInputOpen(false)
          setPendingSelection(null)
          setActiveHighlight(null)
        }
        return
      }

      if (e.key === 'Escape') {
        setTocOpen(false)
        setSettingsOpen(false)
        setTimerOpen(false)
        setShortcutsOpen(false)
        setPendingSelection(null)
        setActiveHighlight(null)
        setNoteInputOpen(false)
        setChromeVisible(true)
        return
      }

      if (e.key === 'f' || e.key === 'F' || e.key === 'ب') {
        e.preventDefault()
        onUpdateSettings({ focusMode: !settings.focusMode })
        onNotify(!settings.focusMode ? 'تم تفعيل وضع التركيز' : 'تم إيقاف وضع التركيز', 'info')
        return
      }
      if (e.key === 't' || e.key === 'T' || e.key === 'ف') {
        e.preventDefault()
        setTocOpen((v) => !v)
        setSettingsOpen(false)
        setTimerOpen(false)
        return
      }
      if (e.key === 's' || e.key === 'S' || e.key === 'س') {
        e.preventDefault()
        setSettingsOpen((v) => !v)
        setTocOpen(false)
        setTimerOpen(false)
        return
      }
      if (e.key === 'c' || e.key === 'C' || e.key === 'ؤ') {
        e.preventDefault()
        setTimerOpen((v) => !v)
        setSettingsOpen(false)
        setTocOpen(false)
        return
      }
      if (e.key === '?') {
        e.preventDefault()
        setShortcutsOpen((v) => !v)
        return
      }

      // Paginated mode RTL arrow key turns (Left = Next page, Right = Previous page)
      if (settings.readingMode === 'paginated' && !tocOpen && !settingsOpen && !timerOpen) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault()
          goToPage(safePageIndex + 1, 'next')
          return
        }
        if (e.key === 'ArrowRight') {
          e.preventDefault()
          goToPage(safePageIndex - 1, 'prev')
          return
        }
      }

      // Paragraph navigation in Focus Mode (or ArrowDown/ArrowUp/j/k)
      if ((e.key === 'j' || e.key === 'ArrowDown') && settings.focusMode) {
        e.preventDefault()
        let next = activeBlockIndex + 1
        while (next < content.blocks.length && content.blocks[next].type === 'hr') next++
        if (next < content.blocks.length) {
          setActiveBlockIndex(next)
          blockRefs.current.get(next)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        }
      } else if ((e.key === 'k' || e.key === 'ArrowUp') && settings.focusMode) {
        e.preventDefault()
        let prev = activeBlockIndex - 1
        while (prev >= 0 && content.blocks[prev].type === 'hr') prev--
        if (prev >= 0) {
          setActiveBlockIndex(prev)
          blockRefs.current.get(prev)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [settings.focusMode, settings.readingMode, activeBlockIndex, content.blocks, onUpdateSettings, onNotify, tocOpen, settingsOpen, timerOpen, goToPage, safePageIndex])

  const commitHighlight = async (color: HighlightColor, note = '') => {
    if (!pendingSelection) return
    await onCreateHighlight({
      bookId: book.id,
      bookTitle: book.title,
      bookAuthor: book.author,
      chapterTitle: pendingSelection.chapterTitle,
      blockId: pendingSelection.blockId,
      blockIndex: pendingSelection.blockIndex,
      startOffset: pendingSelection.startOffset,
      endOffset: pendingSelection.endOffset,
      quote: pendingSelection.quote,
      note: note.trim(),
      color,
    })
    window.getSelection()?.removeAllRanges()
    setPendingSelection(null)
    setNoteInputOpen(false)
    setDraftNote('')
    onNotify(note.trim() ? 'حُفظ التظليل مع الهامش في دفتر الخلاصات' : 'حُفظ التظليل بنجاح', 'success')
  }

  const handleCopyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      onNotify('نُسخ الاقتباس إلى الحافظة', 'success')
    } catch {
      onNotify('تعذر النسخ التلقائي', 'error')
    }
  }

  const openStudioFromSelection = () => {
    if (!pendingSelection) return
    onOpenQuoteStudio({
      quote: pendingSelection.quote,
      bookTitle: book.title,
      author: book.author,
      chapterTitle: pendingSelection.chapterTitle,
    })
    window.getSelection()?.removeAllRanges()
    setPendingSelection(null)
    setNoteInputOpen(false)
  }

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60)
    const s = sec % 60
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  }

  const timerProgress =
    1 - timerSecondsLeft / Math.max(1, settings.timerMinutes * 60)

  const handleSetTimerDuration = (mins: number) => {
    setTimerRunning(false)
    setTimerSecondsLeft(mins * 60)
    onUpdateSettings({ timerMinutes: mins })
  }

  return (
    <div className="min-h-dvh relative pb-36">
      {/* Subtle hover zone at top to reveal auto-hidden header on desktop */}
      <div
        className="fixed top-0 inset-x-0 h-5 z-30 hidden md:block"
        onMouseEnter={() => setChromeVisible(true)}
      />

      {/* Auto-Hiding Top Toolbar */}
      <header
        className={`fixed top-0 inset-x-0 z-40 transition-transform duration-300 ease-out ${
          chromeVisible || settings.readingMode === 'paginated' ? 'translate-y-0' : '-translate-y-full'
        }`}
      >
        <div
          className="surface-glass px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4"
          style={{ borderTop: 'none', borderLeft: 'none', borderRight: 'none' }}
        >
          {/* Right cluster: Back + Book title */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl text-xs sm:text-sm font-medium transition-colors cursor-pointer shrink-0 hover:bg-white/5"
              style={{ color: 'var(--text-primary)' }}
              aria-label="العودة للمكتبة"
            >
              <ArrowRight className="w-4 h-4" />
              <span className="hidden sm:inline">المكتبة</span>
            </button>
            <div className="h-5 w-px hidden sm:block" style={{ backgroundColor: 'var(--border-subtle)' }} />
            <div className="min-w-0">
              <div
                className="font-reading text-sm sm:text-base font-bold truncate"
                style={{ color: 'var(--text-primary)' }}
              >
                {book.title}
              </div>
              <div className="text-[11px] truncate hidden sm:block" style={{ color: 'var(--text-muted)' }}>
                {currentChapterTitle}
              </div>
            </div>
          </div>

          {/* Left cluster: Controls */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {/* Timer */}
            <button
              type="button"
              onClick={() => {
                setTimerOpen((v) => !v)
                setSettingsOpen(false)
                setTocOpen(false)
              }}
              title="مؤقت القراءة الهادئ (C)"
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer"
              style={{
                backgroundColor: timerRunning || timerOpen ? 'var(--accent-primary-soft)' : 'transparent',
                color: timerRunning || timerOpen ? 'var(--accent-primary-text)' : 'var(--text-secondary)',
                border: timerRunning ? '1px solid var(--border-strong)' : '1px solid transparent',
              }}
            >
              <Timer className="w-4 h-4" />
              <span className={timerRunning ? 'tabular-nums inline' : 'hidden lg:inline tabular-nums'}>
                {timerRunning ? formatTimer(timerSecondsLeft) : 'المؤقت'}
              </span>
            </button>

            {/* Focus Mode */}
            <button
              type="button"
              onClick={() => {
                onUpdateSettings({ focusMode: !settings.focusMode })
                onNotify(!settings.focusMode ? 'تم تفعيل وضع التركيز' : 'تم إيقاف وضع التركيز', 'info')
              }}
              title="وضع التركيز (F)"
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer"
              style={{
                backgroundColor: settings.focusMode ? 'var(--accent-primary-soft)' : 'transparent',
                color: settings.focusMode ? 'var(--accent-primary-text)' : 'var(--text-secondary)',
                border: settings.focusMode ? '1px solid var(--border-strong)' : '1px solid transparent',
              }}
            >
              <Eye className="w-4 h-4" />
              <span className="hidden lg:inline">تركيز</span>
            </button>

            {/* Typography Settings */}
            <button
              type="button"
              onClick={() => {
                setSettingsOpen((v) => !v)
                setTimerOpen(false)
                setTocOpen(false)
              }}
              title="إعدادات الخط والعرض (S)"
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer"
              style={{
                backgroundColor: settingsOpen ? 'var(--accent-primary-soft)' : 'transparent',
                color: settingsOpen ? 'var(--accent-primary-text)' : 'var(--text-secondary)',
              }}
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span className="hidden lg:inline">العرض</span>
            </button>

            {/* TOC */}
            <button
              type="button"
              onClick={() => {
                setTocOpen((v) => !v)
                setSettingsOpen(false)
                setTimerOpen(false)
              }}
              title="الفهرس (T)"
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer"
              style={{
                backgroundColor: tocOpen ? 'var(--accent-primary-soft)' : 'transparent',
                color: tocOpen ? 'var(--accent-primary-text)' : 'var(--text-secondary)',
              }}
            >
              <List className="w-4 h-4" />
              <span className="hidden sm:inline">الفهرس</span>
            </button>

            {/* Shortcuts hint (Desktop) */}
            <button
              type="button"
              onClick={() => setShortcutsOpen(true)}
              title="اختصارات لوحة المفاتيح (?)"
              className="hidden md:inline-flex items-center justify-center w-9 h-9 rounded-xl transition-colors cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              <Keyboard className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Hairline glowing progress bar */}
        <div className="h-[2px] w-full" style={{ backgroundColor: 'var(--border-subtle)' }}>
          <div
            className="h-full transition-all duration-200"
            style={{
              width: `${progressPercent}%`,
              background: 'linear-gradient(to left, var(--accent-primary), var(--accent-secondary))',
              boxShadow: '0 0 10px var(--accent-primary-glow)',
            }}
          />
        </div>
      </header>

      {/* Main Reading Sanctuary */}
      <main
        className="relative px-5 sm:px-8 pt-28 sm:pt-32"
        onClick={(e) => {
          const target = e.target as HTMLElement
          if (target.closest('mark, button, input, textarea, [role="dialog"]')) return
          const sel = window.getSelection()
          if (sel && !sel.isCollapsed) return
          if (!settings.focusMode && settings.readingMode === 'scroll') {
            setChromeVisible((v) => !v)
          }
          setActiveHighlight(null)
        }}
      >
        {/* Subtle Apple Books desktop edge-click page flippers (paginated mode only) */}
        {settings.readingMode === 'paginated' && (
          <>
            <button
              type="button"
              disabled={safePageIndex <= 0}
              onClick={() => goToPage(safePageIndex - 1, 'prev')}
              aria-label="الصفحة السابقة"
              className="hidden lg:flex fixed top-20 bottom-20 right-2 w-14 z-20 items-center justify-center rounded-2xl opacity-0 hover:opacity-100 transition-opacity duration-300 cursor-pointer disabled:pointer-events-none"
              style={{ color: 'var(--text-muted)' }}
            >
              <ChevronRight className="w-7 h-7" />
            </button>
            <button
              type="button"
              disabled={safePageIndex >= totalPages - 1}
              onClick={() => goToPage(safePageIndex + 1, 'next')}
              aria-label="الصفحة التالية"
              className="hidden lg:flex fixed top-20 bottom-20 left-2 w-14 z-20 items-center justify-center rounded-2xl opacity-0 hover:opacity-100 transition-opacity duration-300 cursor-pointer disabled:pointer-events-none"
              style={{ color: 'var(--text-muted)' }}
            >
              <ChevronLeft className="w-7 h-7" />
            </button>
          </>
        )}
        <article
          ref={articleRef}
          className={`mx-auto transition-all duration-300 ${
            settings.fontFamily === 'amiri' ? 'font-reading' : 'font-ui'
          } ${settings.focusMode ? 'focus-mode-active' : ''}`}
          style={{
            maxWidth: `${settings.maxWidth}px`,
            fontSize: `${settings.fontSize}px`,
            lineHeight: settings.lineHeight,
            textAlign: settings.textAlign,
            color: 'var(--text-primary)',
          }}
        >
          {/* Editorial Opening Ornament (shown on page 1 in paginated mode or always in scroll mode) */}
          {(settings.readingMode === 'scroll' || safePageIndex === 0) && (
            <div className="text-center mb-14 sm:mb-16 select-none">
              <div
                className="inline-flex items-center gap-2 text-xs font-ui px-3.5 py-1 rounded-full mb-5"
                style={{
                  backgroundColor: 'var(--accent-primary-soft)',
                  color: 'var(--accent-primary-text)',
                  border: '1px solid var(--border-strong)',
                }}
              >
                <span>{book.category || book.format.toUpperCase()}</span>
                <span className="opacity-40">·</span>
                <span>{book.readingMinutes} دقيقة قراءة</span>
              </div>
              <h1
                className="font-reading text-3xl sm:text-4xl md:text-[44px] font-bold leading-[1.35] mb-3"
                style={{ color: 'var(--text-primary)' }}
              >
                {book.title}
              </h1>
              <p className="font-ui text-sm sm:text-base" style={{ color: 'var(--text-muted)' }}>
                {book.author}
              </p>
              <div className="chapter-divider" aria-hidden="true">
                <span className="w-1.5 h-1.5 rotate-45 shrink-0" style={{ backgroundColor: 'var(--accent-primary)' }} />
              </div>
            </div>
          )}

          {/* Content Blocks with refined rhythm, chapter dividers, and optional page-turn animation */}
          <div
            key={settings.readingMode === 'paginated' ? `page-${safePageIndex}` : 'scroll-view'}
            className={`space-y-7 sm:space-y-8 ${
              settings.readingMode === 'paginated'
                ? pageTurnDir === 'next'
                  ? 'page-turn-next'
                  : 'page-turn-prev'
                : ''
            }`}
            style={{
              minHeight: settings.readingMode === 'paginated' ? '56vh' : undefined,
            }}
          >
            {blocksToRender.map((block) => {
              const blockHighlights = highlightsByBlock.get(block.id) || []
              const isFocused = settings.focusMode && activeBlockIndex === block.blockIndex
              const isPulsing = pulsingId === block.id
              const showChapterDivider = block.type === 'h2' && firstH2Index !== -1 && block.blockIndex > firstH2Index

              const commonProps = {
                ref: (el: HTMLElement | null) => {
                  if (el) blockRefs.current.set(block.blockIndex, el)
                  else blockRefs.current.delete(block.blockIndex)
                },
                'data-block-id': block.id,
                'data-block-index': block.blockIndex,
                'data-focused': isFocused ? 'true' : 'false',
                onMouseEnter: () => {
                  if (settings.focusMode) setActiveBlockIndex(block.blockIndex)
                },
                onClick: () => {
                  if (settings.focusMode) setActiveBlockIndex(block.blockIndex)
                },
                className: `reader-block ${isPulsing ? 'block-pulse' : ''}`,
              }

              if (block.type === 'hr') {
                return (
                  <div key={block.id} className="chapter-divider" aria-hidden="true">
                    <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: 'var(--accent-primary)' }} />
                  </div>
                )
              }

              if (block.type === 'h1') {
                return (
                  <h1
                    key={block.id}
                    {...commonProps}
                    className={`${commonProps.className} font-reading text-[1.58em] font-bold leading-[1.42] pt-10 pb-2 text-right`}
                    style={{ color: 'var(--text-primary)' }}
                  >
                    <span data-block-text="true">
                      {renderHighlightedSegments(block, blockHighlights, (hl) => {
                        setActiveHighlight(hl)
                        setEditingNoteText(hl.note)
                      })}
                    </span>
                  </h1>
                )
              }

              if (block.type === 'h2') {
                return (
                  <React.Fragment key={block.id}>
                    {showChapterDivider && (
                      <div className="chapter-divider" aria-hidden="true">
                        <span
                          className="w-1.5 h-1.5 rotate-45 shrink-0"
                          style={{ backgroundColor: 'var(--accent-primary)' }}
                        />
                      </div>
                    )}
                    <h2
                      {...commonProps}
                      className={`${commonProps.className} font-reading text-[1.34em] font-bold leading-[1.48] ${showChapterDivider ? 'pt-2' : 'pt-8'} pb-1 text-right flex items-center gap-3`}
                      style={{ color: 'var(--accent-primary-text)' }}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0 opacity-85"
                        style={{ backgroundColor: 'var(--accent-primary)', boxShadow: '0 0 8px var(--accent-primary-glow)' }}
                      />
                      <span data-block-text="true">
                        {renderHighlightedSegments(block, blockHighlights, (hl) => {
                          setActiveHighlight(hl)
                          setEditingNoteText(hl.note)
                        })}
                      </span>
                    </h2>
                  </React.Fragment>
                )
              }

              if (block.type === 'h3') {
                return (
                  <h3
                    key={block.id}
                    {...commonProps}
                    className={`${commonProps.className} font-reading text-[1.12em] font-bold leading-[1.5] pt-5 text-right`}
                    style={{ color: 'var(--text-primary)' }}
                  >
                    <span data-block-text="true">
                      {renderHighlightedSegments(block, blockHighlights, (hl) => {
                        setActiveHighlight(hl)
                        setEditingNoteText(hl.note)
                      })}
                    </span>
                  </h3>
                )
              }

              if (block.type === 'blockquote') {
                return (
                  <blockquote
                    key={block.id}
                    {...commonProps}
                    className={`${commonProps.className} my-8 pr-5 sm:pr-6 pl-4 py-4 rounded-l-2xl italic`}
                    style={{
                      borderRight: '3px solid var(--accent-primary)',
                      backgroundColor: 'var(--accent-primary-soft)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <span data-block-text="true">
                      {renderHighlightedSegments(block, blockHighlights, (hl) => {
                        setActiveHighlight(hl)
                        setEditingNoteText(hl.note)
                      })}
                    </span>
                  </blockquote>
                )
              }

              if (block.type === 'li') {
                return (
                  <p
                    key={block.id}
                    {...commonProps}
                    className={`${commonProps.className} pr-5 relative text-right`}
                    style={{ color: 'var(--text-primary)' }}
                  >
                    <span
                      className="absolute right-0 top-[0.65em] w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: 'var(--accent-primary)' }}
                      aria-hidden="true"
                    />
                    <span data-block-text="true">
                      {renderHighlightedSegments(block, blockHighlights, (hl) => {
                        setActiveHighlight(hl)
                        setEditingNoteText(hl.note)
                      })}
                    </span>
                  </p>
                )
              }

              return (
                <p
                  key={block.id}
                  {...commonProps}
                  className={`${commonProps.className} tracking-[0.005em]`}
                >
                  <span data-block-text="true">
                    {renderHighlightedSegments(block, blockHighlights, (hl) => {
                      setActiveHighlight(hl)
                      setEditingNoteText(hl.note)
                    })}
                  </span>
                </p>
              )
            })}
          </div>

          {/* End of Book Editorial Colophon (only in scroll mode or on the final page) */}
          {(settings.readingMode === 'scroll' || safePageIndex === totalPages - 1) && (
          <footer className="mt-20 pt-12 text-center font-ui border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <div
              className="inline-flex items-center justify-center w-12 h-12 rounded-2xl mb-4"
              style={{
                backgroundColor: 'var(--accent-primary-soft)',
                color: 'var(--accent-primary-text)',
                border: '1px solid var(--border-strong)',
              }}
            >
              <Check className="w-6 h-6" />
            </div>
            <h3 className="font-reading text-2xl font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
              تمّ بحمد الله
            </h3>
            <p className="text-xs sm:text-sm mb-6" style={{ color: 'var(--text-muted)' }}>
              وصلت إلى نهاية «{book.title}» · لديك {highlights.filter((h) => h.bookId === book.id).length} تظليلاً محفوظاً
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onOpenVault}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer"
                style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
              >
                <Bookmark className="w-4 h-4" />
                <span>تصفّح الخلاصات</span>
              </button>
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-medium cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <ArrowRight className="w-4 h-4" />
                <span>العودة للمكتبة</span>
              </button>
            </div>
          </footer>
          )}
        </article>
      </main>

      {/* Bottom Reading Footer / Apple Books Page Turn Controls */}
      <div
        className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-30 transition-all duration-300 ${
          (chromeVisible || settings.readingMode === 'paginated') && !pendingSelection
            ? 'opacity-100 translate-y-0'
            : 'opacity-0 translate-y-4 pointer-events-none'
        }`}
      >
        {settings.readingMode === 'paginated' ? (
          <div
            className="surface-glass px-2.5 py-1.5 rounded-full flex items-center gap-2 sm:gap-3 text-xs font-medium"
            style={{ color: 'var(--text-secondary)', boxShadow: 'var(--shadow-float)' }}
          >
            <button
              type="button"
              disabled={safePageIndex <= 0}
              onClick={() => goToPage(safePageIndex - 1, 'prev')}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed hover:bg-white/5"
              style={{ color: 'var(--text-primary)' }}
              aria-label="الصفحة السابقة"
            >
              <ChevronRight className="w-4 h-4" />
              <span className="hidden sm:inline">السابق</span>
            </button>

            <span className="tabular-nums px-2 text-[11px] sm:text-xs font-semibold" style={{ color: 'var(--accent-primary-text)' }}>
              صفحة {safePageIndex + 1} من {totalPages}
            </span>

            <button
              type="button"
              disabled={safePageIndex >= totalPages - 1}
              onClick={() => goToPage(safePageIndex + 1, 'next')}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed hover:bg-white/5"
              style={{ color: 'var(--text-primary)' }}
              aria-label="الصفحة التالية"
            >
              <span className="hidden sm:inline">التالي</span>
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div
            className="surface-glass px-4 py-1.5 rounded-full flex items-center gap-3 text-[11px] font-medium"
            style={{ color: 'var(--text-muted)', boxShadow: 'var(--shadow-float)' }}
          >
            <span className="truncate max-w-[140px] sm:max-w-[240px]" style={{ color: 'var(--text-secondary)' }}>
              {currentChapterTitle}
            </span>
            <span className="opacity-35">|</span>
            <span className="tabular-nums font-semibold" style={{ color: 'var(--accent-primary-text)' }}>
              {progressPercent}%
            </span>
            {settings.focusMode && (
              <>
                <span className="opacity-35">|</span>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ focusMode: false })}
                  className="inline-flex items-center gap-1 cursor-pointer"
                  style={{ color: 'var(--accent-secondary)' }}
                >
                  <Eye className="w-3 h-3" />
                  <span>إلغاء التركيز</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* =========================================================
          Table of Contents Side Drawer (Smooth Slide & Backdrop Blur)
         ========================================================= */}
      <div
        className={`fixed inset-0 z-50 mishkah-backdrop ${
          tocOpen
            ? 'bg-black/65 opacity-100 pointer-events-auto'
            : 'bg-black/0 opacity-0 pointer-events-none'
        }`}
        onClick={() => setTocOpen(false)}
        aria-hidden={!tocOpen}
      >
        <aside
          className={`fixed top-0 right-0 bottom-0 w-full max-w-xs sm:max-w-sm surface-card flex flex-col mishkah-drawer-rtl ${
            tocOpen ? 'translate-x-0 opacity-100' : 'translate-x-full opacity-0'
          }`}
          style={{ borderLeft: '1px solid var(--border-subtle)', borderRadius: '0', boxShadow: 'var(--shadow-float)' }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-5 py-5 flex items-center justify-between border-b" style={{ borderColor: 'var(--border-subtle)' }}>
            <div>
              <h2 className="font-reading text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
                فهرس الكتاب
              </h2>
              <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                {content.toc.length} عناوين · التقدم {progressPercent}%
              </p>
            </div>
            <button
              type="button"
              onClick={() => setTocOpen(false)}
              className="p-2 rounded-xl cursor-pointer transition-colors hover:brightness-110"
              style={{ backgroundColor: 'var(--bg-elevated-2)', color: 'var(--text-secondary)', border: '1px solid var(--border-subtle)' }}
              aria-label="إغلاق الفهرس"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-1">
            {content.toc.length === 0 ? (
              <div className="text-center py-12 px-4 text-xs" style={{ color: 'var(--text-muted)' }}>
                لا يحتوي هذا النص على عناوين فرعية مفهرسة.
              </div>
            ) : (
              content.toc.map((item) => {
                const active = item.id === activeTocId
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => jumpToBlock(item.blockIndex)}
                    className={`w-full text-right rounded-xl px-3.5 py-2.5 transition-all cursor-pointer flex items-start gap-2.5 hover:bg-white/[0.04] ${
                      item.level === 3 ? 'pr-7 text-xs' : 'text-[13px]'
                    }`}
                    style={{
                      backgroundColor: active ? 'var(--accent-primary-soft)' : 'transparent',
                      color: active ? 'var(--accent-primary-text)' : 'var(--text-secondary)',
                      fontWeight: active ? 600 : item.level === 1 ? 600 : 400,
                    }}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full mt-2 shrink-0"
                      style={{
                        backgroundColor: active ? 'var(--accent-primary)' : 'var(--border-strong)',
                      }}
                    />
                    <span className="leading-relaxed line-clamp-2 flex-1">{item.title}</span>
                    {settings.readingMode === 'paginated' && (
                      <span className="text-[10px] opacity-60 tabular-nums mt-0.5 shrink-0">
                        {findPageForBlock(item.blockIndex) + 1}
                      </span>
                    )}
                  </button>
                )
              })
            )}
          </div>
        </aside>
      </div>

      {/* =========================================================
          Typography, Mode & Theme Settings (Smooth Slide & Blur)
         ========================================================= */}
      <div
        className={`fixed inset-0 z-50 mishkah-backdrop ${
          settingsOpen
            ? 'bg-black/45 md:bg-black/20 backdrop-blur-sm md:backdrop-blur-[2px] opacity-100 pointer-events-auto'
            : 'bg-black/0 backdrop-blur-none opacity-0 pointer-events-none'
        }`}
        onClick={() => setSettingsOpen(false)}
        aria-hidden={!settingsOpen}
      >
        <div
          className={`fixed bottom-0 md:bottom-auto md:top-[74px] inset-x-0 md:inset-x-auto md:left-6 surface-glass rounded-t-3xl md:rounded-2xl w-full md:w-[356px] p-5 sm:p-6 space-y-5 mishkah-popover ${
            settingsOpen
              ? 'translate-y-0 scale-100 opacity-100'
              : 'translate-y-8 md:-translate-y-3 scale-[0.98] opacity-0'
          }`}
          style={{ borderColor: 'var(--border-subtle)', boxShadow: 'var(--shadow-float)' }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
              <SlidersHorizontal className="w-4 h-4" style={{ color: 'var(--accent-primary-text)' }} />
              <span>إعدادات القراءة</span>
            </h3>
            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              className="p-1.5 rounded-lg cursor-pointer hover:bg-white/5"
              style={{ color: 'var(--text-muted)' }}
              aria-label="إغلاق"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Reading Mode Toggle: Scroll vs Paginated */}
          <div className="space-y-2">
            <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              أسلوب القراءة
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleSwitchReadingMode('scroll')}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-medium transition-all cursor-pointer"
                style={{
                  backgroundColor: settings.readingMode === 'scroll' ? 'var(--accent-primary-soft)' : 'var(--bg-elevated-2)',
                  color: settings.readingMode === 'scroll' ? 'var(--accent-primary-text)' : 'var(--text-secondary)',
                  border: settings.readingMode === 'scroll' ? '1px solid var(--border-strong)' : '1px solid var(--border-subtle)',
                }}
              >
                <ScrollText className="w-3.5 h-3.5" />
                <span>تمرير مستمر</span>
              </button>
              <button
                type="button"
                onClick={() => handleSwitchReadingMode('paginated')}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-medium transition-all cursor-pointer"
                style={{
                  backgroundColor: settings.readingMode === 'paginated' ? 'var(--accent-primary-soft)' : 'var(--bg-elevated-2)',
                  color: settings.readingMode === 'paginated' ? 'var(--accent-primary-text)' : 'var(--text-secondary)',
                  border: settings.readingMode === 'paginated' ? '1px solid var(--border-strong)' : '1px solid var(--border-subtle)',
                }}
              >
                <BookOpenText className="w-3.5 h-3.5" />
                <span>تقليب الصفحات</span>
              </button>
            </div>
          </div>

          {/* Theme */}
          <div className="space-y-2">
            <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              السمة البصرية
            </div>
            <ThemeSwitcher
              theme={settings.theme}
              onChange={(theme) => onUpdateSettings({ theme })}
            />
          </div>

          {/* Font Family */}
          <div className="space-y-2">
            <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              نوع الخط
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'amiri', label: 'أدبي (Amiri)', preview: 'font-reading' },
                  { id: 'ibm', label: 'عصري (IBM Plex)', preview: 'font-ui' },
                ] as const
              ).map((f) => {
                const active = settings.fontFamily === f.id
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onUpdateSettings({ fontFamily: f.id })}
                    className={`py-2.5 px-3 rounded-xl text-xs font-medium transition-all cursor-pointer ${f.preview}`}
                    style={{
                      backgroundColor: active ? 'var(--accent-primary-soft)' : 'var(--bg-elevated-2)',
                      color: active ? 'var(--accent-primary-text)' : 'var(--text-secondary)',
                      border: active ? '1px solid var(--border-strong)' : '1px solid var(--border-subtle)',
                    }}
                  >
                    {f.label}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Font Size */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span style={{ color: 'var(--text-muted)' }}>حجم الخط</span>
              <span className="font-semibold tabular-nums" style={{ color: 'var(--accent-primary-text)' }}>
                {settings.fontSize}px
              </span>
            </div>
            <input
              type="range"
              min={16}
              max={32}
              step={1}
              value={settings.fontSize}
              onChange={(e) => onUpdateSettings({ fontSize: Number(e.target.value) })}
              className="mishkah-slider w-full"
            />
          </div>

          {/* Line Height */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span style={{ color: 'var(--text-muted)' }}>تباعد الأسطر</span>
              <span className="font-semibold tabular-nums" style={{ color: 'var(--accent-primary-text)' }}>
                {settings.lineHeight.toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min={1.6}
              max={2.45}
              step={0.05}
              value={settings.lineHeight}
              onChange={(e) => onUpdateSettings({ lineHeight: Number(e.target.value) })}
              className="mishkah-slider w-full"
            />
          </div>

          {/* Column Width */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span style={{ color: 'var(--text-muted)' }}>عرض العمود</span>
              <span className="font-semibold tabular-nums" style={{ color: 'var(--accent-primary-text)' }}>
                {settings.maxWidth}px
              </span>
            </div>
            <input
              type="range"
              min={520}
              max={900}
              step={20}
              value={settings.maxWidth}
              onChange={(e) => onUpdateSettings({ maxWidth: Number(e.target.value) })}
              className="mishkah-slider w-full"
            />
          </div>

          {/* Alignment */}
          <div className="flex items-center justify-between pt-1">
            <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              محاذاة النص
            </span>
            <div className="inline-flex gap-1.5">
              <button
                type="button"
                onClick={() => onUpdateSettings({ textAlign: 'right' })}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                style={{
                  backgroundColor: settings.textAlign === 'right' ? 'var(--accent-primary-soft)' : 'var(--bg-elevated-2)',
                  color: settings.textAlign === 'right' ? 'var(--accent-primary-text)' : 'var(--text-muted)',
                  border: settings.textAlign === 'right' ? '1px solid var(--border-strong)' : '1px solid transparent',
                }}
              >
                <AlignRight className="w-3.5 h-3.5" />
                <span>يمين</span>
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ textAlign: 'justify' })}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                style={{
                  backgroundColor: settings.textAlign === 'justify' ? 'var(--accent-primary-soft)' : 'var(--bg-elevated-2)',
                  color: settings.textAlign === 'justify' ? 'var(--accent-primary-text)' : 'var(--text-muted)',
                  border: settings.textAlign === 'justify' ? '1px solid var(--border-strong)' : '1px solid transparent',
                }}
              >
                <AlignJustify className="w-3.5 h-3.5" />
                <span>ضبط</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* =========================================================
          Calm Reading Timer Popover (Smooth Slide & Backdrop Blur)
         ========================================================= */}
      <div
        className={`fixed inset-0 z-50 mishkah-backdrop ${
          timerOpen
            ? 'bg-black/45 md:bg-black/20 backdrop-blur-sm md:backdrop-blur-[2px] opacity-100 pointer-events-auto'
            : 'bg-black/0 backdrop-blur-none opacity-0 pointer-events-none'
        }`}
        onClick={() => setTimerOpen(false)}
        aria-hidden={!timerOpen}
      >
        <div
          className={`fixed bottom-0 md:bottom-auto md:top-[74px] inset-x-0 md:inset-x-auto md:left-24 surface-glass rounded-t-3xl md:rounded-2xl w-full md:w-[292px] p-5 space-y-5 mishkah-popover ${
            timerOpen
              ? 'translate-y-0 scale-100 opacity-100'
              : 'translate-y-8 md:-translate-y-3 scale-[0.98] opacity-0'
          }`}
          style={{ borderColor: 'var(--border-subtle)', boxShadow: 'var(--shadow-float)' }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Timer className="w-4 h-4" style={{ color: 'var(--accent-primary-text)' }} />
              <span>مؤقت القراءة الهادئ</span>
            </h3>
            <button
              type="button"
              onClick={() => setTimerOpen(false)}
              className="p-1.5 rounded-lg cursor-pointer hover:bg-white/5"
              style={{ color: 'var(--text-muted)' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Ambient Progress Ring */}
          <div className="relative w-36 h-36 mx-auto flex items-center justify-center">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
              <circle cx="60" cy="60" r="52" fill="none" stroke="var(--border-subtle)" strokeWidth="5" />
              <circle
                cx="60"
                cy="60"
                r="52"
                fill="none"
                stroke="var(--accent-primary)"
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 52}
                strokeDashoffset={2 * Math.PI * 52 * (1 - timerProgress)}
                style={{ transition: 'stroke-dashoffset 0.8s linear' }}
              />
            </svg>
            <span className="absolute text-3xl font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {formatTimer(timerSecondsLeft)}
            </span>
          </div>

          {/* Presets */}
          <div className="grid grid-cols-3 gap-2">
            {[15, 25, 45].map((mins) => {
              const active = settings.timerMinutes === mins
              return (
                <button
                  key={mins}
                  type="button"
                  onClick={() => handleSetTimerDuration(mins)}
                  className="py-2 rounded-xl text-xs font-medium cursor-pointer transition-all"
                  style={{
                    backgroundColor: active ? 'var(--accent-primary-soft)' : 'var(--bg-elevated-2)',
                    color: active ? 'var(--accent-primary-text)' : 'var(--text-secondary)',
                    border: active ? '1px solid var(--border-strong)' : '1px solid transparent',
                  }}
                >
                  {mins} د
                </button>
              )
            })}
          </div>

          {/* Play / Reset */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTimerRunning((r) => !r)}
              className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-primary-ink)',
              }}
            >
              {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{timerRunning ? 'إيقاف مؤقت' : 'ابدأ الجلسة'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTimerRunning(false)
                setTimerSecondsLeft(settings.timerMinutes * 60)
              }}
              className="p-2.5 rounded-xl cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-elevated-2)',
                color: 'var(--text-secondary)',
                border: '1px solid var(--border-subtle)',
              }}
              title="إعادة الضبط"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* =========================================================
          Text Selection Action Bar
          Desktop: Sleek Floating Popover above selection
          Mobile: Fixed bottom dock (avoids native copy/share clash)
         ========================================================= */}
      {pendingSelection && (
        <>
          {/* Mobile Fixed Bottom Bar */}
          <div className="md:hidden fixed bottom-0 inset-x-0 z-50 px-3 pb-safe pt-2 animate-slide-up">
            <div
              className="surface-card rounded-2xl p-3 space-y-2.5 max-w-lg mx-auto"
              style={{ borderColor: 'var(--border-strong)', boxShadow: 'var(--shadow-float)' }}
            >
              {noteInputOpen ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                      إضافة هامش وملاحظة
                    </span>
                    <div className="flex items-center gap-1.5">
                      {HIGHLIGHT_SWATCHES.map((sw) => (
                        <button
                          key={sw.id}
                          type="button"
                          onClick={() => setDraftColor(sw.id)}
                          className={`w-5 h-5 rounded-full cursor-pointer transition-transform ${
                            draftColor === sw.id ? 'scale-110 ring-2 ring-white/80' : 'opacity-70'
                          }`}
                          style={{ backgroundColor: sw.hex }}
                          aria-label={sw.label}
                        />
                      ))}
                    </div>
                  </div>
                  <textarea
                    value={draftNote}
                    onChange={(e) => setDraftNote(e.target.value)}
                    rows={2}
                    placeholder="اكتب فكرتك أو تأملك حول هذا المقطع..."
                    autoFocus
                    className="w-full rounded-xl p-2.5 text-xs outline-none resize-none"
                    style={{
                      backgroundColor: 'var(--bg-sunken)',
                      color: 'var(--text-primary)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setNoteInputOpen(false)}
                      className="px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      إلغاء
                    </button>
                    <button
                      type="button"
                      onClick={() => void commitHighlight(draftColor, draftNote)}
                      className="px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                      style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
                    >
                      حفظ الهامش
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {HIGHLIGHT_SWATCHES.map((sw) => (
                      <button
                        key={sw.id}
                        type="button"
                        onClick={() => void commitHighlight(sw.id)}
                        title={`تظليل بلون ${sw.label}`}
                        className="w-7 h-7 rounded-full border border-white/25 cursor-pointer active:scale-90 transition-transform"
                        style={{ backgroundColor: sw.hex }}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setDraftColor('gold')
                        setNoteInputOpen(true)
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-[11px] font-medium cursor-pointer"
                      style={{ backgroundColor: 'var(--bg-elevated-2)', color: 'var(--text-primary)' }}
                    >
                      <MessageSquarePlus className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary-text)' }} />
                      <span>هامش</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onOpenAi({
                          contextText: pendingSelection.quote,
                          contextTitle: `${book.title}${pendingSelection.chapterTitle ? ` — ${pendingSelection.chapterTitle}` : ''}`,
                          autoPrompt: 'explain',
                        })
                        window.getSelection()?.removeAllRanges()
                        setPendingSelection(null)
                        setNoteInputOpen(false)
                      }}
                      title="اسأل المُعين الذكي"
                      className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-[11px] font-medium cursor-pointer"
                      style={{ backgroundColor: 'var(--bg-elevated-2)', color: 'var(--accent-secondary)' }}
                    >
                      <Bot className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={openStudioFromSelection}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-[11px] font-semibold cursor-pointer"
                      style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>بطاقة</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingSelection(null)}
                      className="p-2 rounded-xl cursor-pointer"
                      style={{ color: 'var(--text-muted)' }}
                      aria-label="إغلاق"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Desktop Floating Toolbar */}
          <div
            className="hidden md:block fixed z-50 -translate-x-1/2 -translate-y-full animate-scale-in"
            style={{
              top: `${Math.max(84, pendingSelection.rect.top - 12)}px`,
              left: `${Math.min(Math.max(190, pendingSelection.rect.left), window.innerWidth - 190)}px`,
            }}
          >
            <div
              className="surface-glass rounded-2xl p-1.5 flex flex-col gap-2"
              style={{ borderColor: 'var(--border-strong)', boxShadow: 'var(--shadow-float)' }}
            >
              <div className="flex items-center gap-1">
                <div className="flex items-center gap-1.5 px-2 py-1">
                  {HIGHLIGHT_SWATCHES.map((sw) => (
                    <button
                      key={sw.id}
                      type="button"
                      onClick={() => void commitHighlight(sw.id)}
                      title={`تظليل بلون ${sw.label}`}
                      className="w-5 h-5 rounded-full border border-white/25 cursor-pointer hover:scale-125 transition-transform"
                      style={{ backgroundColor: sw.hex }}
                    />
                  ))}
                </div>
                <span className="h-5 w-px" style={{ backgroundColor: 'var(--border-subtle)' }} />
                <button
                  type="button"
                  onClick={() => {
                    setDraftColor('gold')
                    setNoteInputOpen((v) => !v)
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium cursor-pointer hover:bg-white/5"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <MessageSquarePlus className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary-text)' }} />
                  <span>هامش</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenAi({
                      contextText: pendingSelection.quote,
                      contextTitle: `${book.title}${pendingSelection.chapterTitle ? ` — ${pendingSelection.chapterTitle}` : ''}`,
                      autoPrompt: 'explain',
                    })
                    window.getSelection()?.removeAllRanges()
                    setPendingSelection(null)
                    setNoteInputOpen(false)
                  }}
                  title="اسأل المُعين الذكي"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium cursor-pointer hover:bg-white/5"
                  style={{ color: 'var(--accent-secondary)' }}
                >
                  <Bot className="w-3.5 h-3.5" />
                  <span>اسأل المُعين</span>
                </button>
                <button
                  type="button"
                  onClick={openStudioFromSelection}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer hover:brightness-110"
                  style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>بطاقة اقتباس</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyText(pendingSelection.quote)}
                  title="نسخ النص"
                  className="p-1.5 rounded-xl cursor-pointer hover:bg-white/5"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              </div>

              {noteInputOpen && (
                <div className="px-1.5 pb-1.5 space-y-2 w-80">
                  <textarea
                    value={draftNote}
                    onChange={(e) => setDraftNote(e.target.value)}
                    rows={2}
                    placeholder="اكتب ملاحظتك أو هامشك..."
                    autoFocus
                    className="w-full rounded-xl p-2.5 text-xs outline-none resize-none"
                    style={{
                      backgroundColor: 'var(--bg-sunken)',
                      color: 'var(--text-primary)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  />
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1">
                      {HIGHLIGHT_SWATCHES.map((sw) => (
                        <button
                          key={sw.id}
                          type="button"
                          onClick={() => setDraftColor(sw.id)}
                          className={`w-4 h-4 rounded-full cursor-pointer ${
                            draftColor === sw.id ? 'ring-2 ring-white/80' : 'opacity-60'
                          }`}
                          style={{ backgroundColor: sw.hex }}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => void commitHighlight(draftColor, draftNote)}
                      className="px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer"
                      style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
                    >
                      حفظ التظليل
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* =========================================================
          Existing Highlight Inspector Modal
         ========================================================= */}
      {activeHighlight && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 backdrop-blur-[2px]"
          onClick={() => setActiveHighlight(null)}
        >
          <div
            className="surface-card rounded-t-3xl sm:rounded-2xl w-full max-w-md p-5 sm:p-6 space-y-4 animate-slide-up sm:animate-scale-in"
            style={{ borderColor: 'var(--border-strong)', boxShadow: 'var(--shadow-float)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {HIGHLIGHT_SWATCHES.map((sw) => (
                  <button
                    key={sw.id}
                    type="button"
                    onClick={() => {
                      const updated = { ...activeHighlight, color: sw.id, updatedAt: Date.now() }
                      setActiveHighlight(updated)
                      void onUpdateHighlight(updated)
                    }}
                    className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                      activeHighlight.color === sw.id ? 'scale-110 ring-2 ring-white/85' : 'opacity-60'
                    }`}
                    style={{ backgroundColor: sw.hex }}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={() => setActiveHighlight(null)}
                className="p-1.5 rounded-lg cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <blockquote
              className="font-reading text-lg leading-relaxed pr-3.5 max-h-36 overflow-y-auto"
              style={{ borderRight: '2.5px solid var(--accent-primary)', color: 'var(--text-primary)' }}
            >
              {activeHighlight.quote}
            </blockquote>

            <textarea
              value={editingNoteText}
              onChange={(e) => setEditingNoteText(e.target.value)}
              rows={3}
              placeholder="أضف هامشاً أو تعليقاً شخصياً..."
              className="w-full rounded-xl p-3 text-xs sm:text-sm outline-none resize-none"
              style={{
                backgroundColor: 'var(--bg-sunken)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-subtle)',
              }}
            />

            <div className="flex items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onOpenQuoteStudio({
                      quote: activeHighlight.quote,
                      bookTitle: activeHighlight.bookTitle,
                      author: activeHighlight.bookAuthor,
                      chapterTitle: activeHighlight.chapterTitle,
                    })
                    setActiveHighlight(null)
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                  style={{ backgroundColor: 'var(--accent-primary-soft)', color: 'var(--accent-primary-text)' }}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>بطاقة</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenAi({
                      contextText: activeHighlight.quote,
                      contextTitle: activeHighlight.bookTitle,
                      autoPrompt: 'explain',
                    })
                    setActiveHighlight(null)
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                  style={{ backgroundColor: 'var(--accent-secondary-soft)', color: 'var(--accent-secondary)' }}
                >
                  <Bot className="w-3.5 h-3.5" />
                  <span>المُعين</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void onDeleteHighlight(activeHighlight.id)
                    setActiveHighlight(null)
                    onNotify('حُذف التظليل', 'info')
                  }}
                  className="p-2 rounded-xl text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                  title="حذف التظليل"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  const updated = { ...activeHighlight, note: editingNoteText.trim(), updatedAt: Date.now() }
                  void onUpdateHighlight(updated)
                  setActiveHighlight(null)
                  onNotify('تم تحديث الهامش', 'success')
                }}
                className="px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
              >
                حفظ التغييرات
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================
          Keyboard Shortcuts Cheat Sheet Modal
         ========================================================= */}
      {shortcutsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          onClick={() => setShortcutsOpen(false)}
        >
          <div
            className="surface-card rounded-2xl w-full max-w-sm p-6 animate-scale-in"
            style={{ borderColor: 'var(--border-strong)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Keyboard className="w-4 h-4" style={{ color: 'var(--accent-primary-text)' }} />
                <span>اختصارات لوحة المفاتيح</span>
              </h3>
              <button type="button" onClick={() => setShortcutsOpen(false)} className="cursor-pointer p-1">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2.5 text-xs">
              {[
                ['F', 'تشغيل / إيقاف وضع التركيز'],
                ['T', 'فتح / إغلاق الفهرس الجانبي'],
                ['S', 'إعدادات الخط والعرض'],
                ['C', 'مؤقت القراءة الهادئ'],
                ['← / →', 'تقليب الصفحات (في وضع الصفحات)'],
                ['↓ / ↑  أو  j / k', 'التنقل بين الفقرات في وضع التركيز'],
                ['Esc', 'إغلاق القوائم أو إظهار الشريط'],
                ['?', 'إظهار هذه القائمة'],
              ].map(([key, desc]) => (
                <div key={key} className="flex items-center justify-between py-1.5 border-b last:border-b-0" style={{ borderColor: 'var(--border-subtle)' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>{desc}</span>
                  <kbd
                    className="px-2 py-0.5 rounded-md font-mono text-[11px] font-semibold"
                    style={{
                      backgroundColor: 'var(--bg-sunken)',
                      color: 'var(--accent-primary-text)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    {key}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
