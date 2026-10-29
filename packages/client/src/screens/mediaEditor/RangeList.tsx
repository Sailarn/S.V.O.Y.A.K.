import type { TimeRange } from '@svoyak/protocol';
import { type RefObject, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { IconButton } from '@/components/core/IconButton';
import { formatTime, parseTime } from '@/lib/editor/mediaEdit';
import { rangeFrom } from '@/screens/mediaEditor/mediaDraft';
import { useMediaPlayer } from '@/screens/mediaEditor/playerContext';

const MS_PER_SECOND = 1000;

type Player = RefObject<HTMLMediaElement | null>;

function nowMs(player: Player): number {
  return Math.round((player.current?.currentTime ?? 0) * MS_PER_SECOND);
}

/** Plays the stretch once: from its start, stopped at its end. */
function playRange(media: HTMLMediaElement, range: TimeRange): void {
  const stop = () => {
    if (media.currentTime * MS_PER_SECOND < range.toMs) return;
    media.pause();
    media.removeEventListener('timeupdate', stop);
  };
  media.addEventListener('timeupdate', stop);
  media.currentTime = range.fromMs / MS_PER_SECOND;
  void media.play().catch(() => media.removeEventListener('timeupdate', stop));
}

/** A moment typed or taken from the player: kept as typed until it reads as a moment. */
function TimeField({
  label,
  ms,
  onChange,
}: {
  label: string;
  ms: number;
  onChange: (ms: number) => void;
}) {
  const { t } = useTranslation();
  const { player } = useMediaPlayer();
  const [text, setText] = useState(formatTime(ms));
  useEffect(() => setText(formatTime(ms)), [ms]);
  return (
    <span className="flex items-center gap-1 text-fg-secondary text-sm">
      {label}
      <input
        value={text}
        aria-label={label}
        className="w-20 rounded-sm border border-line bg-sunken px-2 py-1 font-mono text-fg text-sm"
        onChange={(event) => {
          setText(event.target.value);
          const read = parseTime(event.target.value);
          if (read !== null) onChange(read);
        }}
        onBlur={() => setText(formatTime(ms))}
      />
      <IconButton
        icon="crosshair"
        size="sm"
        variant="quiet"
        label={t('mediaEditor.markHere')}
        onClick={() => onChange(nowMs(player))}
      />
    </span>
  );
}

/** Stretches of the file — the parts to save, or the stretches to mute — each marked from the
 *  player, listened to, or removed. */
export function RangeList({
  ranges,
  addLabel,
  onChange,
}: {
  ranges: TimeRange[];
  addLabel: string;
  onChange: (ranges: TimeRange[]) => void;
}) {
  const { t } = useTranslation();
  const { player, durationMs } = useMediaPlayer();
  const change = (index: number, range: TimeRange) =>
    onChange(ranges.map((each, at) => (at === index ? range : each)));

  return (
    <div className="flex flex-col gap-2">
      {ranges.map((range, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a stretch is its place in the list
        <div key={index} className="flex flex-wrap items-center gap-2">
          <span className="w-5 text-fg-muted text-sm">{index + 1}</span>
          <TimeField
            label={t('mediaEditor.from')}
            ms={range.fromMs}
            onChange={(fromMs) => change(index, { ...range, fromMs })}
          />
          <TimeField
            label={t('mediaEditor.to')}
            ms={range.toMs}
            onChange={(toMs) => change(index, { ...range, toMs })}
          />
          <IconButton
            icon="play"
            size="sm"
            variant="quiet"
            label={t('mediaEditor.playRange')}
            onClick={() => player.current && playRange(player.current, range)}
          />
          <IconButton
            icon="x"
            size="sm"
            variant="quiet"
            label={t('mediaEditor.remove')}
            onClick={() => onChange(ranges.filter((_, at) => at !== index))}
          />
        </div>
      ))}
      <Button
        size="sm"
        icon="plus"
        disabled={durationMs <= 0}
        onClick={() => onChange([...ranges, rangeFrom(nowMs(player), durationMs)])}
      >
        {addLabel}
      </Button>
    </div>
  );
}
