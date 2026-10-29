import type { ContentItem, Pack, Question, QuestionKind, Round } from './model.ts';

// What a pack holds, counted and walked: for the host before a game, and for the checks.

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
