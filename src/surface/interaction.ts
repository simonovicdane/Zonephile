/**
 * Shared interaction hooks for surface controls. Components only draw; these
 * hooks own pointer, wheel, keyboard and ARIA behaviour so every control acts alike.
 *
 * Every hook returns `rootProps` to spread on the control's root <g>. That root is
 * the focusable element and carries data-control-id (used by tests and drills).
 */
import { useCallback, useEffect, useRef } from 'react';
import type React from 'react';
import { clamp01 } from '../engine/math/taper';
import type { ButtonControl, ChoiceControl, KnobControl, FaderControl } from '../schema/types';
import { useControlValue, useMixerStore } from '../state/store';
import { accessibleName, choiceIndex, formatValue, snapDetent } from '../state/values';

/** Pixels of vertical drag for a knob's full travel. */
export const KNOB_DRAG_PX = 200;
export const STEP = 0.02;
export const FINE_STEP = 0.002;
export const PAGE_STEP = 0.1;
export const FINE_FACTOR = 0.1;

type GProps = React.SVGProps<SVGGElement> & { 'data-control-id': string };

export interface SliderBinding {
  norm: number;
  rootProps: GProps;
}

/** Knob, fader and crossfader behaviour. */
export function useSliderControl(control: KnobControl | FaderControl): SliderBinding {
  const { norm } = useControlValue(control.id);
  const setNorm = useMixerStore((s) => s.setNorm);
  const reset = useMixerStore((s) => s.reset);
  const ref = useRef<SVGGElement>(null);
  const drag = useRef<{ raw: number; x: number; y: number; pxPerMm: number } | null>(null);
  const normRef = useRef(norm);
  normRef.current = norm;

  const id = control.id;
  const horizontal = control.type !== 'knob' && control.orientation === 'horizontal';

  // Wheel needs a non-passive native listener so the page doesn't scroll.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const dir = e.deltaY < 0 || e.deltaX > 0 ? 1 : -1;
      setNorm(id, normRef.current + dir * (e.shiftKey ? FINE_STEP : STEP));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [id, setNorm]);

  const onPointerDown = useCallback(
    (e: React.PointerEvent<SVGGElement>) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.currentTarget.focus();
      if (e.ctrlKey || e.metaKey) {
        reset(id);
        return;
      }
      e.currentTarget.setPointerCapture(e.pointerId);
      const pxPerMm = e.currentTarget.getScreenCTM()?.a || 1;
      drag.current = { raw: normRef.current, x: e.clientX, y: e.clientY, pxPerMm };
    },
    [id, reset],
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent<SVGGElement>) => {
      const d = drag.current;
      if (!d) return;
      const dxPx = e.clientX - d.x;
      const dyPx = e.clientY - d.y;
      d.x = e.clientX;
      d.y = e.clientY;
      let delta: number;
      if (control.type === 'knob') delta = -dyPx / KNOB_DRAG_PX;
      else if (horizontal) delta = dxPx / (d.pxPerMm * control.length);
      else delta = -dyPx / (d.pxPerMm * control.length);
      if (e.shiftKey) delta *= FINE_FACTOR;
      d.raw = clamp01(d.raw + delta);
      setNorm(id, snapDetent(control, d.raw));
    },
    [control, horizontal, id, setNorm],
  );

  const endDrag = useCallback((e: React.PointerEvent<SVGGElement>) => {
    if (!drag.current) return;
    drag.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  }, []);

  const onKeyDown = useCallback(
    (e: React.KeyboardEvent<SVGGElement>) => {
      const step = e.shiftKey ? FINE_STEP : STEP;
      const n = normRef.current;
      let next: number | null = null;
      switch (e.key) {
        case 'ArrowUp':
        case 'ArrowRight':
          next = n + step;
          break;
        case 'ArrowDown':
        case 'ArrowLeft':
          next = n - step;
          break;
        case 'PageUp':
          next = n + PAGE_STEP;
          break;
        case 'PageDown':
          next = n - PAGE_STEP;
          break;
        case 'Home':
          next = 0;
          break;
        case 'End':
          next = 1;
          break;
        case 'Delete':
        case 'Backspace':
          reset(id);
          e.preventDefault();
          return;
      }
      if (next === null) return;
      e.preventDefault();
      // Round away float drift so repeated steps land on clean positions.
      setNorm(id, Math.round(clamp01(next) * 1000) / 1000);
    },
    [id, reset, setNorm],
  );

  return {
    norm,
    rootProps: {
      ref,
      tabIndex: 0,
      role: 'slider',
      className: `ctl ctl-${control.type}`,
      'data-control-id': id,
      'aria-label': accessibleName(control),
      'aria-valuemin': 0,
      'aria-valuemax': 100,
      'aria-valuenow': Math.round(norm * 100),
      'aria-valuetext': formatValue(control, norm),
      'aria-orientation': horizontal ? 'horizontal' : 'vertical',
      onPointerDown,
      onPointerMove,
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
      onDoubleClick: () => reset(id),
      onKeyDown,
      style: { touchAction: 'none', cursor: horizontal ? 'ew-resize' : 'ns-resize' },
    },
  };
}

