import { asNodes, attribute, type Node, textOf } from '../xmlNode.ts';

// How an old pack's `<type name>` with its `<param>`s becomes today's question type and
// params (SIGame's own `Question.Upgrade`).

/** Old names for types today's format keeps under another name. */
const RENAMED: Readonly<Record<string, string>> = {
  auction: 'stake',
  sponsored: 'noRisk',
  simple: '',
};

const CAT_KINDS = new Set(['cat', 'bagcat']);
/** When a cat's theme and price are told: after it is handed over, before, or never — a
 *  cat with no question at all. */
const KNOWS_KIND: Readonly<Record<string, string>> = {
  after: 'secret',
  before: 'secretPublicPrice',
  never: 'secretNoQuestion',
};

/** A price range the way today's format writes one. */
function numberSet(minimum: number, maximum: number, step: number): Node {
  return {
    '@name': 'price',
    '@type': 'numberSet',
    numberSet: { '@minimum': String(minimum), '@maximum': String(maximum), '@step': String(step) },
  };
}

/** An old cat's `cost`: one price (`500`), a range (`[100;1000]/200`, the step the whole
 *  range when left out), or nothing — all zeros, which today's format reads as the round's
 *  own lowest and highest price. */
export function costRange(cost: string): Node {
  const single = /^\d+$/.exec(cost.trim());
  if (single) return numberSet(Number(cost), Number(cost), 0);
  const range = /\[(\d+);(\d+)\](?:\/(\d+))?/.exec(cost);
  if (!range) return numberSet(0, 0, 0);
  const [, minimum = '0', maximum = '0', step] = range;
  const min = Number(minimum);
  const max = Number(maximum);
  return numberSet(min, max, step === undefined ? max - min : Number(step));
}

function simpleParam(name: string, value: string): Node {
  return { '@name': name, '#text': value };
}

/** An old `<type>` element as today's type name (empty for a plain question) and the
 *  params it carries. */
export function typeOf(type: Node | undefined): { name: string; params: Node[] } {
  const name = attribute(type, 'name') ?? '';
  const params = new Map(
    asNodes(type?.param).map((param) => [attribute(param, 'name') ?? '', textOf(param)]),
  );

  if (CAT_KINDS.has(name)) {
    // A plain `cat` is a `bagcat` told after the hand-over, never kept by its picker.
    const knows = name === 'bagcat' ? (params.get('knows') ?? 'after') : 'after';
    const keepable = name === 'bagcat' && params.get('self') === 'true';
    const selectionMode = simpleParam('selectionMode', keepable ? 'any' : 'exceptCurrent');
    const price = costRange(params.get('cost') ?? '');
    const kind = KNOWS_KIND[knows] ?? 'secret';
    if (kind === 'secretNoQuestion') return { name: kind, params: [price, selectionMode] };
    return {
      name: kind,
      params: [simpleParam('theme', params.get('theme') ?? ''), price, selectionMode],
    };
  }

  const renamed = RENAMED[name];
  if (renamed !== undefined) return { name: renamed, params: [] };
  // Any other type keeps its name, and its params as plain ones.
  return {
    name,
    params: [...params].map(([paramName, value]) => simpleParam(paramName, value)),
  };
}
