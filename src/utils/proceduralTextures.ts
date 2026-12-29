/**
 * High-resolution procedural HTML5 Canvas textures for Earth and Moon.
 * Zero external image dependencies — works 100% offline immediately.
 */

export interface EarthTextureSet {
  dayCanvas: HTMLCanvasElement
  nightCanvas: HTMLCanvasElement
  cloudsCanvas: HTMLCanvasElement
  bumpCanvas: HTMLCanvasElement
  specularCanvas: HTMLCanvasElement
}

export interface MoonTextureSet {
  colorCanvas: HTMLCanvasElement
  bumpCanvas: HTMLCanvasElement
}

// Deterministic fast PRNG
function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Smooth 2D tileable-in-X value noise for realistic clouds & terrain variation
function createValueNoise2D(gridW: number, gridH: number, seed: number) {
  const rand = mulberry32(seed)
  const grid = new Float32Array(gridW * gridH)
  for (let i = 0; i < grid.length; i++) grid[i] = rand()

  const smooth = (t: number) => t * t * (3 - 2 * t)
  return (u: number, v: number): number => {
    const x = (((u % 1) + 1) % 1) * gridW
    const y = Math.max(0, Math.min(0.9999, v)) * (gridH - 1)
    const x0 = Math.floor(x) % gridW
    const x1 = (x0 + 1) % gridW
    const y0 = Math.floor(y)
    const y1 = Math.min(gridH - 1, y0 + 1)
    const fx = smooth(x - Math.floor(x))
    const fy = smooth(y - y0)

    const v00 = grid[y0 * gridW + x0]
    const v10 = grid[y0 * gridW + x1]
    const v01 = grid[y1 * gridW + x0]
    const v11 = grid[y1 * gridW + x1]

    const top = v00 + (v10 - v00) * fx
    const bot = v01 + (v11 - v01) * fx
    return top + (bot - top) * fy
  }
}

// Convert [lon (-180..180), lat (-90..90)] to equirectangular canvas coordinates
function llToXY(lon: number, lat: number, w: number, h: number): [number, number] {
  const x = ((lon + 180) / 360) * w
  const y = ((90 - lat) / 180) * h
  return [x, y]
}

