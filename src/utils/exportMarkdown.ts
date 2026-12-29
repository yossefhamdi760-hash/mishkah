import type { Highlight } from '../types'

const COLOR_LABELS: Record<string, string> = {
  gold: 'ذهب',
  emerald: 'زمرد',
  amber: 'عنبر',
  rose: 'ورد',
  slate: 'أزرق هادئ',
}

function formatDate(ts: number): string {
  return new Intl.DateTimeFormat('ar-EG', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(ts)
}

function sanitizeFilename(name: string): string {
  return (
    name
      .replace(/[<>:"/\\|?*]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .slice(0, 80) || 'mishkah-notes'
  )
}

export function buildBookHighlightsMarkdown(
  bookTitle: string,
  bookAuthor: string,
  highlights: Highlight[]
): string {
  const sorted = [...highlights].sort((a, b) => a.blockIndex - b.blockIndex || a.createdAt - b.createdAt)
  const lines: string[] = [
    `---`,
    `title: "${bookTitle.replace(/"/g, '\\"')}"`,
    `author: "${bookAuthor.replace(/"/g, '\\"')}"`,
    `highlights: ${sorted.length}`,
    `exported_at: "${new Date().toISOString().slice(0, 10)}"`,
    `source: "مِشكاة | Mishkah"`,
    `---`,
    ``,
    `# ${bookTitle}`,
    `**المؤلف:** ${bookAuthor}`,
    `**عدد التظليلات:** ${sorted.length}`,
    ``,
    `---`,
    ``,
  ]

  let currentChapter = ''
  for (const h of sorted) {
    const chap = h.chapterTitle?.trim() || 'مقتطفات عامة'
    if (chap !== currentChapter) {
      currentChapter = chap
      lines.push(`## ${currentChapter}`, ``)
    }

    lines.push(`> ${h.quote.trim()}`)
    lines.push(``)
    if (h.note.trim()) {
      lines.push(`**هامش:** ${h.note.trim()}`)
      lines.push(``)
    }
    const label = COLOR_LABELS[h.color] || h.color
    lines.push(`*تصنيف: ${label} · ${formatDate(h.createdAt)}*`)
    lines.push(``, `---`, ``)
  }

  lines.push(`*صُدِّر عبر منصة «مِشكاة | Mishkah» للقراءة العميقة.*`)
  return lines.join('\n')
}

export function buildFullVaultMarkdown(highlights: Highlight[]): string {
  const grouped = new Map<string, { title: string; author: string; items: Highlight[] }>()
  for (const h of highlights) {
    const existing = grouped.get(h.bookId)
    if (existing) {
      existing.items.push(h)
    } else {
      grouped.set(h.bookId, { title: h.bookTitle, author: h.bookAuthor, items: [h] })
    }
  }

  const lines: string[] = [
    `# دفتر خلاصات مِشكاة | Mishkah Vault`,
    `**إجمالي التظليلات:** ${highlights.length} · **الكتب:** ${grouped.size}`,
    `**تاريخ التصدير:** ${formatDate(Date.now())}`,
    ``,
    `---`,
    ``,
  ]

  for (const group of grouped.values()) {
    lines.push(`## ${group.title}`)
    lines.push(`*${group.author} · ${group.items.length} اقتباس*`, ``)
    const sorted = [...group.items].sort((a, b) => a.blockIndex - b.blockIndex)
    for (const h of sorted) {
      lines.push(`> ${h.quote.trim()}`, ``)
      if (h.note.trim()) {
        lines.push(`- **هامش:** ${h.note.trim()}`, ``)
      }
    }
    lines.push(`---`, ``)
  }

  return lines.join('\n')
}

export function downloadMarkdownFile(filename: string, content: string): void {
  const blob = new Blob(['\uFEFF' + content], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${sanitizeFilename(filename)}.md`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
