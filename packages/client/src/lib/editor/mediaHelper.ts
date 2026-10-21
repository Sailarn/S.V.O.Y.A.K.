import {
  CONVERT_IF_NEEDED_PARAM,
  CONVERT_TARGET_PARAM,
  type ConvertTarget,
  MEDIA_ABILITIES_PATH,
  MEDIA_CONVERT_PATH,
  MEDIA_FETCH_PATH,
  type MediaAbilities,
} from '@svoyak/protocol';
import { JSON_BODY } from '@/net/http';

/** The server's media helper, for normalizing a pack (D-112, D-122). */
export interface MediaHelper {
  abilities(): Promise<MediaAbilities>;
  download(url: string, signal?: AbortSignal): Promise<Blob>;
  /** The file converted, or null when it already plays everywhere (`ifNeeded`). */
  convert(
    file: Blob,
    to: ConvertTarget,
    ifNeeded: boolean,
    signal?: AbortSignal,
  ): Promise<Blob | null>;
}

/** The server's own words for why it failed, or its status. */
async function failureOf(response: Response): Promise<Error> {
  try {
    const body = (await response.json()) as { error?: string };
    return new Error(body.error ?? `status ${response.status}`);
  } catch {
    return new Error(`status ${response.status}`);
  }
}

export const serverMediaHelper: MediaHelper = {
  abilities: async () => {
    try {
      const response = await fetch(MEDIA_ABILITIES_PATH);
      return response.ok ? ((await response.json()) as MediaAbilities) : { ffmpeg: false };
    } catch {
      // No server: nothing converts, and the dialog says so.
      return { ffmpeg: false };
    }
  },
  download: async (url, signal) => {
    const response = await fetch(MEDIA_FETCH_PATH, {
      method: 'POST',
      headers: JSON_BODY,
      body: JSON.stringify({ url }),
      signal: signal ?? null,
    });
    if (!response.ok) throw await failureOf(response);
    return response.blob();
  },
  convert: async (file, to, ifNeeded, signal) => {
    const query = new URLSearchParams({ [CONVERT_TARGET_PARAM]: to });
    if (ifNeeded) query.set(CONVERT_IF_NEEDED_PARAM, '1');
    const response = await fetch(`${MEDIA_CONVERT_PATH}?${query}`, {
      method: 'POST',
      body: file,
      signal: signal ?? null,
    });
    if (response.status === 204) return null;
    if (!response.ok) throw await failureOf(response);
    return response.blob();
  },
};
