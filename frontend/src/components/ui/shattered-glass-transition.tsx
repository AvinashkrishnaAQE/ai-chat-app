'use client'

import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { useThemeStore } from '@/store/useThemeStore'
import { useIsMounted } from './syntra-primitives'

// ───── Seeded PRNG ─────
function createRng(seed: number) {
  let s = seed >>> 0
  return () => {
    s += 0x6d2b79f5
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ───── Geometry Types & Polygon Helpers ─────
type Vec2 = [number, number]

function polygonArea(poly: Vec2[]): number {
  let sum = 0
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i]
    const [x2, y2] = poly[(i + 1) % poly.length]
    sum += x1 * y2 - x2 * y1
  }
  return sum * 0.5
}

function ensureCCW(poly: Vec2[]): Vec2[] {
  return polygonArea(poly) < 0 ? [...poly].reverse() : poly
}

function polygonCentroid(poly: Vec2[]): Vec2 {
  const area = polygonArea(poly)
  if (Math.abs(area) < 1e-4) {
    let sx = 0
    let sy = 0
    for (const [x, y] of poly) {
      sx += x
      sy += y
    }
    return [sx / poly.length, sy / poly.length]
  }
  let cx = 0
  let cy = 0
  const factor = 1 / (6 * area)
  for (let i = 0; i < poly.length; i++) {
    const [x0, y0] = poly[i]
    const [x1, y1] = poly[(i + 1) % poly.length]
    const cross = x0 * y1 - x1 * y0
    cx += (x0 + x1) * cross
    cy += (y0 + y1) * cross
  }
  return [cx * factor, cy * factor]
}

function dedupePolygon(poly: Vec2[]): Vec2[] {
  if (poly.length < 3) return []
  const out: Vec2[] = []
  for (let i = 0; i < poly.length; i++) {
    const cur = poly[i]
    const prev = out[out.length - 1]
    if (!prev || Math.hypot(cur[0] - prev[0], cur[1] - prev[1]) > 0.08) {
      out.push(cur)
    }
  }
  if (out.length >= 2) {
    const first = out[0]
    const last = out[out.length - 1]
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) <= 0.08) {
      out.pop()
    }
  }
  return out.length >= 3 ? out : []
}

/**
 * Clips a convex polygon against the Voronoi half-plane closer to seed A than seed B.
 */
function clipHalfPlane(poly: Vec2[], ax: number, ay: number, bx: number, by: number): Vec2[] {
  if (poly.length < 3) return []
  const nx = ax - bx
  const ny = ay - by
  const mx = 0.5 * (ax + bx)
  const my = 0.5 * (ay + by)
  const eps = 1e-5

  const out: Vec2[] = []
  const n = poly.length
  let prev = poly[n - 1]
  let prevDist = (prev[0] - mx) * nx + (prev[1] - my) * ny

  for (let i = 0; i < n; i++) {
    const curr = poly[i]
    const currDist = (curr[0] - mx) * nx + (curr[1] - my) * ny
    const prevIn = prevDist >= -eps
    const currIn = currDist >= -eps

    if (currIn) {
      if (!prevIn) {
        const t = prevDist / (prevDist - currDist)
        out.push([prev[0] + t * (curr[0] - prev[0]), prev[1] + t * (curr[1] - prev[1])])
      }
      out.push(curr)
    } else if (prevIn) {
      const t = prevDist / (prevDist - currDist)
      out.push([prev[0] + t * (curr[0] - prev[0]), prev[1] + t * (curr[1] - prev[1])])
    }

    prev = curr
    prevDist = currDist
  }

  return out
}

/**
 * Splits a convex Voronoi cell into 2 or 3 smaller irregular triangles/polygons
 * so the mesh combines minute triangular splinters and delicate polygonal shards.
 */
