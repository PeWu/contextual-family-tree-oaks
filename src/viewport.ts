/**
 * Contextual Family Trees (CFT) — Interactive Pan & Zoom Viewport Controller
 * Licensed under GNU General Public License v3.0 or later.
 */

import { clamp } from './schema';

/** Manages vector-sharp SVG viewBox pan, zoom, drag, wheel, and fit-to-viewport interactions. */
export class ViewportController {
  private panX = 0;
  private panY = 0;
  private zoom = 1;
  private svgWidth = 1600;
  private svgHeight = 989;
  private fitted = false;
  private manual = false;
  private dragMoved = false;
  private resizeObserver: ResizeObserver | null = null;
  private cleanupWindowListeners: (() => void) | null = null;

  constructor(
    private readonly stageEl: HTMLDivElement,
    private readonly canvasWrapEl: HTMLDivElement,
  ) {
    this.bindInteractions();
  }

  /** Updates the logical SVG dimensions used by fit-to-viewport calculations. */
  setContentSize(width: number, height: number): void {
    this.svgWidth = width;
    this.svgHeight = height;
  }

  /** Returns whether the viewport has already performed an initial fit. */
  hasFitted(): boolean {
    return this.fitted;
  }

  /** Returns true when the most recent pointer interaction was a drag rather than a click. */
  wasDragged(): boolean {
    return this.dragMoved;
  }

  /** Re-applies the active pan/zoom `viewBox` to the currently mounted `<svg>` element. */
  syncViewBox(): void {
    this.applyTransform();
  }

  /** Clears viewport state when rendering an empty-state placeholder. */
  clearTransform(): void {
    this.fitted = false;
    this.manual = false;
  }

  /** Fits the current SVG dimensions cleanly inside the stage viewport. */
  fitToViewport(): void {
    const vw = this.stageEl.clientWidth;
    const vh = this.stageEl.clientHeight;
    if (vw <= 0 || vh <= 0 || this.svgWidth <= 0 || this.svgHeight <= 0) return;
    const pad = 12;
    const scaleX = (vw - pad * 2) / this.svgWidth;
    const scaleY = (vh - pad * 2) / this.svgHeight;
    this.manual = false;
    this.zoom = clamp(Math.min(scaleX, scaleY), 0.001, 12);
    this.panX = (vw - this.svgWidth * this.zoom) / 2;
    this.panY = (vh - this.svgHeight * this.zoom) / 2;
    this.fitted = true;
    this.applyTransform();
  }

  /** Zooms around `(clientX, clientY)` or the viewport center when coordinates are omitted. */
  zoomAt(factor: number, clientX?: number, clientY?: number): void {
    const rect = this.stageEl.getBoundingClientRect();
    const cx = clientX !== undefined ? clientX - rect.left : rect.width / 2;
    const cy = clientY !== undefined ? clientY - rect.top : rect.height / 2;
    this.manual = true;
    const nextZoom = clamp(this.zoom * factor, 0.001, 12);
    const ratio = nextZoom / this.zoom;
    this.panX = cx - (cx - this.panX) * ratio;
    this.panY = cy - (cy - this.panY) * ratio;
    this.zoom = nextZoom;
    this.applyTransform();
  }

  /** Disconnects observers and window listeners when disposing the viewport. */
  dispose(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.cleanupWindowListeners?.();
    this.cleanupWindowListeners = null;
  }

  private applyTransform(): void {
    const svg = this.canvasWrapEl.querySelector<SVGSVGElement>('svg.cft-svg');
    if (!svg) return;
    const vw = this.stageEl.clientWidth;
    const vh = this.stageEl.clientHeight;
    if (vw <= 0 || vh <= 0 || this.zoom <= 0) return;
    const vbX = -this.panX / this.zoom;
    const vbY = -this.panY / this.zoom;
    const vbW = vw / this.zoom;
    const vbH = vh / this.zoom;
    svg.setAttribute('viewBox', `${vbX} ${vbY} ${vbW} ${vbH}`);
  }

  private bindInteractions(): void {
    let dragging = false;
    let pointerCaptured = false;
    let activePointerId: number | null = null;
    let dragStartX = 0;
    let dragStartY = 0;
    let originPanX = 0;
    let originPanY = 0;

    this.stageEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      dragging = true;
      pointerCaptured = false;
      activePointerId = e.pointerId;
      this.dragMoved = false;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      originPanX = this.panX;
      originPanY = this.panY;
    });

    this.stageEl.addEventListener('pointermove', (e) => {
      if (!dragging || activePointerId !== e.pointerId) return;
      if (e.buttons !== undefined && (e.buttons & 1) === 0) {
        endDrag(e);
        return;
      }
      const dx = e.clientX - dragStartX;
      const dy = e.clientY - dragStartY;
      if (!this.dragMoved && Math.hypot(dx, dy) > 4) {
        this.dragMoved = true;
        this.manual = true;
        this.stageEl.classList.add('dragging');
        try {
          this.stageEl.setPointerCapture(e.pointerId);
          pointerCaptured = true;
        } catch {
          // ignore if pointer capture is unsupported
        }
      }
      if (!this.dragMoved) return;
      this.panX = originPanX + dx;
      this.panY = originPanY + dy;
      this.applyTransform();
    });

    const endDrag = (e: PointerEvent) => {
      if (!dragging || activePointerId !== e.pointerId) return;
      dragging = false;
      activePointerId = null;
      this.stageEl.classList.remove('dragging');
      if (pointerCaptured) {
        pointerCaptured = false;
        try {
          this.stageEl.releasePointerCapture(e.pointerId);
        } catch {
          // ignore if pointer was not captured
        }
      }
    };

    this.stageEl.addEventListener('pointerup', endDrag);
    this.stageEl.addEventListener('pointercancel', endDrag);
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
    this.cleanupWindowListeners = () => {
      window.removeEventListener('pointerup', endDrag);
      window.removeEventListener('pointercancel', endDrag);
    };

    this.stageEl.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
        this.zoomAt(factor, e.clientX, e.clientY);
      },
      { passive: false },
    );

    this.resizeObserver = new ResizeObserver(() => {
      if (!this.manual) {
        this.fitToViewport();
      } else {
        this.applyTransform();
      }
    });
    this.resizeObserver.observe(this.stageEl);
  }
}
