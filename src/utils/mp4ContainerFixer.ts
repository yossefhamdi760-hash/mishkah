/* =========================================================
   Pure-TypeScript ISO BMFF (MP4) Faststart Remuxer &
   WebM (EBML) Duration Patcher — Zero COOP/COEP, Zero WASM
   ========================================================= */

export type DetectedContainerFormat = 'mp4' | 'webm' | 'unknown'

export interface Mp4Summary {
  isMp4: boolean
  isFragmented: boolean
  moovBeforeMdat: boolean
  movieTimescale: number
  movieDurationSeconds: number
  trackDurationsSeconds: Array<{ trackId: number; timescale: number; durationSeconds: number }>
  topLevelBoxes: string[]
}

interface RawBox {
  type: string
  start: number
  headerSize: number
  dataStart: number
  end: number
}

function readAscii(view: DataView, offset: number, length: number): string {
  let out = ''
  for (let i = 0; i < length; i++) {
    out += String.fromCharCode(view.getUint8(offset + i))
  }
  return out
}

function writeAscii(bytes: Uint8Array, offset: number, text: string): void {
  for (let i = 0; i < text.length; i++) {
    bytes[offset + i] = text.charCodeAt(i)
  }
}

function readUint64(view: DataView, offset: number): number {
  const hi = view.getUint32(offset, false)
  const lo = view.getUint32(offset + 4, false)
  return hi * 0x100000000 + lo
}

function writeUint64(view: DataView, offset: number, value: number): void {
  const clamped = Math.max(0, Math.floor(value))
  const hi = Math.floor(clamped / 0x100000000)
  const lo = clamped >>> 0
  view.setUint32(offset, hi, false)
  view.setUint32(offset + 4, lo, false)
}

function parseBoxes(view: DataView, start: number, end: number): RawBox[] {
  const boxes: RawBox[] = []
  let pos = start
  while (pos + 8 <= end) {
    let size = view.getUint32(pos, false)
    const type = readAscii(view, pos + 4, 4)
    let headerSize = 8
    if (size === 1) {
      if (pos + 16 > end) break
      size = readUint64(view, pos + 8)
      headerSize = 16
    } else if (size === 0) {
      size = end - pos
    }
    if (size < headerSize || pos + size > end) break
    boxes.push({
      type,
      start: pos,
      headerSize,
      dataStart: pos + headerSize,
      end: pos + size,
    })
    pos += size
  }
  return boxes
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  let total = 0
  for (const p of parts) total += p.byteLength
  const out = new Uint8Array(total)
  let offset = 0
  for (const p of parts) {
    out.set(p, offset)
    offset += p.byteLength
  }
  return out
}

function makeBox(type: string, payloads: Uint8Array[]): Uint8Array {
  let payloadSize = 0
  for (const p of payloads) payloadSize += p.byteLength
  const totalSize = 8 + payloadSize
  const out = new Uint8Array(totalSize)
  const view = new DataView(out.buffer)
  view.setUint32(0, totalSize, false)
  writeAscii(out, 4, type)
  let offset = 8
  for (const p of payloads) {
    out.set(p, offset)
    offset += p.byteLength
  }
  return out
}

function makeFullBox(type: string, version: number, flags: number, payload: Uint8Array): Uint8Array {
  const header = new Uint8Array(4)
  header[0] = version & 0xff
  header[1] = (flags >>> 16) & 0xff
  header[2] = (flags >>> 8) & 0xff
  header[3] = flags & 0xff
  return makeBox(type, [header, payload])
}

function cloneSlice(src: Uint8Array, start: number, end: number): Uint8Array {
  return src.slice(start, end)
}

/* =========================================================
   Container Magic-Byte Detection & MP4 Inspector
   ========================================================= */

export function detectContainerFormat(input: ArrayBuffer | Uint8Array): DetectedContainerFormat {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input)
  if (bytes.byteLength >= 8) {
    if (
      bytes[4] === 0x66 && // f
      bytes[5] === 0x74 && // t
      bytes[6] === 0x79 && // y
      bytes[7] === 0x70 // p
    ) {
      return 'mp4'
    }
  }
  if (bytes.byteLength >= 4) {
    if (
      bytes[0] === 0x1a &&
      bytes[1] === 0x45 &&
      bytes[2] === 0xdf &&
      bytes[3] === 0xa3
    ) {
      return 'webm'
    }
  }
  return 'unknown'
}

export function inspectMp4Summary(input: ArrayBuffer | Uint8Array): Mp4Summary {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input)
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const isMp4 = detectContainerFormat(bytes) === 'mp4'
  if (!isMp4) {
    return {
      isMp4: false,
      isFragmented: false,
      moovBeforeMdat: false,
      movieTimescale: 0,
      movieDurationSeconds: 0,
      trackDurationsSeconds: [],
      topLevelBoxes: [],
    }
  }

  const topBoxes = parseBoxes(view, 0, bytes.byteLength)
  const moov = topBoxes.find((b) => b.type === 'moov')
  const firstMdat = topBoxes.find((b) => b.type === 'mdat')
  const isFragmented = topBoxes.some((b) => b.type === 'moof')
  const moovBeforeMdat = Boolean(moov && (!firstMdat || moov.start < firstMdat.start))

  let movieTimescale = 0
  let movieDurationSeconds = 0
  const trackDurationsSeconds: Mp4Summary['trackDurationsSeconds'] = []

  if (moov) {
    const moovChildren = parseBoxes(view, moov.dataStart, moov.end)
    const mvhd = moovChildren.find((b) => b.type === 'mvhd')
    if (mvhd && mvhd.dataStart + 20 <= mvhd.end) {
      const version = view.getUint8(mvhd.dataStart)
      if (version === 1 && mvhd.dataStart + 32 <= mvhd.end) {
        movieTimescale = view.getUint32(mvhd.dataStart + 20, false)
        const dur = readUint64(view, mvhd.dataStart + 24)
        movieDurationSeconds = movieTimescale > 0 ? dur / movieTimescale : 0
      } else {
        movieTimescale = view.getUint32(mvhd.dataStart + 12, false)
        const dur = view.getUint32(mvhd.dataStart + 16, false)
        movieDurationSeconds = movieTimescale > 0 ? dur / movieTimescale : 0
      }
    }

    for (const child of moovChildren) {
      if (child.type !== 'trak') continue
      const trakChildren = parseBoxes(view, child.dataStart, child.end)
      const tkhd = trakChildren.find((b) => b.type === 'tkhd')
      const mdia = trakChildren.find((b) => b.type === 'mdia')
      let trackId = 0
      if (tkhd && tkhd.dataStart + 24 <= tkhd.end) {
        const tv = view.getUint8(tkhd.dataStart)
        trackId = view.getUint32(tkhd.dataStart + (tv === 1 ? 20 : 12), false)
      }
      if (mdia) {
        const mdhd = parseBoxes(view, mdia.dataStart, mdia.end).find((b) => b.type === 'mdhd')
        if (mdhd && mdhd.dataStart + 20 <= mdhd.end) {
          const mv = view.getUint8(mdhd.dataStart)
          if (mv === 1 && mdhd.dataStart + 32 <= mdhd.end) {
            const ts = view.getUint32(mdhd.dataStart + 20, false)
            const dur = readUint64(view, mdhd.dataStart + 24)
            trackDurationsSeconds.push({
              trackId,
              timescale: ts,
              durationSeconds: ts > 0 ? dur / ts : 0,
            })
          } else {
            const ts = view.getUint32(mdhd.dataStart + 12, false)
            const dur = view.getUint32(mdhd.dataStart + 16, false)
            trackDurationsSeconds.push({
              trackId,
              timescale: ts,
              durationSeconds: ts > 0 ? dur / ts : 0,
            })
          }
        }
      }
    }
  }

  return {
    isMp4: true,
    isFragmented,
    moovBeforeMdat,
    movieTimescale,
    movieDurationSeconds,
    trackDurationsSeconds,
    topLevelBoxes: topBoxes.map((b) => b.type),
  }
}

