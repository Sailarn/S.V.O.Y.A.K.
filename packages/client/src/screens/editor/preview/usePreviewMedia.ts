import type { ContentItem, Question } from '@svoyak/siq';
import { useEffect, useMemo, useState } from 'react';
import { packEntryOf } from '@/net/packs';
import { usePack } from '@/screens/editor/packEditing';

/** Everything a question shows, before and with its answer. */
function contentOf(question: Question): ContentItem[] {
  const options = (question.options ?? []).flatMap((option) => option.content);
  return [...question.prompt, ...question.answerContent, ...options];
}

/** The question's files as page addresses, for as long as the preview is open; null while they
 *  are read. */
export function usePreviewMedia(question: Question): ReadonlyMap<string, string> | null {
  const { media } = usePack();
  const entries = useMemo(
    () => [
      ...new Set(
        contentOf(question)
          .map(packEntryOf)
          .filter((entry) => entry !== null),
      ),
    ],
    [question],
  );
  const [urls, setUrls] = useState<ReadonlyMap<string, string> | null>(null);
  useEffect(() => {
    let current = true;
    const made: string[] = [];
    void Promise.all(
      entries.map(async (entry) => {
        const file = await media.file(entry);
        // Closed while the file was read: an address made now would never be let go.
        const url = file && current ? URL.createObjectURL(file) : '';
        if (url) made.push(url);
        return [entry, url] as const;
      }),
    ).then((pairs) => {
      if (current) setUrls(new Map(pairs));
    });
    return () => {
      current = false;
      for (const url of made) URL.revokeObjectURL(url);
    };
  }, [entries, media]);
  return urls;
}