function subFractureCell(poly: Vec2[], maxCellArea: number, rand: () => number): Vec2[][] {
  const n = poly.length
  const area = Math.abs(polygonArea(poly))
  if (n < 3 || area < 14) return [poly]

  // 3-way internal fracture for larger 5+ sided cells -> sharp angular shards
  if (n >= 5 && (area > maxCellArea * 1.12 || rand() < 0.28)) {
    const c = polygonCentroid(poly)
    const k = Math.floor(rand() * n)
    const anchor = poly[k]
    const jitter = 0.16 + rand() * 0.16
    const center: Vec2 = [c[0] + (anchor[0] - c[0]) * jitter, c[1] + (anchor[1] - c[1]) * jitter]

    const idx1 = k
    const idx2 = (k + Math.max(1, Math.floor(n / 3))) % n
    const idx3 = (k + Math.max(2, Math.floor((2 * n) / 3))) % n
    const indices = [idx1, idx2, idx3]
    const pieces: Vec2[][] = []

    for (let s = 0; s < 3; s++) {
      const start = indices[s]
      const end = indices[(s + 1) % 3]
      const sub: Vec2[] = [center]
      let cursor = start
      while (true) {
        sub.push(poly[cursor])
        if (cursor === end) break
        cursor = (cursor + 1) % n
      }
      const cleaned = dedupePolygon(ensureCCW(sub))
      if (cleaned.length >= 3) pieces.push(cleaned)
    }
    if (pieces.length >= 2) return pieces
  }

  // 2-way chord split for quads/pentagons/hexagons -> triangles & smaller quads
  if (n >= 4 && (area > maxCellArea * 0.9 || rand() < 0.68)) {
    const start = Math.floor(rand() * n)
    const step = n === 4 ? 2 : 2 + (rand() < 0.5 ? 0 : 1)
    const end = (start + Math.min(step, n - 2)) % n

    const partA: Vec2[] = []
    let i = start
    while (true) {
      partA.push(poly[i])
      if (i === end) break
      i = (i + 1) % n
    }

    const partB: Vec2[] = []
    i = end
    while (true) {
      partB.push(poly[i])
      if (i === start) break
      i = (i + 1) % n
    }

    const resA = dedupePolygon(ensureCCW(partA))
    const resB = dedupePolygon(ensureCCW(partB))
    if (resA.length >= 3 && resB.length >= 3) {
      // Optionally bisect one large quad sub-piece into 2 tiny triangles
      const out: Vec2[][] = []
      for (const piece of [resA, resB]) {
        if (piece.length === 4 && Math.abs(polygonArea(piece)) > maxCellArea * 0.72 && rand() < 0.48) {
          const dStart = rand() < 0.5 ? 0 : 1
          const t1 = dedupePolygon(ensureCCW([piece[dStart], piece[(dStart + 1) % 4], piece[(dStart + 2) % 4]]))
          const t2 = dedupePolygon(ensureCCW([piece[dStart], piece[(dStart + 2) % 4], piece[(dStart + 3) % 4]]))
          if (t1.length >= 3 && t2.length >= 3) {
            out.push(t1, t2)
            continue
          }
        }
        out.push(piece)
      }
      return out
    }
  }

  // Split unusually large triangles via an opposite-edge mid-chord
  if (n === 3 && area > maxCellArea * 1.15) {
    const k = Math.floor(rand() * 3)
    const a = poly[k]
    const b = poly[(k + 1) % 3]
    const c = poly[(k + 2) % 3]
    const t = 0.38 + rand() * 0.24
    const splitPt: Vec2 = [b[0] + (c[0] - b[0]) * t, b[1] + (c[1] - b[1]) * t]
    const p1 = dedupePolygon(ensureCCW([a, b, splitPt]))
    const p2 = dedupePolygon(ensureCCW([a, splitPt, c]))
    if (p1.length >= 3 && p2.length >= 3) return [p1, p2]
  }

  return [poly]
}

/**
 * Generates a watertight tessellation of thousands of microscopic irregular
 * triangular and polygonal glass fragments covering [0, width] x [0, height].
 */
