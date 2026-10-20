import type { ControlUse, ModuleViewer, SeatView } from '@svoyak/protocol';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { Icon } from '@/components/core/Icon';
import { IconButton } from '@/components/core/IconButton';
import { BarSpacer, Screen, ScreenBar, Wordmark } from '@/components/Screen';
import { cn } from '@/lib/cn';
import { BRIDGE_SCRIPT } from '@/lib/modules/bridgeScript';
import { bundleFiles, droppedFiles, type ModuleBundle, readBundle } from '@/lib/modules/bundle';
import { frameDocument } from '@/lib/modules/frameDocument';
import { currentFrameTheme } from '@/lib/modules/frameTheme';
import { LocalTable, type TableEvent, type TablePlayer } from '@/lib/modules/localTable';
import { MODULE_PROMPT } from '@/lib/modules/modulePrompt';
import { useCopy } from '@/lib/useCopy';
import { PlayersStrip } from '@/screens/game/PlayersStrip';
import { HostModulePanel, PlayerModuleControls } from '@/screens/modules/ModuleControls';
import { ScreenTools } from '@/screens/parts/ScreenTools';

/** The test table: the host's copy is the brain, two players, the TV (§9). */
const PLAYERS: TablePlayer[] = [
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
/** The cell's price at the test table. */
const TEST_PRICE = 100;

/** The settings form's defaults, from the module's own schema (§8). */
function defaultsOf(schema: Record<string, unknown>): Record<string, unknown> {
  const properties = (schema.properties ?? {}) as Record<string, { default?: unknown }>;
  return Object.fromEntries(
    Object.entries(properties).flatMap(([name, field]) =>
      field.default === undefined ? [] : [[name, field.default]],
    ),
  );
}

/** A result's points, seat by seat: «Оксана +100, Петро -50». */
function scoresLine(result: Extract<TableEvent, { kind: 'result' }>): string {
  return result.scores
    .map((score) => {
      const name = PLAYERS.find((player) => player.seat === score.seat)?.name ?? score.seat;
      return `${name} ${score.delta > 0 ? '+' : ''}${score.delta}`;
    })
    .join(', ');
}

function parsed(text: string): { value: unknown } | null {
  try {
    return { value: JSON.parse(text) };
  } catch {
    return null;
  }
}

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

/** The seats as the game's strip draws them, with the points the host accepted. */
function seatViews(scores: Record<number, number>): SeatView[] {
  return PLAYERS.map((player) => ({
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
function TestTable({ table, page }: { table: LocalTable; page: string }) {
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
  const titleOf = (label: string) => (label.startsWith('moduleTest.') ? t(label) : label);
  if (!current) return null;
  const { viewer } = current;
  const phone = viewer.role === 'player';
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
                players={PLAYERS}
                onUse={use}
                onPress={() => viewer.seat !== null && table.press(viewer.seat)}
              />
            ) : null}
          </div>
          <PlayersStrip
            seats={seatViews(scores)}
            seatCount={PLAYERS.length}
            mySeat={viewer.seat}
            answeringSeat={screen.controls.answering}
          />
        </div>
        {viewer.role === 'host' ? (
          <aside className="flex min-h-0 w-85 shrink-0 flex-col gap-2 overflow-y-auto">
            <HostModulePanel
              screen={screen}
              players={PLAYERS}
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

/** Where the author brings the module the chat made: dragged onto it, a folder or a `.zip`,
 *  or picked with one of its two buttons. */
function ModuleDrop({ onFiles }: { onFiles: (files: Promise<Map<string, Uint8Array>>) => void }) {
  const { t } = useTranslation();
  const [dragging, setDragging] = useState(false);
  const folderInput = useRef<HTMLInputElement>(null);
  const zipInput = useRef<HTMLInputElement>(null);
  // React passes no `webkitdirectory` of its own: the folder picker is switched on here.
  useEffect(() => {
    if (folderInput.current) folderInput.current.webkitdirectory = true;
  }, []);
  const picked = (input: HTMLInputElement) => {
    onFiles(bundleFiles([...(input.files ?? [])]));
    input.value = '';
  };

  return (
    <section
      aria-label={t('moduleTest.drop')}
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        // The entries last only as long as the drop event: taken now, read after.
        const entries = [...event.dataTransfer.items].flatMap((item) => {
          const entry = item.webkitGetAsEntry();
          return entry ? [entry] : [];
        });
        onFiles(droppedFiles(entries));
      }}
      className={`flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed p-6 text-center transition-colors duration-(--dur-fast) ease-out ${
        dragging ? 'border-accent bg-[#FFC53D0F]' : 'border-line bg-surface-1/40'
      }`}
    >
      <Icon name="folder-open" size={30} />
      <span className="text-fg-muted text-sm">{t('moduleTest.drop')}</span>
      <div className="flex flex-wrap justify-center gap-2">
        <Button icon="folder-open" onClick={() => folderInput.current?.click()}>
          {t('moduleTest.pickFolder')}
        </Button>
        <Button variant="secondary" onClick={() => zipInput.current?.click()}>
          {t('moduleTest.pickZip')}
        </Button>
      </div>
      <input
        ref={folderInput}
        type="file"
        multiple
        hidden
        aria-label={t('moduleTest.folder')}
        onChange={(event) => picked(event.target)}
      />
      <input
        ref={zipInput}
        type="file"
        accept=".zip"
        hidden
        aria-label={t('moduleTest.zip')}
        onChange={(event) => picked(event.target)}
      />
    </section>
  );
}

/** «Тест модуля» (D-153, docs/03-modules.md §9): the author drops the module the chat made,
 *  sees what is wrong with it — in words to paste back into the chat — and plays it as every
 *  role at once, each frame reloadable, to see it survive. */
export function ModuleTestScreen({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const { copied, copy } = useCopy();
  const [bundle, setBundle] = useState<ModuleBundle | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [content, setContent] = useState('{}');
  const [settings, setSettings] = useState('{}');
  // A run is its content and settings as they stood when it was started.
  const [run, setRun] = useState<{ id: number; content: unknown; settings: unknown } | null>(null);
  const [events, setEvents] = useState<{ id: number; event: TableEvent }[]>([]);

  const load = async (files: Promise<Map<string, Uint8Array>>) => {
    const read = readBundle(await files);
    setRun(null);
    setEvents([]);
    if (!read.ok) {
      setBundle(null);
      setProblems(read.problems);
      return;
    }
    setBundle(read.bundle);
    setProblems([]);
    setSettings(JSON.stringify(defaultsOf(read.bundle.manifest.settings), null, 2));
    setContent(JSON.stringify(read.bundle.manifest.example ?? {}, null, 2));
  };

  const cellContent = parsed(content);
  const cellSettings = parsed(settings);
  const table = useMemo(() => {
    if (!bundle || !run) return null;
    return new LocalTable(
      {
        manifest: bundle.manifest,
        content: run.content,
        settings: run.settings,
        players: PLAYERS,
        picker: 1,
        price: TEST_PRICE,
        language: 'uk',
        assets: bundle.assets,
      },
      (event) => setEvents((earlier) => [...earlier, { id: earlier.length, event }]),
    );
  }, [bundle, run]);
  useEffect(() => () => table?.close(), [table]);
  const page = useMemo(
    () =>
      bundle
        ? frameDocument({
            html: bundle.html,
            code: bundle.code,
            theme: currentFrameTheme(),
            bridge: BRIDGE_SCRIPT,
          })
        : '',
    [bundle],
  );

  const report = problems.join('\n');

  return (
    <Screen>
      <ScreenBar>
        <IconButton
          icon="arrow-left"
          label={t('bar.back')}
          variant="quiet"
          size="sm"
          onClick={onClose}
        />
        <Wordmark>S.V.O.Y.A.K</Wordmark>
        <span className="font-semibold text-fg-secondary text-sm">{t('moduleTest.title')}</span>
        <BarSpacer />
        <ScreenTools />
      </ScreenBar>

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
        <div className="flex flex-col gap-2 rounded-md border border-line-subtle bg-surface-2 p-3 text-sm">
          <span className="font-semibold">{t('moduleTest.create')}</span>
          <span className="text-fg-secondary">{t('moduleTest.createHint')}</span>
          <Button
            size="sm"
            icon={copied === 'prompt' ? 'check' : 'copy'}
            onClick={() => copy('prompt', MODULE_PROMPT)}
          >
            {t('moduleTest.copyPrompt')}
          </Button>
        </div>
        <ModuleDrop onFiles={(files) => void load(files)} />

        {problems.length > 0 ? (
          <div className="flex flex-col gap-2 rounded-md border border-[#F2445C59] bg-[#F2445C14] p-3 text-sm">
            <span className="font-semibold text-red-300">{t('moduleTest.problems')}</span>
            <ul className="flex list-disc flex-col gap-1 pl-5">
              {problems.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
            <Button
              size="sm"
              icon={copied === 'report' ? 'check' : 'copy'}
              onClick={() => copy('report', report)}
            >
              {t('moduleTest.copyForChat')}
            </Button>
          </div>
        ) : null}

        {bundle ? (
          <>
            <span className="text-green-300 text-sm">
              {t('moduleTest.ready', {
                name: bundle.manifest.name.uk,
                version: bundle.manifest.version,
              })}
            </span>
            <div className="grid gap-2 desk:grid-cols-2">
              <label className="flex flex-col gap-1 text-sm">
                {t('moduleTest.content')}
                <textarea
                  value={content}
                  onChange={(event) => setContent(event.target.value)}
                  className="h-32 rounded-sm border border-line bg-sunken p-2 font-mono text-xs"
                />
              </label>
              <label className="flex flex-col gap-1 text-sm">
                {t('moduleTest.settings')}
                <textarea
                  value={settings}
                  onChange={(event) => setSettings(event.target.value)}
                  className="h-32 rounded-sm border border-line bg-sunken p-2 font-mono text-xs"
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="primary"
                icon="play"
                disabled={!cellContent || !cellSettings}
                onClick={() => {
                  if (!cellContent || !cellSettings) return;
                  setEvents([]);
                  setRun((earlier) => ({
                    id: (earlier?.id ?? 0) + 1,
                    content: cellContent.value,
                    settings: cellSettings.value,
                  }));
                }}
              >
                {t('moduleTest.run')}
              </Button>
            </div>
          </>
        ) : null}

        {table ? <TestTable key={run?.id} table={table} page={page} /> : null}

        {events.length > 0 ? (
          <ul className="flex flex-col gap-1 text-sm">
            {events.map(({ id, event }) => (
              <li key={id} className={event.kind === 'result' ? 'text-green-300' : 'text-red-300'}>
                {event.kind === 'result'
                  ? t('moduleTest.result', { summary: event.summary, scores: scoresLine(event) })
                  : t('moduleTest.refused', { copy: event.copy, reason: event.reason })}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </Screen>
  );
}
