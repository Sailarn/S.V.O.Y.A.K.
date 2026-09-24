import { type RefObject, useLayoutEffect, useRef } from 'react';

interface FitMember {
  best: number;
  span: HTMLElement;
}

export interface FitGroup {
  members: Set<FitMember>;
}

/** Several `useFitText` calls sharing one of these all render at the SAME size — the
 *  smallest that fits every one of them — rather than each shrinking only as far as its
 *  own text demands. A board reads as one row of type; a name three characters shorter
 *  than its neighbour does not get to sit a third larger just because it could. */
export function useFitGroup(): FitGroup {
  return useRef<FitGroup>({ members: new Set() }).current;
}

function syncGroup(group: FitGroup): void {
  let smallest = Number.POSITIVE_INFINITY;
  for (const member of group.members) {
    if (member.best < smallest) smallest = member.best;
  }
  if (!Number.isFinite(smallest)) return;
  for (const member of group.members) member.span.style.fontSize = `${smallest}px`;
}

/** Binary-searches the largest font size, between `min` and `max`, at which `span`'s own
 *  text still fits inside `box`'s box — measured against the real, rendered glyphs rather
 *  than an estimated characters-per-line — so a name shrinks exactly as far as it actually
 *  needs to, in a box exactly as wide as its own screen and column count made it, and no
 *  further. Re-fits whenever the box is resized. Sizing is applied straight to the span's
 *  style rather than through React state: the same result twice in a row is a normal
 *  outcome here, not a no-op to skip.
 *
 *  `group`, when given, makes this share one size with every other member (`useFitGroup`)
 *  — the smallest that fits them all — instead of fitting on its own. */
export function useFitText({
  box: boxRef,
  span: spanRef,
  text,
  min = 8,
  max = 60,
  group,
}: {
  box: RefObject<HTMLElement | null>;
  span: RefObject<HTMLElement | null>;
  text: string;
  min?: number;
  max?: number;
  group?: FitGroup;
}): void {
  // `text` is never read in this effect — it is a dependency anyway so a name change
  // without a size change (a resize the ResizeObserver would not otherwise catch) still
  // re-fits.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above.
  useLayoutEffect(() => {
    const box = boxRef.current;
    const span = spanRef.current;
    if (!box || !span) return;

    const self: FitMember = { best: min, span };
    group?.members.add(self);

    let lastWidth = 0;
    let lastHeight = 0;

    const refit = () => {
      const width = box.clientWidth;
      const height = box.clientHeight;
      if (width === 0 || height === 0) return;
      // A fit changes the span's own size, which can change what a content-sized box
      // reports — ignoring a sub-pixel echo of our own edit keeps that from looping.
      if (Math.abs(width - lastWidth) < 1 && Math.abs(height - lastHeight) < 1) return;
      lastWidth = width;
      lastHeight = height;

      // Measured with whole words only: a word too long for the line has to shrink the text,
      // not be split in two. Breaking inside a word stays the span's own last resort, for
      // a name that does not fit even at `min`.
      span.style.overflowWrap = 'normal';
      let low = min;
      let high = max;
      let best = min;
      for (let step = 0; step < 14 && low <= high; step += 1) {
        const mid = Math.round(((low + high) / 2) * 2) / 2;
        span.style.fontSize = `${mid}px`;
        if (span.scrollWidth <= width + 0.5 && span.scrollHeight <= height + 0.5) {
          best = mid;
          low = mid + 0.5;
        } else {
          high = mid - 0.5;
        }
      }
      span.style.overflowWrap = '';
      self.best = best;
      if (group) syncGroup(group);
      else span.style.fontSize = `${best}px`;
    };

    refit();
    const observer = new ResizeObserver(refit);
    observer.observe(box);
    return () => {
      observer.disconnect();
      if (group) {
        group.members.delete(self);
        syncGroup(group);
      }
    };
  }, [boxRef, spanRef, text, min, max, group]);
}