function generateMicroGlassShards(width: number, height: number, seed: number): Vec2[][] {
  const rand = createRng(seed)
  const targetCells = Math.max(950, Math.min(2550, Math.round((width * height) / 600)))
  const pitch = Math.sqrt((width * height) / targetCells)
  const cols = Math.max(16, Math.round(width / pitch))
  const rows = Math.max(16, Math.round(height / pitch))
  const cw = width / cols
  const ch = height / rows
  const nominalArea = cw * ch

  const seedsX = new Float32Array(rows * cols)
  const seedsY = new Float32Array(rows * cols)

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c
      const waveX = Math.sin(r * 0.42 + c * 0.29) * 0.07 * cw
      const waveY = Math.cos(r * 0.31 - c * 0.44) * 0.07 * ch
      const sx = (c + 0.5 + (rand() - 0.5) * 0.72) * cw + waveX
      const sy = (r + 0.5 + (rand() - 0.5) * 0.72) * ch + waveY
      seedsX[idx] = Math.min(width - 0.5, Math.max(0.5, sx))
      seedsY[idx] = Math.min(height - 0.5, Math.max(0.5, sy))
    }
  }

  const shards: Vec2[][] = []
  const reachX = cw * 2.15
  const reachY = ch * 2.15

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c
      const ax = seedsX[idx]
      const ay = seedsY[idx]

      const minX = Math.max(0, ax - reachX)
      const maxX = Math.min(width, ax + reachX)
      const minY = Math.max(0, ay - reachY)
      const maxY = Math.min(height, ay + reachY)

      let poly: Vec2[] = [
        [minX, minY],
        [maxX, minY],
        [maxX, maxY],
        [minX, maxY]
      ]

      const rStart = Math.max(0, r - 2)
      const rEnd = Math.min(rows - 1, r + 2)
      const cStart = Math.max(0, c - 2)
      const cEnd = Math.min(cols - 1, c + 2)

      for (let nr = rStart; nr <= rEnd; nr++) {
        for (let nc = cStart; nc <= cEnd; nc++) {
          if (nr === r && nc === c) continue
          const nIdx = nr * cols + nc
          poly = clipHalfPlane(poly, ax, ay, seedsX[nIdx], seedsY[nIdx])
          if (poly.length < 3) break
        }
        if (poly.length < 3) break
      }

      const cleaned = dedupePolygon(ensureCCW(poly))
      if (cleaned.length < 3) continue

      const subPieces = subFractureCell(cleaned, nominalArea, rand)
      for (const piece of subPieces) {
        shards.push(piece)
      }
    }
  }

  return shards
}

// ───── WebGL Geometry Builder ─────
const FLOATS_PER_VERTEX = 17

function buildShardMeshBuffer(shards: Vec2[][], width: number, height: number, seed: number) {
  const rand = createRng(seed ^ 0x9e3779b9)

  let triangleCount = 0
  for (let i = 0; i < shards.length; i++) {
    triangleCount += shards[i].length
  }

  const data = new Float32Array(triangleCount * 3 * FLOATS_PER_VERTEX)
  const epicenters: Vec2[] = [
    [width * 0.64, height * 0.48],
    [width * 0.26, height * 0.36]
  ]
  const maxDist = Math.hypot(width, height) * 0.62

  let offset = 0
  for (let s = 0; s < shards.length; s++) {
    const poly = shards[s]
    const n = poly.length
    const [cx, cy] = polygonCentroid(poly)

    // Pick nearest stress epicenter so cracks and displacement radiate organically
    const d0 = Math.hypot(cx - epicenters[0][0], cy - epicenters[0][1])
    const d1 = Math.hypot(cx - epicenters[1][0], cy - epicenters[1][1])
    const epi = d0 < d1 ? epicenters[0] : epicenters[1]
    const nearestDist = Math.min(d0, d1)

    const baseAngle = Math.atan2(cy - epi[1], cx - epi[0])
    const angle = baseAngle + (rand() - 0.5) * 0.72
    const radialFactor = 0.45 + 0.55 * Math.min(1, nearestDist / maxDist)
    const separation = (5 + rand() * 11) * radialFactor + 3
    const dx = Math.cos(angle) * separation
    const dy = Math.sin(angle) * separation
    const dz = (rand() - 0.5) * 32

    // Gentle 3D tilt so facets catch subtle light without harsh visual flicker
    const rx = (rand() - 0.5) * 0.42
    const ry = (rand() - 0.5) * 0.42
    const rz = (rand() - 0.5) * 0.24

    // Subtle micro-arc perpendicular to travel direction for fluid non-linear glide
    const arcMag = (rand() - 0.5) * 6
    const arcX = -Math.sin(angle) * arcMag
    const arcY = Math.cos(angle) * arcMag

    // Smooth perimeter-to-center convergence wave with gentle individual variance
    const rNorm = Math.min(1, nearestDist / maxDist)
    const diagNorm = (cx / width) * 0.45 + (cy / height) * 0.55
    const wave = 0.62 * (1 - rNorm) + 0.24 * diagNorm + 0.14 * rand()
    const delay = 0.02 + wave * 0.34
    const duration = Math.min(0.99 - delay, 0.50 + rand() * 0.12)

    for (let i = 0; i < n; i++) {
      const [vx1, vy1] = poly[i]
      const [vx2, vy2] = poly[(i + 1) % n]

      const ex = vx2 - vx1
      const ey = vy2 - vy1
      const eLen = Math.hypot(ex, ey) || 1
      // Outward 2D normal for CCW polygon edge (vx1 -> vx2)
      const enx = ey / eLen
      const eny = -ex / eLen
      const edgeDistC = Math.abs((cx - vx1) * enx + (cy - vy1) * eny)

      // Emit triangle (centroid, v1, v2) so vEdgeDist measures exact pixel distance to outer edge
      const verts: [number, number, number][] = [
        [cx, cy, edgeDistC],
        [vx1, vy1, 0],
        [vx2, vy2, 0]
      ]

      for (let v = 0; v < 3; v++) {
        const [px, py, edgeDist] = verts[v]
        data[offset++] = px
        data[offset++] = py
        data[offset++] = cx
        data[offset++] = cy
        data[offset++] = dx
        data[offset++] = dy
        data[offset++] = dz
        data[offset++] = rx
        data[offset++] = ry
        data[offset++] = rz
        data[offset++] = arcX
        data[offset++] = arcY
        data[offset++] = delay
        data[offset++] = duration
        data[offset++] = edgeDist
        data[offset++] = enx
        data[offset++] = eny
      }
    }
  }

  return { data, vertexCount: triangleCount * 3 }
}