/* =========================================================
   Fragmented MP4 (fMP4) -> Standard Non-Fragmented Faststart MP4
   ========================================================= */

interface TrexDefaults {
  trackId: number
  defaultSampleDescriptionIndex: number
  defaultSampleDuration: number
  defaultSampleSize: number
  defaultSampleFlags: number
}

interface ParsedSample {
  srcOffset: number
  size: number
  duration: number
  isSync: boolean
  ctsOffset: number
}

interface ParsedTrackMeta {
  trackId: number
  isVideo: boolean
  mdhdTimescale: number
  trakBox: RawBox
  tkhdBox: RawBox
  mdiaBox: RawBox
  minfBox: RawBox
  stblBox: RawBox
  stsdBytes: Uint8Array
  samples: ParsedSample[]
  /** Contiguous runs belonging to this track in original fragment order */
  chunkRefs: Array<{ order: number; firstSampleIdx: number; sampleCount: number }>
}

function getBoxTrackId(view: DataView, tkhd: RawBox): number {
  const version = view.getUint8(tkhd.dataStart)
  return view.getUint32(tkhd.dataStart + (version === 1 ? 20 : 12), false)
}

function getMdhdTimescale(view: DataView, mdhd: RawBox): number {
  const version = view.getUint8(mdhd.dataStart)
  return view.getUint32(mdhd.dataStart + (version === 1 ? 20 : 12), false)
}

function getMvhdTimescale(view: DataView, mvhd: RawBox): number {
  const version = view.getUint8(mvhd.dataStart)
  return view.getUint32(mvhd.dataStart + (version === 1 ? 20 : 12), false)
}

function patchDurationInBoxBytes(boxBytes: Uint8Array, newDuration: number): Uint8Array {
  const copy = boxBytes.slice()
  const view = new DataView(copy.buffer, copy.byteOffset, copy.byteLength)
  const headerSize = view.getUint32(0, false) === 1 ? 16 : 8
  const version = view.getUint8(headerSize)
  const type = readAscii(view, 4, 4)
  const safeDur = Math.max(0, Math.round(newDuration))

  if (type === 'mvhd' || type === 'mdhd') {
    if (version === 1) {
      if (headerSize + 32 <= copy.byteLength) {
        writeUint64(view, headerSize + 24, safeDur)
      }
    } else if (headerSize + 20 <= copy.byteLength) {
      view.setUint32(headerSize + 16, Math.min(0xffffffff, safeDur), false)
    }
  } else if (type === 'tkhd') {
    if (version === 1) {
      if (headerSize + 36 <= copy.byteLength) {
        writeUint64(view, headerSize + 28, safeDur)
      }
    } else if (headerSize + 24 <= copy.byteLength) {
      view.setUint32(headerSize + 20, Math.min(0xffffffff, safeDur), false)
    }
  }
  return copy
}

function buildSttsBox(samples: ParsedSample[]): Uint8Array {
  const runs: Array<{ count: number; delta: number }> = []
  for (const s of samples) {
    const delta = Math.max(0, Math.round(s.duration))
    const last = runs[runs.length - 1]
    if (last && last.delta === delta) {
      last.count += 1
    } else {
      runs.push({ count: 1, delta })
    }
  }
  const payload = new Uint8Array(4 + runs.length * 8)
  const view = new DataView(payload.buffer)
  view.setUint32(0, runs.length, false)
  let off = 4
  for (const r of runs) {
    view.setUint32(off, r.count, false)
    view.setUint32(off + 4, r.delta, false)
    off += 8
  }
  return makeFullBox('stts', 0, 0, payload)
}

function buildCttsBox(samples: ParsedSample[]): Uint8Array | null {
  let hasNonZero = false
  let hasNegative = false
  for (const s of samples) {
    if (s.ctsOffset !== 0) hasNonZero = true
    if (s.ctsOffset < 0) hasNegative = true
  }
  if (!hasNonZero) return null

  const runs: Array<{ count: number; offset: number }> = []
  for (const s of samples) {
    const val = Math.round(s.ctsOffset)
    const last = runs[runs.length - 1]
    if (last && last.offset === val) {
      last.count += 1
    } else {
      runs.push({ count: 1, offset: val })
    }
  }
  const version = hasNegative ? 1 : 0
  const payload = new Uint8Array(4 + runs.length * 8)
  const view = new DataView(payload.buffer)
  view.setUint32(0, runs.length, false)
  let off = 4
  for (const r of runs) {
    view.setUint32(off, r.count, false)
    if (version === 1) {
      view.setInt32(off + 4, r.offset, false)
    } else {
      view.setUint32(off + 4, Math.max(0, r.offset), false)
    }
    off += 8
  }
  return makeFullBox('ctts', version, 0, payload)
}

function buildStssBox(samples: ParsedSample[]): Uint8Array | null {
  const syncIndices: number[] = []
  for (let i = 0; i < samples.length; i++) {
    if (samples[i].isSync) syncIndices.push(i + 1)
  }
  // If every frame is a sync sample, stss is redundant (and omitting matches ISO spec)
  if (syncIndices.length === 0 || syncIndices.length === samples.length) return null

  const payload = new Uint8Array(4 + syncIndices.length * 4)
  const view = new DataView(payload.buffer)
  view.setUint32(0, syncIndices.length, false)
  let off = 4
  for (const idx of syncIndices) {
    view.setUint32(off, idx, false)
    off += 4
  }
  return makeFullBox('stss', 0, 0, payload)
}

