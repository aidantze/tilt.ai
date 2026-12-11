import { toJpeg, toPng } from 'html-to-image';
import { toCsv, type Table } from '../lib/csv';

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
const stamp = () => new Date().toISOString().slice(0, 10);

/** PNG of a widget (charts included), on the current card colour. */
export async function widgetPng(node: HTMLElement): Promise<string> {
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--c-surface').trim();
  return toPng(node, {
    pixelRatio: 2,
    backgroundColor: bg ? `rgb(${bg.split(/\s+/).join(',')})` : '#fff',
    cacheBust: true,
    // Leave out the menu button and edit controls; skip cross-origin images that would taint the canvas.
    filter: (el) => !(el instanceof HTMLElement && el.dataset.exportIgnore !== undefined),
    imagePlaceholder: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=',
  });
}

/** Smaller picture for TILT-ee: JPEG at 1x, so it stays well under the relay's size cap. */
export async function widgetImageForAi(node: HTMLElement): Promise<string> {
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--c-surface').trim();
  return toJpeg(node, {
    pixelRatio: 1,
    quality: 0.8,
    backgroundColor: bg ? `rgb(${bg.split(/\s+/).join(',')})` : '#fff',
    cacheBust: true,
    filter: (el) => !(el instanceof HTMLElement && el.dataset.exportIgnore !== undefined),
    imagePlaceholder: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=',
  });
}

export function download(href: string, filename: string) {
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export async function downloadPng(node: HTMLElement, title: string) {
  download(await widgetPng(node), `tilt-${slug(title)}-${stamp()}.png`);
}

export function downloadCsv(table: Table, title: string) {
  const url = URL.createObjectURL(new Blob([toCsv(table)], { type: 'text/csv;charset=utf-8' }));
  download(url, `tilt-${slug(title)}-${stamp()}.csv`);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyCsv(table: Table) {
  await navigator.clipboard.writeText(toCsv(table));
}
