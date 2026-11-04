import type { Budget as BudgetFigures, LimitSetting, Tally } from '@svoyak/protocol';
import { bytes } from '@/format';
import { Panel } from '@/Panel';

const GB = 1024 ** 3;
const LIMIT_PREFIX = 'SVOYAK_';

function Line({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="flex justify-between gap-3 border-t border-line py-1.5 font-mono text-xs">
      <span className="text-muted">{label}</span>
      <span className={tone ?? 'text-fg'}>{value}</span>
    </div>
  );
}

/** "MAX_ROOMS" from "SVOYAK_MAX_ROOMS", in words: "max rooms". */
function limitLabel(name: string): string {
  return name.replace(LIMIT_PREFIX, '').toLowerCase().replaceAll('_', ' ');
}

/** What the hosting allows and what this month is heading for (D-169), and the server's own
 *  limits as set (D-163). */
export function Budget({
  budget,
  limits,
  dataUse,
}: {
  budget: BudgetFigures;
  limits: LimitSetting[];
  dataUse: Tally[] | null;
}) {
  const projectedGb = budget.projectedBytesOut === null ? null : budget.projectedBytesOut / GB;
  const over = projectedGb !== null && projectedGb > budget.freeTrafficGb;
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Panel
        title="Hosting budget"
        delay={330}
        hint="This month's outbound traffic, where it heads at today's pace, the free allowance and what traffic past it would cost, the brake that stops new games before that, how long the free hosting lasts, and what the data folder holds on disk."
      >
        <Line
          label="Traffic out this month"
          value={budget.monthBytesOut === null ? '—' : bytes(budget.monthBytesOut)}
        />
        <Line
          label="At this pace by month's end"
          value={projectedGb === null ? '—' : `${projectedGb.toFixed(1)} GB`}
          tone={over ? 'text-onair' : 'text-good'}
        />
        <Line label="Free each month" value={`${budget.freeTrafficGb} GB`} />
        <Line
          label="Cost past the free part, projected"
          value={budget.projectedCost === null ? '—' : `$${budget.projectedCost.toFixed(2)}`}
          tone={budget.projectedCost ? 'text-onair' : 'text-good'}
        />
        <Line label="Price past it" value={`$${budget.pricePerGb} / GB`} />
        <Line
          label="Traffic brake"
          value={budget.brakeGb === 0 ? 'off' : `stops new games at ${budget.brakeGb} GB`}
        />
        <Line label="Free hosting until" value={budget.freeUntil ?? 'not set'} />
        <div className="mt-3 font-mono text-[11px] tracking-[0.2em] text-muted uppercase">
          Data on disk
        </div>
        {(dataUse ?? []).map((part) => (
          <Line key={part.name} label={part.name} value={bytes(part.count)} />
        ))}
      </Panel>
      <Panel
        title="Limits"
        delay={360}
        hint="The caps the server holds to: each one's value and how close to it things are now; past a cap, new rooms, uploads or connections are turned away."
      >
        {limits.map((limit) => (
          <Line
            key={limit.name}
            label={limitLabel(limit.name)}
            value={limit.value === null ? 'off' : String(limit.value)}
          />
        ))}
      </Panel>
    </div>
  );
}
