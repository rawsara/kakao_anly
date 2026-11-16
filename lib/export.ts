'use client';

import { getFontEmbedCSS, toCanvas } from 'html-to-image';

const BG = '#eef1f4';
const MAX_CANVAS_HEIGHT = 16000;
export const CARD_W = 1080;
export const CARD_H = 1920;

let fontCssCache: string | null = null;

async function fontCss(node: HTMLElement): Promise<string> {
  if (fontCssCache === null) {
    await document.fonts.ready;
    fontCssCache = await getFontEmbedCSS(node);
  }
  return fontCssCache;
}

const filter = (el: HTMLElement) => !(el instanceof HTMLElement && el.dataset?.exportHide !== undefined);

async function nodeToCanvas(node: HTMLElement, pixelRatio: number, size?: { width: number; height: number }) {
  return toCanvas(node, {
    pixelRatio,
    backgroundColor: BG,
    fontEmbedCSS: await fontCss(node),
    filter,
    cacheBust: false,
    ...(size ?? {}),
  });
}

function canvasToBlob(c: HTMLCanvasElement): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('blob'))), 'image/png'));
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** 모바일에서 파일 공유가 되면 true */
export function canShareFiles(): boolean {
  if (typeof navigator === 'undefined' || !navigator.canShare) return false;
  try {
    return navigator.canShare({ files: [new File([new Blob()], 'a.png', { type: 'image/png' })] });
  } catch {
    return false;
  }
}

export async function shareFiles(files: File[]) {
  await navigator.share({ files, title: '톡방 리포트' });
}

/* ---------- 공유 카드 ---------- */

export async function cardToBlob(node: HTMLElement): Promise<Blob> {
  const c = await nodeToCanvas(node, 1, { width: CARD_W, height: CARD_H });
  return canvasToBlob(c);
}

export const cardFileName = (i: number) => `카톡리포트_카드_${String(i + 1).padStart(2, '0')}.png`;

/* ---------- 긴 리포트 ---------- */

async function reportBlocks(container: HTMLElement): Promise<HTMLCanvasElement[]> {
  const ratio = 1080 / container.getBoundingClientRect().width;
  const blocks = [...container.querySelectorAll<HTMLElement>('[data-export-block]')];
  const out: HTMLCanvasElement[] = [];
  for (const b of blocks) out.push(await nodeToCanvas(b, ratio));
  return out;
}

/** 블록 캔버스를 높이 제한 안에서 이어 붙인다 */
function stitch(canvases: HTMLCanvasElement[]): HTMLCanvasElement[] {
  const groups: HTMLCanvasElement[][] = [];
  let cur: HTMLCanvasElement[] = [];
  let h = 0;
  for (const c of canvases) {
    if (cur.length && h + c.height > MAX_CANVAS_HEIGHT) {
      groups.push(cur);
      cur = [];
      h = 0;
    }
    cur.push(c);
    h += c.height;
  }
  if (cur.length) groups.push(cur);

  return groups.map((g) => {
    const w = Math.max(...g.map((c) => c.width));
    const total = g.reduce((s, c) => s + c.height, 0);
    const out = document.createElement('canvas');
    out.width = w;
    out.height = total;
    const ctx = out.getContext('2d')!;
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, w, total);
    let y = 0;
    for (const c of g) {
      ctx.drawImage(c, 0, y);
      y += c.height;
    }
    return out;
  });
}

export async function reportToPngBlobs(container: HTMLElement): Promise<Blob[]> {
  const parts = stitch(await reportBlocks(container));
  return Promise.all(parts.map(canvasToBlob));
}

export async function reportToPdfBlob(container: HTMLElement): Promise<Blob> {
  const { jsPDF } = await import('jspdf');
  const canvases = await reportBlocks(container);
  const PAGE_W = 540; // pt
  let pdf: InstanceType<typeof jsPDF> | null = null;
  for (const c of canvases) {
    const h = (c.height / c.width) * PAGE_W;
    const orientation = h >= PAGE_W ? 'portrait' : 'landscape';
    if (!pdf) pdf = new jsPDF({ unit: 'pt', format: [PAGE_W, h], orientation });
    else pdf.addPage([PAGE_W, h], orientation);
    pdf.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, PAGE_W, h);
  }
  return pdf!.output('blob');
}