function buildStszBox(samples: ParsedSample[]): Uint8Array {
  const allSame =
    samples.length > 0 && samples.every((s) => s.size === samples[0].size)
  if (allSame) {
    const payload = new Uint8Array(8)
    const view = new DataView(payload.buffer)
    view.setUint32(0, samples[0].size, false)
    view.setUint32(4, samples.length, false)
    return makeFullBox('stsz', 0, 0, payload)
  }
  const payload = new Uint8Array(8 + samples.length * 4)
  const view = new DataView(payload.buffer)
  view.setUint32(0, 0, false)
  view.setUint32(4, samples.length, false)
  let off = 8
  for (const s of samples) {
    view.setUint32(off, s.size, false)
    off += 4
  }
  return makeFullBox('stsz', 0, 0, payload)
}

function buildStscBox(chunkSampleCounts: number[]): Uint8Array {
  const entries: Array<{ firstChunk: number; samplesPerChunk: number; descIdx: number }> = []
  for (let i = 0; i < chunkSampleCounts.length; i++) {
    const count = chunkSampleCounts[i]
    const last = entries[entries.length - 1]
    if (!last || last.samplesPerChunk !== count) {
      entries.push({ firstChunk: i + 1, samplesPerChunk: count, descIdx: 1 })
    }
  }
  const payload = new Uint8Array(4 + entries.length * 12)
  const view = new DataView(payload.buffer)
  view.setUint32(0, entries.length, false)
  let off = 4
  for (const e of entries) {
    view.setUint32(off, e.firstChunk, false)
    view.setUint32(off + 4, e.samplesPerChunk, false)
    view.setUint32(off + 8, e.descIdx, false)
    off += 12
  }
  return makeFullBox('stsc', 0, 0, payload)
}

function buildStcoBox(offsets: number[], useCo64: boolean): Uint8Array {
  if (useCo64) {
    const payload = new Uint8Array(4 + offsets.length * 8)
    const view = new DataView(payload.buffer)
    view.setUint32(0, offsets.length, false)
    let off = 4
    for (const o of offsets) {
      writeUint64(view, off, o)
      off += 8
    }
    return makeFullBox('co64', 0, 0, payload)
  }
  const payload = new Uint8Array(4 + offsets.length * 4)
  const view = new DataView(payload.buffer)
  view.setUint32(0, offsets.length, false)
  let off = 4
  for (const o of offsets) {
    view.setUint32(off, o >>> 0, false)
    off += 4
  }
  return makeFullBox('stco', 0, 0, payload)
}

function buildStandardFtypBox(): Uint8Array {
  const payload = new Uint8Array(24)
  writeAscii(payload, 0, 'isom')
  const view = new DataView(payload.buffer)
  view.setUint32(4, 0x200, false)
  writeAscii(payload, 8, 'isom')
  writeAscii(payload, 12, 'iso2')
  writeAscii(payload, 16, 'avc1')
  writeAscii(payload, 20, 'mp41')
  return makeBox('ftyp', [payload])
}

