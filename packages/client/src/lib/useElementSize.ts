import { type RefObject, useEffect, useState } from 'react';

export interface ElementSize {
  width: number;
  height: number;
}

/** The element's own content box, kept live. Zero until the first measurement lands, so a
 *  caller sizing things off it should treat zero as "not measured yet" rather than as a
 *  real answer. */
export function useElementSize<Element extends HTMLElement>(
  ref: RefObject<Element | null>,
): ElementSize {
  const [size, setSize] = useState<ElementSize>({ width: 0, height: 0 });

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const measure = (entry: ResizeObserverEntry) => {
      const box = entry.contentBoxSize?.[0];
      setSize(
        box
          ? { width: box.inlineSize, height: box.blockSize }
          : { width: entry.contentRect.width, height: entry.contentRect.height },
      );
    };

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) measure(entry);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);

  return size;
}