// ───── GLSL Shaders ─────
const VERTEX_SHADER_SRC = `
  precision highp float;

  attribute vec4 aPosCentroid;
  attribute vec3 aDisp;
  attribute vec3 aRot;
  attribute vec4 aArcTiming;
  attribute vec3 aEdgeData;

  uniform vec2 uResolution;
  uniform float uProgress;

  varying vec2 vUv;
  varying float vEdgeDist;
  varying vec2 vEdgeNormal;
  varying vec3 vNormal;
  varying float vShardGlass;
  varying vec2 vTilt;

  float easeAsymmetric(float u) {
    float c = clamp(u, 0.0, 1.0);
    float uu = c * c;
    float oo = (1.0 - c) * (1.0 - c);
    return uu / max(uu + 0.45 * oo, 1e-5);
  }

  void main() {
    vec2 pos = aPosCentroid.xy;
    vec2 centroid = aPosCentroid.zw;
    vec2 arc = aArcTiming.xy;
    float delay = aArcTiming.z;
    float duration = aArcTiming.w;

    float localT = (uProgress - delay) / max(duration, 0.001);
    float p = easeAsymmetric(localT);
    float invP = 1.0 - p;

    // Fade glass refraction/specular strictly to 0 before completion
    vShardGlass = 1.0 - smoothstep(0.68, 1.0, p);

    // Subtle hairline gap when shattered opens clean seams without harsh visual holes
    float shardScale = mix(0.955, 1.0, p);
    vec3 local = vec3((pos - centroid) * shardScale, 0.0);
    float ax = aRot.x * invP;
    float ay = aRot.y * invP;
    float az = aRot.z * invP;

    float cz = cos(az), sz = sin(az);
    vec3 p1 = vec3(local.x * cz - local.y * sz, local.x * sz + local.y * cz, local.z);

    float cy_ = cos(ay), sy = sin(ay);
    vec3 p2 = vec3(p1.x * cy_ + p1.z * sy, p1.y, -p1.x * sy + p1.z * cy_);

    float cx_ = cos(ax), sx = sin(ax);
    vec3 rotated = vec3(p2.x, p2.y * cx_ - p2.z * sx, p2.y * sx + p2.z * cx_);

    float arcWave = sin(3.14159265 * clamp(localT, 0.0, 1.0));
    vec2 worldXY = centroid + rotated.xy + aDisp.xy * invP + arc * arcWave;
    float worldZ = rotated.z + aDisp.z * invP;

    float fov = 1200.0;
    float zScale = fov / max(fov - worldZ, 120.0);
    vec2 centered = (worldXY - uResolution * 0.5) * zScale + uResolution * 0.5;

    vec2 ndc = vec2(
      (centered.x / uResolution.x) * 2.0 - 1.0,
      1.0 - (centered.y / uResolution.y) * 2.0
    );

    gl_Position = vec4(ndc, clamp(-worldZ / 2000.0, -0.95, 0.95), 1.0);

    vUv = pos / uResolution;
    vEdgeDist = aEdgeData.x;

    vec2 en = aEdgeData.yz;
    vEdgeNormal = vec2(en.x * cz - en.y * sz, en.x * sz + en.y * cz);

    vNormal = normalize(vec3(sy, -cy_ * sx, max(cy_ * cx_, 0.05)));
    vTilt = vec2(ax, ay);
  }
`

