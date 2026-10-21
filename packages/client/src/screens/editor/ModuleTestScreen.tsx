import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { IconButton } from '@/components/core/IconButton';
import { BarSpacer, Screen, ScreenBar, Wordmark } from '@/components/Screen';
import { type ModuleBundle, readBundle } from '@/lib/modules/bundle';
import { MODULE_PROMPT } from '@/lib/modules/modulePrompt';
import type { TableEvent } from '@/lib/modules/tableTypes';
import { useCopy } from '@/lib/useCopy';
import { ModuleDrop } from '@/screens/modules/ModuleDrop';
import { ModuleTable } from '@/screens/modules/ModuleTable';
import { TEST_PLAYERS } from '@/screens/modules/testTablePlayers';
import { ScreenTools } from '@/screens/parts/ScreenTools';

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
      const name = TEST_PLAYERS.find((player) => player.seat === score.seat)?.name ?? score.seat;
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

        {bundle && run ? (
          <ModuleTable
            key={run.id}
            bundle={bundle}
            content={run.content}
            settings={run.settings}
            price={TEST_PRICE}
            onEvent={(event) => setEvents((earlier) => [...earlier, { id: earlier.length, event }])}
          />
        ) : null}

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