// Simplified recognizable world landmass polygons [lon, lat]
const CONTINENTS: Array<Array<[number, number]>> = [
  // North America
  [
    [-168, 66], [-160, 70], [-140, 70], [-126, 70], [-108, 69], [-92, 68],
    [-80, 62], [-64, 60], [-56, 52], [-66, 45], [-70, 41], [-75, 35],
    [-81, 25], [-83, 29], [-90, 29], [-97, 26], [-97, 19], [-88, 21],
    [-83, 10], [-78, 8], [-82, 9], [-88, 13], [-95, 16], [-105, 20],
    [-112, 28], [-117, 33], [-124, 42], [-125, 49], [-136, 58], [-152, 60],
    [-164, 55], [-168, 60],
  ],
  // Greenland
  [
    [-46, 60], [-36, 66], [-22, 72], [-18, 81], [-42, 83], [-60, 80],
    [-68, 76], [-56, 70], [-50, 64],
  ],
  // South America
  [
    [-78, 9], [-72, 11], [-62, 10], [-52, 4], [-35, -6], [-38, -14],
    [-41, -22], [-48, -26], [-54, -34], [-62, -41], [-67, -50], [-70, -55],
    [-74, -46], [-72, -33], [-71, -18], [-81, -5], [-79, 2],
  ],
  // Europe
  [
    [-9, 37], [-9, 43], [-2, 44], [-4, 48], [2, 51], [8, 54], [10, 58],
    [5, 62], [15, 68], [28, 71], [38, 67], [44, 66], [42, 56], [38, 46],
    [28, 41], [23, 37], [16, 40], [12, 45], [5, 43], [0, 39], [-5, 36],
  ],
  // UK & Ireland
  [
    [-6, 50], [2, 51], [1, 55], [-3, 58], [-6, 57], [-5, 53],
  ],
  // Africa
  [
    [-17, 15], [-13, 28], [-6, 36], [10, 37], [20, 32], [32, 31],
    [39, 20], [43, 12], [51, 11], [42, -1], [40, -14], [35, -24],
    [27, -33], [18, -35], [15, -24], [12, -8], [9, 4], [1, 6],
    [-8, 5], [-15, 11],
  ],
  // Madagascar
  [
    [44, -25], [47, -25], [50, -14], [49, -12], [44, -18],
  ],
  // Arabian Peninsula & Asia
  [
    [34, 31], [36, 36], [28, 41], [38, 44], [44, 66], [62, 69], [86, 73],
    [114, 73], [140, 71], [170, 66], [164, 58], [156, 52], [142, 54],
    [134, 43], [128, 38], [122, 39], [122, 31], [116, 23], [108, 20],
    [109, 12], [104, 10], [103, 2], [100, 14], [96, 17], [90, 22],
    [81, 8], [76, 10], [72, 22], [66, 25], [58, 25], [59, 22],
    [52, 16], [44, 12], [39, 21],
  ],
  // Japan
  [
    [130, 31], [134, 34], [140, 36], [144, 44], [140, 42], [136, 36], [131, 33],
  ],
  // Sumatra / Java / Borneo / Philippines accents
  [
    [95, 5], [103, -2], [105, -6], [100, -1],
  ],
  [
    [109, 1], [117, 6], [119, 1], [114, -3], [110, -2],
  ],
  [
    [106, -6], [114, -8], [114, -9], [106, -7],
  ],
  // Australia
  [
    [114, -22], [124, -17], [132, -12], [142, -11], [150, -21],
    [153, -28], [149, -37], [139, -36], [130, -32], [116, -34], [113, -28],
  ],
  // New Zealand
  [
    [168, -45], [173, -41], [177, -36], [174, -39], [171, -43],
  ],
  // Antarctica
  [
    [-180, -74], [-140, -72], [-100, -74], [-62, -66], [-40, -75],
    [0, -71], [40, -69], [90, -68], [140, -67], [180, -73],
    [180, -90], [-180, -90],
  ],
]

