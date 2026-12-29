import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { detectLanguage } from '@/i18n/languages';
import type { ModuleBundle } from '@/lib/modules/bundle';
import { LocalTable } from '@/lib/modules/localTable';
import { modulePage } from '@/lib/modules/modulePage';
import type { TableEvent } from '@/lib/modules/tableTypes';
import { TestTable } from '@/screens/modules/TestTable';
import { useTestPlayers } from '@/screens/modules/testTablePlayers';
import type { PackAudio } from '@/screens/modules/useTableMediaUrl';

/** A module cell played at a table of its own, with nobody but the one looking (D-155): «Тест
 *  модуля» and the editor's «Як побачать гравці» both. A new key starts it over. */
export function ModuleTable({
  bundle,
  content,
  settings,
  price,
  onEvent,
  packAudio,
}: {
  bundle: ModuleBundle;
  content: unknown;
  settings: unknown;
  price: number;
  onEvent: (event: TableEvent) => void;
  /** The pack's audio files, when the table is played from the editor. */
  packAudio?: PackAudio;
}) {
  const { i18n } = useTranslation();
  const players = useTestPlayers();
  // The table is made once per run: a new event handler each render must not remake it.
  const heard = useRef(onEvent);
  heard.current = onEvent;
  const language = detectLanguage([i18n.language]);
  const table = useMemo(
    () =>
      new LocalTable(
        {
          manifest: bundle.manifest,
          content,
          settings,
          players,
          picker: 1,
          price,
          language,
          assets: bundle.assets,
        },
        (event) => heard.current(event),
      ),
    [bundle, content, settings, price, language, players],
  );
  useEffect(() => () => table.close(), [table]);
  const page = useMemo(() => modulePage(bundle), [bundle]);
  return <TestTable table={table} page={page} bundle={bundle} packAudio={packAudio} />;
}
