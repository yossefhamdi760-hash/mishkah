import JSZip from 'jszip'
import type { BlockType, Book, BookBlock, BookContent, TocItem } from '../types'
import { countWords, estimateReadingMinutes, generateCoverStyle } from './covers'

export interface ParsedBookResult {
  book: Book
  content: BookContent
}

function makeId(prefix = 'b'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** Converts inline Markdown formatting into safe HTML while returning clean plain text */
export function parseInlineMarkdown(raw: string): { text: string; html: string } {
  const escaped = escapeHtml(raw)
  const html = escaped
    // Inline code
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    // Bold + italic
    .replace(/\*\*\*([^*]+)\*\*\*/g, '<strong><em>$1</em></strong>')
    // Bold
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/__([^_]+)__/g, '<strong>$1</strong>')
    // Italic
    .replace(/\*([^*\n]+)\*/g, '<em>$1</em>')
    .replace(/(^|\s)_([^_\n]+)_(?=\s|$|[.,،؛:!؟])/g, '$1<em>$2</em>')
    // Markdown links -> display label only cleanly
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')

  const plain = raw
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*\*([^*]+)\*\*\*/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .trim()

  return { text: plain, html }
}

function extractFrontmatter(raw: string): { meta: Record<string, string>; body: string } {
  const normalized = raw.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  if (!normalized.startsWith('---\n')) {
    return { meta: {}, body: normalized }
  }
  const endIdx = normalized.indexOf('\n---', 4)
  if (endIdx === -1) return { meta: {}, body: normalized }
  const fmText = normalized.slice(4, endIdx)
  const meta: Record<string, string> = {}
  for (const line of fmText.split('\n')) {
    const colonIdx = line.indexOf(':')
    if (colonIdx === -1) continue
    const key = line.slice(0, colonIdx).trim().toLowerCase()
    const val = line
      .slice(colonIdx + 1)
      .trim()
      .replace(/^["']|["']$/g, '')
    if (key && val) meta[key] = val
  }
  return { meta, body: normalized.slice(endIdx + 4).replace(/^\n+/, '') }
}

/** Parse Markdown string into structured BookBlocks + TocItems */
export function parseMarkdownContent(
  rawMarkdown: string,
  bookId: string,
  fallbackTitle: string,
  fallbackAuthor = 'كاتب غير محدد'
): { title: string; author: string; subtitle?: string; blocks: BookBlock[]; toc: TocItem[]; wordCount: number } {
  const { meta, body } = extractFrontmatter(rawMarkdown)
  const lines = body.split('\n')

  const blocks: BookBlock[] = []
  const toc: TocItem[] = []
  let chapterIndex = 0
  let totalWords = 0
  let detectedTitle = meta.title || ''

  let paragraphBuffer: string[] = []
  let quoteBuffer: string[] = []

  const pushBlock = (type: BlockType, rawText: string, includeHtml = true) => {
    const cleaned = rawText.trim()
    if (type !== 'hr' && !cleaned) return

    if (type === 'h1' || type === 'h2') {
      chapterIndex = blocks.length === 0 ? 0 : chapterIndex + 1
    }

    const blockIndex = blocks.length
    const blockId = `${bookId}-b-${blockIndex}`

    if (type === 'hr') {
      blocks.push({ id: blockId, type: 'hr', text: '', chapterIndex, blockIndex })
      return
    }

    const { text, html } = includeHtml ? parseInlineMarkdown(cleaned) : { text: cleaned, html: escapeHtml(cleaned) }
    if (!text) return

    totalWords += countWords(text)
    blocks.push({
      id: blockId,
      type,
      text,
      html: html !== escapeHtml(text) ? html : undefined,
      chapterIndex,
      blockIndex,
    })

    if (type === 'h1' || type === 'h2' || type === 'h3') {
      if (type === 'h1' && !detectedTitle) {
        detectedTitle = text
      }
      toc.push({
        id: `toc-${blockIndex}`,
        title: text,
        level: type === 'h1' ? 1 : type === 'h2' ? 2 : 3,
        blockId,
        blockIndex,
        chapterIndex,
      })
    }
  }

  const flushParagraph = () => {
    if (paragraphBuffer.length > 0) {
      pushBlock('p', paragraphBuffer.join(' '))
      paragraphBuffer = []
    }
  }

  const flushQuote = () => {
    if (quoteBuffer.length > 0) {
      pushBlock('blockquote', quoteBuffer.join(' '))
      quoteBuffer = []
    }
  }

  for (const rawLine of lines) {
    const line = rawLine.trim()

    if (!line) {
      flushParagraph()
      flushQuote()
      continue
    }

    // Divider
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line)) {
      flushParagraph()
      flushQuote()
      pushBlock('hr', '', false)
      continue
    }

    // Headings
    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/)
    if (headingMatch) {
      flushParagraph()
      flushQuote()
      const level = headingMatch[1].length
      const type: BlockType = level === 1 ? 'h1' : level === 2 ? 'h2' : 'h3'
      pushBlock(type, headingMatch[2])
      continue
    }

    // Blockquote
    if (line.startsWith('>')) {
      flushParagraph()
      quoteBuffer.push(line.replace(/^>\s?/, ''))
      continue
    }

    // List item
    const listMatch = line.match(/^([-*+]|\d+\.)\s+(.+)$/)
    if (listMatch) {
      flushParagraph()
      flushQuote()
      pushBlock('li', listMatch[2])
      continue
    }

    // Regular paragraph line
    flushQuote()
    paragraphBuffer.push(line)
  }

  flushParagraph()
  flushQuote()

  return {
    title: detectedTitle || fallbackTitle,
    author: meta.author || fallbackAuthor,
    subtitle: meta.subtitle,
    blocks,
    toc,
    wordCount: totalWords,
  }
}