// Major city light clusters [lon, lat, radiusPx, intensity]
const CITY_CLUSTERS: Array<[number, number, number, number]> = [
  // Arabian Peninsula, Egypt, Levant, Turkey
  [31.2, 30.0, 14, 1.0], // Cairo & Nile Delta
  [32.5, 25.0, 6, 0.6],  // Upper Egypt
  [39.8, 21.4, 11, 1.0], // Makkah & Jeddah
  [39.6, 24.5, 7, 0.85], // Madinah
  [46.7, 24.7, 11, 0.95], // Riyadh
  [50.1, 26.3, 8, 0.85], // Eastern Province / Bahrain / Qatar
  [55.3, 25.2, 10, 0.95], // Dubai / Abu Dhabi
  [48.0, 29.3, 7, 0.8],  // Kuwait
  [35.2, 31.8, 8, 0.85], // Jerusalem / Amman
  [36.3, 33.5, 7, 0.78], // Damascus / Beirut
  [44.4, 33.3, 9, 0.8],  // Baghdad
  [29.0, 41.0, 12, 0.95], // Istanbul
  [32.8, 39.9, 8, 0.72], // Ankara
  [51.4, 35.7, 10, 0.8], // Tehran
  // Maghreb
  [3.0, 36.7, 7, 0.7],   // Algiers
  [10.2, 36.8, 6, 0.7],  // Tunis
  [-7.6, 33.6, 7, 0.75], // Casablanca
  // Europe
  [-0.1, 51.5, 16, 1.0], // London
  [2.3, 48.8, 16, 0.95], // Paris
  [6.0, 51.0, 18, 0.92], // Benelux / Ruhr
  [-3.7, 40.4, 11, 0.82], // Madrid
  [12.5, 41.9, 12, 0.88], // Italy
  [13.4, 52.5, 12, 0.85], // Berlin
  [21.0, 52.2, 10, 0.78], // Warsaw
  [37.6, 55.7, 14, 0.9], // Moscow
  [18.0, 59.3, 8, 0.65], // Stockholm
  // South & East Asia
  [72.8, 19.0, 12, 0.92], // Mumbai
  [77.2, 28.6, 18, 0.98], // Delhi / Indo-Gangetic
  [88.3, 22.6, 12, 0.85], // Kolkata
  [80.2, 13.0, 10, 0.78], // Chennai
  [67.0, 24.9, 9, 0.78], // Karachi
  [100.5, 13.7, 9, 0.78], // Bangkok
  [103.8, 1.3, 7, 0.82], // Singapore
  [106.8, -6.2, 11, 0.82], // Jakarta
  [114.1, 22.3, 14, 0.96], // Pearl River Delta
  [121.5, 31.2, 17, 1.0], // Shanghai
  [116.4, 39.9, 16, 0.98], // Beijing
  [127.0, 37.5, 11, 0.92], // Seoul
  [139.7, 35.7, 16, 1.0], // Tokyo
  // North America
  [-74.0, 40.7, 18, 1.0], // NYC / Northeast
  [-87.6, 41.8, 14, 0.9], // Chicago
  [-80.2, 25.8, 10, 0.82], // Florida
  [-95.4, 29.8, 14, 0.88], // Texas
  [-118.2, 34.0, 15, 0.95], // Los Angeles
  [-122.4, 37.8, 11, 0.88], // SF Bay
  [-99.1, 19.4, 11, 0.82], // Mexico City
  // South America & Africa & Oceania
  [-46.6, -23.5, 12, 0.88], // Sao Paulo
  [-58.4, -34.6, 10, 0.82], // Buenos Aires
  [-77.0, -12.0, 6, 0.65],  // Lima
  [3.4, 6.5, 7, 0.68],      // Lagos
  [28.0, -26.2, 9, 0.78],   // Johannesburg
  [151.2, -33.9, 8, 0.78],  // Sydney
  [144.9, -37.8, 6, 0.7],   // Melbourne
]

function traceContinents(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.beginPath()
  for (const poly of CONTINENTS) {
    if (poly.length === 0) continue
    const [sx, sy] = llToXY(poly[0][0], poly[0][1], w, h)
    ctx.moveTo(sx, sy)
    for (let i = 1; i < poly.length; i++) {
      const [px, py] = llToXY(poly[i][0], poly[i][1], w, h)
      ctx.lineTo(px, py)
    }
    ctx.closePath()
  }
}

