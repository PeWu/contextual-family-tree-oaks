/**
 * Contextual Family Trees (CFT) — SVG, PNG & Printable HTML Export Helpers
 * Licensed under GNU General Public License v3.0 or later.
 */

import type { ExportFormat, ExportOptions, ExportResult, ThemeMode } from '@oaksjs/plugin';
import type { CftStrings } from './i18n';
import { renderCftSvg } from './renderer';
import { escXml } from './svg-painter';
import type { CftPayload, CftVisualOptions } from './types';

/** Rasterizes standalone SVG markup into a high-DPI PNG ArrayBuffer bounded to 4096 px. */
export async function svgToPng(
  svgMarkup: string,
  width: number,
  height: number,
  scale = 2,
): Promise<ArrayBuffer> {
  const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Failed to rasterize CFT SVG'));
      img.src = url;
    });
    const maxDim = 4096;
    const clampedScale = Math.min(scale, maxDim / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * clampedScale));
    canvas.height = Math.max(1, Math.round(height * clampedScale));
    const ctx2d = canvas.getContext('2d');
    if (!ctx2d) throw new Error('Canvas 2D unavailable');
    ctx2d.scale(clampedScale, clampedScale);
    ctx2d.drawImage(img, 0, 0, width, height);
    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed'))), 'image/png');
    });
    return await pngBlob.arrayBuffer();
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Exports the current CFT payload in SVG, PNG, or printable HTML format. */
export async function exportCftChart(params: {
  format: ExportFormat;
  options?: ExportOptions;
  payload: CftPayload | null;
  strings: CftStrings;
  theme: ThemeMode;
  buildOptions: (targetTheme: ThemeMode) => CftVisualOptions;
  personNames: Map<string, string>;
}): Promise<ExportResult> {
  const { format, options, payload, strings, theme, buildOptions, personNames } = params;
  if (!payload) {
    throw new Error(strings.noCoupleEmpty);
  }
  const exportTheme: ThemeMode = format === 'print-html' ? 'light' : theme;
  const opts = buildOptions(exportTheme);
  const { svg, width, height, title } = renderCftSvg(payload, opts, strings, {
    selectedPersonId: null,
    personNames,
  });

  if (format === 'svg') {
    return {
      mimeType: 'image/svg+xml',
      data: svg,
      filename: 'contextual-family-tree.svg',
    };
  }
  if (format === 'png') {
    const buf = await svgToPng(svg, width, height, options?.scale ?? 2);
    return {
      mimeType: 'image/png',
      data: buf,
      filename: 'contextual-family-tree.png',
    };
  }
  if (format === 'print-html') {
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escXml(title)}</title><style>@page{size:landscape;margin:10mm;}body{margin:0;padding:12px;background:#fff;display:flex;justify-content:center;align-items:center;}svg{max-width:100%;height:auto;}</style></head><body>${svg}</body></html>`;
    return {
      mimeType: 'text/html',
      data: html,
      filename: 'contextual-family-tree.html',
    };
  }
  throw new Error(`Unsupported export format: ${format}`);
}
