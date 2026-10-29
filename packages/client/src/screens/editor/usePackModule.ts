import { useEffect, useState } from 'react';
import type { BundleRead } from '@/lib/modules/bundle';
import { packModule, useEditor } from '@/state/editor';

/** The pack's module `ref`, read and checked — null while it is being read, or with no `ref`. */
export function usePackModule(packId: string, ref: string | null): BundleRead | null {
  const pack = useEditor((state) => state.packs.find((each) => each.id === packId));
  const [read, setRead] = useState<BundleRead | null>(null);
  useEffect(() => {
    setRead(null);
    if (!pack || !ref) return;
    let current = true;
    void packModule(pack, ref).then((loaded) => {
      if (current) setRead(loaded);
    });
    return () => {
      current = false;
    };
  }, [pack, ref]);
  return read;
}
