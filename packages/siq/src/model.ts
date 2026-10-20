/** The internal pack model. SIGame's XML is one importer's input, never the shape the
 *  rest of the product works with — the model has room for things `.siq` cannot say. */

export type QuestionKind =
  | 'simple'
  | 'secret'
  | 'secretPublicPrice'
  | 'secretNoQuestion'
  | 'stake'
  | 'stakeAll'
  | 'noRisk'
  | 'forAll';

/** The cat in the bag and its variants: handed to someone else rather than raced for. */
export const SECRET_KINDS: readonly QuestionKind[] = [
  'secret',
  'secretPublicPrice',
  'secretNoQuestion',
];

export type ContentKind = 'text' | 'image' | 'audio' | 'video' | 'html';

/** Content kinds that are files rather than text. */
export type MediaKind = Exclude<ContentKind, 'text'>;

/** `background` plays behind the question; `replic` is a line the host reads aloud. */
export type Placement = 'screen' | 'background' | 'replic';

/** Where a content item's value comes from. `url` is the reliability problem: the file
 *  lives on someone else's server, so it can be reachable for one player and not another
 *  — see the import report's `external`. */
export type ContentSource = 'inline' | 'pack' | 'url';

export interface ContentItem {
  kind: ContentKind;
  /** The text itself, the file's name inside the pack, or the URL. */
  value: string;
  source: ContentSource;
  placement: Placement;
  /** The host waits for playback to end before moving on. */
  waitForFinish: boolean;
  /** Seconds the item stays on screen, when the pack says. */
  seconds?: number;
}

/** An audio item that does not wait for its own end: SIGame's background music
 *  (`placement="background"`, its default for audio), playing on under whatever comes after
 *  it rather than as a step of its own. */
export function runsOn(item: ContentItem): boolean {
  return item.kind === 'audio' && !item.waitForFinish;
}

/** A question's content as SIGame plays it (`QuestionEngine`): one step at a time, each
 *  gathering items until one that waits for its own end (`waitForFinish`, on unless the
 *  pack says otherwise), shown together and in place of the step before. Content that ends
 *  on an item that runs on is a last step of its own. */
export function contentSteps(items: ContentItem[]): ContentItem[][] {
  const steps: ContentItem[][] = [];
  let gathering: ContentItem[] = [];
  for (const item of items) {
    gathering.push(item);
    if (item.waitForFinish) {
      steps.push(gathering);
      gathering = [];
    }
  }
  if (gathering.length > 0) steps.push(gathering);
  return steps;
}

export interface AnswerOption {
  /** `A`, `B`, `C`, `D` — the label players pick. */
  label: string;
  content: ContentItem[];
}

/** A price the host or the player names rather than one the board fixed. A step of zero
 *  with an empty range means "the host decides", not "nothing". */
export interface PriceRange {
  minimum: number;
  maximum: number;
  step: number;
}

export interface Question {
  price: number;
  kind: QuestionKind;
  /** The author's note on the question, shown to the whole table with its answer (SIGame's
   *  `comments`). */
  comment?: string;
  /** The author's note for the host alone, while the question is on (`showmanComments`). */
  hostNote?: string;
  /** The type the pack names when it is none this reader knows: played as a plain question,
   *  and the host told (D-105). */
  unknownType?: string;
  /** Answered by a spot on the question's picture (`answerType="point"`, D-106): the
   *  pack's `answerDeviation`, the right spot itself being the right answer. */
  point?: { deviation: number };
  /** What players see and hear while the question runs. */
  prompt: ContentItem[];
  /** SIGame's complicated answer: media, text or both, shown at the reveal. Often the
   *  real answer, with `right` left empty. */
  answerContent: ContentItem[];
  right: string[];
  wrong: string[];
  /** Present when the pack asks players to pick a lettered option. */
  options?: AnswerOption[];
  /** Seconds to answer this one question, over the room's own clock (`answerDuration`). */
  answerSeconds?: number;
  /** The cat in the bag and its variants only: who may be handed it, and for how much. */
  secret?: {
    /** Who it may be handed to: `any` lets its picker keep it; anything else — SIGame's
     *  `exceptCurrent`, and the default — sends it to somebody else (D-105). */
    selectionMode: string;
    theme?: string;
    price?: PriceRange;
  };
  /** `stake` only, when the pack narrows the allowed bids. */
  stake?: PriceRange;
  /** A module cell (D-153): the module that plays it, and what the pack's author gave it. */
  module?: ModuleCell;
}

/** A question a module plays: which module, at which version, and the cell's own content and
 *  settings, as the module's forms describe them. */
export interface ModuleCell {
  /** `<id>@<version>`, the folder its files sit under in the pack. */
  ref: string;
  content: unknown;
  settings: unknown;
}

export interface Theme {
  name: string;
  comment?: string;
  /** Its questions open one after another, in the pack's order (D-128). */
  sequential?: true;
  questions: Question[];
}

export interface Round {
  name: string;
  kind: 'normal' | 'final';
  /** The author's note on the round, shown when it is announced. */
  comment?: string;
  themes: Theme[];
}

/** One entry of the pack's own manifest: every asset with its SHA-256. */
export interface ManifestFile {
  name: string;
  hash?: string;
}

export interface Pack {
  id: string;
  name: string;
  /** The `.siq` schema version the file declared. */
  formatVersion: number;
  date?: string;
  difficulty?: number;
  language?: string;
  tags: string[];
  authors: string[];
  comment?: string;
  /** The pack's own picture, shown with its name and authors. */
  logo?: ContentItem;
  rounds: Round[];
  files: ManifestFile[];
}

export interface RoundSummary {
  name: string;
  kind: Round['kind'];
  themes: number;
  questions: number;
}

/** What the host is shown before creating a game. */
export interface PackSummary {
  name: string;
  authors: string[];
  language?: string;
  difficulty?: number;
  questions: number;
  rounds: RoundSummary[];
  /** How many questions use each special type; `simple` is left out. */
  specials: Partial<Record<QuestionKind, number>>;
  media: Record<'image' | 'audio' | 'video', number>;
}

export function summarise(pack: Pack): PackSummary {
  const specials: Partial<Record<QuestionKind, number>> = {};
  const media: PackSummary['media'] = { image: 0, audio: 0, video: 0 };
  let questions = 0;

  for (const question of everyQuestion(pack)) {
    questions += 1;
    if (question.kind !== 'simple') specials[question.kind] = (specials[question.kind] ?? 0) + 1;
    for (const item of [...question.prompt, ...question.answerContent]) {
      if (item.kind === 'image' || item.kind === 'audio' || item.kind === 'video') {
        media[item.kind] += 1;
      }
    }
  }

  return {
    name: pack.name,
    authors: pack.authors,
    language: pack.language,
    difficulty: pack.difficulty,
    questions,
    rounds: pack.rounds.map((round) => ({
      name: round.name,
      kind: round.kind,
      themes: round.themes.length,
      questions: round.themes.reduce((total, theme) => total + theme.questions.length, 0),
    })),
    specials,
    media,
  };
}

/** Every content item the pack uses, in pack order: its logo, then each question's prompt,
 *  answer and lettered options. */
export function packContent(pack: Pack): ContentItem[] {
  const items: ContentItem[] = pack.logo ? [pack.logo] : [];
  for (const question of everyQuestion(pack)) {
    items.push(...question.prompt, ...question.answerContent);
    for (const option of question.options ?? []) items.push(...option.content);
  }
  return items;
}

export function* everyQuestion(pack: Pack): Generator<Question> {
  for (const round of pack.rounds) {
    for (const theme of round.themes) {
      yield* theme.questions;
    }
  }
}
