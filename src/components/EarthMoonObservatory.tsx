import React, { useCallback, useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { Compass, Maximize2, Pause, Play, RotateCcw, Sparkles, X } from 'lucide-react'
import type { StudioLaunchPayload } from '../types'
import type { LunarCalendarDay } from '../utils/hijriCalendar'
import { getMoonPhaseInfo } from '../utils/hijriCalendar'
import { createEarthTextures, createMoonTextures } from '../utils/proceduralTextures'
import { ObservatoryDayStrip, type ObservatoryFloatingState } from './ObservatoryDayStrip'

interface EarthMoonObservatoryProps {
  monthDays: LunarCalendarDay[]
  activeHijriDay: number
  hijriDateLabel: string
  gregorianDateLabel: string
  onSelectDay: (day: LunarCalendarDay) => void
  onOpenStudio?: (payload: StudioLaunchPayload) => void
  mode: 'artistic' | 'realistic'
  onChangeMode: (mode: 'artistic' | 'realistic') => void
}

const EARTH_RADIUS = 2.08
const ORBIT_RX = 4.75
const ORBIT_RZ = 4.35
const MOON_RADIUS = 0.45
const ORBIT_TILT_X = 0.12

// High-resolution real planetary maps with instant procedural fallback (never black!)
const EXTERNAL_TEXTURES = {
  earthDay: 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/textures/planets/earth_atmos_2048.jpg',
  earthSpecular: 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/textures/planets/earth_specular_2048.jpg',
  earthBump: 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/textures/planets/earth_normal_2048.jpg',
  earthClouds: 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/textures/planets/earth_clouds_1024.png',
  earthNight: 'https://unpkg.com/three-globe@2.41.12/example/img/earth-night.jpg',
  moonColor: 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/textures/planets/moon_1024.jpg',
}

const EARTH_DAY_NIGHT_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vPosWorld;
  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vPosWorld = worldPos.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`

const EARTH_DAY_NIGHT_FRAG = /* glsl */ `
  uniform sampler2D uDayMap;
  uniform sampler2D uNightMap;
  uniform sampler2D uSpecMap;
  uniform sampler2D uBumpMap;
  uniform vec3 uSunDir;
  uniform float uBumpStrength;
  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vPosWorld;

  void main() {
    vec3 baseN = normalize(vNormalWorld);

    // Subtle procedural derivative bump lighting for mountain ridges & relief
    float hC = texture2D(uBumpMap, vUv).r;
    float hU = texture2D(uBumpMap, vUv + vec2(0.0012, 0.0)).r;
    float hV = texture2D(uBumpMap, vUv + vec2(0.0, 0.0024)).r;
    vec3 dPdx = dFdx(vPosWorld);
    vec3 dPdy = dFdy(vPosWorld);
    vec3 r1 = cross(dPdy, baseN);
    vec3 r2 = cross(baseN, dPdx);
    float det = dot(dPdx, r1);
    vec3 surfGrad = sign(det) * ((hU - hC) * r1 + (hV - hC) * r2);
    vec3 N = normalize(abs(det) * baseN - uBumpStrength * surfGrad);

    vec3 L = normalize(uSunDir);
    vec3 V = normalize(cameraPosition - vPosWorld);

    float ndl = dot(N, L);
    float geoNdl = dot(baseN, L);
    float dayFactor = smoothstep(-0.18, 0.22, geoNdl);
    float nightFactor = smoothstep(0.08, -0.26, geoNdl);

    vec3 dayCol = texture2D(uDayMap, vUv).rgb;
    vec3 nightCol = texture2D(uNightMap, vUv).rgb;
    float specMask = texture2D(uSpecMap, vUv).r;

    // Slight rich color boost on sunlit surface
    vec3 richDay = pow(max(dayCol, vec3(0.0)), vec3(0.95)) * 1.08;
    float diffuse = max(ndl, 0.0) * 1.0 + 0.05;
    vec3 litDay = richDay * diffuse;

    // Realistic ocean specular sun glint vs matte continents
    vec3 H = normalize(L + V);
    float specTight = pow(max(dot(N, H), 0.0), 58.0) * 0.72;
    float specBroad = pow(max(dot(N, H), 0.0), 14.0) * 0.16;
    float oceanSpec = (specTight + specBroad) * specMask * max(geoNdl, 0.0);
    litDay += vec3(0.84, 0.93, 1.0) * oceanSpec;

    // Warm golden-cyan twilight terminator band
    float terminator = exp(-pow(geoNdl * 6.8, 2.0));
    vec3 twilight = mix(vec3(0.24, 0.42, 0.82), vec3(0.95, 0.56, 0.24), smoothstep(-0.12, 0.08, geoNdl)) * terminator * 0.24;

    // Warm glowing city lights on the night hemisphere
    vec3 darkBase = dayCol * 0.04;
    vec3 warmNight = nightCol * vec3(1.18, 0.92, 0.62) * nightFactor * 1.55;
    vec3 nightTotal = darkBase + warmNight;

    // Soft sky-blue Fresnel atmospheric scattering along the limb
    float fresnel = pow(1.0 - max(dot(baseN, V), 0.0), 3.4);
    vec3 atmoRim = mix(vec3(0.18, 0.46, 0.92), vec3(0.45, 0.80, 1.0), dayFactor) * fresnel * (0.28 + 0.82 * dayFactor);

    vec3 color = mix(nightTotal, litDay, dayFactor) + twilight + atmoRim;
    gl_FragColor = vec4(color, 1.0);
  }
`

const ATMOSPHERE_VERT = /* glsl */ `
  varying vec3 vNormalWorld;
  varying vec3 vPosWorld;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vPosWorld = wp.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`

const ATMOSPHERE_FRAG = /* glsl */ `
  uniform vec3 uSunDir;
  varying vec3 vNormalWorld;
  varying vec3 vPosWorld;
  void main() {
    vec3 N = normalize(vNormalWorld);
    vec3 V = normalize(cameraPosition - vPosWorld);
    float rim = pow(clamp(0.68 - dot(N, V), 0.0, 1.0), 3.6);
    float sunSide = smoothstep(-0.48, 0.58, dot(-N, normalize(uSunDir)));
    vec3 col = mix(vec3(0.12, 0.34, 0.78), vec3(0.42, 0.78, 1.0), sunSide);
    float alpha = rim * (0.22 + 0.72 * sunSide);
    gl_FragColor = vec4(col, alpha);
  }
`

const INNER_FRESNEL_FRAG = /* glsl */ `
  uniform vec3 uSunDir;
  varying vec3 vNormalWorld;
  varying vec3 vPosWorld;
  void main() {
    vec3 N = normalize(vNormalWorld);
    vec3 V = normalize(cameraPosition - vPosWorld);
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 4.2);
    float sunSide = smoothstep(-0.35, 0.65, dot(N, normalize(uSunDir)));
    vec3 col = mix(vec3(0.16, 0.42, 0.85), vec3(0.52, 0.85, 1.0), sunSide);
    gl_FragColor = vec4(col, fresnel * (0.2 + 0.55 * sunSide));
  }
