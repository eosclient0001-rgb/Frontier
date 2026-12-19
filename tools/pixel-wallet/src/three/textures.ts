import * as THREE from 'three';
import { ALL_PURCHASE_RIGHTS, type CardDef, type CardFinishId } from '../data/cards';
import { CURRENCY_MAP, type CurrencyId } from '../data/currencies';

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
  bumpMap?: THREE.CanvasTexture;
  iridescenceThicknessMap?: THREE.CanvasTexture;
}

const textureCache = new Map<string, PbrTextureSet>();
let cachedAnisoMap: THREE.CanvasTexture | null = null;
let cachedAnisoBump: THREE.CanvasTexture | null = null;
let cachedReedingBump: THREE.CanvasTexture | null = null;
let cachedHorizBrushBump: THREE.CanvasTexture | null = null;

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function toTex(canvas: HTMLCanvasElement, isColor: boolean, repeat = false): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 8;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

/** Deterministic pseudo-random for crisp consistent brushed grain. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Concentric radial-brushed tangent-space anisotropy map (for spun-metal cards & proof coins). */
export function getConicalAnisotropyMap(): THREE.CanvasTexture {
  if (cachedAnisoMap) return cachedAnisoMap;
  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x / size - 0.5;
      const dy = 0.5 - y / size;
      const len = Math.hypot(dx, dy);
      const tx = len > 1e-4 ? -dy / len : 1;
      const ty = len > 1e-4 ? dx / len : 0;
      const i = (y * size + x) * 4;
      d[i] = Math.round((tx * 0.5 + 0.5) * 255);
      d[i + 1] = Math.round((ty * 0.5 + 0.5) * 255);
      d[i + 2] = Math.round(Math.min(1, len * 6.0) * 255);
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  cachedAnisoMap = toTex(c, false);
  return cachedAnisoMap;
}

/** Fine concentric lathe grooves bump map. */
export function getConicalBrushBump(): THREE.CanvasTexture {
  if (cachedAnisoBump) return cachedAnisoBump;
  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  const rnd = mulberry32(4049);
  for (let r = 2; r < size * 0.72; r += 0.85) {
    const v = Math.round(108 + rnd() * 44);
    ctx.strokeStyle = `rgb(${v},${v},${v})`;
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  cachedAnisoBump = toTex(c, false);
  return cachedAnisoBump;
}

/** Horizontal brushed metal streak bump map (for Aurum Vertical & hex tokens). */
export function getHorizontalBrushBump(): THREE.CanvasTexture {
  if (cachedHorizBrushBump) return cachedHorizBrushBump;
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 512, 512);
  const rnd = mulberry32(8191);
  for (let y = 0; y < 512; y++) {
    const v = Math.round(98 + rnd() * 60);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, y, 512, 1);
  }
  for (let i = 0; i < 420; i++) {
    const y = rnd() * 512;
    const x = rnd() * 512;
    const len = 30 + rnd() * 140;
    const v = rnd() > 0.5 ? 168 : 88;
    ctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    ctx.fillRect(x, y, len, 1);
  }
  cachedHorizBrushBump = toTex(c, false, true);
  return cachedHorizBrushBump;
}

