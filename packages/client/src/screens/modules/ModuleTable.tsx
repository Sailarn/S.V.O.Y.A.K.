import {
  type ControlUse,
  hearsMedia,
  type ModuleMedia,
  type ModuleViewer,
  type SeatView,
} from '@svoyak/protocol';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { detectLanguage } from '@/i18n';
import { cn } from '@/lib/cn';
import { BRIDGE_SCRIPT } from '@/lib/modules/bridgeScript';
import type { ModuleBundle } from '@/lib/modules/bundle';
import { frameDocument } from '@/lib/modules/frameDocument';
import { currentFrameTheme } from '@/lib/modules/frameTheme';
import { LocalTable } from '@/lib/modules/localTable';
import type { TableEvent, TablePlayer } from '@/lib/modules/tableTypes';
import { PlayersStrip } from '@/screens/game/PlayersStrip';
import { HostModulePanel, PlayerModuleControls } from '@/screens/modules/ModuleControls';
import { ModuleMediaPlayer, mediaKind } from '@/screens/modules/ModuleMediaPlayer';

/** The test table: the host's copy is the brain, two players, the TV (§9). */
export const TEST_PLAYERS: TablePlayer[] = [
  { seat: 1, name: 'Оксана', pic: null },
  { seat: 2, name: 'Петро', pic: null },
];
/** Every copy of the module at the test table; the author looks through one at a time. */
const COPIES: { id: string; label: string; viewer: ModuleViewer }[] = [
  { id: 'host', label: 'moduleTest.host', viewer: { role: 'host', seat: null, brain: true } },
  { id: 'seat-1', label: 'Оксана', viewer: { role: 'player', seat: 1, brain: false } },
  { id: 'seat-2', label: 'Петро', viewer: { role: 'player', seat: 2, brain: false } },
  { id: 'tv', label: 'moduleTest.tv', viewer: { role: 'watcher', seat: null, brain: false } },
];

/** One copy of the module in its own sandboxed frame (§10): no same origin, so no cookies,
 *  storage or page of the game's; the bridge is its only way out. Every copy keeps running
 *  while another is looked at — the brain above all. */
function ModuleFrame({
  id,
  title,
  viewer,
  page,
  table,
  shown,
  loads,
}: {
  id: string;
  title: string;
  viewer: ModuleViewer;
  page: string;
  table: LocalTable;
  shown: boolean;
  /** Bumped to reload this copy. */
  loads: number;
}) {
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source === frame.current?.contentWindow) table.receive(id, event.data);
    };
    window.addEventListener('message', onMessage);
    table.connect(id, viewer, (message) => frame.current?.contentWindow?.postMessage(message, '*'));
    return () => {
      window.removeEventListener('message', onMessage);
      table.disconnect(id);
    };
  }, [id, viewer, table]);

  return (
    <iframe
      key={loads}
      ref={frame}
      title={title}
      sandbox="allow-scripts"
      srcDoc={page}
      className={cn('absolute inset-0 h-full w-full border-0', !shown && 'invisible')}
    />
  );
}

/** One of the pack's audio files, by name, as a file — for a table played from the editor. */
export type PackAudio = (file: string) => Promise<Blob | null>;

/** Where the module's media is at the test table: its own asset, or the editor's pack file —
 *  none at «Тест модуля», which has no pack. */
