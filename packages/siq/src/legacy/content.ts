import { attribute, type Node, textOf } from '../xmlNode.ts';

// How an old pack's `<scenario>` of `<atom>`s becomes today's content (SIGame's own
// `Question.Upgrade`): each atom an item; everything after the first `marker` is the
// answer's content rather than the question's.

/** An old atom's kind, as today's item `type` and `placement`. */
const ATOM_KINDS: Readonly<Record<string, { type?: string; placement?: string }>> = {
  '': {},
  text: {},
  /** A line the host says. */
  say: { placement: 'replic' },
  /** Audio played behind the rest. */
  voice: { type: 'audio', placement: 'background' },
  audio: { type: 'audio' },
  image: { type: 'image' },
  video: { type: 'video' },
  html: { type: 'html' },
};

const MARKER = 'marker';
/** An atom `time` of -1: shown, and the next one follows straight away. */
const NO_WAIT = -1;

/** The atoms of a `<scenario>`, in order — text-only ones arrive as bare strings. */
function atomsOf(scenario: unknown): unknown[] {
  const atoms = (scenario as Node | undefined)?.atom;
  if (atoms === undefined) return [];
  return Array.isArray(atoms) ? atoms : [atoms];
}

/** One atom as today's content item, in the shape `<item>` parses to. */
function itemOf(atom: unknown): Node {
  const node = typeof atom === 'object' && atom !== null ? (atom as Node) : undefined;
  const kind = ATOM_KINDS[attribute(node, 'type') ?? ''] ?? { type: attribute(node, 'type') };
  const value = textOf(atom);
  // `@name` is a file in the pack; anything else in a media atom is a link elsewhere.
  const inPack = value.length > 1 && value.startsWith('@');
  const time = Number(attribute(node, 'time') ?? 0);

  return {
    '#text': inPack ? value.slice(1) : value,
    ...(kind.type ? { '@type': kind.type } : {}),
    ...(kind.placement ? { '@placement': kind.placement } : {}),
    ...(inPack ? { '@isRef': 'True' } : {}),
    ...(time === NO_WAIT ? { '@waitForFinish': 'False' } : {}),
    ...(time > 0 ? { '@duration': String(time) } : {}),
  };
}

/** A scenario's atoms as the question's content and, after a marker, the answer's. */
export function contentOfScenario(scenario: unknown): { question: Node[]; answer: Node[] } {
  const question: Node[] = [];
  const answer: Node[] = [];
  let target = question;
  for (const atom of atomsOf(scenario)) {
    const node = typeof atom === 'object' && atom !== null ? (atom as Node) : undefined;
    if (attribute(node, 'type') === MARKER) {
      target = answer;
      continue;
    }
    target.push(itemOf(atom));
  }
  return { question, answer };
}