function rebuildFragmentedMp4(
  srcBytes: Uint8Array,
  srcView: DataView,
  topBoxes: RawBox[],
  moovBox: RawBox,
  expectedDurationSeconds?: number
): ArrayBuffer {
  const moovChildren = parseBoxes(srcView, moovBox.dataStart, moovBox.end)
  const mvhdBox = moovChildren.find((b) => b.type === 'mvhd')
  if (!mvhdBox) {
    throw new Error('Missing mvhd box in MP4')
  }

  let movieTimescale = getMvhdTimescale(srcView, mvhdBox)
  if (!movieTimescale || movieTimescale <= 0) {
    movieTimescale = 1000
  }

  // Parse mvex -> trex defaults
  const trexMap = new Map<number, TrexDefaults>()
  const mvexBox = moovChildren.find((b) => b.type === 'mvex')
  if (mvexBox) {
    for (const child of parseBoxes(srcView, mvexBox.dataStart, mvexBox.end)) {
      if (child.type === 'trex' && child.dataStart + 24 <= child.end) {
        const trackId = srcView.getUint32(child.dataStart + 4, false)
        trexMap.set(trackId, {
          trackId,
          defaultSampleDescriptionIndex: srcView.getUint32(child.dataStart + 8, false),
          defaultSampleDuration: srcView.getUint32(child.dataStart + 12, false),
          defaultSampleSize: srcView.getUint32(child.dataStart + 16, false),
          defaultSampleFlags: srcView.getUint32(child.dataStart + 20, false),
        })
      }
    }
  }

  // Parse tracks from input moov
  const trackMap = new Map<number, ParsedTrackMeta>()
  const trackOrder: number[] = []
  for (const child of moovChildren) {
    if (child.type !== 'trak') continue
    const trakChildren = parseBoxes(srcView, child.dataStart, child.end)
    const tkhdBox = trakChildren.find((b) => b.type === 'tkhd')
    const mdiaBox = trakChildren.find((b) => b.type === 'mdia')
    if (!tkhdBox || !mdiaBox) continue
    const mdiaChildren = parseBoxes(srcView, mdiaBox.dataStart, mdiaBox.end)
    const mdhdBox = mdiaChildren.find((b) => b.type === 'mdhd')
    const hdlrBox = mdiaChildren.find((b) => b.type === 'hdlr')
    const minfBox = mdiaChildren.find((b) => b.type === 'minf')
    if (!mdhdBox || !minfBox) continue
    const minfChildren = parseBoxes(srcView, minfBox.dataStart, minfBox.end)
    const stblBox = minfChildren.find((b) => b.type === 'stbl')
    if (!stblBox) continue
    const stblChildren = parseBoxes(srcView, stblBox.dataStart, stblBox.end)
    const stsdBox = stblChildren.find((b) => b.type === 'stsd')
    if (!stsdBox) continue

    const trackId = getBoxTrackId(srcView, tkhdBox)
    const mdhdTimescale = getMdhdTimescale(srcView, mdhdBox) || 1000
    let isVideo = false
    if (hdlrBox && hdlrBox.dataStart + 12 <= hdlrBox.end) {
      isVideo = readAscii(srcView, hdlrBox.dataStart + 8, 4) === 'vide'
    }

    trackMap.set(trackId, {
      trackId,
      isVideo,
      mdhdTimescale,
      trakBox: child,
      tkhdBox,
      mdiaBox,
      minfBox,
      stblBox,
      stsdBytes: cloneSlice(srcBytes, stsdBox.start, stsdBox.end),
      samples: [],
      chunkRefs: [],
    })
    trackOrder.push(trackId)
  }

  if (trackOrder.length === 0) {
    throw new Error('No tracks found in MP4 moov')
  }

  // Extract samples from all moof boxes
  let chunkSequence = 0
  for (const top of topBoxes) {
    if (top.type !== 'moof') continue
    const moofStart = top.start
    const moofChildren = parseBoxes(srcView, top.dataStart, top.end)
    for (const traf of moofChildren) {
      if (traf.type !== 'traf') continue
      const trafChildren = parseBoxes(srcView, traf.dataStart, traf.end)
      const tfhd = trafChildren.find((b) => b.type === 'tfhd')
      if (!tfhd || tfhd.dataStart + 8 > tfhd.end) continue

      const tfhdFlags =
        (srcView.getUint8(tfhd.dataStart + 1) << 16) |
        (srcView.getUint8(tfhd.dataStart + 2) << 8) |
        srcView.getUint8(tfhd.dataStart + 3)
      const trackId = srcView.getUint32(tfhd.dataStart + 4, false)
      const track = trackMap.get(trackId)
      if (!track) continue

      const trex = trexMap.get(trackId)
      let cursor = tfhd.dataStart + 8
      let baseDataOffset = moofStart
      if (tfhdFlags & 0x000001) {
        if (cursor + 8 > tfhd.end) continue
        baseDataOffset = readUint64(srcView, cursor)
        cursor += 8
      }
      if (tfhdFlags & 0x000002) {
        cursor += 4 // default-sample-description-index
      }
      let defaultSampleDuration = trex?.defaultSampleDuration ?? 0
      if (tfhdFlags & 0x000008) {
        if (cursor + 4 > tfhd.end) continue
        defaultSampleDuration = srcView.getUint32(cursor, false)
        cursor += 4
      }
      let defaultSampleSize = trex?.defaultSampleSize ?? 0
      if (tfhdFlags & 0x000010) {
        if (cursor + 4 > tfhd.end) continue
        defaultSampleSize = srcView.getUint32(cursor, false)
        cursor += 4
      }
      let defaultSampleFlags = trex?.defaultSampleFlags ?? 0
      if (tfhdFlags & 0x000020) {
        if (cursor + 4 > tfhd.end) continue
        defaultSampleFlags = srcView.getUint32(cursor, false)
        cursor += 4
      }

      const defaultBaseIsMoof = Boolean(tfhdFlags & 0x020000)
      if (!(tfhdFlags & 0x000001) && defaultBaseIsMoof) {
        baseDataOffset = moofStart
      }

      let implicitDataOffset = baseDataOffset

      for (const box of trafChildren) {
        if (box.type !== 'trun' || box.dataStart + 8 > box.end) continue
        const trunVersion = srcView.getUint8(box.dataStart)
        const trunFlags =
          (srcView.getUint8(box.dataStart + 1) << 16) |
          (srcView.getUint8(box.dataStart + 2) << 8) |
          srcView.getUint8(box.dataStart + 3)
        const sampleCount = srcView.getUint32(box.dataStart + 4, false)
        let tc = box.dataStart + 8

        let dataPos = implicitDataOffset
        if (trunFlags & 0x000001) {
          if (tc + 4 > box.end) continue
          const dataOffset = srcView.getInt32(tc, false)
          dataPos = baseDataOffset + dataOffset
          tc += 4
        }

        let firstSampleFlags = defaultSampleFlags
        let hasFirstFlags = false
        if (trunFlags & 0x000004) {
          if (tc + 4 > box.end) continue
          firstSampleFlags = srcView.getUint32(tc, false)
          hasFirstFlags = true
          tc += 4
        }

        const hasDur = Boolean(trunFlags & 0x000100)
        const hasSize = Boolean(trunFlags & 0x000200)
        const hasFlags = Boolean(trunFlags & 0x000400)
        const hasCts = Boolean(trunFlags & 0x000800)

        const firstSampleIdx = track.samples.length
        let added = 0

        for (let i = 0; i < sampleCount; i++) {
          let dur = defaultSampleDuration
          if (hasDur) {
            if (tc + 4 > box.end) break
            dur = srcView.getUint32(tc, false)
            tc += 4
          }
          let sz = defaultSampleSize
          if (hasSize) {
            if (tc + 4 > box.end) break
            sz = srcView.getUint32(tc, false)
            tc += 4
          }
          let fl = i === 0 && hasFirstFlags ? firstSampleFlags : defaultSampleFlags
          if (hasFlags) {
            if (tc + 4 > box.end) break
            fl = srcView.getUint32(tc, false)
            tc += 4
          }
          let cts = 0
          if (hasCts) {
            if (tc + 4 > box.end) break
            cts = trunVersion === 0 ? srcView.getUint32(tc, false) : srcView.getInt32(tc, false)
            tc += 4
          }

          if (dataPos < 0 || sz < 0 || dataPos + sz > srcBytes.byteLength) {
            break
          }
          const isSync = track.isVideo ? ((fl >>> 16) & 0x01) === 0 : true
          if (sz > 0) {
            track.samples.push({
              srcOffset: dataPos,
              size: sz,
              duration: dur,
              isSync,
              ctsOffset: cts,
            })
            added += 1
          }
          dataPos += sz
        }

        implicitDataOffset = dataPos
        if (added > 0) {
          track.chunkRefs.push({
            order: chunkSequence++,
            firstSampleIdx,
            sampleCount: added,
          })
        }
      }
    }
  }

  // Ensure every active track has valid sample durations
  const activeTracks = trackOrder
    .map((id) => trackMap.get(id)!)
    .filter((t) => t.samples.length > 0)

  if (activeTracks.length === 0) {
    throw new Error('No media samples extracted from fragmented MP4')
  }

  for (const track of activeTracks) {
    const durSum = track.samples.reduce((acc, s) => acc + s.duration, 0)
    if (durSum <= 0 && expectedDurationSeconds && expectedDurationSeconds > 0) {
      const totalTicks = Math.round(expectedDurationSeconds * track.mdhdTimescale)
      const base = Math.max(1, Math.floor(totalTicks / track.samples.length))
      let rem = Math.max(0, totalTicks - base * track.samples.length)
      for (const s of track.samples) {
        s.duration = base + (rem > 0 ? 1 : 0)
        if (rem > 0) rem -= 1
      }
    } else if (track.samples.some((s) => s.duration <= 0)) {
      const valid = track.samples.filter((s) => s.duration > 0)
      const fallbackDur =
        valid.length > 0
          ? Math.max(
              1,
              Math.round(valid.reduce((acc, s) => acc + s.duration, 0) / valid.length)
            )
          : Math.max(1, Math.round(track.mdhdTimescale / 30))
      for (const s of track.samples) {
        if (s.duration <= 0) s.duration = fallbackDur
      }
    }
  }

  // Build single contiguous interleaved mdat payload
  const orderedChunks: Array<{
    track: ParsedTrackMeta
    order: number
    firstSampleIdx: number
    sampleCount: number
    mdatRelOffset: number
  }> = []

  for (const track of activeTracks) {
    for (const ref of track.chunkRefs) {
      orderedChunks.push({
        track,
        order: ref.order,
        firstSampleIdx: ref.firstSampleIdx,
        sampleCount: ref.sampleCount,
        mdatRelOffset: 0,
      })
    }
  }
  orderedChunks.sort((a, b) => a.order - b.order)

  let mdatPayloadSize = 0
  const mdatParts: Uint8Array[] = []
  const chunkRelOffsetsByTrack = new Map<number, number[]>()
  const chunkCountsByTrack = new Map<number, number[]>()

  for (const ch of orderedChunks) {
    ch.mdatRelOffset = mdatPayloadSize
    let relList = chunkRelOffsetsByTrack.get(ch.track.trackId)
    if (!relList) {
      relList = []
      chunkRelOffsetsByTrack.set(ch.track.trackId, relList)
    }
    relList.push(ch.mdatRelOffset)

    let countList = chunkCountsByTrack.get(ch.track.trackId)
    if (!countList) {
      countList = []
      chunkCountsByTrack.set(ch.track.trackId, countList)
    }
    countList.push(ch.sampleCount)

    for (let i = 0; i < ch.sampleCount; i++) {
      const sample = ch.track.samples[ch.firstSampleIdx + i]
      mdatParts.push(srcBytes.subarray(sample.srcOffset, sample.srcOffset + sample.size))
      mdatPayloadSize += sample.size
    }
  }

  // Compute exact track durations & movie duration
  let maxMovieDurationTicks = 0
  const trackDurTicksMap = new Map<number, { mdhdTicks: number; tkhdTicks: number }>()
  for (const track of activeTracks) {
    const mdhdTicks = track.samples.reduce((acc, s) => acc + s.duration, 0)
    const tkhdTicks = Math.round((mdhdTicks / track.mdhdTimescale) * movieTimescale)
    trackDurTicksMap.set(track.trackId, { mdhdTicks, tkhdTicks })
    if (tkhdTicks > maxMovieDurationTicks) maxMovieDurationTicks = tkhdTicks
  }

  const ftypBytes = buildStandardFtypBox()

  // Helper to construct moov for a given absolute mdat data start offset
  const buildMoov = (mdatDataStart: number, useCo64: boolean): Uint8Array => {
    const mvhdPatched = patchDurationInBoxBytes(
      cloneSlice(srcBytes, mvhdBox.start, mvhdBox.end),
      maxMovieDurationTicks
    )
    // Ensure mvhd timescale is non-zero
    {
      const mv = new DataView(mvhdPatched.buffer, mvhdPatched.byteOffset, mvhdPatched.byteLength)
      const hs = mv.getUint32(0, false) === 1 ? 16 : 8
      const ver = mv.getUint8(hs)
      mv.setUint32(hs + (ver === 1 ? 20 : 12), movieTimescale, false)
    }

    const trakOutputs: Uint8Array[] = []

    for (const track of activeTracks) {
      const durs = trackDurTicksMap.get(track.trackId)!
      const relOffsets = chunkRelOffsetsByTrack.get(track.trackId) ?? []
      const absOffsets = relOffsets.map((rel) => mdatDataStart + rel)
      const counts = chunkCountsByTrack.get(track.trackId) ?? []

      const stblParts: Uint8Array[] = [
        track.stsdBytes,
        buildSttsBox(track.samples),
      ]
      const ctts = buildCttsBox(track.samples)
      if (ctts) stblParts.push(ctts)
      if (track.isVideo) {
        const stss = buildStssBox(track.samples)
        if (stss) stblParts.push(stss)
      }
      stblParts.push(
        buildStscBox(counts),
        buildStszBox(track.samples),
        buildStcoBox(absOffsets, useCo64)
      )
      const newStbl = makeBox('stbl', stblParts)

      // Rebuild minf (keep everything except old stbl)
      const minfParts: Uint8Array[] = []
      for (const mc of parseBoxes(srcView, track.minfBox.dataStart, track.minfBox.end)) {
        if (mc.type === 'stbl') {
          minfParts.push(newStbl)
        } else {
          minfParts.push(cloneSlice(srcBytes, mc.start, mc.end))
        }
      }
      const newMinf = makeBox('minf', minfParts)

      // Rebuild mdia (patch mdhd duration + replace minf)
      const mdiaParts: Uint8Array[] = []
      for (const dc of parseBoxes(srcView, track.mdiaBox.dataStart, track.mdiaBox.end)) {
        if (dc.type === 'mdhd') {
          mdiaParts.push(
            patchDurationInBoxBytes(cloneSlice(srcBytes, dc.start, dc.end), durs.mdhdTicks)
          )
        } else if (dc.type === 'minf') {
          mdiaParts.push(newMinf)
        } else {
          mdiaParts.push(cloneSlice(srcBytes, dc.start, dc.end))
        }
      }
      const newMdia = makeBox('mdia', mdiaParts)

      // Rebuild trak (patch tkhd duration, drop stale empty/tiny edts, replace mdia)
      const trakParts: Uint8Array[] = []
      for (const tc of parseBoxes(srcView, track.trakBox.dataStart, track.trakBox.end)) {
        if (tc.type === 'tkhd') {
          trakParts.push(
            patchDurationInBoxBytes(cloneSlice(srcBytes, tc.start, tc.end), durs.tkhdTicks)
          )
        } else if (tc.type === 'edts') {
          // Drop stale edit lists emitted by MediaRecorder fMP4 (often segment_duration = 0 or < 1s)
          continue
        } else if (tc.type === 'mdia') {
          trakParts.push(newMdia)
        } else {
          trakParts.push(cloneSlice(srcBytes, tc.start, tc.end))
        }
      }
      trakOutputs.push(makeBox('trak', trakParts))
    }

    // Preserve udta if present; omit mvex completely so file is strictly non-fragmented
    const extraBoxes: Uint8Array[] = []
    for (const mc of moovChildren) {
      if (mc.type === 'udta') {
        extraBoxes.push(cloneSlice(srcBytes, mc.start, mc.end))
      }
    }

    return makeBox('moov', [mvhdPatched, ...trakOutputs, ...extraBoxes])
  }

  // Two-pass moov build for exact faststart chunk offsets
  const prelimMoov = buildMoov(0, false)
  let mdatDataStart = ftypBytes.byteLength + prelimMoov.byteLength + 8
  const useCo64 = mdatDataStart + mdatPayloadSize > 0xffffffff
  const passMoov = useCo64 ? buildMoov(0, true) : prelimMoov
  mdatDataStart = ftypBytes.byteLength + passMoov.byteLength + 8
  const finalMoov = buildMoov(mdatDataStart, useCo64)

  const mdatHeader = new Uint8Array(8)
  const mdatView = new DataView(mdatHeader.buffer)
  mdatView.setUint32(0, 8 + mdatPayloadSize, false)
  writeAscii(mdatHeader, 4, 'mdat')

  const result = concatBytes([ftypBytes, finalMoov, mdatHeader, ...mdatParts])
  return result.buffer as ArrayBuffer
}