`

function markerColorHex(day: LunarCalendarDay): number {
  if (day.primaryKind === 'major') return 0xd4af37
  if (day.primaryKind === 'white') return 0xe8eef8
  if (day.primaryKind === 'sunnah') return 0x3ba385
  if (day.primaryKind === 'sacred') return 0xb89634
  return 0x51627d
}

export const EarthMoonObservatory: React.FC<EarthMoonObservatoryProps> = ({
  monthDays,
  activeHijriDay,
  hijriDateLabel,
  gregorianDateLabel,
  onSelectDay,
  onOpenStudio,
  mode,
  onChangeMode,
}) => {
  const containerRef = useRef<HTMLDivElement>(null)
  const onSelectDayRef = useRef(onSelectDay)
  const controlsRef = useRef<OrbitControls | null>(null)
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null)
  const [autoRotate, setAutoRotate] = useState(true)
  const autoRotateRef = useRef(true)
  const [isExpanded, setIsExpanded] = useState(false)
  const pinnedRef = useRef(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  useEffect(() => {
    if (!isExpanded) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsExpanded(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [isExpanded])

  useEffect(() => {
    onSelectDayRef.current = onSelectDay
  }, [onSelectDay])

  useEffect(() => {
    autoRotateRef.current = autoRotate
  }, [autoRotate])

  const [floating, setFloating] = useState<ObservatoryFloatingState | null>(null)
  const [webglError, setWebglError] = useState(false)
  const [hdLoaded, setHdLoaded] = useState(false)
  const closeTimerRef = useRef<number | null>(null)

  const cancelClose = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
  }, [])

  const scheduleClose = useCallback(() => {
    cancelClose()
    if (typeof document !== 'undefined' && !document.hasFocus()) return
    closeTimerRef.current = window.setTimeout(() => {
      setFloating((prev) => (prev?.pinned ? prev : null))
      closeTimerRef.current = null
    }, 280)
  }, [cancelClose])

  useEffect(() => () => cancelClose(), [cancelClose])

  const handleHoverDay = useCallback(
    (day: LunarCalendarDay, source: 'orbit' | 'strip', anchorXPct = 50) => {
      cancelClose()
      setFloating((prev) => (prev?.pinned ? prev : { day, source, anchorXPct, pinned: false }))
    },
    [cancelClose]
  )

  const handlePinDay = useCallback(
    (day: LunarCalendarDay, source: 'orbit' | 'strip', anchorXPct = 50) => {
      cancelClose()
      setFloating({ day, source, anchorXPct, pinned: true })
    },
    [cancelClose]
  )

  useEffect(() => {
    pinnedRef.current = Boolean(floating?.pinned)
  }, [floating])

  const phaseInfo = getMoonPhaseInfo(activeHijriDay)

  const resetCamera = () => {
    if (!cameraRef.current || !controlsRef.current) return
    const isNarrow = (containerRef.current?.clientWidth ?? 800) < 640
    cameraRef.current.position.set(isNarrow ? 0.6 : 0.9, isNarrow ? 4.8 : 4.1, isNarrow ? 14.8 : 12.6)
    controlsRef.current.target.set(0, isNarrow ? 0.65 : 0.45, 0)
    controlsRef.current.update()
  }

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    let disposed = false
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !((container.clientWidth || 800) < 640),
        alpha: false,
        powerPreference: 'low-power',
        preserveDrawingBuffer: false,
      })
    } catch {
      setWebglError(true)
      return
    }

    const width = Math.max(280, container.clientWidth)
    const height = Math.max(280, container.clientHeight)
    const isMobile = width < 640

    // Strictly cap pixel ratio at 1 for maximum performance
    renderer.setPixelRatio(1)
    renderer.setSize(width, height)
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.08
    renderer.setClearColor(0x0b122b, 1)
    container.innerHTML = ''
    container.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 220)
    camera.position.set(isMobile ? 0.6 : 0.9, isMobile ? 4.8 : 4.1, isMobile ? 14.8 : 12.6)
    cameraRef.current = camera

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.06
    controls.enablePan = false
    controls.enableZoom = true
    controls.enableRotate = true
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_ROTATE,
    }
    renderer.domElement.style.touchAction = 'none'
    controls.target.set(0, isMobile ? 0.65 : 0.45, 0)
    controls.minDistance = isMobile ? 5.6 : 5.0
    controls.maxDistance = 22.0
    controls.autoRotate = true
    controls.autoRotateSpeed = 0.32
    controls.update()
    controlsRef.current = controls

    const sunDir = new THREE.Vector3(1.0, 0.24, 0.62).normalize()

    // =========================================================
    // 1) Multi-depth Parallax Starfield + Milky Way Band
    // =========================================================
    const makeStarSprite = () => {
      const c = document.createElement('canvas')
      c.width = 64
      c.height = 64
      const ctx = c.getContext('2d')!
      const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
      g.addColorStop(0, 'rgba(255,255,255,1)')
      g.addColorStop(0.22, 'rgba(235,244,255,0.8)')
      g.addColorStop(0.55, 'rgba(180,210,255,0.18)')
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, 64, 64)
      return new THREE.CanvasTexture(c)
    }
    const starSpriteTex = makeStarSprite()

    // Layer A: Far background dust + Milky Way galactic plane (lightweight count)
    const farCount = isMobile ? 320 : 520
    const farPos = new Float32Array(farCount * 3)
    const farCol = new Float32Array(farCount * 3)
    for (let i = 0; i < farCount; i++) {
      const isBand = i < farCount * 0.42
      const r = isBand ? 62 + Math.random() * 48 : 42 + Math.random() * 82
      const theta = Math.random() * Math.PI * 2
      let phi: number
      if (isBand) {
        // Concentrated gently along tilted galactic equator
        const spread = (Math.random() - 0.5) * (Math.random() * 0.52)
        phi = Math.PI / 2 + spread
      } else {
        phi = Math.acos(2 * Math.random() - 1)
      }
      farPos[i * 3] = r * Math.sin(phi) * Math.cos(theta)
      farPos[i * 3 + 1] = r * Math.cos(phi)
      farPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta)

      const tint = Math.random()
      if (isBand) {
        farCol[i * 3] = 0.72 + tint * 0.25
        farCol[i * 3 + 1] = 0.78 + tint * 0.2
        farCol[i * 3 + 2] = 0.94
      } else if (tint > 0.76) {
        farCol[i * 3] = 1.0
        farCol[i * 3 + 1] = 0.88
        farCol[i * 3 + 2] = 0.68
      } else {
        farCol[i * 3] = 0.78
        farCol[i * 3 + 1] = 0.88
        farCol[i * 3 + 2] = 1.0
      }
    }
    const farStarGeo = new THREE.BufferGeometry()
    farStarGeo.setAttribute('position', new THREE.BufferAttribute(farPos, 3))
    farStarGeo.setAttribute('color', new THREE.BufferAttribute(farCol, 3))
    const farStarMat = new THREE.PointsMaterial({
      size: 0.42,
      map: starSpriteTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
    const farStars = new THREE.Points(farStarGeo, farStarMat)
    farStars.rotation.z = 0.46
    farStars.rotation.x = 0.28
    scene.add(farStars)

    // Layer B: Mid-depth glowing stars
    const midCount = isMobile ? 60 : 110
    const midPos = new Float32Array(midCount * 3)
    const midCol = new Float32Array(midCount * 3)
    for (let i = 0; i < midCount; i++) {
      const r = 26 + Math.random() * 34
      const theta = Math.random() * Math.PI * 2
      const phi = Math.acos(2 * Math.random() - 1)
      midPos[i * 3] = r * Math.sin(phi) * Math.cos(theta)
      midPos[i * 3 + 1] = r * Math.cos(phi)
      midPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta)
      const warm = Math.random() > 0.65
      midCol[i * 3] = warm ? 1.0 : 0.82
      midCol[i * 3 + 1] = warm ? 0.92 : 0.9
      midCol[i * 3 + 2] = warm ? 0.74 : 1.0
    }
    const midStarGeo = new THREE.BufferGeometry()
    midStarGeo.setAttribute('position', new THREE.BufferAttribute(midPos, 3))
    midStarGeo.setAttribute('color', new THREE.BufferAttribute(midCol, 3))
    const midStarMat = new THREE.PointsMaterial({
      size: 0.68,
      map: starSpriteTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
    const midStars = new THREE.Points(midStarGeo, midStarMat)
    scene.add(midStars)

    // Soft Milky Way galactic nebula backdrop glow
    const nebulaCanvas = document.createElement('canvas')
    nebulaCanvas.width = 512
    nebulaCanvas.height = 256
    const nctx = nebulaCanvas.getContext('2d')!
    const ng = nctx.createLinearGradient(0, 0, 512, 256)
    ng.addColorStop(0, 'rgba(6, 10, 22, 0)')
    ng.addColorStop(0.28, 'rgba(32, 58, 110, 0.22)')
    ng.addColorStop(0.5, 'rgba(92, 118, 168, 0.28)')
    ng.addColorStop(0.72, 'rgba(138, 108, 68, 0.14)')
    ng.addColorStop(1, 'rgba(6, 10, 22, 0)')
    nctx.fillStyle = ng
    nctx.fillRect(0, 0, 512, 256)
    const nebulaTex = new THREE.CanvasTexture(nebulaCanvas)
    nebulaTex.colorSpace = THREE.SRGBColorSpace
    const nebulaGeo = new THREE.SphereGeometry(125, 20, 14)
    const nebulaMat = new THREE.MeshBasicMaterial({
      map: nebulaTex,
      side: THREE.BackSide,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    })
    const nebulaDome = new THREE.Mesh(nebulaGeo, nebulaMat)
    nebulaDome.rotation.z = 0.52
    scene.add(nebulaDome)

    // =========================================================
    // 2) Earth: Instant High-Res Procedural Fallback + Async HD PBR Upgrade
    // =========================================================
    const earthTexSet = createEarthTextures(false)
    const procDayTex = new THREE.CanvasTexture(earthTexSet.dayCanvas)
    procDayTex.colorSpace = THREE.SRGBColorSpace
    const procNightTex = new THREE.CanvasTexture(earthTexSet.nightCanvas)
    procNightTex.colorSpace = THREE.SRGBColorSpace
    const procSpecTex = new THREE.CanvasTexture(earthTexSet.specularCanvas)
    const procBumpTex = new THREE.CanvasTexture(earthTexSet.bumpCanvas)
    const procCloudsTex = new THREE.CanvasTexture(earthTexSet.cloudsCanvas)

    const loadedExternalTextures: THREE.Texture[] = []

    const earthGroup = new THREE.Group()
    earthGroup.rotation.z = THREE.MathUtils.degToRad(23.4) * 0.46
    scene.add(earthGroup)

    // Sphere segments strictly capped at 32 for smooth low-cost 3D
    const earthGeo = new THREE.SphereGeometry(EARTH_RADIUS, 32, 24)
    const earthMat = new THREE.ShaderMaterial({
      uniforms: {
        uDayMap: { value: procDayTex },
        uNightMap: { value: procNightTex },
        uSpecMap: { value: procSpecTex },
        uBumpMap: { value: procBumpTex },
        uSunDir: { value: sunDir },
        uBumpStrength: { value: 1.65 },
      },
      vertexShader: EARTH_DAY_NIGHT_VERT,
      fragmentShader: EARTH_DAY_NIGHT_FRAG,
    })
    const earthMesh = new THREE.Mesh(earthGeo, earthMat)
    earthMesh.rotation.y = -Math.PI * 0.62
    earthGroup.add(earthMesh)

    // Semi-transparent 3D Cloud Sphere rotating slightly SLOWER than Earth
    const cloudsGeo = new THREE.SphereGeometry(EARTH_RADIUS * 1.018, 32, 20)
    const cloudsMat = new THREE.MeshLambertMaterial({
      map: procCloudsTex,
      transparent: true,
      opacity: 0.54,
      depthWrite: false,
    })
    const cloudsMesh = new THREE.Mesh(cloudsGeo, cloudsMat)
    earthGroup.add(cloudsMesh)

    // Inner Fresnel blue rim sheen on Earth limb
    const innerAtmoGeo = new THREE.SphereGeometry(EARTH_RADIUS * 1.028, 32, 20)
    const innerAtmoMat = new THREE.ShaderMaterial({
      uniforms: { uSunDir: { value: sunDir } },
      vertexShader: ATMOSPHERE_VERT,
      fragmentShader: INNER_FRESNEL_FRAG,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    earthGroup.add(new THREE.Mesh(innerAtmoGeo, innerAtmoMat))

    // Outer Atmospheric Fresnel Halo
    const atmoGeo = new THREE.SphereGeometry(EARTH_RADIUS * 1.135, 32, 20)
    const atmoMat = new THREE.ShaderMaterial({
      uniforms: { uSunDir: { value: sunDir } },
      vertexShader: ATMOSPHERE_VERT,
      fragmentShader: ATMOSPHERE_FRAG,
      transparent: true,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      depthWrite: false,
    })
    earthGroup.add(new THREE.Mesh(atmoGeo, atmoMat))

    // Lighting for clouds & Moon
    const sunLight = new THREE.DirectionalLight(0xfff6e5, 2.55)
    sunLight.position.copy(sunDir).multiplyScalar(30)
    scene.add(sunLight)
    const earthshineLight = new THREE.AmbientLight(0x283a5c, 0.34)
    scene.add(earthshineLight)

    // Subtle soft sun flare sprite
    const flareCanvas = document.createElement('canvas')
    flareCanvas.width = 128
    flareCanvas.height = 128
    const fctx = flareCanvas.getContext('2d')!
    const fgrad = fctx.createRadialGradient(64, 64, 1, 64, 64, 64)
    fgrad.addColorStop(0, 'rgba(255, 248, 224, 0.96)')
    fgrad.addColorStop(0.22, 'rgba(212, 175, 55, 0.42)')
    fgrad.addColorStop(0.55, 'rgba(130, 170, 235, 0.1)')
    fgrad.addColorStop(1, 'rgba(0, 0, 0, 0)')
    fctx.fillStyle = fgrad
    fctx.fillRect(0, 0, 128, 128)
    const flareTex = new THREE.CanvasTexture(flareCanvas)
    const flareMat = new THREE.SpriteMaterial({
      map: flareTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const sunSprite = new THREE.Sprite(flareMat)
    sunSprite.position.copy(sunDir).multiplyScalar(25)
    sunSprite.scale.set(6.4, 6.4, 1)
    scene.add(sunSprite)

    // =========================================================
    // 3) Lunar Orbit Plane + Realistic Cratered Moon + Day Markers
    // =========================================================
    const orbitGroup = new THREE.Group()
    orbitGroup.rotation.x = ORBIT_TILT_X
    scene.add(orbitGroup)

    const orbitPts: THREE.Vector3[] = []
    const segments = 72
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2
      orbitPts.push(new THREE.Vector3(Math.cos(a) * ORBIT_RX, 0, Math.sin(a) * ORBIT_RZ))
    }
    const orbitLineGeo = new THREE.BufferGeometry().setFromPoints(orbitPts)
    const orbitLineMat = new THREE.LineBasicMaterial({
      color: 0xd4af37,
      transparent: true,
      opacity: 0.28,
    })
    orbitGroup.add(new THREE.Line(orbitLineGeo, orbitLineMat))

    const sunAngleOnOrbit = Math.atan2(sunDir.z, sunDir.x)
    const moonPhaseFrac = Math.max(0, Math.min(1, (activeHijriDay - 1) / 29.53))
    const moonAngle = sunAngleOnOrbit - moonPhaseFrac * Math.PI * 2

    const moonTexSet = createMoonTextures(false)
    const procMoonColor = new THREE.CanvasTexture(moonTexSet.colorCanvas)
    procMoonColor.colorSpace = THREE.SRGBColorSpace
    const procMoonBump = new THREE.CanvasTexture(moonTexSet.bumpCanvas)

    const moonGeo = new THREE.SphereGeometry(MOON_RADIUS, 32, 24)
    const moonMat = new THREE.MeshStandardMaterial({
      map: procMoonColor,
      bumpMap: procMoonBump,
      bumpScale: 0.065,
      roughness: 0.96,
      metalness: 0.02,
    })
    const moonMesh = new THREE.Mesh(moonGeo, moonMat)
    moonMesh.position.set(
      Math.cos(moonAngle) * ORBIT_RX,
      0,
      Math.sin(moonAngle) * ORBIT_RZ
    )
    orbitGroup.add(moonMesh)

    // Soft lunar halo
    const moonHaloCanvas = document.createElement('canvas')
    moonHaloCanvas.width = 128
    moonHaloCanvas.height = 128
    const mhctx = moonHaloCanvas.getContext('2d')!
    const mhGrad = mhctx.createRadialGradient(64, 64, 8, 64, 64, 62)
    mhGrad.addColorStop(0, 'rgba(226, 234, 250, 0.36)')
    mhGrad.addColorStop(0.45, 'rgba(180, 200, 240, 0.12)')
    mhGrad.addColorStop(1, 'rgba(0,0,0,0)')
    mhctx.fillStyle = mhGrad
    mhctx.fillRect(0, 0, 128, 128)
    const moonHaloTex = new THREE.CanvasTexture(moonHaloCanvas)
    const moonHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: moonHaloTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    )
    moonHalo.position.copy(moonMesh.position)
    moonHalo.scale.set(2.0, 2.0, 1)
    orbitGroup.add(moonHalo)

    // Asynchronously upgrade to real high-res NASA/Three.js textures when network permits
    const loader = new THREE.TextureLoader()
    loader.setCrossOrigin('anonymous')

    const tryLoadTex = (
      url: string,
      isSRGB: boolean,
      onReady: (tex: THREE.Texture) => void
    ) => {
      loader.load(
        url,
        (tex) => {
          if (disposed) {
            tex.dispose()
            return
          }
          if (isSRGB) tex.colorSpace = THREE.SRGBColorSpace
          tex.anisotropy = 1
          loadedExternalTextures.push(tex)
          onReady(tex)
        },
        undefined,
        () => {
          // Silently retain high-res procedural fallback texture
        }
      )
    }

    tryLoadTex(EXTERNAL_TEXTURES.earthDay, true, (tex) => {
      earthMat.uniforms.uDayMap.value = tex
      setHdLoaded(true)
    })
    tryLoadTex(EXTERNAL_TEXTURES.earthSpecular, false, (tex) => {
      earthMat.uniforms.uSpecMap.value = tex
    })
    tryLoadTex(EXTERNAL_TEXTURES.earthBump, false, (tex) => {
      earthMat.uniforms.uBumpMap.value = tex
      earthMat.uniforms.uBumpStrength.value = 1.25
    })
    tryLoadTex(EXTERNAL_TEXTURES.earthClouds, false, (tex) => {
      cloudsMat.map = tex
      cloudsMat.opacity = 0.62
      cloudsMat.needsUpdate = true
    })
    tryLoadTex(EXTERNAL_TEXTURES.earthNight, true, (tex) => {
      earthMat.uniforms.uNightMap.value = tex
    })
    tryLoadTex(EXTERNAL_TEXTURES.moonColor, true, (tex) => {
      moonMat.map = tex
      moonMat.bumpMap = tex
      moonMat.bumpScale = 0.055
      moonMat.needsUpdate = true
    })

    // Interactive glowing orbital markers
    const markerMeshes: THREE.Mesh[] = []
    const markerDayMap = new Map<THREE.Object3D, LunarCalendarDay>()
    const markerGeo = new THREE.SphereGeometry(0.095, 12, 8)
    const markerHitGeo = new THREE.SphereGeometry(isMobile ? 0.44 : 0.36, 8, 8)
    const markerHitMat = new THREE.MeshBasicMaterial({ visible: false })
    const pulseRingGeo = new THREE.RingGeometry(0.16, 0.23, 28)
    let todayRing: THREE.Mesh | null = null

    const totalDays = Math.max(29, monthDays.length)
    monthDays.forEach((day, idx) => {
      const frac = idx / totalDays
      const a = sunAngleOnOrbit - frac * Math.PI * 2
      const mx = Math.cos(a) * ORBIT_RX
      const mz = Math.sin(a) * ORBIT_RZ
      const isSpecial = day.primaryKind !== 'none'
      const isToday = day.hijri.day === activeHijriDay || day.isToday
      const colorHex = markerColorHex(day)

      const m = new THREE.Mesh(
        markerGeo,
        new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: isToday ? 1 : isSpecial ? 0.94 : 0.42,
        })
      )
      m.position.set(mx, isSpecial ? 0.14 : -0.02, mz)
      m.scale.setScalar(isToday ? 1.55 : isSpecial ? 1.15 : 0.68)
      orbitGroup.add(m)

      const hit = new THREE.Mesh(markerHitGeo, markerHitMat)
      hit.position.copy(m.position)
      orbitGroup.add(hit)
      markerMeshes.push(hit)
      markerDayMap.set(hit, day)

      if (isSpecial || isToday) {
        const glow = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: flareTex,
            color: colorHex,
            transparent: true,
            opacity: isToday ? 0.9 : 0.52,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
        glow.position.copy(m.position)
        glow.scale.setScalar(isToday ? 0.88 : 0.56)
        orbitGroup.add(glow)
      }

      if (isToday) {
        todayRing = new THREE.Mesh(
          pulseRingGeo,
          new THREE.MeshBasicMaterial({
            color: 0xd4af37,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.78,
          })
        )
        todayRing.position.copy(m.position)
        orbitGroup.add(todayRing)
      }
    })

    // Raycaster interactions
    const raycaster = new THREE.Raycaster()
    const pointer = new THREE.Vector2()
    let pointerDownPos = { x: 0, y: 0 }

    const getIntersections = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect()
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(pointer, camera)
      return { hits: raycaster.intersectObjects(markerMeshes, false), rect }
    }

    const onPointerMove = (e: PointerEvent) => {
      const { hits, rect } = getIntersections(e.clientX, e.clientY)
      if (hits.length > 0) {
        const day = markerDayMap.get(hits[0].object)
        if (day) {
          renderer.domElement.style.cursor = 'pointer'
          const anchorPct = rect.width > 0 ? ((e.clientX - rect.left) / rect.width) * 100 : 50
          cancelClose()
          if (!pinnedRef.current) {
            setFloating((prev) => (prev?.pinned ? prev : { day, source: 'orbit', anchorXPct: anchorPct, pinned: false }))
          }
          return
        }
      }
      renderer.domElement.style.cursor = 'grab'
      if (!pinnedRef.current && document.hasFocus()) {
        scheduleClose()
      }
    }

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY }
    }

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y)
      if (dist > 6) return
      const { hits, rect } = getIntersections(e.clientX, e.clientY)
      if (hits.length > 0) {
        const day = markerDayMap.get(hits[0].object)
        if (day) {
          const anchorPct = rect.width > 0 ? ((e.clientX - rect.left) / rect.width) * 100 : 50
          cancelClose()
          setFloating({ day, source: 'orbit', anchorXPct: anchorPct, pinned: true })
        }
      }
    }

    const onPointerLeave = () => {
      if (!pinnedRef.current && document.hasFocus()) {
        scheduleClose()
      }
    }

    renderer.domElement.addEventListener('pointermove', onPointerMove)
    renderer.domElement.addEventListener('pointerdown', onPointerDown)
    renderer.domElement.addEventListener('pointerup', onPointerUp)
    renderer.domElement.addEventListener('pointerleave', onPointerLeave)

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(240, Math.round(entry.contentRect.width))
        const h = Math.max(240, Math.round(entry.contentRect.height))
        camera.aspect = w / h
        camera.updateProjectionMatrix()
        renderer.setSize(w, h)
      }
    })
    ro.observe(container)

    let isVisible = !document.hidden
    let isInViewport = true
    const onVisibility = () => {
      isVisible = !document.hidden
    }
    document.addEventListener('visibilitychange', onVisibility)

    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              isInViewport = entries.some((entry) => entry.isIntersecting)
            },
            { threshold: 0.05 }
          )
        : null
    io?.observe(container)

    let rafId = 0
    const clock = new THREE.Clock()
    // Cap rendering at 30fps to drastically reduce CPU/GPU usage
    const FRAME_INTERVAL_MS = 1000 / 30
    let lastFrameTime = 0

    const animate = (now: number) => {
      if (disposed) return
      rafId = requestAnimationFrame(animate)
      if (!isVisible || !isInViewport) return
      if (now - lastFrameTime < FRAME_INTERVAL_MS) return
      lastFrameTime = now

      const t = clock.getElapsedTime()
      controls.autoRotate = autoRotateRef.current
      controls.update()

      // Smooth motion scaled for 30fps
      earthMesh.rotation.y += 0.0026
      cloudsMesh.rotation.y += 0.0017
      moonMesh.rotation.y += 0.0032

      farStars.rotation.y = t * 0.004
      midStars.rotation.y = -t * 0.007
      farStarMat.opacity = 0.74 + Math.cos(t * 0.8) * 0.08
      midStarMat.opacity = 0.8 + Math.sin(t * 1.45) * 0.12

      if (todayRing) {
        todayRing.quaternion.copy(camera.quaternion)
        todayRing.scale.setScalar(1 + Math.sin(t * 2.8) * 0.22)
      }

      renderer.render(scene, camera)
    }
    rafId = requestAnimationFrame(animate)

    return () => {
      disposed = true
      cancelAnimationFrame(rafId)
      ro.disconnect()
      io?.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      renderer.domElement.removeEventListener('pointermove', onPointerMove)
      renderer.domElement.removeEventListener('pointerdown', onPointerDown)
      renderer.domElement.removeEventListener('pointerup', onPointerUp)
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave)
      controls.dispose()

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Line) {
          obj.geometry.dispose()
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
          mats.forEach((m) => m.dispose())
        }
        if (obj instanceof THREE.Sprite) {
          obj.material.dispose()
        }
      })

      procDayTex.dispose()
      procNightTex.dispose()
      procSpecTex.dispose()
      procBumpTex.dispose()
      procCloudsTex.dispose()
      procMoonColor.dispose()
      procMoonBump.dispose()
      starSpriteTex.dispose()
      nebulaTex.dispose()
      flareTex.dispose()
      moonHaloTex.dispose()
      loadedExternalTextures.forEach((t) => t.dispose())
      renderer.dispose()
      // Explicitly destroy WebGL context immediately on mode switch or section navigation
      try {
        renderer.forceContextLoss()
        const gl = renderer.getContext()
        if (gl && !gl.isContextLost()) {
          gl.getExtension('WEBGL_lose_context')?.loseContext()
        }
      } catch {
        // ignore context loss errors during unmount
      }
      renderer.domElement.remove()
    }
  }, [monthDays, activeHijriDay, cancelClose, scheduleClose])

  const handleCopyHadith = (day: LunarCalendarDay) => {
    const occ = day.occasions[0]
    if (!occ) return
    const text = `${occ.hadith}\n(${occ.source})`
    void navigator.clipboard.writeText(text).then(() => {
      setCopiedId(occ.id)
      window.setTimeout(() => setCopiedId(null), 1600)
    })
  }

  return (
    <div
      data-observatory-root
      className={
        isExpanded
          ? 'fixed inset-0 z-[80] w-screen h-dvh bg-[#0B122B] flex flex-col overflow-hidden'
          : 'relative w-full'
      }
      onClick={() => {
        if (floating?.pinned) setFloating(null)
      }}
    >
      <div
        className={
          isExpanded
            ? 'relative w-full flex-1 min-h-0 overflow-hidden'
            : 'relative w-full h-[330px] sm:h-[440px] lg:h-[500px] rounded-[24px] sm:rounded-[28px] overflow-hidden'
        }
        style={{
          backgroundColor: '#0B122B',
          border: isExpanded ? 'none' : '1px solid rgba(41, 90, 150, 0.55)',
          boxShadow: isExpanded
            ? 'none'
            : '0 22px 60px -28px rgba(3, 8, 22, 0.8), inset 0 1px 0 rgba(184, 215, 255, 0.12)',
        }}
      >
        {/* WebGL Canvas Host (explicitly z-0 so overlays & cards stay clickable) */}
        <div ref={containerRef} className="relative z-0 w-full h-full touch-none" />

        {webglError && (
          <div className="absolute z-10 inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#0B122B]">
            <Sparkles className="w-8 h-8 mb-3 text-[#E5C158]" />
            <p className="text-sm font-semibold text-[#FFF9EC]">متصفحك لا يدعم تسريع WebGL ثلاثي الأبعاد</p>
            <p className="text-xs mt-1 text-[#B8D7FF]">يمكنك التبديل إلى الوضع الفني الخفيف أو استخدام شريط الأيام بالأسفل.</p>
          </div>
        )}

        {/* Seamless night-sky edge feathering into #0B122B */}
        <div
          className="pointer-events-none z-10 absolute inset-0"
          style={{
            background: 'radial-gradient(circle at 50% 50%, transparent 50%, rgba(11, 18, 43, 0.82) 100%)',
          }}
        />

        {/* Top-Right Astronomical Date Overlay */}
        <div className="pointer-events-none z-20 absolute top-3 right-3 sm:top-4 sm:right-6 max-w-[54%] sm:max-w-[58%]">
          <div
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] sm:text-[10.5px] font-medium mb-1"
            style={{
              backgroundColor: 'rgba(28, 59, 112, 0.78)',
              border: '1px solid rgba(229, 193, 88, 0.48)',
              color: '#E5C158',
            }}
          >
            <Compass className="w-3 h-3" />
            <span>المرصد 3D المخفّف · 30fps {hdLoaded ? '· HD' : ''}</span>
          </div>
          <h1
            className="font-reading text-[15px] sm:text-2xl lg:text-[28px] font-bold leading-snug drop-shadow text-balance"
            style={{ color: '#FFF9EC' }}
          >
            {hijriDateLabel}
          </h1>
          <p className="text-[10.5px] sm:text-xs mt-0.5" style={{ color: 'rgba(232, 226, 214, 0.78)' }}>
            {gregorianDateLabel} م · {phaseInfo.name}
          </p>
        </div>

        {/* Top-Left Camera Controls + Mode Toggle */}
        <div
          className="absolute z-20 top-3 left-3.5 sm:top-4 sm:left-6 flex flex-wrap items-center justify-end gap-1.5 max-w-[52%]"
          onClick={(e) => e.stopPropagation()}
        >
          <div
            className="inline-flex items-center p-0.5 rounded-full text-[10.5px] font-semibold"
            style={{
              backgroundColor: 'rgba(10, 14, 22, 0.92)',
              border: '1px solid rgba(255,255,255,0.14)',
            }}
          >
            <button
              type="button"
              onClick={() => onChangeMode('artistic')}
              className="px-2 sm:px-2.5 py-1.5 rounded-full cursor-pointer transition-all"
              style={{
                backgroundColor: mode === 'artistic' ? 'rgba(246, 211, 101, 0.22)' : 'transparent',
                color: mode === 'artistic' ? '#F6D365' : '#AEB8CC',
              }}
            >
              فني
            </button>
            <button
              type="button"
              onClick={() => onChangeMode('realistic')}
              className="px-2 sm:px-2.5 py-1.5 rounded-full cursor-pointer transition-all"
              style={{
                backgroundColor: mode === 'realistic' ? 'rgba(94, 234, 212, 0.2)' : 'transparent',
                color: mode === 'realistic' ? '#5EEAD4' : '#AEB8CC',
              }}
            >
              واقعي 3D
            </button>
          </div>

          <button
            type="button"
            onClick={() => setAutoRotate((v) => !v)}
            title={autoRotate ? 'إيقاف الدوران التلقائي' : 'تشغيل الدوران التلقائي'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] rounded-xl text-[11px] font-medium cursor-pointer transition-all hover:brightness-125"
            style={{
              backgroundColor: 'rgba(10, 14, 22, 0.92)',
              color: autoRotate ? '#E5C663' : '#C7C0B4',
              border: '1px solid rgba(255, 255, 255, 0.12)',
            }}
          >
            {autoRotate ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{autoRotate ? 'يدور' : 'ثابت'}</span>
          </button>

          <button
            type="button"
            onClick={resetCamera}
            title="إعادة ضبط الزاوية"
            className="p-2 min-h-[34px] min-w-[34px] flex items-center justify-center rounded-xl cursor-pointer transition-all hover:brightness-125"
            style={{
              backgroundColor: 'rgba(10, 14, 22, 0.92)',
              color: '#C7C0B4',
              border: '1px solid rgba(255, 255, 255, 0.12)',
            }}
            aria-label="إعادة ضبط الزاوية"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setIsExpanded((v) => !v)}
            title={isExpanded ? 'إغلاق ملء الشاشة' : 'تكبير ملء الشاشة'}
            aria-label={isExpanded ? 'إغلاق ملء الشاشة' : 'تكبير ملء الشاشة'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] rounded-xl text-[11px] font-semibold cursor-pointer transition-all hover:brightness-125"
            style={{
              backgroundColor: isExpanded ? 'rgba(212, 175, 55, 0.22)' : 'rgba(10, 14, 22, 0.92)',
              color: isExpanded ? '#F6D365' : '#F2ECE1',
              border: isExpanded ? '1px solid rgba(246, 211, 101, 0.55)' : '1px solid rgba(255, 255, 255, 0.16)',
            }}
          >
            {isExpanded ? <X className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{isExpanded ? 'إغلاق' : 'ملء الشاشة'}</span>
          </button>
        </div>

        {/* Bottom-Right Live Astronomical Telemetry */}
        <div
          className="pointer-events-none z-20 absolute bottom-3.5 right-3.5 sm:bottom-5 sm:right-6 flex flex-wrap items-center gap-2 sm:gap-3 px-3 py-2 sm:px-4 sm:py-2.5 rounded-2xl"
          style={{
            backgroundColor: 'rgba(6, 9, 14, 0.92)',
            border: '1px solid rgba(255, 255, 255, 0.1)',
          }}
        >
          <div className="text-right">
            <div className="text-[9.5px] text-[#9A948A]">إضاءة القمر</div>
            <div className="text-xs sm:text-sm font-bold tabular-nums text-[#E8EEF8]">
              {phaseInfo.illuminationPercent}%
            </div>
          </div>
          <span className="w-px h-6 bg-white/10" />
          <div className="text-right">
            <div className="text-[9.5px] text-[#9A948A]">عمر القمر</div>
            <div className="text-xs sm:text-sm font-bold tabular-nums text-[#E5C663]">
              {activeHijriDay} <span className="text-[10px] font-normal">يوم</span>
            </div>
          </div>
          <span className="w-px h-6 bg-white/10 hidden sm:block" />
          <div className="text-right hidden sm:block">
            <div className="text-[9.5px] text-[#9A948A]">المنزلة</div>
            <div className="text-xs font-semibold text-[#F2ECE1]">{phaseInfo.name}</div>
          </div>
        </div>

        {/* Bottom-Left Legend */}
        <div
          className="pointer-events-none z-20 hidden md:flex items-center gap-3 absolute bottom-5 left-6 px-3.5 py-2 rounded-2xl text-[10.5px]"
          style={{
            backgroundColor: 'rgba(6, 9, 14, 0.92)',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            color: '#C7C0B4',
          }}
        >
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#D4AF37]" />
            مواسم وحُرُم
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#E8EEF8]" />
            الأيام البيض
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#3BA385]" />
            الاثنين والخميس
          </span>
          <span className="opacity-35">|</span>
          <span className="text-[10px] text-[#9A948A]">مرّر على المدار أو الشريط بالأسفل</span>
        </div>
      </div>

      {/* Interactive Bottom Daily Strip + Unclipped Floating Hadith Card */}
      <div className={isExpanded ? 'px-3 sm:px-6 pb-3 pt-1 bg-[#0B122B] border-t border-[#295A96]/60 shrink-0' : ''}>
        <ObservatoryDayStrip
          monthDays={monthDays}
          activeHijriDay={activeHijriDay}
          floating={floating}
          copiedId={copiedId}
          onHoverDay={handleHoverDay}
          onPinDay={handlePinDay}
          onScheduleClose={scheduleClose}
          onCancelClose={cancelClose}
          onUnpin={() => setFloating((prev) => (prev ? { ...prev, pinned: false } : null))}
          onClose={() => setFloating(null)}
          onCopy={handleCopyHadith}
          onSelectDay={(day) => onSelectDayRef.current(day)}
          onOpenStudio={onOpenStudio}
        />
      </div>
    </div>
  )
}