const FRAGMENT_SHADER_SRC = `
  precision highp float;

  uniform sampler2D uTexture;
  uniform vec2 uTexelSize;
  uniform float uIsDark;

  varying vec2 vUv;
  varying float vEdgeDist;
  varying vec2 vEdgeNormal;
  varying vec3 vNormal;
  varying float vShardGlass;
  varying vec2 vTilt;

  void main() {
    float g = vShardGlass;

    // Subtle refraction + chromatic micro-dispersion (gentler in light theme to prevent text shimmer)
    float refractScale = mix(0.50, 1.0, uIsDark);
    vec2 refractOffset = vec2(vTilt.y, -vTilt.x) * 0.0055 * refractScale * g;
    vec2 dispersion = refractOffset * 0.32 * g + uTexelSize * 0.24 * refractScale * g * vec2(vTilt.y, -vTilt.x);

    vec2 uvR = clamp(vUv + refractOffset + dispersion, 0.0002, 0.9998);
    vec2 uvG = clamp(vUv + refractOffset, 0.0002, 0.9998);
    vec2 uvB = clamp(vUv + refractOffset - dispersion, 0.0002, 0.9998);

    vec3 color;
    color.r = texture2D(uTexture, uvR).r;
    color.g = texture2D(uTexture, uvG).g;
    color.b = texture2D(uTexture, uvB).b;

    if (g > 0.001) {
      // Facet specular catch + Fresnel rim sheen (soft & airy on light theme, crisp on dark)
      vec3 lightDir = normalize(vec3(-0.42, -0.62, 0.86));
      vec3 halfVec = normalize(lightDir + vec3(0.0, 0.0, 1.0));
      float spec = pow(max(dot(vNormal, halfVec), 0.0), 26.0) * mix(0.11, 0.26, uIsDark) * g;
      float fresnel = pow(1.0 - max(vNormal.z, 0.0), 2.2) * mix(0.06, 0.16, uIsDark) * g;

      // Gentle facet luminance modulation (kept very soft in light theme so bright surfaces don't strobe)
      float facetShade = dot(vNormal.xy, lightDir.xy) * mix(0.028, 0.095, uIsDark) * g;
      color += facetShade;

      // Delicate razor-thin beveled edge highlight & shadow crease
      float edgeMask = 1.0 - smoothstep(0.0, 1.15, vEdgeDist);
      float edgeLight = dot(vEdgeNormal, normalize(vec2(-0.6, -0.8))) * 0.5 + 0.5;

      vec3 glintColor = mix(vec3(1.0, 0.99, 0.97), vec3(0.92, 0.96, 1.0), 0.45);
      float rimStrength = mix(0.12, 0.42, uIsDark);
      float creaseStrength = mix(0.065, 0.28, uIsDark);
      float baseRim = mix(0.015, 0.09, uIsDark);

      color *= 1.0 - creaseStrength * edgeMask * (1.0 - edgeLight) * g;
      color += glintColor * (spec + fresnel + edgeMask * (baseRim + edgeLight * rimStrength) * g);
    }

    gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
  }
`

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader)
    return null
  }
  return shader
}

function createProgram(gl: WebGLRenderingContext): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC)
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC)
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs)
    if (fs) gl.deleteShader(fs)
    return null
  }
  const program = gl.createProgram()
  if (!program) {
    gl.deleteShader(vs)
    gl.deleteShader(fs)
    return null
  }
  gl.attachShader(program, vs)
  gl.attachShader(program, fs)
  gl.linkProgram(program)
  gl.deleteShader(vs)
  gl.deleteShader(fs)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program)
    return null
  }
  return program
}

// ───── DOM Snapshotter (Stylesheets + Inlined Fonts -> SVG foreignObject -> Canvas) ─────
const fontDataUriCache = new Map<string, string>()

async function inlineFontUrl(rawUrl: string): Promise<string> {
  const cached = fontDataUriCache.get(rawUrl)
  if (cached) return cached

  const res = await fetch(rawUrl, { credentials: 'same-origin' })
  if (!res.ok) throw new Error('Font fetch failed')
  const buf = await res.arrayBuffer()
  const bytes = new Uint8Array(buf)
  let binary = ''
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize))
  }
  const ext = rawUrl.split('?')[0].split('.').pop()?.toLowerCase()
  const mime = ext === 'woff2' ? 'font/woff2' : ext === 'woff' ? 'font/woff' : 'application/octet-stream'
  const dataUri = `data:${mime};base64,${btoa(binary)}`
  fontDataUriCache.set(rawUrl, dataUri)
  return dataUri
}

