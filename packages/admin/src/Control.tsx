import { ServiceMode, type ServiceState } from '@svoyak/protocol';
import { useState } from 'react';
import { CloseButton } from '@/CloseButton';
import { ago } from '@/format';
import { Panel } from '@/Panel';

const MODE_LABEL: Record<ServiceMode, string> = {
  [ServiceMode.open]: 'Open',
  [ServiceMode.noNewGames]: 'No new games',
  [ServiceMode.paused]: 'Paused',
};

const MODE_TONE: Record<ServiceMode, string> = {
  [ServiceMode.open]: 'text-good',
  [ServiceMode.noNewGames]: 'text-warn',
  [ServiceMode.paused]: 'text-onair',
};

const MODE_NOTE: Record<ServiceMode, string> = {
  [ServiceMode.open]: 'Taking games and players.',
  [ServiceMode.noNewGames]: 'No new games or newcomers; games already on play to their end.',
  [ServiceMode.paused]: 'Every game paused, no media served. Hosts resume once you open.',
};

function BrakeField({ brakeGb, onSet }: { brakeGb: number; onSet: (gb: number) => void }) {
  const [draft, setDraft] = useState(String(brakeGb));
  const value = Number(draft);
  const valid = draft.trim() !== '' && Number.isFinite(value) && value >= 0;
  return (
    <form
      className="flex items-center gap-2 font-mono text-xs"
      onSubmit={(event) => {
        event.preventDefault();
        if (valid) onSet(value);
      }}
    >
      <label htmlFor="brake" className="text-muted">
        Traffic brake
      </label>
      <input
        id="brake"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        inputMode="numeric"
        className="w-16 rounded-md border border-line bg-room px-2 py-1 text-fg"
      />
      <span className="text-muted">GB / month · 0 is off</span>
      <button
        type="submit"
        disabled={!valid || value === brakeGb}
        className="rounded-md border border-line px-2.5 py-1 uppercase text-muted hover:text-fg disabled:opacity-40"
      >
        Set
      </button>
    </form>
  );
}

/** The server's own switch (D-169): open, take no new games, or pause everything — and the
 *  traffic brake that stops new games by itself past its level. Stopping asks twice. */
export function Control({
  state,
  brakeGb,
  onMode,
  onBrake,
}: {
  state: ServiceState;
  brakeGb: number;
  onMode: (mode: ServiceMode) => void;
  onBrake: (gb: number) => void;
}) {
  return (
    <Panel
      title="Server"
      delay={30}
      hint="Whether the server takes new games and players: open, «No new games» (games under way go on), or «Pause everything». The traffic brake goes to «No new games» by itself past that many GB this month; 0 turns it off."
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className={`font-mono text-2xl font-semibold ${MODE_TONE[state.mode]}`}>
            {MODE_LABEL[state.mode]}
          </div>
          <div className="mt-1 text-xs text-muted">
            {MODE_NOTE[state.mode]}
            {state.since !== null
              ? ` Since ${ago(state.since)}${state.by === 'traffic' ? ', by the traffic brake' : ''}.`
              : ''}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {state.mode === ServiceMode.open ? null : (
            <button
              type="button"
              onClick={() => onMode(ServiceMode.open)}
              className="rounded-md border border-good px-2.5 py-1 font-mono text-[11px] uppercase text-good"
            >
              Open
            </button>
          )}
          {state.mode === ServiceMode.noNewGames ? null : (
            <CloseButton label="No new games" onClose={() => onMode(ServiceMode.noNewGames)} />
          )}
          {state.mode === ServiceMode.paused ? null : (
            <CloseButton label="Pause everything" onClose={() => onMode(ServiceMode.paused)} />
          )}
        </div>
      </div>
      <div className="mt-4 border-t border-line pt-3">
        <BrakeField key={brakeGb} brakeGb={brakeGb} onSet={onBrake} />
      </div>
    </Panel>
  );
}
