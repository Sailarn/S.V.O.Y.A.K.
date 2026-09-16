import { useEffect, useRef, useState } from 'react';

const SHOWN_MS = 2000;

/** Copying is not always allowed — an insecure origin, a browser without the API, a
 *  person who said no. The caller is told which thing was copied, or that it failed, and
 *  shows the value to be copied by hand instead. */
export function useCopy(): {
  copied: string | null;
  failed: string | null;
  copy: (what: string, text: string) => void;
} {
  const [copied, setCopied] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const settle = (what: string, ok: boolean) => {
    setCopied(ok ? what : null);
    setFailed(ok ? null : what);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(null), SHOWN_MS);
  };

  return {
    copied,
    failed,
    copy: (what, text) => {
      const clipboard = navigator.clipboard;
      if (!clipboard) {
        settle(what, false);
        return;
      }
      void clipboard.writeText(text).then(
        () => settle(what, true),
        () => settle(what, false),
      );
    },
  };
}