function useMediaUrl(
  media: ModuleMedia | null,
  assets: Record<string, string>,
  packAudio: PackAudio | undefined,
): string | null {
  const source = media?.source;
  const asset = source && 'asset' in source ? (assets[source.asset] ?? null) : null;
  const file = source && 'file' in source ? source.file : null;
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  useEffect(() => {
    setFileUrl(null);
    if (!file || !packAudio) return;
    let current = true;
    let made = '';
    void packAudio(file).then((blob) => {
      if (!current || !blob) return;
      made = URL.createObjectURL(blob);
      setFileUrl(made);
    });
    return () => {
      current = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [file, packAudio]);
  return asset ?? fileUrl;
}

/** The seats as the game's strip draws them, with the points the host accepted. */
function seatViews(scores: Record<number, number>): SeatView[] {
  return TEST_PLAYERS.map((player) => ({
    ...player,
    score: scores[player.seat] ?? 0,
    away: false,
    boundName: null,
    ready: false,
  }));
}

/** The module as the table would see it (D-155), laid out as the game is: the stage — the
 *  module's frame, a player's controls at its foot — the seats under it, and on the host's
 *  screen the side panel with the host's controls. Looked at as the host, either player or the
 *  TV, every copy running all the while. */
function TestTable({
  table,
  page,
  bundle,
  packAudio,
}: {
  table: LocalTable;
  page: string;
  bundle: ModuleBundle;
  packAudio: PackAudio | undefined;
}) {
  const { t } = useTranslation();
  const [lookingAs, setLookingAs] = useState('host');
  const [loads, setLoads] = useState<Record<string, number>>({});
  const screen = useSyncExternalStore(table.subscribe, table.currentScreen);
  const [settled, setSettled] = useState<'accepted' | 'declined' | null>(null);
  const scores = useMemo(() => {
    const totals: Record<number, number> = {};
    if (settled !== 'accepted' || !screen.proposal) return totals;
    for (const { seat, delta } of screen.proposal.scores) totals[seat] = delta;
    return totals;
  }, [settled, screen.proposal]);
  const current = COPIES.find((copy) => copy.id === lookingAs) ?? COPIES[0];
  const mediaUrl = useMediaUrl(screen.media, bundle.assets, packAudio);
  const titleOf = (label: string) => (label.startsWith('moduleTest.') ? t(label) : label);
  if (!current) return null;
  const { viewer } = current;
  const phone = viewer.role === 'player';
  // Only the copy looked through is heard: the others are its neighbours at the same table.
  const heard =
    screen.media && hearsMedia(screen.media, { host: viewer.role === 'host', seat: viewer.seat })
      ? screen.media
      : null;
  const use = (control: ControlUse['control'], value?: string | number) =>
    table.use(
      { role: viewer.role === 'host' ? 'host' : 'player', seat: viewer.seat },
      control,
      value,
    );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-fg-secondary text-sm">{t('moduleTest.lookAs')}</span>
        {COPIES.map((copy) => (
          <Button
            key={copy.id}
            size="sm"
            variant={copy.id === lookingAs ? 'primary' : 'secondary'}
            aria-pressed={copy.id === lookingAs}
            onClick={() => setLookingAs(copy.id)}
          >
            {titleOf(copy.label)}
          </Button>
        ))}
        <span className="flex-1" />
        <Button
          size="sm"
          variant="ghost"
          icon="refresh-cw"
          onClick={() =>
            setLoads((earlier) => ({ ...earlier, [lookingAs]: (earlier[lookingAs] ?? 0) + 1 }))
          }
        >
          {t('moduleTest.reload')}
        </Button>
      </div>

      <div
        className={cn(
          'mx-auto flex w-full gap-2 overflow-hidden rounded-lg border border-line-subtle bg-room p-2',
          phone ? 'h-[min(80vh,760px)] max-w-[420px] flex-col' : 'h-[min(78vh,720px)] flex-row',
        )}
      >
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 overflow-hidden">
          <div className="relative flex min-h-0 min-w-0 flex-1 flex-col gap-2 overflow-hidden rounded-md border border-line-subtle bg-(image:--surface-table) p-3">
            <div className="relative min-h-0 flex-1">
              {heard && mediaUrl ? (
                <ModuleMediaPlayer
                  key={mediaUrl}
                  media={heard}
                  url={mediaUrl}
                  kind={mediaKind(heard, bundle.manifest.assets)}
                  onEnd={() => table.mediaEnded()}
                />
              ) : null}
              {COPIES.map((copy) => (
                <ModuleFrame
                  key={copy.id}
                  id={copy.id}
                  title={titleOf(copy.label)}
                  viewer={copy.viewer}
                  page={page}
                  table={table}
                  shown={copy.id === lookingAs}
                  loads={loads[copy.id] ?? 0}
                />
              ))}
            </div>
            {viewer.role === 'player' && viewer.seat !== null ? (
              <PlayerModuleControls
                seat={viewer.seat}
                screen={screen}
                players={TEST_PLAYERS}
                onUse={use}
                onPress={() => viewer.seat !== null && table.press(viewer.seat)}
              />
            ) : null}
          </div>
          <PlayersStrip
            seats={seatViews(scores)}
            seatCount={TEST_PLAYERS.length}
            mySeat={viewer.seat}
            answeringSeat={screen.controls.answering}
          />
        </div>
        {viewer.role === 'host' ? (
          <aside className="flex min-h-0 w-85 shrink-0 flex-col gap-2 overflow-y-auto">
            <HostModulePanel
              screen={screen}
              players={TEST_PLAYERS}
              settled={settled}
              onUse={use}
              onEnd={() => table.requestEnd()}
              onSettle={(accepted) => setSettled(accepted ? 'accepted' : 'declined')}
            />
          </aside>
        ) : null}
      </div>
    </div>
  );
}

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
          players: TEST_PLAYERS,
          picker: 1,
          price,
          language,
          assets: bundle.assets,
        },
        (event) => heard.current(event),
      ),
    [bundle, content, settings, price, language],
  );
  useEffect(() => () => table.close(), [table]);
  const page = useMemo(
    () =>
      frameDocument({
        html: bundle.html,
        code: bundle.code,
        theme: currentFrameTheme(),
        bridge: BRIDGE_SCRIPT,
      }),
    [bundle],
  );
  return <TestTable table={table} page={page} bundle={bundle} packAudio={packAudio} />;
}