/* =========================================================
   Non-Fragmented MP4 Faststart Relocation & Duration Repair
   ========================================================= */

function computeSttsDuration(view: DataView, sttsBox: RawBox): number {
  if (sttsBox.dataStart + 8 > sttsBox.end) return 0
  const entryCount = view.getUint32(sttsBox.dataStart + 4, false)
  let off = sttsBox.dataStart + 8
  let total = 0
  for (let i = 0; i < entryCount && off + 8 <= sttsBox.end; i++) {
    const count = view.getUint32(off, false)
    const delta = view.getUint32(off + 4, false)
    total += count * delta
    off += 8
  }
  return total
}

function shiftChunkOffsetsInMoov(moovBytes: Uint8Array, deltaBytes: number): void {
  if (deltaBytes === 0) return
  const view = new DataView(moovBytes.buffer, moovBytes.byteOffset, moovBytes.byteLength)
  const moovHeader = view.getUint32(0, false) === 1 ? 16 : 8

  const walk = (start: number, end: number) => {
    for (const box of parseBoxes(view, start, end)) {
      if (box.type === 'stco') {
        if (box.dataStart + 8 > box.end) continue
        const count = view.getUint32(box.dataStart + 4, false)
        let off = box.dataStart + 8
        for (let i = 0; i < count && off + 4 <= box.end; i++) {
          const oldOff = view.getUint32(off, false)
          view.setUint32(off, (oldOff + deltaBytes) >>> 0, false)
          off += 4
        }
      } else if (box.type === 'co64') {
        if (box.dataStart + 8 > box.end) continue
        const count = view.getUint32(box.dataStart + 4, false)
        let off = box.dataStart + 8
        for (let i = 0; i < count && off + 8 <= box.end; i++) {
          const oldOff = readUint64(view, off)
          writeUint64(view, off, oldOff + deltaBytes)
          off += 8
        }
      } else if (
        box.type === 'trak' ||
        box.type === 'mdia' ||
        box.type === 'minf' ||
        box.type === 'stbl'
      ) {
        walk(box.dataStart, box.end)
      }
    }
  }

  walk(moovHeader, moovBytes.byteLength)
}