export function createEarthTextures(highRes = true): EarthTextureSet {
  const W = highRes ? 1536 : 1024
  const H = highRes ? 768 : 512

  const noiseA = createValueNoise2D(48, 24, 101)
  const noiseB = createValueNoise2D(96, 48, 202)
  const noiseC = createValueNoise2D(192, 96, 303)
  const noiseD = createValueNoise2D(320, 160, 409)
  const fbm = (u: number, v: number) =>
    noiseA(u, v) * 0.48 + noiseB(u, v) * 0.28 + noiseC(u, v) * 0.15 + noiseD(u, v) * 0.09

  // 1) Land mask canvas
  const maskCanvas = document.createElement('canvas')
  maskCanvas.width = W
  maskCanvas.height = H
  const mctx = maskCanvas.getContext('2d')!
  mctx.fillStyle = '#000'
  mctx.fillRect(0, 0, W, H)
  mctx.fillStyle = '#fff'
  mctx.filter = 'blur(2px)'
  traceContinents(mctx, W, H)
  mctx.fill()
  mctx.filter = 'none'
  const maskData = mctx.getImageData(0, 0, W, H).data

  // 2) Day color, bump, and specular canvases
  const dayCanvas = document.createElement('canvas')
  dayCanvas.width = W
  dayCanvas.height = H
  const dctx = dayCanvas.getContext('2d')!
  const dayImg = dctx.createImageData(W, H)

  const bumpCanvas = document.createElement('canvas')
  bumpCanvas.width = W
  bumpCanvas.height = H
  const bctx = bumpCanvas.getContext('2d')!
  const bumpImg = bctx.createImageData(W, H)

  const specularCanvas = document.createElement('canvas')
  specularCanvas.width = W
  specularCanvas.height = H
  const sctx = specularCanvas.getContext('2d')!
  const specImg = sctx.createImageData(W, H)

  for (let y = 0; y < H; y++) {
    const v = y / H
    const lat = 90 - v * 180
    const absLat = Math.abs(lat)
    for (let x = 0; x < W; x++) {
      const u = x / W
      const lon = u * 360 - 180
      const idx = (y * W + x) * 4

      const n = fbm(u, v)
      const maskVal = maskData[idx] / 255
      const coastEdge = maskVal + (n - 0.5) * 0.28
      const isLand = coastEdge > 0.48

      if (isLand) {
        // Biome coloring by latitude & region
        const isPolar = absLat > 66 + (n - 0.5) * 10
        const isSaharaArabia =
          lat > 12 && lat < 35 && lon > -16 && lon < 62
        const isAusDesert = lat > -32 && lat < -18 && lon > 118 && lon < 142
        const isDry = isSaharaArabia || isAusDesert || (absLat > 20 && absLat < 34 && n > 0.52)

        let r = 38
        let g = 74
        let b = 48

        if (isPolar) {
          r = 212 + n * 24
          g = 222 + n * 20
          b = 232 + n * 16
        } else if (isDry) {
          // Warm sandy desert tones
          r = 148 + n * 44
          g = 122 + n * 34
          b = 84 + n * 22
        } else if (absLat < 16) {
          // Deep lush equatorial forest
          r = 26 + n * 30
          g = 68 + n * 38
          b = 38 + n * 18
        } else {
          // Temperate olive/forest highlands
          r = 46 + n * 46
          g = 78 + n * 42
          b = 46 + n * 22
        }

        dayImg.data[idx] = Math.min(255, r)
        dayImg.data[idx + 1] = Math.min(255, g)
        dayImg.data[idx + 2] = Math.min(255, b)
        dayImg.data[idx + 3] = 255

        const elevRaw = Math.pow(n, 1.35)
        const elev = Math.min(255, Math.round(92 + elevRaw * 163))
        bumpImg.data[idx] = elev
        bumpImg.data[idx + 1] = elev
        bumpImg.data[idx + 2] = elev
        bumpImg.data[idx + 3] = 255

        // Land is matte (low specular)
        specImg.data[idx] = 12
        specImg.data[idx + 1] = 12
        specImg.data[idx + 2] = 12
        specImg.data[idx + 3] = 255
      } else {
        // Rich deep sapphire ocean with subtle continental shelf teal & bathymetry
        const shelf = Math.max(0, Math.min(1, (coastEdge - 0.18) / 0.3))
        const depth = 0.66 + n * 0.34
        const r = (6 + shelf * 18) * depth
        const g = (22 + shelf * 56) * depth
        const b = (58 + shelf * 68) * depth

        dayImg.data[idx] = r
        dayImg.data[idx + 1] = g
        dayImg.data[idx + 2] = b
        dayImg.data[idx + 3] = 255

        bumpImg.data[idx] = 18
        bumpImg.data[idx + 1] = 18
        bumpImg.data[idx + 2] = 18
        bumpImg.data[idx + 3] = 255

        // Oceans are strongly reflective (high specular)
        specImg.data[idx] = 235
        specImg.data[idx + 1] = 240
        specImg.data[idx + 2] = 250
        specImg.data[idx + 3] = 255
      }
    }
  }

  dctx.putImageData(dayImg, 0, 0)
  bctx.putImageData(bumpImg, 0, 0)
  sctx.putImageData(specImg, 0, 0)

  // 3) Night city lights canvas
  const nightCanvas = document.createElement('canvas')
  nightCanvas.width = W
  nightCanvas.height = H
  const nctx = nightCanvas.getContext('2d')!
  nctx.fillStyle = '#000'
  nctx.fillRect(0, 0, W, H)

  const rand = mulberry32(777)
  nctx.globalCompositeOperation = 'lighter'
  for (const [lon, lat, rad, intensity] of CITY_CLUSTERS) {
    const [cx, cy] = llToXY(lon, lat, W, H)
    const grad = nctx.createRadialGradient(cx, cy, 0, cx, cy, rad * 1.9)
    grad.addColorStop(0, `rgba(255, 224, 150, ${0.82 * intensity})`)
    grad.addColorStop(0.35, `rgba(245, 178, 86, ${0.42 * intensity})`)
    grad.addColorStop(1, 'rgba(0,0,0,0)')
    nctx.fillStyle = grad
    nctx.beginPath()
    nctx.arc(cx, cy, rad * 1.9, 0, Math.PI * 2)
    nctx.fill()

    // Fine sparkling city scatter dots
    const dotCount = Math.floor(rad * 2.2)
    for (let i = 0; i < dotCount; i++) {
      const a = rand() * Math.PI * 2
      const d = Math.pow(rand(), 1.35) * rad * 1.8
      const px = cx + Math.cos(a) * d
      const py = cy + Math.sin(a) * d
      const s = 0.6 + rand() * 1.2
      nctx.fillStyle = `rgba(255, 232, 178, ${0.45 + rand() * 0.5})`
      nctx.fillRect(px, py, s, s)
    }
  }
  nctx.globalCompositeOperation = 'source-over'

  // 4) Procedural wispy clouds canvas
  const cloudsCanvas = document.createElement('canvas')
  cloudsCanvas.width = W
  cloudsCanvas.height = H
  const cctx = cloudsCanvas.getContext('2d')!
  const cImg = cctx.createImageData(W, H)
  const cNoise1 = createValueNoise2D(32, 16, 404)
  const cNoise2 = createValueNoise2D(72, 36, 505)
  const cNoise3 = createValueNoise2D(144, 72, 606)

  for (let y = 0; y < H; y++) {
    const v = y / H
    const latBand = 0.86 + 0.14 * Math.sin(v * Math.PI * 5)
    for (let x = 0; x < W; x++) {
      const u = x / W
      const idx = (y * W + x) * 4
      const swirl = (cNoise1(u * 2, v) - 0.5) * 0.08
      const density =
        (cNoise1(u + swirl, v) * 0.52 +
          cNoise2(u + swirl * 1.5, v) * 0.32 +
          cNoise3(u, v) * 0.16) *
        latBand
      const alpha = Math.max(0, Math.min(1, (density - 0.52) / 0.32))
      cImg.data[idx] = 242
      cImg.data[idx + 1] = 246
      cImg.data[idx + 2] = 255
      cImg.data[idx + 3] = Math.round(alpha * 165)
    }
  }
  cctx.putImageData(cImg, 0, 0)

  return {
    dayCanvas,
    nightCanvas,
    cloudsCanvas,
    bumpCanvas,
    specularCanvas,
  }
}

