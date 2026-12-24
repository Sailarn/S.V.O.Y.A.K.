import type { LinePiece } from '@/screens/game/feedLine';

/** A stretch of an event's sentence: a person's name, points, or plain words. */
export interface LineMark {
  text: string;
  mark: 'name' | 'points' | null;
}

// Characters no keyboard types, wrapped round a value before the translation places it, so it
// can be found again in the finished sentence whatever the language's word order.
const NAME = { start: '\uE000', end: '\uE001' };
const POINTS = { start: '\uE002', end: '\uE003' };
const MARKED = /\uE000([^\uE001]*)\uE001|\uE002([^\uE003]*)\uE003/g;

const NAMES = ['who', 'subject', 'other', 'name', 'names'];
const POINT_VALUES = ['change'];
/** Lines whose «from» and «to» are names, or a score, rather than seats. */
const ENDS: Record<string, typeof NAME> = {
  'feed.nameAccepted': NAME,
  'feed.scoreChanged': POINTS,
  'feed.scoreChangedBecause': POINTS,
};

function wrapped(value: string | number, { start, end }: typeof NAME): string {
  return `${start}${value}${end}`;
}

/** A line's values, the names and points among them marked for `marksIn` to find. */
export function markedParams({ key, params }: LinePiece): LinePiece['params'] {
  return Object.fromEntries(
    Object.entries(params).map(([name, value]) => {
      if (name === 'names') {
        const each = String(value).split(', ');
        return [name, each.map((one) => wrapped(one, NAME)).join(', ')];
      }
      if (NAMES.includes(name)) return [name, wrapped(value, NAME)];
      if (POINT_VALUES.includes(name)) return [name, wrapped(value, POINTS)];
      const ends = name === 'from' || name === 'to' ? ENDS[key] : undefined;
      return [name, ends ? wrapped(value, ends) : value];
    }),
  );
}

/** The finished sentence, split where the marks were put. */
export function marksIn(sentence: string): LineMark[] {
  const marks: LineMark[] = [];
  let read = 0;
  for (const match of sentence.matchAll(MARKED)) {
    if (match.index > read) marks.push({ text: sentence.slice(read, match.index), mark: null });
    const [whole, name, points] = match;
    marks.push(
      name === undefined ? { text: points ?? '', mark: 'points' } : { text: name, mark: 'name' },
    );
    read = match.index + whole.length;
  }
  if (read < sentence.length) marks.push({ text: sentence.slice(read), mark: null });
  return marks;
}