/** Vertical coin-edge reeding bump map. */
export function getReedingBump(): THREE.CanvasTexture {
  if (cachedReedingBump) return cachedReedingBump;
  const [c, ctx] = makeCanvas(512, 64);
  const img = ctx.createImageData(512, 64);
  for (let x = 0; x < 512; x++) {
    const s = Math.sin((x / 512) * Math.PI * 2 * 140) * 0.5 + 0.5;
    const v = Math.round(s * 255);
    for (let y = 0; y < 64; y++) {
      const i = (y * 512 + x) * 4;
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  cachedReedingBump = toTex(c, false, true);
  return cachedReedingBump;
}

function drawContactlessIcon(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineWidth = r * 0.14;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(x, y, r * (0.38 + i * 0.3), -Math.PI * 0.28, Math.PI * 0.28);
    ctx.stroke();
  }
  ctx.restore();
}

function drawOverlappingRings(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, style: 'stroke' | 'frosted', color: string) {
  ctx.save();
  const offset = r * 0.58;
  if (style === 'stroke') {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, r * 0.085);
    ctx.beginPath();
    ctx.arc(cx - offset, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + offset, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx - offset, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx + offset, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawArchGlyph(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, color: string) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(cx - s * 0.24, cy + s * 0.12, s * 0.24, 0, Math.PI * 2);
  ctx.arc(cx + s * 0.24, cy + s * 0.12, s * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.48, cy + s * 0.12);
  ctx.quadraticCurveTo(cx, cy - s * 0.72, cx + s * 0.48, cy + s * 0.12);
  ctx.quadraticCurveTo(cx, cy - s * 0.18, cx - s * 0.48, cy + s * 0.12);
  ctx.fill();
  ctx.restore();
}

function drawFourPetalStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string | CanvasGradient) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  const pts = 4;
  for (let i = 0; i < pts * 2; i++) {
    const angle = (i * Math.PI) / pts - Math.PI / 2;
    const rad = i % 2 === 0 ? r : r * 0.16;
    const px = cx + Math.cos(angle) * rad;
    const py = cy + Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.quadraticCurveTo(cx, cy, px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawChevronCrest(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = s * 0.16;
  ctx.lineCap = 'square';
  ctx.lineJoin = 'miter';
  ctx.beginPath();
  ctx.moveTo(x - s * 0.42, y + s * 0.1);
  ctx.lineTo(x, y - s * 0.36);
  ctx.lineTo(x + s * 0.42, y + s * 0.1);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - s * 0.24, y + s * 0.42);
  ctx.lineTo(x, y + s * 0.12);
  ctx.lineTo(x + s * 0.24, y + s * 0.42);
  ctx.stroke();
  ctx.restore();
}

/** Realistic raised EMV metallic chip pad texture. */
export function getEmvChipTexture(gold: boolean): THREE.CanvasTexture {
  const key = `emv-${gold ? 'g' : 's'}`;
  const hit = textureCache.get(key);
  if (hit) return hit.map;
  const [c, ctx] = makeCanvas(256, 200);
  const grad = ctx.createLinearGradient(0, 0, 256, 200);
  if (gold) {
    grad.addColorStop(0, '#f3d479');
    grad.addColorStop(0.5, '#d1a137');
    grad.addColorStop(1, '#f7df94');
  } else {
    grad.addColorStop(0, '#eef1f5');
    grad.addColorStop(0.5, '#b6bcc6');
    grad.addColorStop(1, '#e4e8ee');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 200);
  ctx.strokeStyle = gold ? 'rgba(92,62,10,0.68)' : 'rgba(42,46,54,0.62)';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 236, 180);
  // Inner contact lines
  ctx.beginPath();
  ctx.roundRect(78, 52, 100, 96, 18);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(10, 68); ctx.lineTo(78, 68);
  ctx.moveTo(10, 132); ctx.lineTo(78, 132);
  ctx.moveTo(178, 68); ctx.lineTo(246, 68);
  ctx.moveTo(178, 132); ctx.lineTo(246, 132);
  ctx.moveTo(128, 10); ctx.lineTo(128, 52);
  ctx.moveTo(128, 148); ctx.lineTo(128, 190);
  ctx.stroke();
  const map = toTex(c, true);
  textureCache.set(key, { map });
  return map;
}

/**
 * Generates crisp procedural PBR front textures for all 9 card finishes (Refs #8–#13).
 * Note: for `jade-aurora`, returns a transparent-background HUD decal overlaid onto
 * the live animated GLSL aurora shader slab.
 */
export function getCardFrontTextures(
  card: CardDef,
  finish: CardFinishId,
  revealed: boolean
): PbrTextureSet {
  const key = `card-f-${card.id}-${finish}-${revealed ? 'r' : 'm'}`;
  const hit = textureCache.get(key);
  if (hit) return hit;

  const isPortrait = card.orientation === 'portrait';
  const W = isPortrait ? 646 : 1024;
  const H = isPortrait ? 1024 : 646;

  const [c, ctx] = makeCanvas(W, H);
  const [rc, rctx] = makeCanvas(W, H);
  const [bc, bctx] = makeCanvas(W, H);

  // Defaults
  rctx.fillStyle = '#909090';
  rctx.fillRect(0, 0, W, H);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, W, H);

  const panMasked = `••••  ••••  ••••  ${card.last4}`;
  const panRevealed = `4820  9104  ${card.last4.slice(0, 2)}78  ${card.last4}`;
  const panText = revealed ? panRevealed : panMasked;

  if (finish === 'stealth-matte') {
    // Clean bead-blasted matte satin anodized obsidian card (no wave bands)
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#1c1f26');
    bg.addColorStop(0.45, '#13151a');
    bg.addColorStop(1, '#171920');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Soft radial studio velvet vignette (subtle satin sheen near upper-center)
    const sheen = ctx.createRadialGradient(W * 0.42, H * 0.28, 30, W * 0.5, H * 0.5, W * 0.68);
    sheen.addColorStop(0, 'rgba(255,255,255,0.045)');
    sheen.addColorStop(0.55, 'rgba(255,255,255,0.008)');
    sheen.addColorStop(1, 'rgba(0,0,0,0.18)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, W, H);

    // Uniform bead-blasted satin matte roughness (no glossy wave stripes)
    rctx.fillStyle = '#a8a8a8';
    rctx.fillRect(0, 0, W, H);

    // Ultra-fine anodized aluminum micro-bead blast texture
    const rnd = mulberry32(101);
    for (let i = 0; i < 14000; i++) {
      const x = rnd() * W;
      const y = rnd() * H;
      const bright = rnd() > 0.5;
      ctx.fillStyle = bright ? 'rgba(255,255,255,0.018)' : 'rgba(0,0,0,0.032)';
      ctx.fillRect(x, y, 1.4, 1.4);
      if (i % 3 === 0) {
        bctx.fillStyle = bright ? '#898989' : '#777777';
        bctx.fillRect(x, y, 1.5, 1.5);
      }
    }

    // Crisp hairline chamfered brushed-silver perimeter inset frame
    ctx.strokeStyle = 'rgba(220,226,236,0.22)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(14, 14, W - 28, H - 28, 42);
    ctx.stroke();

    // Subtle whisper-thin minimal 4-petal mark on right side
    const markGrad = ctx.createLinearGradient(W - 210, H * 0.24, W - 110, H * 0.52);
    markGrad.addColorStop(0, 'rgba(226,232,240,0.18)');
    markGrad.addColorStop(1, 'rgba(148,163,184,0.07)');
    drawFourPetalStar(ctx, W - 156, H * 0.42, 46, markGrad);
    drawFourPetalStar(rctx, W - 156, H * 0.42, 46, '#484848');

    // Typography
    ctx.fillStyle = 'rgba(242,245,250,0.94)';
    ctx.font = '700 44px Inter, system-ui, sans-serif';
    ctx.fillText('AUREX', 72, 112);

    ctx.fillStyle = 'rgba(186,193,206,0.68)';
    ctx.font = '600 19px Inter, system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('CORE STEALTH · STANDARD', W - 72, 102);
    ctx.textAlign = 'left';

    drawContactlessIcon(ctx, 212, 294, 30, 'rgba(218,224,234,0.62)');

    ctx.fillStyle = 'rgba(234,238,244,0.9)';
    ctx.font = '500 32px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(panText, 72, 468);

    ctx.fillStyle = 'rgba(176,182,194,0.74)';
    ctx.font = '600 21px Inter, system-ui, sans-serif';
    ctx.fillText(card.holderDefault, 72, 548);
    ctx.fillText(`EXP ${card.expiry}`, 375, 548);

    drawArchGlyph(ctx, W - 122, H - 108, 90, 'rgba(225,229,238,0.88)');
  } else if (finish === 'carbon-weave' || finish === 'carbon-forge') {
    // Dedicated Carbon Fiber card: true 2x2 twill weave OR chopped forged carbon
    const isForge = finish === 'carbon-forge';
    ctx.fillStyle = '#0d0f13';
    ctx.fillRect(0, 0, W, H);
    rctx.fillStyle = '#404040';
    rctx.fillRect(0, 0, W, H);
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, W, H);

    if (!isForge) {
      // Crisp 2x2 twill carbon fiber weave tile
      const cell = 12;
      const [tc, tctx] = makeCanvas(cell * 4, cell * 4);
      const [tr, trctx] = makeCanvas(cell * 4, cell * 4);
      const [tb, tbctx] = makeCanvas(cell * 4, cell * 4);

      for (let gy = 0; gy < 4; gy++) {
        for (let gx = 0; gx < 4; gx++) {
          const isWarp = ((gx + gy) & 3) < 2;
          const x0 = gx * cell;
          const y0 = gy * cell;
          if (isWarp) {
            const g = tctx.createLinearGradient(x0, y0, x0, y0 + cell);
            g.addColorStop(0, '#14171c');
            g.addColorStop(0.5, '#3a404c');
            g.addColorStop(1, '#161920');
            tctx.fillStyle = g;
            trctx.fillStyle = '#363636';
            tbctx.fillStyle = '#a8a8a8';
          } else {
            const g = tctx.createLinearGradient(x0, y0, x0 + cell, y0);
            g.addColorStop(0, '#0f1116');
            g.addColorStop(0.5, '#262b34');
            g.addColorStop(1, '#111419');
            tctx.fillStyle = g;
            trctx.fillStyle = '#626262';
            tbctx.fillStyle = '#646464';
          }
          tctx.fillRect(x0, y0, cell, cell);
          trctx.fillRect(x0, y0, cell, cell);
          tbctx.fillRect(x0, y0, cell, cell);

          // Micro-filament lines inside each tow bundle
          tctx.fillStyle = isWarp ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.05)';
          for (let s = 2; s < cell; s += 3) {
            if (isWarp) tctx.fillRect(x0 + s, y0, 1, cell);
            else tctx.fillRect(x0, y0 + s, cell, 1);
          }
          // Tiny resin groove seam
          tctx.strokeStyle = 'rgba(0,0,0,0.45)';
          tctx.lineWidth = 0.8;
          tctx.strokeRect(x0 + 0.4, y0 + 0.4, cell - 0.8, cell - 0.8);
          tbctx.strokeStyle = '#383838';
          tbctx.lineWidth = 1;
          tbctx.strokeRect(x0 + 0.5, y0 + 0.5, cell - 1, cell - 1);
        }
      }
      const patC = ctx.createPattern(tc, 'repeat');
      const patR = rctx.createPattern(tr, 'repeat');
      const patB = bctx.createPattern(tb, 'repeat');
      if (patC) { ctx.fillStyle = patC; ctx.fillRect(0, 0, W, H); }
      if (patR) { rctx.fillStyle = patR; rctx.fillRect(0, 0, W, H); }
      if (patB) { bctx.fillStyle = patB; bctx.fillRect(0, 0, W, H); }
    } else {
      // Forged chopped carbon fiber flakes
      const rnd = mulberry32(4207);
      for (let i = 0; i < 620; i++) {
        const fx = rnd() * W;
        const fy = rnd() * H;
        const fw = 22 + rnd() * 68;
        const fh = 10 + rnd() * 34;
        const ang = rnd() * Math.PI;
        const shade = Math.round(16 + rnd() * 44);
        const rVal = Math.round(38 + rnd() * 78);
        const bVal = Math.round(104 + rnd() * 48);
        ctx.save();
        ctx.translate(fx, fy);
        ctx.rotate(ang);
        ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 6})`;
        ctx.beginPath();
        ctx.moveTo(-fw * 0.5, -fh * 0.35);
        ctx.lineTo(fw * 0.35, -fh * 0.5);
        ctx.lineTo(fw * 0.52, fh * 0.25);
        ctx.lineTo(-fw * 0.32, fh * 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.035)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();

        rctx.save();
        rctx.translate(fx, fy);
        rctx.rotate(ang);
        rctx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
        rctx.fillRect(-fw * 0.45, -fh * 0.4, fw * 0.9, fh * 0.8);
        rctx.restore();

        bctx.save();
        bctx.translate(fx, fy);
        bctx.rotate(ang);
        bctx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
        bctx.fillRect(-fw * 0.45, -fh * 0.4, fw * 0.9, fh * 0.8);
        bctx.restore();
      }
    }

    // Subtle dark satin diagonal highlight & vignette for crisp legibility
    const vig = ctx.createLinearGradient(0, 0, W, H);
    vig.addColorStop(0, 'rgba(255,255,255,0.06)');
    vig.addColorStop(0.5, 'rgba(0,0,0,0.18)');
    vig.addColorStop(1, 'rgba(0,0,0,0.44)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);

    // Subtle anodized gunmetal chamfer frame + crisp top accent line
    ctx.strokeStyle = 'rgba(203,213,225,0.34)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(14, 14, W - 28, H - 28, 42);
    ctx.stroke();

    // Subtle diagonal machined accent stripe on lower-left/right corner
    ctx.strokeStyle = 'rgba(148,163,184,0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(72, 134);
    ctx.lineTo(232, 134);
    ctx.stroke();

    ctx.fillStyle = 'rgba(244,247,252,0.96)';
    ctx.font = '800 44px Inter, system-ui, sans-serif';
    ctx.fillText('AUREX', 72, 112);

    ctx.fillStyle = 'rgba(203,213,225,0.82)';
    ctx.font = '700 19px Inter, system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(isForge ? 'FORGED CARBON · 3K' : 'CARBON · 2×2 TWILL', W - 72, 102);
    ctx.textAlign = 'left';

    drawContactlessIcon(ctx, 212, 294, 30, 'rgba(226,232,240,0.68)');

    ctx.fillStyle = 'rgba(241,245,249,0.94)';
    ctx.font = '600 32px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(panText, 72, 468);

    ctx.fillStyle = 'rgba(203,213,225,0.78)';
    ctx.font = '600 20px Inter, system-ui, sans-serif';
    ctx.fillText(card.holderDefault, 72, 548);
    ctx.fillText(`EXP ${card.expiry}`, 375, 548);

    drawOverlappingRings(ctx, W - 126, H - 112, 40, 'stroke', 'rgba(226,232,240,0.82)');
  } else if (finish === 'tungsten-brushed' || finish === 'tungsten-dlc') {
    // Dedicated heavy machined brushed tungsten-carbide card (W-74)
    const isDlc = finish === 'tungsten-dlc';
    const bg = ctx.createLinearGradient(0, 0, W, H);
    if (isDlc) {
      bg.addColorStop(0, '#2c313b');
      bg.addColorStop(0.32, '#1f232b');
      bg.addColorStop(0.62, '#343a46');
      bg.addColorStop(1, '#1b1e25');
    } else {
      bg.addColorStop(0, '#4f5765');
      bg.addColorStop(0.3, '#3b414d');
      bg.addColorStop(0.58, '#5f6878');
      bg.addColorStop(0.84, '#414855');
      bg.addColorStop(1, '#525a68');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Dense directional horizontal CNC-brushed tungsten-carbide striations
    const rnd = mulberry32(isDlc ? 7402 : 7401);
    for (let y = 0; y < H; y += 1.5) {
      const a = 0.03 + rnd() * 0.055;
      ctx.fillStyle = rnd() > 0.48 ? `rgba(240,245,255,${a})` : `rgba(8,10,14,${a})`;
      ctx.fillRect(0, y, W, 1.2);
    }
    for (let i = 0; i < 650; i++) {
      const sx = rnd() * W;
      const sy = rnd() * H;
      const slen = 60 + rnd() * 260;
      ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.07)';
      ctx.fillRect(sx, sy, slen, 1.2);
    }

    rctx.fillStyle = isDlc ? '#525252' : '#424242';
    rctx.fillRect(0, 0, W, H);
    bctx.drawImage(getHorizontalBrushBump().image as HTMLCanvasElement, 0, 0, W, H);

    // Double laser-chamfered machined perimeter bevel rail
    ctx.strokeStyle = isDlc ? 'rgba(203,213,225,0.42)' : 'rgba(241,245,249,0.58)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(14, 14, W - 28, H - 28, 42);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(10,12,16,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(24, 24, W - 48, H - 48, 34);
    ctx.stroke();
    bctx.strokeStyle = '#d8d8d8';
    bctx.lineWidth = 6;
    bctx.beginPath();
    bctx.roundRect(14, 14, W - 28, H - 28, 42);
    bctx.stroke();

    // Recessed precision machined top-right elemental plate: W · 74 · 183.84
    const bx = W - 208;
    const by = 62;
    ctx.fillStyle = isDlc ? 'rgba(10,12,16,0.55)' : 'rgba(16,19,25,0.48)';
    ctx.beginPath();
    ctx.roundRect(bx, by, 142, 118, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(226,232,240,0.42)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(241,245,249,0.92)';
    ctx.font = '800 44px Inter, system-ui, sans-serif';
    ctx.fillText('W', bx + 18, by + 62);
    ctx.font = '600 18px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(203,213,225,0.78)';
    ctx.fillText('74', bx + 92, by + 38);
    ctx.font = '600 15px "JetBrains Mono", monospace';
    ctx.fillText('183.84 u', bx + 18, by + 98);

    // 4 subtle machined precision corner micro-bolts (hex sockets)
    const drawBolt = (px: number, py: number) => {
      ctx.fillStyle = 'rgba(15,18,24,0.68)';
      ctx.beginPath();
      ctx.arc(px, py, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(226,232,240,0.48)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      bctx.fillStyle = '#383838';
      bctx.beginPath();
      bctx.arc(px, py, 7, 0, Math.PI * 2);
      bctx.fill();
    };
    drawBolt(46, 46);
    drawBolt(W - 46, 46);
    drawBolt(46, H - 46);
    drawBolt(W - 46, H - 46);

    // Subtle crisp machined horizontal slot groove
    ctx.strokeStyle = 'rgba(226,232,240,0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(72, 412);
    ctx.lineTo(W - 72, 412);
    ctx.stroke();

    // Engraved dark-shadow + crisp bright AUREX lettering
    ctx.fillStyle = 'rgba(8,10,14,0.5)';
    ctx.font = '800 48px Inter, system-ui, sans-serif';
    ctx.fillText('AUREX', 74, 118);
    ctx.fillStyle = 'rgba(244,247,252,0.95)';
    ctx.fillText('AUREX', 72, 116);

    ctx.fillStyle = 'rgba(226,232,240,0.72)';
    ctx.font = '700 17px "JetBrains Mono", monospace';
    ctx.fillText('TUNGSTEN CARBIDE · 120 HZ', 72, 150);

    drawContactlessIcon(ctx, 212, 294, 30, 'rgba(226,232,240,0.68)');

    ctx.fillStyle = 'rgba(244,247,252,0.94)';
    ctx.font = '600 32px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(panText, 72, 474);

    ctx.fillStyle = 'rgba(214,222,234,0.8)';
    ctx.font = '600 20px Inter, system-ui, sans-serif';
    ctx.fillText(card.holderDefault, 72, 548);
    ctx.fillText(`EXP ${card.expiry}`, 375, 548);

    drawOverlappingRings(ctx, W - 126, H - 110, 40, 'stroke', 'rgba(241,245,249,0.86)');
  } else if (finish === 'jade-stone') {
    // Transparent metallic champagne-gold & crisp ivory lettering overlay over live translucent jade shader slab
    ctx.clearRect(0, 0, W, H);

    // Subtle delicate engraved gold hairline perimeter inset frame
    const frameGrad = ctx.createLinearGradient(0, 0, W, H);
    frameGrad.addColorStop(0, 'rgba(248,224,152,0.62)');
    frameGrad.addColorStop(0.5, 'rgba(220,255,240,0.34)');
    frameGrad.addColorStop(1, 'rgba(232,192,98,0.58)');
    ctx.strokeStyle = frameGrad;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(18, 18, W - 36, H - 36, 40);
    ctx.stroke();

    // Subtle traditional carved corner L-brackets in pale gold
    ctx.strokeStyle = 'rgba(248,226,158,0.65)';
    ctx.lineWidth = 3;
    const drawCorner = (x: number, y: number, sx: number, sy: number) => {
      ctx.beginPath();
      ctx.moveTo(x + sx * 30, y);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + sy * 30);
      ctx.stroke();
    };
    drawCorner(38, 38, 1, 1);
    drawCorner(W - 38, 38, -1, 1);
    drawCorner(38, H - 38, 1, -1);
    drawCorner(W - 38, H - 38, -1, -1);

    // Subtle shadow for crisp legibility over bright translucent jade veins
    ctx.shadowColor = 'rgba(2, 26, 16, 0.72)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 2;

    const inkGrad = ctx.createLinearGradient(72, 70, 320, 130);
    inkGrad.addColorStop(0, '#fffdf5');
    inkGrad.addColorStop(0.55, '#f6de9c');
    inkGrad.addColorStop(1, '#ffffff');
    ctx.fillStyle = inkGrad;
    ctx.font = '800 48px Inter, system-ui, sans-serif';
    ctx.fillText('AUREX', 74, 118);

    ctx.fillStyle = 'rgba(246,232,188,0.92)';
    ctx.font = '600 22px Inter, system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('IMPERIAL JADE', W - 74, 110);
    ctx.textAlign = 'left';

    drawContactlessIcon(ctx, 214, 294, 28, 'rgba(245,255,250,0.82)');

    ctx.fillStyle = 'rgba(250,255,252,0.96)';
    ctx.font = '600 32px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(revealed ? panRevealed : `•• ${card.last4}`, 74, 540);

    if (revealed) {
      ctx.font = '600 21px Inter, system-ui, sans-serif';
      ctx.fillStyle = 'rgba(240,255,246,0.88)';
      ctx.fillText(`EXP ${card.expiry}`, 74, 480);
    }

    drawOverlappingRings(ctx, W - 128, 526, 40, 'stroke', 'rgba(248,228,166,0.9)');
    ctx.shadowBlur = 0;

    const map = toTex(c, true);
    const set: PbrTextureSet = { map };
    textureCache.set(key, set);
    return set;
  } else if (finish === 'ember-glass') {
    // Ref #13: Dark smoked carbon prepaid card with fiery amber trim & **** 4784
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#181412');
    bg.addColorStop(0.55, '#0f0d0c');
    bg.addColorStop(1, '#1c120b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle smoked carbon cross-weave
    ctx.strokeStyle = 'rgba(255,255,255,0.032)';
    ctx.lineWidth = 2;
    for (let x = -H; x < W + H; x += 18) {
      ctx.beginPath();
      ctx.moveTo(x, 0); ctx.lineTo(x + H, H);
      ctx.stroke();
    }

    // Soft glowing warm ember bottom-edge halo
    const glow = ctx.createRadialGradient(W * 0.5, H * 1.05, 40, W * 0.5, H * 0.9, W * 0.72);
    glow.addColorStop(0, 'rgba(255,118,32,0.52)');
    glow.addColorStop(0.5, 'rgba(255,165,48,0.16)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Hairline amber border
    ctx.strokeStyle = 'rgba(255,148,56,0.45)';
    ctx.lineWidth = 4;
    ctx.strokeRect(20, 20, W - 40, H - 40);

    rctx.fillStyle = '#555555';
    rctx.fillRect(0, 0, W, H);

    ctx.fillStyle = 'rgba(255,244,232,0.92)';
    ctx.font = '700 40px Inter, system-ui, sans-serif';
    ctx.fillText('AUREX', 72, 110);

    ctx.fillStyle = '#fb923c';
    ctx.font = '700 20px Inter, system-ui, sans-serif';
    ctx.fillText('EMBER · MATCH ONLY', W - 308, 102);

    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = '500 36px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(revealed ? panRevealed : `****  ${card.last4}`, 72, 540);

    drawContactlessIcon(ctx, W - 110, 198, 28, 'rgba(255,188,120,0.68)');
    drawOverlappingRings(ctx, W - 130, 528, 38, 'frosted', 'rgba(255,255,255,0.34)');
  } else if (finish === 'jade-aurora') {
    // Ref #9: Transparent lettering overlay placed directly on top of the live GLSL aurora slab
    ctx.clearRect(0, 0, W, H);

    ctx.fillStyle = 'rgba(248,255,252,0.96)';
    ctx.font = '700 46px Inter, system-ui, sans-serif';
    ctx.fillText('AUREX', 74, 114);

    ctx.fillStyle = 'rgba(232,255,245,0.88)';
    ctx.font = '500 36px Inter, system-ui, sans-serif';
    ctx.fillText('Premier', W - 210, 112);

    drawContactlessIcon(ctx, 214, 294, 28, 'rgba(230,255,246,0.66)');

    ctx.fillStyle = 'rgba(242,255,250,0.94)';
    ctx.font = '600 34px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(revealed ? panRevealed : `•• ${card.last4}`, 74, 540);

    if (revealed) {
      ctx.font = '500 22px Inter, system-ui, sans-serif';
      ctx.fillStyle = 'rgba(210,255,238,0.8)';
      ctx.fillText(`EXP ${card.expiry}`, 74, 480);
    }

    drawOverlappingRings(ctx, W - 128, 528, 42, 'stroke', 'rgba(240,255,250,0.88)');

    const map = toTex(c, true);
    const set: PbrTextureSet = { map };
    textureCache.set(key, set);
    return set;
  } else if (finish === 'metal-silver' || finish === 'metal-gold' || finish === 'metal-rose') {
    // Ref #11: Conical radial-brushed anisotropic sunburst metal (3 finishes)
    const palette =
      finish === 'metal-silver'
        ? { c0: '#c7ccd4', c1: '#e6eaf0', c2: '#9da4af', ink: 'rgba(255,255,255,0.72)' }
        : finish === 'metal-gold'
          ? { c0: '#cfb565', c1: '#ebd892', c2: '#a88c3c', ink: 'rgba(255,250,235,0.72)' }
          : { c0: '#c8927c', c1: '#e6b8a6', c2: '#9f6b58', ink: 'rgba(255,244,238,0.74)' };

    // Subtle conical base gradient so even under diffuse light the bowtie shines
    const conic = ctx.createConicGradient(-0.35, W / 2, H / 2);
    conic.addColorStop(0, palette.c1);
    conic.addColorStop(0.18, palette.c2);
    conic.addColorStop(0.38, palette.c0);
    conic.addColorStop(0.5, palette.c1);
    conic.addColorStop(0.68, palette.c2);
    conic.addColorStop(0.86, palette.c0);
    conic.addColorStop(1, palette.c1);
    ctx.fillStyle = conic;
    ctx.fillRect(0, 0, W, H);

    // Fine concentric spun lathe rings
    const rnd = mulberry32(finish === 'metal-silver' ? 7 : finish === 'metal-gold' ? 19 : 31);
    for (let r = 6; r < W * 0.7; r += 2.2) {
      const a = 0.03 + rnd() * 0.05;
      ctx.strokeStyle = rnd() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(20,18,16,${a})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    rctx.fillStyle = '#484848';
    rctx.fillRect(0, 0, W, H);

    // Ultra-minimal frosted embossed wordmark & overlapping circles (exact Ref #11 aesthetic!)
    ctx.fillStyle = palette.ink;
    ctx.font = '700 50px Inter, system-ui, sans-serif';
    ctx.fillText('AUREX', 72, 114);

    ctx.fillStyle = palette.ink;
    ctx.font = '600 22px Inter, system-ui, sans-serif';
    ctx.fillText('METAL', W - 154, 106);

    if (revealed) {
      ctx.fillStyle = 'rgba(255,255,255,0.84)';
      ctx.font = '600 30px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillText(panRevealed, 72, 540);
    }

    drawOverlappingRings(ctx, W - 132, 526, 44, 'frosted', 'rgba(255,255,255,0.28)');
    bctx.drawImage(getConicalBrushBump().image as HTMLCanvasElement, 0, 0, W, H);
  } else if (finish === 'aurum-gold' || finish === 'aurum-carbon') {
    // Ref #10: Paired vertical brushed-gold & matte-black metal cards
    const isGold = finish === 'aurum-gold';
    const bg = ctx.createLinearGradient(0, 0, W, H);
    if (isGold) {
      bg.addColorStop(0, '#c7921e');
      bg.addColorStop(0.35, '#e6bd4e');
      bg.addColorStop(0.68, '#b98316');
      bg.addColorStop(1, '#d9ab38');
    } else {
      bg.addColorStop(0, '#17171a');
      bg.addColorStop(0.5, '#101013');
      bg.addColorStop(1, '#19191d');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle horizontal brushed metallic streaks
    const rnd = mulberry32(isGold ? 2400 : 2401);
    for (let y = 0; y < H; y += 2) {
      const a = isGold ? 0.04 + rnd() * 0.06 : 0.015 + rnd() * 0.025;
      ctx.fillStyle = rnd() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
      ctx.fillRect(0, y, W, 1.4);
    }

    rctx.fillStyle = isGold ? '#585858' : '#b8b8b8';
    rctx.fillRect(0, 0, W, H);
    bctx.drawImage(getHorizontalBrushBump().image as HTMLCanvasElement, 0, 0, W, H);

    // Signature corner chevron emblem top-left (gold-bronze on gold card, warm amber-orange on black card!)
    drawChevronCrest(ctx, 118, 128, 76, isGold ? '#4a3204' : '#f97316');
    drawChevronCrest(bctx, 118, 128, 76, '#b8b8b8');

    ctx.fillStyle = isGold ? 'rgba(58,38,4,0.88)' : 'rgba(240,242,246,0.9)';
    ctx.font = '700 34px Inter, system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('AUREX', W - 72, 136);
    ctx.textAlign = 'left';

    drawContactlessIcon(ctx, W - 110, 460, 30, isGold ? 'rgba(66,44,6,0.55)' : 'rgba(220,224,232,0.5)');

    // Minimal lower vertical typography
    ctx.fillStyle = isGold ? 'rgba(58,38,4,0.8)' : 'rgba(228,232,238,0.82)';
    ctx.font = '600 22px Inter, system-ui, sans-serif';
    ctx.fillText('AURUM VERTICAL', 76, H - 186);

    ctx.font = '600 28px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(revealed ? `4820 9104` : `••••  ••••`, 76, H - 134);
    ctx.fillText(revealed ? `2478 ${card.last4}` : `••••  ${card.last4}`, 76, H - 96);

    drawOverlappingRings(ctx, W - 122, H - 114, 34, 'stroke', isGold ? 'rgba(58,38,4,0.68)' : 'rgba(249,115,22,0.75)');
  } else {
    // Ref #12: apex-monolith — monochrome satin/gloss obsidian + crisp 4-petal star + silver hairline core
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#0a0b0d');
    bg.addColorStop(0.45, '#16181d');
    bg.addColorStop(0.55, '#0d0e11');
    bg.addColorStop(1, '#08090b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle diagonal satin/gloss split in roughness
    rctx.fillStyle = '#383838';
    rctx.fillRect(0, 0, W, H);
    rctx.fillStyle = '#181818';
    rctx.beginPath();
    rctx.moveTo(0, 0);
    rctx.lineTo(W * 0.62, 0);
    rctx.lineTo(W * 0.34, H);
    rctx.lineTo(0, H);
    rctx.closePath();
    rctx.fill();

    // Subtle crisp concentric halo etch around star
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, 168, 0, Math.PI * 2);
    ctx.stroke();

    // Iconic centered crisp 4-petal metallic star emblem
    const starGrad = ctx.createLinearGradient(W / 2 - 120, H / 2 - 120, W / 2 + 120, H / 2 + 120);
    starGrad.addColorStop(0, '#ffffff');
    starGrad.addColorStop(0.45, '#b8bec8');
    starGrad.addColorStop(1, '#f3f5f8');
    drawFourPetalStar(ctx, W / 2, H / 2, 128, starGrad);
    drawFourPetalStar(bctx, W / 2, H / 2, 128, '#e8e8e8');
    drawFourPetalStar(rctx, W / 2, H / 2, 128, '#101010');

    // Whisper-subtle micro-engraving
    ctx.fillStyle = 'rgba(220,225,234,0.48)';
    ctx.font = '600 22px Inter, system-ui, sans-serif';
    ctx.fillText('AUREX', 68, 96);
    ctx.textAlign = 'right';
    ctx.fillText('APEX · 0001', W - 68, H - 64);
    ctx.textAlign = 'left';

    if (revealed) {
      ctx.fillStyle = 'rgba(240,244,250,0.88)';
      ctx.font = '500 28px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillText(panRevealed, 68, H - 64);
    }

    // Hairline silver chamfer edge accent inside face
    ctx.strokeStyle = 'rgba(235,240,248,0.35)';
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 10, W - 20, H - 20);
  }

  const set: PbrTextureSet = {
    map: toTex(c, true),
    roughnessMap: toTex(rc, false),
    bumpMap: toTex(bc, false),
  };
  textureCache.set(key, set);
  return set;
}

/** Back of card with magstripe, CVV/signature strip, rights summary & assay hologram. */
export function getCardBackTexture(card: CardDef, finish: CardFinishId, revealed: boolean): THREE.CanvasTexture {
  const key = `card-b-${card.id}-${finish}-${revealed ? 'r' : 'm'}`;
  const hit = textureCache.get(key);
  if (hit) return hit.map;

  const isPortrait = card.orientation === 'portrait';
  const W = isPortrait ? 646 : 1024;
  const H = isPortrait ? 1024 : 646;
  const [c, ctx] = makeCanvas(W, H);

  const isGold = finish === 'aurum-gold' || finish === 'metal-gold';
  const isSilver = finish === 'metal-silver';
  const isRose = finish === 'metal-rose';
  const isJadeStone = finish === 'jade-stone';
  const isTungsten = finish === 'tungsten-brushed' || finish === 'tungsten-dlc';
  const isCarbon = finish === 'carbon-weave' || finish === 'carbon-forge';

  if (isJadeStone) {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(4, 24, 16, 0.36)';
    ctx.fillRect(0, 0, W, H);
  } else {
    const bgCol = isGold
      ? '#9e761e'
      : isSilver
        ? '#8d949f'
        : isRose
          ? '#946554'
          : isTungsten
            ? finish === 'tungsten-dlc' ? '#1f232b' : '#3a404c'
            : isCarbon
              ? '#111318'
              : '#0f1014';
    ctx.fillStyle = bgCol;
    ctx.fillRect(0, 0, W, H);
  }

  // Magnetic stripe
  ctx.fillStyle = isJadeStone ? 'rgba(4,16,11,0.82)' : '#060608';
  ctx.fillRect(0, isPortrait ? 92 : 68, W, isPortrait ? 96 : 104);

  const ink = isGold || isSilver || isRose ? 'rgba(20,16,10,0.84)' : 'rgba(224,228,236,0.86)';
  const muted = isGold || isSilver || isRose ? 'rgba(30,22,12,0.58)' : 'rgba(148,154,168,0.65)';

  // Signature + CVV strip
  const sy = isPortrait ? 250 : 228;
  ctx.fillStyle = 'rgba(240,242,246,0.88)';
  ctx.fillRect(68, sy, W - 260, 68);
  ctx.fillStyle = '#18181b';
  ctx.font = 'italic 600 28px Georgia, serif';
  ctx.fillText(card.holderDefault, 90, sy + 44);

  ctx.fillStyle = 'rgba(255,255,255,0.96)';
  ctx.fillRect(W - 180, sy, 112, 68);
  ctx.fillStyle = '#09090b';
  ctx.font = '700 28px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(revealed ? '842' : '•••', W - 154, sy + 44);

  ctx.fillStyle = muted;
  ctx.font = '600 18px Inter, system-ui, sans-serif';
  ctx.fillText('AUTHORIZED SIGNATURE', 68, sy - 10);
  ctx.fillText('CVV', W - 154, sy - 10);

  // Details
  const dy = sy + 130;
  ctx.fillStyle = ink;
  ctx.font = '600 26px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(revealed ? `4820  9104  ${card.last4.slice(0, 2)}78  ${card.last4}` : `••••  ••••  ••••  ${card.last4}`, 68, dy);

  ctx.fillStyle = muted;
  ctx.font = '600 20px Inter, system-ui, sans-serif';
  ctx.fillText(`TIER: ${card.tierLabel}   ·   EXP: ${card.expiry}`, 68, dy + 44);
  ctx.fillText(`RIGHTS: ${card.rights.length}/${ALL_PURCHASE_RIGHTS.length}   ·   ${card.serverTier.toUpperCase()}`, 68, dy + 78);
  ctx.fillText('AUREX FIXED-RATE RESERVE · ISSUED FOR VIRTUAL PLAY', 68, H - 64);

  // Iridescent foil security square
  const holo = ctx.createLinearGradient(W - 190, H - 180, W - 70, H - 90);
  holo.addColorStop(0, '#67e8f9');
  holo.addColorStop(0.35, '#a7f3d0');
  holo.addColorStop(0.7, '#fde68a');
  holo.addColorStop(1, '#f0abfc');
  ctx.fillStyle = holo;
  ctx.fillRect(W - 190, H - 165, 120, 74);

  const map = toTex(c, true);
  textureCache.set(key, { map });
  return map;
}

/**
 * Ref #3: Antique brass/gold square-hole Pixel Coin (obverse & reverse).
 */
export function getSquareCoinTextures(side: 'front' | 'back'): PbrTextureSet {
  const key = `sqcoin-${side}`;
  const hit = textureCache.get(key);
  if (hit) return hit;

  const S = 512;
  const cx = S / 2;
  const cy = S / 2;
  const [c, ctx] = makeCanvas(S, S);
  const [bc, bctx] = makeCanvas(S, S);
  const [rc, rctx] = makeCanvas(S, S);

  // Antique warm brass/gold field
  const grad = ctx.createRadialGradient(cx - 40, cy - 40, 30, cx, cy, S * 0.5);
  grad.addColorStop(0, '#d8b460');
  grad.addColorStop(0.65, '#b68e3b');
  grad.addColorStop(1, '#8c6924');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  rctx.fillStyle = '#a6a6a6';
  rctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#686868';
  bctx.fillRect(0, 0, S, S);

  // Stippled sand-blasted matte recessed field
  const rnd = mulberry32(side === 'front' ? 303 : 304);
  for (let i = 0; i < 6000; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 90 + rnd() * 124;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    const dark = rnd() > 0.45;
    ctx.fillStyle = dark ? 'rgba(62,42,8,0.22)' : 'rgba(255,232,165,0.16)';
    ctx.fillRect(x, y, 2.2, 2.2);
    bctx.fillStyle = dark ? '#525252' : '#808080';
    bctx.fillRect(x, y, 2.2, 2.2);
  }

  // Raised brushed outer rim
  const drawRing = (t: CanvasRenderingContext2D, r: number, lw: number, stroke: string) => {
    t.strokeStyle = stroke;
    t.lineWidth = lw;
    t.beginPath();
    t.arc(cx, cy, r, 0, Math.PI * 2);
    t.stroke();
  };
  drawRing(ctx, 234, 42, '#e3c372');
  drawRing(ctx, 212, 4, '#6e4e14');
  drawRing(bctx, 234, 42, '#e8e8e8');
  drawRing(rctx, 234, 42, '#4c4c4c');

  // Raised square collar framing the central hole
  const sq = 166;
  ctx.strokeStyle = '#e6c879';
  ctx.lineWidth = 18;
  ctx.strokeRect(cx - sq / 2, cy - sq / 2, sq, sq);
  ctx.strokeStyle = '#6c4d14';
  ctx.lineWidth = 3;
  ctx.strokeRect(cx - sq / 2 - 10, cy - sq / 2 - 10, sq + 20, sq + 20);
  bctx.strokeStyle = '#e4e4e4';
  bctx.lineWidth = 18;
  bctx.strokeRect(cx - sq / 2, cy - sq / 2, sq, sq);
  rctx.strokeStyle = '#4e4e4e';
  rctx.lineWidth = 18;
  rctx.strokeRect(cx - sq / 2, cy - sq / 2, sq, sq);

  if (side === 'front') {
    // 4 crisp stylized cardinal geometric mint glyphs (top, right, bottom, left)
    const drawGlyph = (t: CanvasRenderingContext2D, gx: number, gy: number, idx: number, col: string) => {
      t.save();
      t.translate(gx, gy);
      t.strokeStyle = col;
      t.lineWidth = 10;
      t.lineCap = 'square';
      t.lineJoin = 'miter';
      if (idx === 0) {
        // Pixel 'P' geometric seal
        t.strokeRect(-22, -22, 44, 24);
        t.beginPath(); t.moveTo(-22, 2); t.lineTo(-22, 26); t.moveTo(-4, 14); t.lineTo(22, 14); t.stroke();
      } else if (idx === 1) {
        // Diamond cross seal
        t.beginPath(); t.moveTo(0, -26); t.lineTo(24, 0); t.lineTo(0, 26); t.lineTo(-24, 0); t.closePath(); t.stroke();
        t.beginPath(); t.moveTo(-10, 0); t.lineTo(10, 0); t.stroke();
      } else if (idx === 2) {
        // Stepped base glyph
        t.beginPath(); t.moveTo(-26, -16); t.lineTo(26, -16); t.moveTo(-16, 4); t.lineTo(16, 4); t.moveTo(0, -24); t.lineTo(0, 26); t.stroke();
      } else {
        // Twin gate glyph
        t.beginPath(); t.moveTo(-22, 24); t.lineTo(-22, -20); t.lineTo(22, -20); t.lineTo(22, 24); t.moveTo(0, -20); t.lineTo(0, 24); t.stroke();
      }
      t.restore();
    };
    const positions: [number, number][] = [[cx, 108], [S - 108, cy], [cx, S - 108], [108, cy]];
    positions.forEach(([px, py], i) => {
      drawGlyph(ctx, px + 2, py + 2, i, 'rgba(62,42,8,0.55)');
      drawGlyph(ctx, px, py, i, '#f0d78c');
      drawGlyph(bctx, px, py, i, '#f2f2f2');
      drawGlyph(rctx, px, py, i, '#383838');
    });
  } else {
    // Reverse: twin flowing dragon-crested circular arc reliefs around square bore
    const drawArc = (t: CanvasRenderingContext2D, col: string, lw: number) => {
      t.strokeStyle = col;
      t.lineWidth = lw;
      t.lineCap = 'round';
      for (const baseA of [0, Math.PI]) {
        t.beginPath();
        t.arc(cx, cy, 152, baseA - 1.15, baseA + 1.05);
        t.stroke();
        t.beginPath();
        t.arc(cx, cy, 174, baseA - 0.72, baseA + 0.65);
        t.stroke();
      }
    };
    drawArc(ctx, 'rgba(62,42,8,0.55)', 18);
    drawArc(ctx, '#ecd084', 12);
    drawArc(bctx, '#ececec', 16);
    drawArc(rctx, '#3e3e3e', 16);
  }

  const set: PbrTextureSet = {
    map: toTex(c, true),
    bumpMap: toTex(bc, false),
    roughnessMap: toTex(rc, false),
  };
  textureCache.set(key, set);
  return set;
}

/**
 * Ref #7: Precision-milled 24K Gold Mint & Platinum Mint proof bullion coin.
 */
export function getProofCoinTextures(variant: 'gold' | 'platinum'): PbrTextureSet {
  const key = `proof-${variant}`;
  const hit = textureCache.get(key);
  if (hit) return hit;

  const S = 512;
  const cx = S / 2;
  const cy = S / 2;
  const [c, ctx] = makeCanvas(S, S);
  const [bc, bctx] = makeCanvas(S, S);
  const [rc, rctx] = makeCanvas(S, S);

  const isGold = variant === 'gold';
  const conic = ctx.createConicGradient(0.4, cx, cy);
  if (isGold) {
    conic.addColorStop(0, '#f3d26c');
    conic.addColorStop(0.25, '#c49222');
    conic.addColorStop(0.5, '#fae08a');
    conic.addColorStop(0.75, '#b88318');
    conic.addColorStop(1, '#f3d26c');
  } else {
    conic.addColorStop(0, '#eef2f6');
    conic.addColorStop(0.25, '#a8b0bc');
    conic.addColorStop(0.5, '#ffffff');
    conic.addColorStop(0.75, '#9ea7b4');
    conic.addColorStop(1, '#eef2f6');
  }
  ctx.fillStyle = conic;
  ctx.fillRect(0, 0, S, S);

  // Fine radial brushed lines
  const rnd = mulberry32(isGold ? 701 : 702);
  for (let i = 0; i < 420; i++) {
    const a = (i / 420) * Math.PI * 2;
    ctx.strokeStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(20,16,8,0.08)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * 248, cy + Math.sin(a) * 248);
    ctx.stroke();
  }

  rctx.fillStyle = '#5c5c5c';
  rctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#787878';
  bctx.fillRect(0, 0, S, S);

  // Stepped mirror rim rings
  ctx.strokeStyle = isGold ? '#ffe79a' : '#ffffff';
  ctx.lineWidth = 22;
  ctx.beginPath(); ctx.arc(cx, cy, 240, 0, Math.PI * 2); ctx.stroke();
  rctx.strokeStyle = '#181818';
  rctx.lineWidth = 22;
  rctx.beginPath(); rctx.arc(cx, cy, 240, 0, Math.PI * 2); rctx.stroke();
  bctx.strokeStyle = '#e8e8e8';
  bctx.lineWidth = 22;
  bctx.beginPath(); bctx.arc(cx, cy, 240, 0, Math.PI * 2); bctx.stroke();

  // Signature subtle crimson micro-groove ring on 24K Gold (ice-blue on Platinum) — Ref #7!
  ctx.strokeStyle = isGold ? '#8f1d1d' : '#2563eb';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(cx, cy, 212, 0, Math.PI * 2); ctx.stroke();
  bctx.strokeStyle = '#202020';
  bctx.lineWidth = 4;
  bctx.beginPath(); bctx.arc(cx, cy, 212, 0, Math.PI * 2); bctx.stroke();

  // Inner stepped ring
  ctx.strokeStyle = isGold ? '#7a540b' : '#4b5563';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, 174, 0, Math.PI * 2); ctx.stroke();

  // Raised bold angular architectural chevron emblem centered
  const drawEmblem = (t: CanvasRenderingContext2D, col: string) => {
    t.fillStyle = col;
    t.beginPath();
    t.moveTo(cx, cy - 102);
    t.lineTo(cx + 88, cy + 16);
    t.lineTo(cx + 52, cy + 16);
    t.lineTo(cx, cy - 52);
    t.lineTo(cx - 52, cy + 16);
    t.lineTo(cx - 88, cy + 16);
    t.closePath();
    t.fill();

    t.beginPath();
    t.moveTo(cx, cy - 2);
    t.lineTo(cx + 58, cy + 78);
    t.lineTo(cx + 24, cy + 78);
    t.lineTo(cx, cy + 44);
    t.lineTo(cx - 24, cy + 78);
    t.lineTo(cx - 58, cy + 78);
    t.closePath();
    t.fill();
  };
  drawEmblem(ctx, isGold ? 'rgba(82,54,4,0.45)' : 'rgba(30,36,44,0.4)');
  ctx.save(); ctx.translate(-2, -2); drawEmblem(ctx, isGold ? '#fff0b2' : '#ffffff'); ctx.restore();
  drawEmblem(bctx, '#f8f8f8');
  drawEmblem(rctx, '#141414');

  // Curved engraved micro-text around outer channel
  const drawArcText = (text: string, radius: number, startAngle: number, flip = false) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = isGold ? 'rgba(72,48,6,0.88)' : 'rgba(38,44,54,0.86)';
    ctx.font = '700 20px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const step = (flip ? -1 : 1) * 0.118;
    const total = step * (text.length - 1);
    for (let i = 0; i < text.length; i++) {
      const a = startAngle - total / 2 + i * step;
      ctx.save();
      ctx.rotate(a);
      ctx.translate(0, flip ? radius : -radius);
      ctx.fillText(text[i], 0, 0);
      ctx.restore();
    }
    ctx.restore();
  };
  drawArcText(isGold ? 'AUREX 24K GOLD' : 'AUREX PLATINUM', 193, 0, false);
  drawArcText(isGold ? '999.9 · 100 PXC' : '999.5 · 50 PXC', 193, 0, true);

  const set: PbrTextureSet = {
    map: toTex(c, true),
    bumpMap: toTex(bc, false),
    roughnessMap: toTex(rc, false),
  };
  textureCache.set(key, set);
  return set;
}

/**
 * Ref #6: Prismatic holographic iridescent pearl-gold Opal Prism master coin.
 */
export function getPrismCoinTextures(): PbrTextureSet {
  const key = 'prism-coin';
  const hit = textureCache.get(key);
  if (hit) return hit;

  const S = 512;
  const cx = S / 2;
  const cy = S / 2;
  const [c, ctx] = makeCanvas(S, S);
  const [bc, bctx] = makeCanvas(S, S);
  const [ic, ictx] = makeCanvas(S, S);

  // Dark mirror holographic rainbow center disc
  const holo = ctx.createLinearGradient(0, 0, S, S);
  holo.addColorStop(0, '#1e293b');
  holo.addColorStop(0.22, '#134e4a');
  holo.addColorStop(0.45, '#3b0764');
  holo.addColorStop(0.68, '#1e3a8a');
  holo.addColorStop(0.88, '#4c1d95');
  holo.addColorStop(1, '#111827');
  ctx.fillStyle = holo;
  ctx.fillRect(0, 0, S, S);

  // Iridescence thickness diagonal wave map (drives thin-film rainbow dispersion!)
  const iGrad = ictx.createLinearGradient(0, 0, S, S);
  iGrad.addColorStop(0, '#202020');
  iGrad.addColorStop(0.25, '#a8a8a8');
  iGrad.addColorStop(0.5, '#f4f4f4');
  iGrad.addColorStop(0.75, '#686868');
  iGrad.addColorStop(1, '#d8d8d8');
  ictx.fillStyle = iGrad;
  ictx.fillRect(0, 0, S, S);

  // Fine radial holographic diffraction lines
  for (let i = 0; i < 360; i++) {
    const a = (i / 360) * Math.PI * 2;
    ctx.strokeStyle = `hsla(${(i * 2) % 360}, 85%, 72%, 0.14)`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * 195, cy + Math.sin(a) * 195);
    ctx.stroke();
  }

  bctx.fillStyle = '#707070';
  bctx.fillRect(0, 0, S, S);

  // Beveled hexagonal inner ring + monogram
  const drawHex = (t: CanvasRenderingContext2D, r: number, col: string, lw: number) => {
    t.strokeStyle = col;
    t.lineWidth = lw;
    t.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 - Math.PI / 6;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) t.moveTo(x, y);
      else t.lineTo(x, y);
    }
    t.closePath();
    t.stroke();
  };
  drawHex(ctx, 118, '#f0d894', 10);
  drawHex(ctx, 88, 'rgba(186,230,253,0.75)', 4);
  drawHex(bctx, 118, '#f0f0f0', 12);

  // Center stylized prism 'O' / diamond monogram
  ctx.fillStyle = '#fde68a';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 64);
  ctx.lineTo(cx + 48, cy);
  ctx.lineTo(cx, cy + 64);
  ctx.lineTo(cx - 48, cy);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 30);
  ctx.lineTo(cx + 22, cy);
  ctx.lineTo(cx, cy + 30);
  ctx.lineTo(cx - 22, cy);
  ctx.closePath();
  ctx.fill();

  bctx.fillStyle = '#ffffff';
  bctx.beginPath();
  bctx.moveTo(cx, cy - 64);
  bctx.lineTo(cx + 48, cy);
  bctx.lineTo(cx, cy + 64);
  bctx.lineTo(cx - 48, cy);
  bctx.closePath();
  bctx.fill();

  // Satin champagne-gold outer bezel
  ctx.strokeStyle = '#e5c675';
  ctx.lineWidth = 66;
  ctx.beginPath(); ctx.arc(cx, cy, 224, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#785a18';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, 190, 0, Math.PI * 2); ctx.stroke();

  bctx.strokeStyle = '#d8d8d8';
  bctx.lineWidth = 66;
  bctx.beginPath(); bctx.arc(cx, cy, 224, 0, Math.PI * 2); bctx.stroke();

  const set: PbrTextureSet = {
    map: toTex(c, true),
    bumpMap: toTex(bc, false),
    iridescenceThicknessMap: toTex(ic, false),
  };
  textureCache.set(key, set);
  return set;
}

/**
 * Ref #4: Vertical 24K Gold Foil Note / Bullion Bar (plus Silver, Rose, Platinum, Copper bars).
 * Intricate sacred-geometry radiating guilloché, central hexagon + dark triangle core,
 * vertical elemental spec column, and bold denomination (500 for Gold!).
 */
export function getFoilBarTextures(currencyId: CurrencyId, side: 'front' | 'back'): PbrTextureSet {
  const key = `bar-${currencyId}-${side}`;
  const hit = textureCache.get(key);
  if (hit) return hit;

  const W = 512;
  const H = 1024;
  const [c, ctx] = makeCanvas(W, H);
  const [bc, bctx] = makeCanvas(W, H);
  const [rc, rctx] = makeCanvas(W, H);

  const meta: Record<string, { hi: string; mid: string; lo: string; ink: string; sym: string; num: string; mass: string; denom: string; pure: string }> = {
    GDM: { hi: '#fae084', mid: '#d4a12a', lo: '#93680e', ink: '#3b2602', sym: 'AU', num: '79', mass: '196.97', denom: '500', pure: '999.9 FINE · 24K' },
    PTM: { hi: '#f4f7fb', mid: '#bcc4cf', lo: '#7d8694', ink: '#1e242c', sym: 'PT', num: '78', mass: '195.08', denom: '500', pure: '999.5 FINE · PT' },
    RSM: { hi: '#f3cab8', mid: '#c68f78', lo: '#8c5a46', ink: '#361d14', sym: 'AR', num: '29/79', mass: 'ALLOY', denom: '250', pure: '750 ROSE ALLOY' },
    SVM: { hi: '#eef2f6', mid: '#b9c1cc', lo: '#78808c', ink: '#1f252e', sym: 'AG', num: '47', mass: '107.87', denom: '100', pure: '999.9 FINE · AG' },
    CPM: { hi: '#eba68c', mid: '#be7258', lo: '#7c412d', ink: '#2e140b', sym: 'CU', num: '29', mass: '63.55', denom: '50', pure: '999.0 FINE · CU' },
  };
  const m = meta[currencyId] || meta.GDM;

  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, m.mid);
  bg.addColorStop(0.28, m.hi);
  bg.addColorStop(0.55, m.mid);
  bg.addColorStop(0.82, m.hi);
  bg.addColorStop(1, m.lo);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  rctx.fillStyle = '#424242';
  rctx.fillRect(0, 0, W, H);
  bctx.fillStyle = '#787878';
  bctx.fillRect(0, 0, W, H);

  // Double engraved precision border
  ctx.strokeStyle = m.ink;
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 20, W - 40, H - 40);
  ctx.lineWidth = 1.6;
  ctx.strokeRect(32, 32, W - 64, H - 64);

  const cx = W / 2;
  const cy = H * 0.44;

  if (side === 'front') {
    // Radiating sacred-geometry sunburst guilloché rays
    ctx.save();
    ctx.beginPath();
    ctx.rect(36, 36, W - 72, H - 72);
    ctx.clip();

    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.24)' : 'rgba(30,18,2,0.16)';
      ctx.lineWidth = i % 4 === 0 ? 2.2 : 1.0;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * 680, cy + Math.sin(a) * 680);
      ctx.stroke();

      bctx.strokeStyle = i % 2 === 0 ? '#a8a8a8' : '#585858';
      bctx.lineWidth = 1.2;
      bctx.beginPath();
      bctx.moveTo(cx, cy);
      bctx.lineTo(cx + Math.cos(a) * 680, cy + Math.sin(a) * 680);
      bctx.stroke();
    }

    // Concentric geometric guilloché rings & rosettes
    for (let r = 80; r <= 340; r += 34) {
      ctx.strokeStyle = r % 68 === 0 ? 'rgba(35,22,2,0.28)' : 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Outer nested hexagonal sacred polyhedron
    const drawPoly = (t: CanvasRenderingContext2D, r: number, sides: number, rot: number, col: string, lw: number) => {
      t.strokeStyle = col;
      t.lineWidth = lw;
      t.beginPath();
      for (let i = 0; i < sides; i++) {
        const a = (i * Math.PI * 2) / sides + rot;
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        if (i === 0) t.moveTo(x, y);
        else t.lineTo(x, y);
      }
      t.closePath();
      t.stroke();
    };
    drawPoly(ctx, 186, 6, -Math.PI / 2, m.ink, 4);
    drawPoly(ctx, 162, 6, -Math.PI / 2, m.hi, 3);
    drawPoly(ctx, 134, 6, 0, m.ink, 2.5);
    drawPoly(ctx, 162, 3, -Math.PI / 2, m.ink, 2.2);
    drawPoly(ctx, 162, 3, Math.PI / 2, m.ink, 2.2);

    drawPoly(bctx, 186, 6, -Math.PI / 2, '#f0f0f0', 5);
    drawPoly(bctx, 134, 6, 0, '#e4e4e4', 4);

    // Central dark obsidian triangle core (iconic Ref #4 focal point!)
    ctx.fillStyle = '#0d0c0a';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 86);
    ctx.lineTo(cx + 76, cy + 50);
    ctx.lineTo(cx - 76, cy + 50);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = m.hi;
    ctx.lineWidth = 4;
    ctx.stroke();

    // Inner bright triangle star
    ctx.strokeStyle = m.hi;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy + 28);
    ctx.lineTo(cx + 28, cy - 22);
    ctx.lineTo(cx - 28, cy - 22);
    ctx.closePath();
    ctx.stroke();

    ctx.restore();

    // Top header band
    ctx.fillStyle = m.ink;
    ctx.font = '800 32px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('AUREX RESERVE', cx, 98);
    ctx.font = '600 18px Inter, system-ui, sans-serif';
    ctx.fillText(m.pure, cx, 130);

    // Crisp left vertical elemental spec column
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(20,14,4,0.86)';
    ctx.fillRect(52, H - 300, 124, 210);
    ctx.fillStyle = m.hi;
    ctx.font = '800 44px Inter, system-ui, sans-serif';
    ctx.fillText(m.sym, 72, H - 238);
    ctx.font = '600 20px "JetBrains Mono", monospace';
    ctx.fillText(`NO. ${m.num}`, 72, H - 196);
    ctx.fillText(m.mass, 72, H - 166);
    ctx.font = '600 15px Inter, system-ui, sans-serif';
    ctx.fillText('ASSAYED', 72, H - 126);
    ctx.fillText('2026', 72, H - 106);

    // Bold denomination bottom-right (e.g. "500")
    ctx.textAlign = 'right';
    ctx.fillStyle = m.ink;
    ctx.font = '900 112px Inter, system-ui, sans-serif';
    ctx.fillText(m.denom, W - 52, H - 168);
    ctx.font = '700 24px Inter, system-ui, sans-serif';
    ctx.fillText('PIXEL COIN EQ.', W - 54, H - 124);
    ctx.font = '600 18px "JetBrains Mono", monospace';
    ctx.fillText(`SN·AX-${currencyId}-0042`, W - 54, H - 94);
    ctx.textAlign = 'left';
  } else {
    // Matte lattice reverse with central assay box
    rctx.fillStyle = '#7c7c7c';
    rctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(28,18,4,0.22)';
    ctx.lineWidth = 2;
    for (let i = -H; i < W + H; i += 24) {
      ctx.beginPath(); ctx.moveTo(i, 36); ctx.lineTo(i + H, H - 36); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(i, H - 36); ctx.lineTo(i + H, 36); ctx.stroke();
    }
    ctx.fillStyle = '#12100d';
    ctx.fillRect(96, H / 2 - 140, W - 192, 280);
    ctx.strokeStyle = m.hi;
    ctx.lineWidth = 4;
    ctx.strokeRect(96, H / 2 - 140, W - 192, 280);
    ctx.fillStyle = m.hi;
    ctx.textAlign = 'center';
    ctx.font = '800 32px Inter, system-ui, sans-serif';
    ctx.fillText('ASSAY CERT', cx, H / 2 - 64);
    ctx.font = '600 20px "JetBrains Mono", monospace';
    ctx.fillText(m.pure, cx, H / 2 - 16);
    ctx.fillText(`${CURRENCY_MAP[currencyId].barBundleSize ?? 5} × ${currencyId} = ${m.denom} PXC`, cx, H / 2 + 24);
    ctx.fillText('FIXED RESERVE', cx, H / 2 + 68);
    ctx.fillText('VERIFIED · 2026', cx, H / 2 + 104);
    ctx.textAlign = 'left';
  }

  const set: PbrTextureSet = {
    map: toTex(c, true),
    bumpMap: toTex(bc, false),
    roughnessMap: toTex(rc, false),
  };
  textureCache.set(key, set);
  return set;
}

/**
 * Ref #5: Beveled elongated hexagonal brushed-metal token (Copper / Silver / Rose-Champagne).
 */
export function getHexTokenTextures(currencyId: CurrencyId): PbrTextureSet {
  const key = `hex-${currencyId}`;
  const hit = textureCache.get(key);
  if (hit) return hit;

  const S = 512;
  const cx = S / 2;
  const cy = S / 2;
  const [c, ctx] = makeCanvas(S, S);
  const [bc, bctx] = makeCanvas(S, S);
  const [rc, rctx] = makeCanvas(S, S);

  const pal =
    currencyId === 'CPM'
      ? { hi: '#e39a82', mid: '#ba7058', lo: '#7d4330', ink: '#462115' }
      : currencyId === 'SVM'
        ? { hi: '#edf1f6', mid: '#b7c0cc', lo: '#7a838f', ink: '#2d333c' }
        : { hi: '#efd2b0', mid: '#cbb08c', lo: '#8c7455', ink: '#42331f' };

  const bg = ctx.createLinearGradient(0, 0, S, S);
  bg.addColorStop(0, pal.hi);
  bg.addColorStop(0.5, pal.mid);
  bg.addColorStop(1, pal.lo);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, S, S);

  // Diagonal brushed grain
  const rnd = mulberry32(currencyId.charCodeAt(0) * 97);
  for (let i = 0; i < 600; i++) {
    const y = rnd() * S;
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(0, y, S, 1.5);
  }

  rctx.fillStyle = '#5c5c5c';
  rctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#6c6c6c';
  bctx.fillRect(0, 0, S, S);

  // Stepped elongated hex border
  const drawHex = (t: CanvasRenderingContext2D, rx: number, ry: number, col: string, lw: number) => {
    t.strokeStyle = col;
    t.lineWidth = lw;
    t.beginPath();
    const pts: [number, number][] = [
      [cx - rx * 0.54, cy - ry],
      [cx + rx * 0.54, cy - ry],
      [cx + rx, cy],
      [cx + rx * 0.54, cy + ry],
      [cx - rx * 0.54, cy + ry],
      [cx - rx, cy],
    ];
    pts.forEach(([x, y], i) => (i === 0 ? t.moveTo(x, y) : t.lineTo(x, y)));
    t.closePath();
    t.stroke();
  };

  drawHex(ctx, 214, 178, pal.hi, 18);
  drawHex(ctx, 194, 160, pal.ink, 5);
  drawHex(ctx, 172, 140, pal.hi, 3);
  drawHex(bctx, 214, 178, '#f0f0f0', 22);
  drawHex(rctx, 214, 178, '#282828', 20);

  // Signature raised pillar-and-ring emblem (Ref #5!)
  const drawPillar = (t: CanvasRenderingContext2D, col: string) => {
    t.fillStyle = col;
    t.fillRect(cx - 58, cy - 62, 18, 124);
    t.fillRect(cx - 9, cy - 78, 18, 156);
    t.fillRect(cx + 40, cy - 62, 18, 124);
    t.strokeStyle = col;
    t.lineWidth = 14;
    t.beginPath();
    t.arc(cx, cy, 44, 0, Math.PI * 2);
    t.stroke();
  };
  drawPillar(ctx, 'rgba(20,12,8,0.42)');
  ctx.save(); ctx.translate(-3, -3); drawPillar(ctx, pal.hi); ctx.restore();
  drawPillar(bctx, '#ffffff');
  drawPillar(rctx, '#1e1e1e');

  const set: PbrTextureSet = {
    map: toTex(c, true),
    bumpMap: toTex(bc, false),
    roughnessMap: toTex(rc, false),
  };
  textureCache.set(key, set);
  return set;
}

/** Shared 6-vertex rounded elongated hexagonal silhouette matching the reference hex coin (normalized to [-1..1]). */
export const SCI_FI_HEX_NORM: readonly [number, number][] = [
  [-0.30, 0.98],
  [0.52, 0.98],
  [1.00, 0.34],
  [0.30, -0.98],
  [-0.52, -0.98],
  [-1.00, -0.34],
];

function traceNormHexCanvas(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  cornerR: number
) {
  const pts = SCI_FI_HEX_NORM.map(([x, y]) => [cx + x * rx, cy - y * ry] as [number, number]);
  const n = pts.length;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const prev = pts[(i + n - 1) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];
    const v1x = prev[0] - curr[0];
    const v1y = prev[1] - curr[1];
    const l1 = Math.hypot(v1x, v1y) || 1;
    const v2x = next[0] - curr[0];
    const v2y = next[1] - curr[1];
    const l2 = Math.hypot(v2x, v2y) || 1;
    const p1x = curr[0] + (v1x / l1) * cornerR;
    const p1y = curr[1] + (v1y / l1) * cornerR;
    const p2x = curr[0] + (v2x / l2) * cornerR;
    const p2y = curr[1] + (v2y / l2) * cornerR;
    if (i === 0) ctx.moveTo(p1x, p1y);
    else ctx.lineTo(p1x, p1y);
    ctx.quadraticCurveTo(curr[0], curr[1], p2x, p2y);
  }
  ctx.closePath();
}

/**
 * Detail relief map for the carved translucent Jade Coin (JDC — round pierced bi-disc).
 * R = relief height / thinness (255 = high/bright), G = frosted roughness (0 = gloss, 220 = satin), B = recessed mask.
 */
export function getJadeCoinDetailMap(side: 'front' | 'back'): THREE.CanvasTexture {
  const key = `jade-coin-detail-${side}`;
  const hit = textureCache.get(key);
  if (hit) return hit.map;

  const S = 512;
  const cx = S / 2;
  const cy = S / 2;
  const [c, ctx] = makeCanvas(S, S);

  // Mid-low softly frosted recessed field
  ctx.fillStyle = 'rgb(96, 175, 195)';
  ctx.fillRect(0, 0, S, S);

  // Subtle carved radial satin texture on recessed field
  const rnd = mulberry32(side === 'front' ? 911 : 912);
  for (let i = 0; i < 4200; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 88 + rnd() * 124;
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(130,190,200,0.22)' : 'rgba(72,150,180,0.22)';
    ctx.fillRect(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 2, 2);
  }

  // Polished raised outer rim (glossy, bright thinness catch)
  ctx.strokeStyle = 'rgb(238, 18, 0)';
  ctx.lineWidth = 44;
  ctx.beginPath();
  ctx.arc(cx, cy, 232, 0, Math.PI * 2);
  ctx.stroke();

  // Deep thin recessed channel just inside outer rim
  ctx.strokeStyle = 'rgb(34, 210, 235)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(cx, cy, 206, 0, Math.PI * 2);
  ctx.stroke();

  // Thin crisp inner raised pearl ring
  ctx.strokeStyle = 'rgb(218, 28, 0)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, 192, 0, Math.PI * 2);
  ctx.stroke();

  // Polished raised square collar framing the central square bore
  const sq = 164;
  ctx.strokeStyle = 'rgb(240, 18, 0)';
  ctx.lineWidth = 20;
  ctx.strokeRect(cx - sq / 2, cy - sq / 2, sq, sq);
  ctx.strokeStyle = 'rgb(38, 200, 225)';
  ctx.lineWidth = 5;
  ctx.strokeRect(cx - sq / 2 - 12, cy - sq / 2 - 12, sq + 24, sq + 24);

  if (side === 'front') {
    // 4 crisp carved cardinal geometric jade seals
    const drawSeal = (gx: number, gy: number, idx: number) => {
      ctx.save();
      ctx.translate(gx, gy);
      ctx.strokeStyle = 'rgb(248, 12, 0)';
      ctx.lineWidth = 10;
      ctx.lineCap = 'square';
      ctx.lineJoin = 'miter';
      if (idx === 0) {
        ctx.beginPath();
        ctx.moveTo(-22, -14); ctx.lineTo(0, -28); ctx.lineTo(22, -14);
        ctx.moveTo(-18, 8); ctx.lineTo(18, 8);
        ctx.moveTo(0, -26); ctx.lineTo(0, 24);
        ctx.stroke();
      } else if (idx === 1) {
        ctx.strokeRect(-20, -20, 40, 40);
        ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(8, 0); ctx.moveTo(0, -8); ctx.lineTo(0, 8); ctx.stroke();
      } else if (idx === 2) {
        ctx.beginPath();
        ctx.moveTo(-22, -18); ctx.lineTo(22, -18);
        ctx.moveTo(-14, 0); ctx.lineTo(14, 0);
        ctx.moveTo(-24, 18); ctx.lineTo(24, 18);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, 20, 0, Math.PI * 2);
        ctx.moveTo(0, -20); ctx.lineTo(0, 20);
        ctx.stroke();
      }
      ctx.restore();
    };
    drawSeal(cx, 114, 0);
    drawSeal(S - 114, cy, 1);
    drawSeal(cx, S - 114, 2);
    drawSeal(114, cy, 3);
  } else {
    // Reverse: twin flowing carved jade cloud-scroll arcs
    ctx.strokeStyle = 'rgb(242, 16, 0)';
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    for (const a0 of [0, Math.PI]) {
      ctx.beginPath(); ctx.arc(cx, cy, 142, a0 - 1.05, a0 + 0.95); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, 164, a0 - 0.62, a0 + 0.58); ctx.stroke();
    }
  }

  const map = toTex(c, false);
  textureCache.set(key, { map });
  return map;
}

/**
 * Detail relief map for the Hex Jade Coin (JDX) matching the reference elongated hexagonal slab:
 * flat chamfered perimeter, double recessed border, softly frosted inner cross-hatched field,
 * raised geometric top-cap runes & right-side stacked glyphs (the main 3 spires, sweeping arc,
 * base bar, and open circular node are also sculpted in real 3D extruded jade!).
 */
export function getHexJadeDetailMap(): THREE.CanvasTexture {
  const key = 'hex-jade-detail';
  const hit = textureCache.get(key);
  if (hit) return hit.map;

  const W = 512;
  const H = 680;
  const cx = W / 2;
  const cy = H / 2;
  const rx = 250;
  const ry = 332;
  const [c, ctx] = makeCanvas(W, H);

  // Outer polished flat chamfered rim
  ctx.fillStyle = 'rgb(232, 18, 0)';
  ctx.fillRect(0, 0, W, H);

  // Deep recessed hairline outer groove
  traceNormHexCanvas(ctx, cx, cy, rx * 0.91, ry * 0.92, 24);
  ctx.fillStyle = 'rgb(38, 200, 228)';
  ctx.fill();

  // Thin crisp raised inner border ridge
  traceNormHexCanvas(ctx, cx, cy, rx * 0.875, ry * 0.89, 21);
  ctx.fillStyle = 'rgb(228, 20, 0)';
  ctx.fill();

  // Frosted recessed inner field
  traceNormHexCanvas(ctx, cx, cy, rx * 0.835, ry * 0.855, 18);
  ctx.fillStyle = 'rgb(88, 186, 205)';
  ctx.fill();

  // Subtle fine diagonal machined frost micro-hatching inside the recessed field
  ctx.save();
  traceNormHexCanvas(ctx, cx, cy, rx * 0.83, ry * 0.85, 17);
  ctx.clip();
  ctx.strokeStyle = 'rgba(118, 202, 216, 0.22)';
  ctx.lineWidth = 1.4;
  for (let i = -H; i < W + H; i += 9) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + H * 0.45, H); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(i, H); ctx.lineTo(i + H * 0.45, 0); ctx.stroke();
  }
  ctx.restore();

  // Top-cap crisp angular geometric glyph bar (matches reference top micro-glyphs)
  ctx.save();
  ctx.strokeStyle = 'rgb(248, 10, 0)';
  ctx.lineWidth = 8;
  ctx.lineCap = 'square';
  ctx.lineJoin = 'miter';
  const gy = cy - ry * 0.72;
  const gx = cx - rx * 0.22;
  ctx.beginPath();
  ctx.moveTo(gx, gy + 16); ctx.lineTo(gx + 16, gy - 14); ctx.lineTo(gx + 32, gy + 16);
  ctx.moveTo(gx + 46, gy - 14); ctx.lineTo(gx + 46, gy + 14); ctx.lineTo(gx + 72, gy + 14); ctx.lineTo(gx + 72, gy - 14);
  ctx.moveTo(gx + 88, gy - 14); ctx.lineTo(gx + 114, gy - 14); ctx.lineTo(gx + 100, gy + 16);
  ctx.moveTo(gx + 128, gy - 14); ctx.lineTo(gx + 128, gy + 16); ctx.moveTo(gx + 128, gy); ctx.lineTo(gx + 150, gy);
  ctx.moveTo(gx + 162, gy - 14); ctx.lineTo(gx + 186, gy + 16); ctx.moveTo(gx + 186, gy - 14); ctx.lineTo(gx + 162, gy + 16);
  ctx.stroke();
  ctx.restore();

  // Right-side 3 stacked bold geometric runes running parallel to the long right edge (matches reference)
  ctx.save();
  ctx.translate(cx + rx * 0.56, cy - ry * 0.08);
  ctx.rotate(Math.atan2(ry * 1.32, -rx * 0.70) - Math.PI * 0.5);
  ctx.strokeStyle = 'rgb(248, 10, 0)';
  ctx.lineWidth = 9;
  ctx.lineCap = 'square';
  ctx.lineJoin = 'miter';
  ctx.beginPath();
  ctx.moveTo(-24, -76); ctx.lineTo(24, -76); ctx.lineTo(0, -34); ctx.closePath();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-22, -16); ctx.lineTo(22, -16); ctx.lineTo(10, 18); ctx.lineTo(-10, 18); ctx.closePath();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-20, 42); ctx.lineTo(22, 42); ctx.moveTo(-14, 62); ctx.lineTo(16, 62);
  ctx.moveTo(-20, 82); ctx.lineTo(22, 82); ctx.moveTo(-20, 42); ctx.lineTo(-20, 82);
  ctx.stroke();
  ctx.restore();

  const map = toTex(c, false);
  textureCache.set(key, { map });
  return map;
}
