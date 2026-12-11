import { type ControlChoice, hearsMedia, type SeatView } from '@svoyak/protocol';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { cn } from '@/lib/cn';
import type { ModuleBundle } from '@/lib/modules/bundle';
import type { LocalTable } from '@/lib/modules/localTable';
import type { TablePlayer } from '@/lib/modules/tableTypes';
import { PlayersStrip } from '@/screens/game/PlayersStrip';
import { HostModulePanel } from '@/screens/modules/HostModulePanel';
import { PlayerModuleControls } from '@/screens/modules/ModuleControls';
import { ModuleCuePlayer } from '@/screens/modules/ModuleCuePlayer';
import { ModuleFrame } from '@/screens/modules/ModuleFrame';
import { ModuleMediaPlayer, mediaKind } from '@/screens/modules/ModuleMediaPlayer';
import { COPIES, useTestPlayers } from '@/screens/modules/testTablePlayers';
import { type PackAudio, useTableMediaUrl } from '@/screens/modules/useTableMediaUrl';

/** The seats as the game's strip draws them, with the points the host accepted. */
function seatViews(players: TablePlayer[], scores: Record<number, number>): SeatView[] {
  return players.map((player) => ({
    ...player,
    score: scores[player.seat] ?? 0,
    away: false,
    hidden: false,
    boundName: null,
    ready: false,
  }));
}

/** The module as the table would see it (D-155), laid out as the game is: the stage — the
 *  module's frame, a player's controls at its foot — the seats under it, and on the host's
 *  screen the side panel with the host's controls. Looked at as the host, either player or the
 *  watcher, every copy running all the while. */
export function TestTable({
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
  const players = useTestPlayers();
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
  const mediaUrl = useTableMediaUrl(screen.media, bundle.assets, packAudio);
  const titleOf = (copy: (typeof COPIES)[number]) => t(copy.label, { seat: copy.viewer.seat });
  if (!current) return null;
  const { viewer } = current;
  const phone = viewer.role === 'player';
  // Only the copy looked through is heard: the others are its neighbours at the same table.
  const heard =
    screen.media && hearsMedia(screen.media, { host: viewer.role === 'host', seat: viewer.seat })
      ? screen.media
      : null;
  const cue =
    screen.cue && hearsMedia(screen.cue, { host: viewer.role === 'host', seat: viewer.seat })
      ? screen.cue
      : null;
  const cueUrl = cue ? bundle.assets[cue.asset] : undefined;
  const use = (choice: ControlChoice) =>
    table.use({ role: viewer.role === 'host' ? 'host' : 'player', seat: viewer.seat }, choice);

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
            {titleOf(copy)}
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
              {cue && cueUrl ? <ModuleCuePlayer cue={cue} url={cueUrl} /> : null}
              {COPIES.map((copy) => (
                <ModuleFrame
                  key={copy.id}
                  id={copy.id}
                  title={titleOf(copy)}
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
                players={players}
                onUse={use}
                onPress={() => viewer.seat !== null && table.press(viewer.seat)}
              />
            ) : null}
          </div>
          <PlayersStrip
            seats={seatViews(players, scores)}
            seatCount={players.length}
            mySeat={viewer.seat}
            answeringSeat={screen.controls.answering}
          />
        </div>
        {viewer.role === 'host' ? (
          <aside className="flex min-h-0 w-85 shrink-0 flex-col gap-2 overflow-y-auto">
            <HostModulePanel
              screen={screen}
              players={players}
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