function repairNonFragmentedMoovDurations(
  moovBytes: Uint8Array,
  expectedDurationSeconds?: number
): Uint8Array {
  const view = new DataView(moovBytes.buffer, moovBytes.byteOffset, moovBytes.byteLength)
  const moovHeader = view.getUint32(0, false) === 1 ? 16 : 8
  const children = parseBoxes(view, moovHeader, moovBytes.byteLength)
  const mvhd = children.find((b) => b.type === 'mvhd')
  if (!mvhd) return moovBytes

  const movieTimescale = getMvhdTimescale(view, mvhd) || 1000
  let maxTrackMovieTicks = 0

  const newChildren: Uint8Array[] = []
  for (const ch of children) {
    if (ch.type === 'mvex') {
      continue
    }
    if (ch.type !== 'trak') {
      newChildren.push(cloneSlice(moovBytes, ch.start, ch.end))
      continue
    }

    const trakKids = parseBoxes(view, ch.dataStart, ch.end)
    const mdia = trakKids.find((b) => b.type === 'mdia')
    let mdhdTicks = 0
    let mdhdTimescale = 1000
    if (mdia) {
      const mdiaKids = parseBoxes(view, mdia.dataStart, mdia.end)
      const mdhd = mdiaKids.find((b) => b.type === 'mdhd')
      const minf = mdiaKids.find((b) => b.type === 'minf')
      if (mdhd) {
        mdhdTimescale = getMdhdTimescale(view, mdhd) || 1000
        const mv = view.getUint8(mdhd.dataStart)
        mdhdTicks =
          mv === 1
            ? readUint64(view, mdhd.dataStart + 24)
            : view.getUint32(mdhd.dataStart + 16, false)
      }
      if (minf) {
        const stbl = parseBoxes(view, minf.dataStart, minf.end).find((b) => b.type === 'stbl')
        if (stbl) {
          const stts = parseBoxes(view, stbl.dataStart, stbl.end).find((b) => b.type === 'stts')
          if (stts) {
            const sttsDur = computeSttsDuration(view, stts)
            if (sttsDur > 0 && (mdhdTicks === 0 || Math.abs(mdhdTicks - sttsDur) > mdhdTimescale * 0.25)) {
              mdhdTicks = sttsDur
            }
          }
        }
      }
    }

    if (mdhdTicks === 0 && expectedDurationSeconds && expectedDurationSeconds > 0) {
      mdhdTicks = Math.round(expectedDurationSeconds * mdhdTimescale)
    }

    const tkhdTicks = Math.round((mdhdTicks / mdhdTimescale) * movieTimescale)
    if (tkhdTicks > maxTrackMovieTicks) maxTrackMovieTicks = tkhdTicks

    const newTrakKids: Uint8Array[] = []
    for (const tk of trakKids) {
      if (tk.type === 'tkhd') {
        newTrakKids.push(patchDurationInBoxBytes(cloneSlice(moovBytes, tk.start, tk.end), tkhdTicks))
      } else if (tk.type === 'mdia') {
        const mdiaKids = parseBoxes(view, tk.dataStart, tk.end)
        const newMdiaKids: Uint8Array[] = []
        for (const mk of mdiaKids) {
          if (mk.type === 'mdhd') {
            newMdiaKids.push(patchDurationInBoxBytes(cloneSlice(moovBytes, mk.start, mk.end), mdhdTicks))
          } else {
            newMdiaKids.push(cloneSlice(moovBytes, mk.start, mk.end))
          }
        }
        newTrakKids.push(makeBox('mdia', newMdiaKids))
      } else {
        newTrakKids.push(cloneSlice(moovBytes, tk.start, tk.end))
      }
    }
    newChildren.push(makeBox('trak', newTrakKids))
  }

  // Patch mvhd duration if 0 or mismatched with tracks
  const patchedChildren = newChildren.map((part) => {
    const type = readAscii(new DataView(part.buffer, part.byteOffset, part.byteLength), 4, 4)
    if (type === 'mvhd') {
      const m = patchDurationInBoxBytes(part, maxTrackMovieTicks)
      const mv = new DataView(m.buffer, m.byteOffset, m.byteLength)
      const hs = mv.getUint32(0, false) === 1 ? 16 : 8
      const ver = mv.getUint8(hs)
      mv.setUint32(hs + (ver === 1 ? 20 : 12), movieTimescale, false)
      return m
    }
    return part
  })

  return makeBox('moov', patchedChildren)
}

