import { NETWORK_PATH, type NetworkInfo } from '@svoyak/protocol';
import { useEffect, useState } from 'react';
import { externalOrigin } from '@/lib/share/externalOrigin';

let asked: Promise<NetworkInfo | null> | null = null;

/** The server's own word on its network, asked once a page load. */
function networkInfo(): Promise<NetworkInfo | null> {
  asked ??= fetch(NETWORK_PATH)
    .then((response) => (response.ok ? (response.json() as Promise<NetworkInfo>) : null))
    .catch(() => null);
  return asked;
}

/** Where another device opens the game (`externalOrigin`, D-99) — null until known. */
export function useExternalOrigin(): string | null {
  const [network, setNetwork] = useState<NetworkInfo | null>(null);
  useEffect(() => {
    let current = true;
    void networkInfo().then((info) => {
      if (current) setNetwork(info);
    });
    return () => {
      current = false;
    };
  }, []);
  return externalOrigin(window.location, network);
}
