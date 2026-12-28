import type { Pack, Question, Theme } from '@svoyak/siq';
import {
  type ItemPath,
  infoOf,
  itemAt,
  outlineOf,
  questionModel,
  themeQuestionOf,
  type XmlDocument,
} from '@svoyak/siq/document';

/** A pack of one round for the preview's table to play, and where its question is in it. */
export interface PreviewPack {
  pack: Pack;
  question: Question;
  cell: { themeIndex: number; questionIndex: number };
}

/** A neighbour of the previewed question: only its price matters, to an auction's step and a
 *  cat's lowest and highest price. */
function pricedCell(price: number): Question {
  return { price, kind: 'simple', prompt: [], answerContent: [], right: [], wrong: [] };
}

function packOf(round: Pack['rounds'][number]): Pack {
  return { id: '', name: '', formatVersion: 5, tags: [], authors: [], rounds: [round], files: [] };
}

/** The question at `path` as the game would read it, in its own round. A final's is alone in
 *  its round, as it is once the other themes are struck. Null when there is no question there. */
export function previewPack(
  document: XmlDocument,
  path: ItemPath,
  themeName: string,
): PreviewPack | null {
  const [roundIndex = -1, themeIndex = -1, questionIndex = -1] = path;
  const round = outlineOf(document).rounds[roundIndex];
  const themeElement = itemAt(document, path.slice(0, 2));
  const element = itemAt(document, path);
  if (!round || !themeElement || !element) return null;

  const question = questionModel(element, themeQuestionOf(themeElement));
  const { comments } = infoOf(themeElement);
  const theme = (questions: Question[]): Theme => ({
    name: themeName,
    ...(comments ? { comment: comments } : {}),
    questions,
  });
  if (round.final) {
    const themes = [theme([question])];
    return {
      pack: packOf({ name: round.name, kind: 'final', themes }),
      question,
      cell: { themeIndex: 0, questionIndex: 0 },
    };
  }

  const themes = round.themes.map(({ name, questions }, index) => {
    const cells = questions.map(({ price }) => pricedCell(price));
    return index === themeIndex
      ? theme(cells.with(questionIndex, question))
      : { name, questions: cells };
  });
  return {
    pack: packOf({ name: round.name, kind: 'normal', themes }),
    question,
    cell: { themeIndex, questionIndex },
  };
}