export function remuxToFaststartMp4(
  inputBuffer: ArrayBuffer,
  expectedDurationSeconds?: number
): ArrayBuffer {
  const srcBytes = new Uint8Array(inputBuffer)
  if (detectContainerFormat(srcBytes) !== 'mp4') {
    throw new Error('Input buffer is not an MP4 container')
  }
  const srcView = new DataView(srcBytes.buffer, srcBytes.byteOffset, srcBytes.byteLength)
  const topBoxes = parseBoxes(srcView, 0, srcBytes.byteLength)
  const moovBox = topBoxes.find((b) => b.type === 'moov')
  if (!moovBox) {
    throw new Error('Missing moov atom in MP4 container')
  }

  const isFragmented = topBoxes.some((b) => b.type === 'moof')
  if (isFragmented) {
    return rebuildFragmentedMp4(srcBytes, srcView, topBoxes, moovBox, expectedDurationSeconds)
  }

  // Non-fragmented MP4: ensure moov sits right after ftyp (faststart) and durations are accurate
  const ftypBox = topBoxes.find((b) => b.type === 'ftyp')
  const firstMdat = topBoxes.find((b) => b.type === 'mdat')
  const moovAlreadyFirst = Boolean(!firstMdat || moovBox.start < firstMdat.start)

  const originalMoovBytes = cloneSlice(srcBytes, moovBox.start, moovBox.end)
  const repairedMoovBytes = repairNonFragmentedMoovDurations(
    originalMoovBytes,
    expectedDurationSeconds
  )

  const moovSizeDelta = repairedMoovBytes.byteLength - originalMoovBytes.byteLength

  if (!moovAlreadyFirst) {
    const outFtyp = ftypBox
      ? cloneSlice(srcBytes, ftypBox.start, ftypBox.end)
      : buildStandardFtypBox()
    const insertedFtypShift = ftypBox ? 0 : outFtyp.byteLength
    // Shift offsets by repaired moov size (plus inserted ftyp if original lacked one)
    shiftChunkOffsetsInMoov(repairedMoovBytes, repairedMoovBytes.byteLength + insertedFtypShift)
    const parts: Uint8Array[] = [outFtyp, repairedMoovBytes]
    for (const box of topBoxes) {
      if (box.type === 'ftyp' || box.type === 'moov') continue
      parts.push(cloneSlice(srcBytes, box.start, box.end))
    }
    return concatBytes(parts).buffer as ArrayBuffer
  }

  // moov is already before mdat; shift offsets only if moov changed length (e.g. stripped mvex)
  if (moovSizeDelta !== 0) {
    shiftChunkOffsetsInMoov(repairedMoovBytes, moovSizeDelta)
  }

  const parts: Uint8Array[] = []
  for (const box of topBoxes) {
    if (box.type === 'moov') {
      parts.push(repairedMoovBytes)
    } else {
      parts.push(cloneSlice(srcBytes, box.start, box.end))
    }
  }
  return concatBytes(parts).buffer as ArrayBuffer
}

/* =========================================================
   WebM (EBML) Duration Header Patcher (Pure TypeScript)
   ========================================================= */

interface EbmlVint {
  value: number
  length: number
  unknown: boolean
}

function readEbmlId(bytes: Uint8Array, pos: number): { id: number; length: number } | null {
  if (pos >= bytes.length) return null
  const first = bytes[pos]
  let mask = 0x80
  let len = 1
  while (len <= 4 && (first & mask) === 0) {
    mask >>>= 1
    len += 1
  }
  if (len > 4 || pos + len > bytes.length) return null
  let id = 0
  for (let i = 0; i < len; i++) {
    id = id * 256 + bytes[pos + i]
  }
  return { id, length: len }
}

function readEbmlSize(bytes: Uint8Array, pos: number): EbmlVint | null {
  if (pos >= bytes.length) return null
  const first = bytes[pos]
  let mask = 0x80
  let len = 1
  while (len <= 8 && (first & mask) === 0) {
    mask >>>= 1
    len += 1
  }
  if (len > 8 || pos + len > bytes.length) return null
  let value = first & (mask - 1)
  let allOnes = value === mask - 1
  for (let i = 1; i < len; i++) {
    const b = bytes[pos + i]
    if (b !== 0xff) allOnes = false
    value = value * 256 + b
  }
  return { value, length: len, unknown: allOnes }
}

function encodeEbmlSize(value: number, width?: number): Uint8Array {
  let len = width ?? 1
  if (!width) {
    while (len < 8 && value >= Math.pow(2, 7 * len) - 1) {
      len += 1
    }
  }
  const out = new Uint8Array(len)
  let v = Math.max(0, Math.floor(value))
  for (let i = len - 1; i >= 0; i--) {
    out[i] = v & 0xff
    v = Math.floor(v / 256)
  }
  out[0] |= 1 << (8 - len)
  return out
}

function readBigEndianUint(bytes: Uint8Array, start: number, len: number): number {
  let val = 0
  for (let i = 0; i < len; i++) {
    val = val * 256 + bytes[start + i]
  }
  return val
}