export async function parseMarkdownFile(file: File): Promise<ParsedBookResult> {
  const raw = await file.text()
  const baseName = file.name.replace(/\.(md|markdown)$/i, '').replace(/[_-]+/g, ' ').trim() || 'مقال بدون عنوان'
  const bookId = makeId('book')
  const parsed = parseMarkdownContent(raw, bookId, baseName, 'مكتبتي الخاصة')

  if (parsed.blocks.length === 0) {
    throw new Error('الملف لا يحتوي على نص قابل للقراءة.')
  }

  const now = Date.now()
  const book: Book = {
    id: bookId,
    title: parsed.title,
    author: parsed.author,
    subtitle: parsed.subtitle,
    category: 'Markdown',
    format: 'md',
    coverStyle: generateCoverStyle(`${parsed.title}-${bookId}`),
    totalBlocks: parsed.blocks.length,
    wordCount: parsed.wordCount,
    readingMinutes: estimateReadingMinutes(parsed.wordCount),
    createdAt: now,
    lastOpenedAt: null,
    progressBlockIndex: 0,
    progressPercent: 0,
  }

  return {
    book,
    content: { bookId, blocks: parsed.blocks, toc: parsed.toc },
  }
}

function isLikelyPlainHeading(line: string): boolean {
  if (line.length < 3 || line.length > 68) return false
  if (/[.،؛:!؟]$/.test(line)) return false
  return /^(الفصل|الباب|القسم|مقدمة|خاتمة|تمهيد|فصل|باب|الجزء|رسالة|تأمل|مقال|chapter|part|prologue|epilogue)\b/i.test(
    line
  )
}

export async function parseTxtFile(file: File): Promise<ParsedBookResult> {
  const raw = (await file.text()).replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  const baseName = file.name.replace(/\.txt$/i, '').replace(/[_-]+/g, ' ').trim() || 'نص بدون عنوان'
  const bookId = makeId('book')

  const chunks = raw.split(/\n{2,}/)
  const blocks: BookBlock[] = []
  const toc: TocItem[] = []
  let chapterIndex = 0
  let totalWords = 0

  for (const chunk of chunks) {
    const trimmed = chunk.trim()
    if (!trimmed) continue

    const subLines = trimmed.split('\n').map((l) => l.trim()).filter(Boolean)
    if (subLines.length === 1 && isLikelyPlainHeading(subLines[0])) {
      chapterIndex = blocks.length === 0 ? 0 : chapterIndex + 1
      const blockIndex = blocks.length
      const blockId = `${bookId}-b-${blockIndex}`
      blocks.push({ id: blockId, type: 'h2', text: subLines[0], chapterIndex, blockIndex })
      toc.push({ id: `toc-${blockIndex}`, title: subLines[0], level: 2, blockId, blockIndex, chapterIndex })
      totalWords += countWords(subLines[0])
      continue
    }

    const joined = subLines.join(' ')
    const blockIndex = blocks.length
    const blockId = `${bookId}-b-${blockIndex}`
    blocks.push({ id: blockId, type: 'p', text: joined, chapterIndex, blockIndex })
    totalWords += countWords(joined)
  }

  if (blocks.length === 0) {
    throw new Error('ملف النص فارغ أو غير مدعوم.')
  }

  const now = Date.now()
  const book: Book = {
    id: bookId,
    title: baseName,
    author: 'نص مرفوع',
    category: 'TXT',
    format: 'txt',
    coverStyle: generateCoverStyle(`${baseName}-${bookId}`),
    totalBlocks: blocks.length,
    wordCount: totalWords,
    readingMinutes: estimateReadingMinutes(totalWords),
    createdAt: now,
    lastOpenedAt: null,
    progressBlockIndex: 0,
    progressPercent: 0,
  }

  return {
    book,
    content: { bookId, blocks, toc },
  }
}

