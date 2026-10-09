import { createContext, type ReactNode, useContext } from 'react';
import { mediaUrl } from '@/net/packs';

/** Where a pack file's address comes from: the server, for a game; the editor's own copy, for
 *  its preview (D-115). */
type MediaSource = (packId: string, entry: string) => string;

const MediaSourceContext = createContext<MediaSource>(mediaUrl);

export function MediaSourceProvider({
  source,
  children,
}: {
  source: MediaSource;
  children: ReactNode;
}) {
  return <MediaSourceContext.Provider value={source}>{children}</MediaSourceContext.Provider>;
}

/** The address of a pack's file, from wherever this screen takes them. */
export function useMediaUrl(): MediaSource {
  return useContext(MediaSourceContext);
}