function shiftWebmSeekHeadPositions(
  bytes: Uint8Array,
  segDataStart: number,
  infoEndBefore: number,
  delta: number
): void {
  if (delta === 0) return
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let pos = segDataStart
  while (pos < infoEndBefore && pos < bytes.length) {
    const idInfo = readEbmlId(bytes, pos)
    if (!idInfo) break
    const szInfo = readEbmlSize(bytes, pos + idInfo.length)
    if (!szInfo || szInfo.unknown) break
    const elDataStart = pos + idInfo.length + szInfo.length
    const elEnd = elDataStart + szInfo.value
    if (idInfo.id === 0x114d9b74) {
      // SeekHead
      let sp = elDataStart
      while (sp < elEnd) {
        const sId = readEbmlId(bytes, sp)
        if (!sId) break
        const sSz = readEbmlSize(bytes, sp + sId.length)
        if (!sSz || sSz.unknown) break
        const sStart = sp + sId.length + sSz.length
        const sEnd = sStart + sSz.value
        if (sId.id === 0x4dbb) {
          // Seek entry
          let ep = sStart
          while (ep < sEnd) {
            const eId = readEbmlId(bytes, ep)
            if (!eId) break
            const eSz = readEbmlSize(bytes, ep + eId.length)
            if (!eSz || eSz.unknown) break
            const eStart = ep + eId.length + eSz.length
            const eEnd = eStart + eSz.value
            if (eId.id === 0x53ac) {
              // SeekPosition (relative to Segment data start)
              const relPos = readBigEndianUint(bytes, eStart, eSz.value)
              if (segDataStart + relPos >= infoEndBefore) {
                const updated = relPos + delta
                const maxForWidth = Math.pow(2, 8 * eSz.value) - 1
                if (updated <= maxForWidth) {
                  let v = updated
                  for (let i = eSz.value - 1; i >= 0; i--) {
                    view.setUint8(eStart + i, v & 0xff)
                    v = Math.floor(v / 256)
                  }
                }
              }
            }
            ep = eEnd
          }
        }
        sp = sEnd
      }
      break
    }
    pos = elEnd
  }
}

export function patchWebmDuration(
  inputBuffer: ArrayBuffer,
  durationSeconds: number
): ArrayBuffer {
  const safeDuration = Math.max(0.1, durationSeconds)
  const src = new Uint8Array(inputBuffer)
  if (detectContainerFormat(src) !== 'webm') {
    return inputBuffer
  }

  // Skip EBML header
  const ebmlId = readEbmlId(src, 0)
  if (!ebmlId || ebmlId.id !== 0x1a45dfa3) return inputBuffer
  const ebmlSize = readEbmlSize(src, ebmlId.length)
  if (!ebmlSize || ebmlSize.unknown) return inputBuffer
  const segStart = ebmlId.length + ebmlSize.length + ebmlSize.value

  // Read Segment element
  const segId = readEbmlId(src, segStart)
  if (!segId || segId.id !== 0x18538067) return inputBuffer
  const segSizePos = segStart + segId.length
  const segSize = readEbmlSize(src, segSizePos)
  if (!segSize) return inputBuffer
  const segDataStart = segSizePos + segSize.length
  const segEnd = segSize.unknown ? src.length : Math.min(src.length, segDataStart + segSize.value)

  // Find Info (0x1549A966) inside Segment
  let pos = segDataStart
  while (pos < segEnd) {
    const idInfo = readEbmlId(src, pos)
    if (!idInfo) break
    const szPos = pos + idInfo.length
    const szInfo = readEbmlSize(src, szPos)
    if (!szInfo || szInfo.unknown) break
    const infoDataStart = szPos + szInfo.length
    const infoEnd = Math.min(segEnd, infoDataStart + szInfo.value)

    if (idInfo.id === 0x1549a966) {
      // Inspect Info children for TimecodeScale (0x2AD7B1) & Duration (0x4489)
      let timecodeScaleNs = 1_000_000
      let durDataStart = -1
      let durDataLen = 0
      let ip = infoDataStart

      while (ip < infoEnd) {
        const cid = readEbmlId(src, ip)
        if (!cid) break
        const csz = readEbmlSize(src, ip + cid.length)
        if (!csz || csz.unknown) break
        const cDataStart = ip + cid.length + csz.length
        const cEnd = Math.min(infoEnd, cDataStart + csz.value)
        if (cid.id === 0x2ad7b1 && csz.value >= 1 && csz.value <= 8) {
          timecodeScaleNs = readBigEndianUint(src, cDataStart, csz.value) || 1_000_000
        } else if (cid.id === 0x4489 && (csz.value === 4 || csz.value === 8)) {
          durDataStart = cDataStart
          durDataLen = csz.value
        }
        ip = cEnd
      }

      const durationUnits = (safeDuration * 1_000_000_000) / timecodeScaleNs

      // Fast path: Duration already exists — overwrite in place!
      if (durDataStart >= 0) {
        const out = src.slice()
        const view = new DataView(out.buffer)
        if (durDataLen === 8) {
          view.setFloat64(durDataStart, durationUnits, false)
        } else {
          view.setFloat32(durDataStart, durationUnits, false)
        }
        return out.buffer as ArrayBuffer
      }

      // Insert 11-byte Duration element (0x44 0x89 0x88 + float64 BE) inside Info
      const durElement = new Uint8Array(11)
      durElement[0] = 0x44
      durElement[1] = 0x89
      durElement[2] = 0x88
      new DataView(durElement.buffer).setFloat64(3, durationUnits, false)

      const newInfoPayloadSize = szInfo.value + durElement.length
      // Keep original VINT width if it fits, else grow cleanly
      const fitsSameWidth = newInfoPayloadSize < Math.pow(2, 7 * szInfo.length) - 1
      const newInfoSizeBytes = fitsSameWidth
        ? encodeEbmlSize(newInfoPayloadSize, szInfo.length)
        : encodeEbmlSize(newInfoPayloadSize)
      const delta = durElement.length + (newInfoSizeBytes.length - szInfo.length)

      const segSizeNewBytes = segSize.unknown
        ? src.subarray(segSizePos, segSizePos + segSize.length)
        : encodeEbmlSize(segSize.value + delta, segSize.length)

      const totalDelta = delta + (segSizeNewBytes.length - segSize.length)
      if (!segSize.unknown && totalDelta !== delta) {
        // Recompute if Segment size VINT grew (practically impossible for fixed width)
        return inputBuffer
      }

      const out = concatBytes([
        src.subarray(0, segSizePos),
        segSizeNewBytes,
        src.subarray(segDataStart, szPos),
        newInfoSizeBytes,
        src.subarray(infoDataStart, infoEnd),
        durElement,
        src.subarray(infoEnd),
      ])

      shiftWebmSeekHeadPositions(out, segDataStart, infoEnd, delta)
      return out.buffer as ArrayBuffer
    }

    // Stop if we passed Clusters (no Info before Cluster)
    if (idInfo.id === 0x1f43b675) break
    pos = infoEnd
  }

  return inputBuffer
}