/* =========================================================
   EPUB Parser (powered by JSZip + DOMParser)
   ========================================================= */

function resolveZipPath(baseFilePath: string, relativePath: string): string {
  const cleanRel = decodeURIComponent(relativePath.split('#')[0])
  if (!baseFilePath) return cleanRel.replace(/^\/+/, '')
  const parts = baseFilePath.split('/')
  parts.pop()
  for (const segment of cleanRel.split('/')) {
    if (!segment || segment === '.') continue
    if (segment === '..') parts.pop()
    else parts.push(segment)
  }
  return parts.join('/')
}

function getZipFile(zip: JSZip, path: string): JSZip.JSZipObject | null {
  const exact = zip.file(path)
  if (exact) return exact
  const lower = path.toLowerCase()
  const match = Object.keys(zip.files).find((k) => k.toLowerCase() === lower)
  return match ? zip.file(match) : null
}

function sanitizeInlineHtml(el: Element): string {
  let out = ''
  el.childNodes.forEach((node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      out += escapeHtml(node.textContent || '')
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      const child = node as Element
      const tag = child.tagName.toLowerCase()
      if (tag === 'strong' || tag === 'b') {
        out += `<strong>${sanitizeInlineHtml(child)}</strong>`
      } else if (tag === 'em' || tag === 'i') {
        out += `<em>${sanitizeInlineHtml(child)}</em>`
      } else if (tag === 'code') {
        out += `<code>${escapeHtml(child.textContent || '')}</code>`
      } else if (tag === 'br') {
        out += ' '
      } else if (tag !== 'script' && tag !== 'style' && tag !== 'svg') {
        out += sanitizeInlineHtml(child)
      }
    }
  })
  return out
}

function normalizeWhitespace(s: string): string {
  return s.replace(/\s+/g, ' ').trim()
}