export function createMoonTextures(highRes = true): MoonTextureSet {
  const W = highRes ? 1024 : 512
  const H = highRes ? 512 : 256

  const colorCanvas = document.createElement('canvas')
  colorCanvas.width = W
  colorCanvas.height = H
  const cctx = colorCanvas.getContext('2d')!

  const bumpCanvas = document.createElement('canvas')
  bumpCanvas.width = W
  bumpCanvas.height = H
  const bctx = bumpCanvas.getContext('2d')!

  const n1 = createValueNoise2D(24, 12, 808)
  const n2 = createValueNoise2D(64, 32, 909)
  const n3 = createValueNoise2D(128, 64, 1010)

  const cImg = cctx.createImageData(W, H)
  const bImg = bctx.createImageData(W, H)

  // Base highland albedo + subtle dark maria
  for (let y = 0; y < H; y++) {
    const v = y / H
    for (let x = 0; x < W; x++) {
      const u = x / W
      const idx = (y * W + x) * 4
      const base = n1(u, v) * 0.55 + n2(u, v) * 0.30 + n3(u, v) * 0.15
      const maria = base < 0.43 ? (0.43 - base) * 1.45 : 0
      const shade = Math.max(85, Math.min(228, 178 + (base - 0.5) * 90 - maria * 95))

      cImg.data[idx] = shade
      cImg.data[idx + 1] = shade * 0.99
      cImg.data[idx + 2] = Math.min(255, shade * 0.96)
      cImg.data[idx + 3] = 255

      const bv = Math.max(0, Math.min(255, 128 + (base - 0.5) * 160))
      bImg.data[idx] = bv
      bImg.data[idx + 1] = bv
      bImg.data[idx + 2] = bv
      bImg.data[idx + 3] = 255
    }
  }
  cctx.putImageData(cImg, 0, 0)
  bctx.putImageData(bImg, 0, 0)

  // Named-style large soft maria basins on the near side
  const mariaPatches: Array<[number, number, number, number]> = [
    [0.34, 0.38, 48, 0.36],
    [0.44, 0.33, 34, 0.30],
    [0.54, 0.44, 30, 0.32],
    [0.26, 0.50, 38, 0.28],
    [0.62, 0.36, 28, 0.26],
  ]
  for (const [mu, mv, r, alpha] of mariaPatches) {
    const mx = mu * W
    const my = mv * H
    const grad = cctx.createRadialGradient(mx, my, 2, mx, my, r)
    grad.addColorStop(0, `rgba(62, 66, 76, ${alpha})`)
    grad.addColorStop(1, 'rgba(62, 66, 76, 0)')
    cctx.fillStyle = grad
    cctx.beginPath()
    cctx.arc(mx, my, r, 0, Math.PI * 2)
    cctx.fill()
  }

  // Procedural multi-scale craters + delicate bright ejecta rays on major craters
  const rand = mulberry32(2026)
  const craterCount = highRes ? 280 : 160
  for (let i = 0; i < craterCount; i++) {
    const cx = rand() * W
    const cy = (0.06 + rand() * 0.88) * H
    const r = Math.pow(rand(), 2.5) * (highRes ? 28 : 18) + 1.8

    // Subtle ejecta rays for larger fresh craters
    if (r > (highRes ? 14 : 9) && rand() > 0.55) {
      const rayCount = 8 + Math.floor(rand() * 10)
      cctx.save()
      cctx.strokeStyle = 'rgba(236, 236, 230, 0.12)'
      cctx.lineWidth = Math.max(0.6, r * 0.08)
      for (let k = 0; k < rayCount; k++) {
        const ra = (k / rayCount) * Math.PI * 2 + (rand() - 0.5) * 0.25
        const len = r * (2.0 + rand() * 2.2)
        cctx.beginPath()
        cctx.moveTo(cx + Math.cos(ra) * r * 0.85, cy + Math.sin(ra) * r * 0.85)
        cctx.lineTo(cx + Math.cos(ra) * len, cy + Math.sin(ra) * len)
        cctx.stroke()
      }
      cctx.restore()
    }

    // Shadowed bowl
    cctx.fillStyle = `rgba(60, 62, 72, ${0.22 + rand() * 0.26})`
    cctx.beginPath()
    cctx.arc(cx, cy, r, 0, Math.PI * 2)
    cctx.fill()

    // Bright rim
    cctx.strokeStyle = `rgba(238, 238, 234, ${0.22 + rand() * 0.28})`
    cctx.lineWidth = Math.max(0.75, r * 0.14)
    cctx.beginPath()
    cctx.arc(cx, cy, r * 0.94, 0, Math.PI * 2)
    cctx.stroke()

    // Bump relief
    const bg = bctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r * 1.18)
    bg.addColorStop(0, 'rgba(24,24,24,0.72)')
    bg.addColorStop(0.76, 'rgba(242,242,242,0.68)')
    bg.addColorStop(1, 'rgba(128,128,128,0)')
    bctx.fillStyle = bg
    bctx.beginPath()
    bctx.arc(cx, cy, r * 1.18, 0, Math.PI * 2)
    bctx.fill()
  }

  return { colorCanvas, bumpCanvas }
}