export interface ButtonBinding {
  on: boolean;
  rootProps: GProps;
}

/** Toggle / momentary buttons, including exclusive groups (handled by the store). */
export function useButtonControl(control: ButtonControl): ButtonBinding {
  const { norm } = useControlValue(control.id);
  const setButton = useMixerStore((s) => s.setButton);
  const toggleButton = useMixerStore((s) => s.toggleButton);
  const on = norm >= 0.5;
  const id = control.id;
  const momentary = control.mode === 'momentary';

  return {
    on,
    rootProps: {
      tabIndex: 0,
      role: 'button',
      className: `ctl ctl-button${on ? ' is-on' : ''}`,
      'data-control-id': id,
      'aria-label': accessibleName(control),
      'aria-pressed': on,
      onPointerDown: (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.currentTarget.focus();
        if (momentary) {
          e.currentTarget.setPointerCapture(e.pointerId);
          setButton(id, true);
        } else {
          toggleButton(id);
        }
      },
      onPointerUp: () => momentary && setButton(id, false),
      onPointerCancel: () => momentary && setButton(id, false),
      onKeyDown: (e) => {
        if (e.key !== ' ' && e.key !== 'Enter') return;
        e.preventDefault();
        if (e.repeat) return;
        if (momentary) setButton(id, true);
        else toggleButton(id);
      },
      onKeyUp: (e) => {
        if ((e.key === ' ' || e.key === 'Enter') && momentary) setButton(id, false);
      },
      style: { cursor: 'pointer' },
    },
  };
}

export interface ChoiceBinding {
  index: number;
  /** Select a position by index (for clicking a specific position). */
  select: (index: number) => void;
  rootProps: GProps;
}

/** Button groups and multi-position switches: one value, discrete positions. */
export function useChoiceControl(control: ChoiceControl): ChoiceBinding {
  const { norm } = useControlValue(control.id);
  const setChoice = useMixerStore((s) => s.setChoice);
  const reset = useMixerStore((s) => s.reset);
  const index = choiceIndex(control, norm);
  const count = control.positions.length;
  const id = control.id;

  const select = useCallback(
    (i: number) => {
      const p = control.positions[Math.max(0, Math.min(count - 1, i))];
      if (p) setChoice(id, p.value);
    },
    [control.positions, count, id, setChoice],
  );

  return {
    index,
    select,
    rootProps: {
      tabIndex: 0,
      role: 'slider',
      className: `ctl ctl-${control.type}`,
      'data-control-id': id,
      'aria-label': accessibleName(control),
      'aria-valuemin': 0,
      'aria-valuemax': count - 1,
      'aria-valuenow': index,
      'aria-valuetext': formatValue(control, norm),
      'aria-orientation': control.orientation,
      onPointerDown: (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.currentTarget.focus();
      },
      onDoubleClick: () => reset(id),
      onKeyDown: (e) => {
        let next: number | null = null;
        switch (e.key) {
          case 'ArrowUp':
          case 'ArrowRight':
            next = index + 1;
            break;
          case 'ArrowDown':
          case 'ArrowLeft':
            next = index - 1;
            break;
          case 'Home':
            next = 0;
            break;
          case 'End':
            next = count - 1;
            break;
          case ' ':
          case 'Enter':
            next = (index + 1) % count;
            break;
        }
        if (next === null) return;
        e.preventDefault();
        select(next);
      },
      style: { cursor: 'pointer' },
    },
  };
}