async function collectDocumentCss(): Promise<string> {
  const chunks: string[] = []
  const fontUrls = new Map<string, string>()

  for (const sheet of Array.from(document.styleSheets)) {
    const baseHref = sheet.href || window.location.href
    try {
      const rules = sheet.cssRules
      if (!rules) continue
      for (const rule of Array.from(rules)) {
        const text = rule.cssText
        if (text.startsWith('@font-face')) {
          if (text.includes('unicode-range') && !/U\+0{0,3}0-0?0FF/i.test(text)) {
            continue
          }
          chunks.push(text)
          const urlRegex = /url\((['"]?)([^)'"]+)\1\)/g
          let match: RegExpExecArray | null
          while ((match = urlRegex.exec(text)) !== null) {
            const url = match[2]
            if (url && !url.startsWith('data:')) {
              try {
                const absUrl = new URL(url, baseHref).href
                if (new URL(absUrl).origin === window.location.origin) {
                  fontUrls.set(url, absUrl)
                }
              } catch {
                // Ignore malformed URLs
              }
            }
          }
          continue
        }
        chunks.push(text)
      }
    } catch {
      // Skip cross-origin stylesheets that block cssRules access
    }
  }

  let cssText = chunks.join('\n')

  if (fontUrls.size > 0) {
    const replacements = await Promise.all(
      Array.from(fontUrls.entries()).map(async ([rawUrl, absUrl]) => {
        try {
          const dataUri = await inlineFontUrl(absUrl)
          return [rawUrl, dataUri] as const
        } catch {
          return null
        }
      })
    )
    for (const pair of replacements) {
      if (pair) {
        cssText = cssText.split(pair[0]).join(pair[1])
      }
    }
  }

  return cssText
}

async function captureDomViewportCanvas(
  targetEl: HTMLElement,
  width: number,
  height: number,
  dpr: number
): Promise<HTMLCanvasElement> {
  if (document.fonts?.ready) {
    await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 250))])
  }

  const cssText = await collectDocumentCss()
  const scrollY = window.scrollY
  const scrollX = window.scrollX

  const htmlEl = document.createElementNS('http://www.w3.org/1999/xhtml', 'html')
  for (const attr of Array.from(document.documentElement.attributes)) {
    htmlEl.setAttribute(attr.name, attr.value)
  }
  htmlEl.style.width = `${width}px`
  htmlEl.style.height = `${height}px`
  htmlEl.style.overflow = 'hidden'

  const headEl = document.createElementNS('http://www.w3.org/1999/xhtml', 'head')
  const styleEl = document.createElementNS('http://www.w3.org/1999/xhtml', 'style')
  styleEl.textContent = cssText
  headEl.appendChild(styleEl)
  htmlEl.appendChild(headEl)

  const bodyEl = document.createElementNS('http://www.w3.org/1999/xhtml', 'body')
  bodyEl.style.margin = '0'
  bodyEl.style.width = `${width}px`
  bodyEl.style.height = `${height}px`
  bodyEl.style.overflow = 'hidden'

  const viewportBox = document.createElementNS('http://www.w3.org/1999/xhtml', 'div')
  viewportBox.style.position = 'relative'
  viewportBox.style.width = `${width}px`
  viewportBox.style.height = `${height}px`
  viewportBox.style.overflow = 'hidden'

  const clone = targetEl.cloneNode(true) as HTMLElement
  if (scrollY !== 0 || scrollX !== 0) {
    clone.style.transform = `translate3d(${-scrollX}px, ${-scrollY}px, 0)`
    const stickyHeader = clone.querySelector('header')
    if (stickyHeader) {
      stickyHeader.style.transform = `translate3d(${scrollX}px, ${scrollY}px, 0)`
    }
  }

  viewportBox.appendChild(clone)
  bodyEl.appendChild(viewportBox)
  htmlEl.appendChild(bodyEl)

  const serialized = new XMLSerializer().serializeToString(htmlEl)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><foreignObject x="0" y="0" width="100%" height="100%">${serialized}</foreignObject></svg>`
  const svgDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.decoding = 'async'
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('SVG snapshot image decode failed'))
    image.src = svgDataUrl
  })

  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * dpr))
  canvas.height = Math.max(1, Math.round(height * dpr))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2D context unavailable')
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  return canvas
}

// ───── Main Component ─────
const HOLD_SHATTERED_MS = 260
const RECONSTRUCT_DURATION_MS = 1950

const subscribeHydration = (cb: () => void) => useThemeStore.persist.onFinishHydration(cb)
const getClientHydrated = () => useThemeStore.persist.hasHydrated()
const getServerHydrated = () => false

function readInitialThemeMode(): 'light' | 'dark' | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem('theme-storage')
    if (!raw) return null
    const parsed = JSON.parse(raw) as { state?: { mode?: string } }
    if (parsed?.state?.mode === 'light' || parsed?.state?.mode === 'dark') {
      return parsed.state.mode
    }
  } catch {
    // Ignore storage parse errors
  }
  return null
}

export interface ShatteredGlassGateProps {
  children: ReactNode
}

/**
 * Renders the landing page initially shattered into thousands of microscopic
 * irregular glass fragments that smoothly reconstruct into the exact live DOM.
 */
export function ShatteredGlassGate({ children }: ShatteredGlassGateProps) {
  const mounted = useIsMounted()
  const storeMode = useThemeStore((s) => s.mode)
  const themeHydrated = useSyncExternalStore(subscribeHydration, getClientHydrated, getServerHydrated)
  const storedMode = mounted && !themeHydrated ? readInitialThemeMode() : null
  const mode = mounted ? (storedMode ?? storeMode) : 'dark'

  const [done, setDone] = useState(false)
  const contentRef = useRef<HTMLDivElement>(null)
  const overlayRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const startedRef = useRef(false)

  useLayoutEffect(() => {
    if (!themeHydrated || startedRef.current) return
    startedRef.current = true

    const overlay = overlayRef.current
    const canvas = canvasRef.current
    const containerEl = contentRef.current
    const themeEl = containerEl?.querySelector<HTMLElement>('[data-theme]') ?? null

    let cancelled = false
    let rafId = 0

    const finish = () => {
      if (cancelled) return
      cancelled = true
      if (overlay) overlay.style.display = 'none'
      rafId = requestAnimationFrame(() => setDone(true))
    }

    if (
      typeof window === 'undefined' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      !containerEl ||
      !canvas ||
      !overlay
    ) {
      finish()
      return () => {
        cancelled = true
        if (rafId) cancelAnimationFrame(rafId)
      }
    }

    const width = window.innerWidth
    const height = window.innerHeight
    const dpr = Math.min(window.devicePixelRatio || 1, 2)

    if (width < 40 || height < 40) {
      finish()
      return () => {
        cancelled = true
        if (rafId) cancelAnimationFrame(rafId)
      }
    }

    const activeTheme = themeEl?.getAttribute('data-theme') ?? 'dark'
    const isDark = activeTheme !== 'light'
    const gl =
      canvas.getContext('webgl2', {
        alpha: false,
        antialias: true,
        depth: true,
        premultipliedAlpha: false
      }) ||
      canvas.getContext('webgl', {
        alpha: false,
        antialias: true,
        depth: true,
        premultipliedAlpha: false
      })

    if (!gl) {
      finish()
      return () => {
        cancelled = true
        if (rafId) cancelAnimationFrame(rafId)
      }
    }

    let program: WebGLProgram | null = null
    let buffer: WebGLBuffer | null = null
    let texture: WebGLTexture | null = null

    const initialScrollY = window.scrollY

    const cleanupGl = () => {
      cancelled = true
      if (rafId) cancelAnimationFrame(rafId)
      window.removeEventListener('resize', handleResize)
      window.removeEventListener('scroll', handleScroll)
      if (texture) gl.deleteTexture(texture)
      if (buffer) gl.deleteBuffer(buffer)
      if (program) gl.deleteProgram(program)
    }

    const abortToLiveDom = () => {
      cleanupGl()
      overlay.style.display = 'none'
      requestAnimationFrame(() => setDone(true))
    }

    const handleResize = () => {
      if (Math.abs(window.innerWidth - width) > 48 || Math.abs(window.innerHeight - height) > 48) {
        abortToLiveDom()
      }
    }

    const handleScroll = () => {
      if (Math.abs(window.scrollY - initialScrollY) > 24) {
        abortToLiveDom()
      }
    }

    window.addEventListener('resize', handleResize, { passive: true })
    window.addEventListener('scroll', handleScroll, { passive: true })

    const seed = ((Date.now() ^ (width * 73856093) ^ (height * 19349663)) >>> 0) || 1337
    const shards = generateMicroGlassShards(width, height, seed)
    const { data: meshData, vertexCount } = buildShardMeshBuffer(shards, width, height, seed)

    const initAndRun = async () => {
      try {
        const snapshotCanvas = await captureDomViewportCanvas(containerEl, width, height, dpr)
        if (cancelled) return

        canvas.width = Math.round(width * dpr)
        canvas.height = Math.round(height * dpr)

        program = createProgram(gl)
        if (!program) {
          abortToLiveDom()
          return
        }

        buffer = gl.createBuffer()
        texture = gl.createTexture()
        if (!buffer || !texture) {
          abortToLiveDom()
          return
        }

        gl.bindTexture(gl.TEXTURE_2D, texture)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, snapshotCanvas)

        gl.useProgram(program)
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
        gl.bufferData(gl.ARRAY_BUFFER, meshData, gl.STATIC_DRAW)

        const stride = FLOATS_PER_VERTEX * 4
        const bindAttr = (name: string, size: number, floatOffset: number) => {
          const loc = gl.getAttribLocation(program!, name)
          if (loc >= 0) {
            gl.enableVertexAttribArray(loc)
            gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, floatOffset * 4)
          }
        }

        bindAttr('aPosCentroid', 4, 0)
        bindAttr('aDisp', 3, 4)
        bindAttr('aRot', 3, 7)
        bindAttr('aArcTiming', 4, 10)
        bindAttr('aEdgeData', 3, 14)

        const uResLoc = gl.getUniformLocation(program, 'uResolution')
        const uProgLoc = gl.getUniformLocation(program, 'uProgress')
        const uTexLoc = gl.getUniformLocation(program, 'uTexture')
        const uTexelLoc = gl.getUniformLocation(program, 'uTexelSize')
        const uDarkLoc = gl.getUniformLocation(program, 'uIsDark')

        gl.uniform2f(uResLoc, width, height)
        gl.uniform1i(uTexLoc, 0)
        gl.uniform2f(uTexelLoc, 1 / snapshotCanvas.width, 1 / snapshotCanvas.height)
        gl.uniform1f(uDarkLoc, isDark ? 1.0 : 0.0)

        gl.viewport(0, 0, canvas.width, canvas.height)
        gl.enable(gl.DEPTH_TEST)
        gl.depthFunc(gl.LEQUAL)

        // Crevice background color behind separated shards (warm soft ivory in light mode, deep obsidian in dark)
        if (isDark) {
          gl.clearColor(0.035, 0.032, 0.028, 1.0)
        } else {
          gl.clearColor(0.925, 0.915, 0.895, 1.0)
        }

        const renderFrame = (progress: number) => {
          gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
          gl.uniform1f(uProgLoc, progress)
          gl.drawArrays(gl.TRIANGLES, 0, vertexCount)
        }

        // Draw initial fully shattered state before revealing canvas
        renderFrame(0.0)
        overlay.style.backgroundColor = 'transparent'
        canvas.style.opacity = '1'

        const startTime = performance.now()
        const tick = (now: number) => {
          if (cancelled) return
          const elapsed = now - startTime
          if (elapsed < HOLD_SHATTERED_MS) {
            renderFrame(0.0)
            rafId = requestAnimationFrame(tick)
            return
          }

          const rawProgress = (elapsed - HOLD_SHATTERED_MS) / RECONSTRUCT_DURATION_MS
          const clamped = Math.min(1, Math.max(0, rawProgress))
          renderFrame(clamped)

          if (clamped < 1) {
            rafId = requestAnimationFrame(tick)
          } else {
            // Allow 1 settled frame with zero distortion before unmounting overlay
            rafId = requestAnimationFrame(() => {
              cleanupGl()
              setDone(true)
            })
          }
        }

        rafId = requestAnimationFrame(tick)
      } catch {
        abortToLiveDom()
      }
    }

    initAndRun()

    return () => {
      startedRef.current = false
      cleanupGl()
    }
  }, [themeHydrated])

  const veilBg = mode === 'dark' ? '#131210' : '#f8f7f3'

  return (
    <>
      <div ref={contentRef}>{children}</div>

      {!done && (
        <div
          ref={overlayRef}
          aria-hidden='true'
          style={{ backgroundColor: veilBg }}
          className='pointer-events-none fixed inset-0 z-[9999] overflow-hidden'
        >
          <canvas
            ref={canvasRef}
            style={{ opacity: 0 }}
            className='block h-full w-full'
          />
        </div>
      )}
    </>
  )
}