export async function parseEpubFile(file: File): Promise<ParsedBookResult> {
  const buffer = await file.arrayBuffer()
  const zip = await JSZip.loadAsync(buffer)
  const parser = new DOMParser()

  // 1. Locate OPF package path via META-INF/container.xml
  const containerFile = getZipFile(zip, 'META-INF/container.xml')
  if (!containerFile) {
    throw new Error('تعذر قراءة بنية ملف EPUB (container.xml غير موجود).')
  }
  const containerDoc = parser.parseFromString(await containerFile.async('text'), 'application/xml')
  const rootfileEl = containerDoc.querySelector('rootfile')
  const opfPath = rootfileEl?.getAttribute('full-path')
  if (!opfPath) {
    throw new Error('تعذر تحديد حزمة المحتوى داخل ملف EPUB.')
  }

  const opfFile = getZipFile(zip, opfPath)
  if (!opfFile) {
    throw new Error('ملف OPF غير موجود داخل أرشيف EPUB.')
  }
  const opfDoc = parser.parseFromString(await opfFile.async('text'), 'application/xml')

  // 2. Metadata
  const fallbackTitle = file.name.replace(/\.epub$/i, '').replace(/[_-]+/g, ' ').trim() || 'كتاب إلكتروني'
  const titleEl = opfDoc.getElementsByTagNameNS('*', 'title')[0] || opfDoc.querySelector('title')
  const creatorEl = opfDoc.getElementsByTagNameNS('*', 'creator')[0] || opfDoc.querySelector('creator')
  const title = normalizeWhitespace(titleEl?.textContent || '') || fallbackTitle
  const author = normalizeWhitespace(creatorEl?.textContent || '') || 'مؤلف غير محدد'

  // 3. Manifest
  const manifest: Record<string, { href: string; mediaType: string; properties: string }> = {}
  const itemEls = Array.from(opfDoc.querySelectorAll('manifest > item'))
  for (const item of itemEls) {
    const id = item.getAttribute('id')
    const href = item.getAttribute('href')
    if (!id || !href) continue
    manifest[id] = {
      href: resolveZipPath(opfPath, href),
      mediaType: item.getAttribute('media-type') || '',
      properties: item.getAttribute('properties') || '',
    }
  }

  // 4. Optional cover image (convert to compressed data URL only if reasonably sized)
  let coverImage: string | undefined
  let coverItemId = ''
  const coverMeta = opfDoc.querySelector('meta[name="cover"]')
  if (coverMeta) {
    coverItemId = coverMeta.getAttribute('content') || ''
  }
  const coverEntry =
    (coverItemId && manifest[coverItemId]) ||
    Object.values(manifest).find((m) => m.properties.includes('cover-image'))
  if (coverEntry && coverEntry.mediaType.startsWith('image/')) {
    const imgObj = getZipFile(zip, coverEntry.href)
    if (imgObj) {
      try {
        const base64 = await imgObj.async('base64')
        // Keep DB light if cover image is under ~1.8MB base64
        if (base64.length < 1_800_000) {
          coverImage = `data:${coverEntry.mediaType};base64,${base64}`
        }
      } catch {
        coverImage = undefined
      }
    }
  }

  // 5. Optional TOC labels map from nav.xhtml or toc.ncx
  const navTitlesByPath: Record<string, string> = {}
  const navEntry = Object.values(manifest).find((m) => m.properties.includes('nav'))
  if (navEntry) {
    const navFile = getZipFile(zip, navEntry.href)
    if (navFile) {
      try {
        const navDoc = parser.parseFromString(await navFile.async('text'), 'application/xhtml+xml')
        navDoc.querySelectorAll('a[href]').forEach((a) => {
          const href = a.getAttribute('href') || ''
          const label = normalizeWhitespace(a.textContent || '')
          if (href && label) {
            const resolved = resolveZipPath(navEntry.href, href)
            if (!navTitlesByPath[resolved]) navTitlesByPath[resolved] = label
          }
        })
      } catch {
        // Ignore malformed nav
      }
    }
  }

  if (Object.keys(navTitlesByPath).length === 0) {
    const ncxEntry = Object.values(manifest).find((m) => m.mediaType === 'application/x-dtbncx+xml')
    if (ncxEntry) {
      const ncxFile = getZipFile(zip, ncxEntry.href)
      if (ncxFile) {
        try {
          const ncxDoc = parser.parseFromString(await ncxFile.async('text'), 'application/xml')
          ncxDoc.querySelectorAll('navPoint').forEach((np) => {
            const label = normalizeWhitespace(np.querySelector('navLabel > text')?.textContent || '')
            const src = np.querySelector('content')?.getAttribute('src') || ''
            if (label && src) {
              const resolved = resolveZipPath(ncxEntry.href, src)
              if (!navTitlesByPath[resolved]) navTitlesByPath[resolved] = label
            }
          })
        } catch {
          // Ignore malformed ncx
        }
      }
    }
  }

  // 6. Spine order extraction
  const spineRefs = Array.from(opfDoc.querySelectorAll('spine > itemref'))
    .map((el) => el.getAttribute('idref'))
    .filter((id): id is string => Boolean(id))

  const bookId = makeId('book')
  const blocks: BookBlock[] = []
  const toc: TocItem[] = []
  let chapterIndex = 0
  let totalWords = 0

  const addBlock = (type: BlockType, text: string, html?: string, chapIdx = chapterIndex) => {
    const cleaned = normalizeWhitespace(text)
    if (type !== 'hr' && !cleaned) return
    const blockIndex = blocks.length
    const blockId = `${bookId}-b-${blockIndex}`
    blocks.push({
      id: blockId,
      type,
      text: cleaned,
      html: html && html !== escapeHtml(cleaned) ? html : undefined,
      chapterIndex: chapIdx,
      blockIndex,
    })
    totalWords += countWords(cleaned)
    if (type === 'h1' || type === 'h2' || type === 'h3') {
      toc.push({
        id: `toc-${blockIndex}`,
        title: cleaned.slice(0, 100),
        level: type === 'h1' ? 1 : type === 'h2' ? 2 : 3,
        blockId,
        blockIndex,
        chapterIndex: chapIdx,
      })
    }
  }

  const walkContainer = (container: Element, chapIdx: number) => {
    const children = Array.from(container.children)
    for (const el of children) {
      const tag = el.tagName.toLowerCase()
      if (tag === 'script' || tag === 'style' || tag === 'nav' || tag === 'svg' || tag === 'noscript') {
        continue
      }
      if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4') {
        const mapped: BlockType = tag === 'h1' ? 'h1' : tag === 'h2' ? 'h2' : 'h3'
        addBlock(mapped, el.textContent || '', undefined, chapIdx)
      } else if (tag === 'blockquote') {
        addBlock('blockquote', el.textContent || '', sanitizeInlineHtml(el), chapIdx)
      } else if (tag === 'p') {
        addBlock('p', el.textContent || '', sanitizeInlineHtml(el), chapIdx)
      } else if (tag === 'li') {
        addBlock('li', el.textContent || '', sanitizeInlineHtml(el), chapIdx)
      } else if (tag === 'hr') {
        addBlock('hr', '', undefined, chapIdx)
      } else if (el.children.length > 0) {
        walkContainer(el, chapIdx)
      } else {
        const txt = normalizeWhitespace(el.textContent || '')
        if (txt.length > 1) {
          addBlock('p', txt, undefined, chapIdx)
        }
      }
    }
  }

  for (const idref of spineRefs) {
    const entry = manifest[idref]
    if (!entry) continue
    if (!entry.mediaType.includes('html') && !entry.href.match(/\.(x?html?|xml)$/i)) continue
    const chapterFile = getZipFile(zip, entry.href)
    if (!chapterFile) continue

    const rawHtml = await chapterFile.async('text')
    let doc = parser.parseFromString(rawHtml, 'application/xhtml+xml')
    if (doc.querySelector('parsererror')) {
      doc = parser.parseFromString(rawHtml, 'text/html')
    }
    const body = doc.body || doc.querySelector('body')
    if (!body) continue

    const beforeCount = blocks.length
    const beforeTocCount = toc.length

    if (beforeCount > 0) {
      chapterIndex += 1
    }

    const navLabel = navTitlesByPath[entry.href]
    if (navLabel && !body.querySelector('h1, h2')) {
      addBlock('h2', navLabel, undefined, chapterIndex)
    }

    walkContainer(body, chapterIndex)

    // If chapter didn't have a heading inside, add navLabel or ignore empty spine pages
    if (blocks.length > beforeCount && toc.length === beforeTocCount && navLabel) {
      const firstBlock = blocks[beforeCount]
      toc.push({
        id: `toc-${firstBlock.blockIndex}`,
        title: navLabel,
        level: 2,
        blockId: firstBlock.id,
        blockIndex: firstBlock.blockIndex,
        chapterIndex,
      })
    }
  }

  if (blocks.length === 0) {
    throw new Error('لم يتم العثور على نصوص قابلة للاستخراج داخل ملف EPUB.')
  }

  const now = Date.now()
  const book: Book = {
    id: bookId,
    title,
    author,
    category: 'EPUB',
    format: 'epub',
    coverStyle: generateCoverStyle(`${title}-${author}-${bookId}`),
    coverImage,
    totalBlocks: blocks.length,
    wordCount: totalWords,
    readingMinutes: estimateReadingMinutes(totalWords),
    createdAt: now,
    lastOpenedAt: null,
    progressBlockIndex: 0,
    progressPercent: 0,
  }

  return {
    book,
    content: { bookId, blocks, toc },
  }
}

export async function parseUploadedBook(file: File): Promise<ParsedBookResult> {
  const lower = file.name.toLowerCase()
  if (lower.endsWith('.epub')) return parseEpubFile(file)
  if (lower.endsWith('.md') || lower.endsWith('.markdown')) return parseMarkdownFile(file)
  if (lower.endsWith('.txt')) return parseTxtFile(file)
  throw new Error('صيغة الملف غير مدعومة. يرجى رفع ملف EPUB أو Markdown (.md) أو TXT.')
}
