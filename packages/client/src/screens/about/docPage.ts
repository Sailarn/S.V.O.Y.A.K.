/** A page of plain reading — About, How to play — laid out as data: its words live under
 *  `<page>.<section>.<key>` in every language, so the page is one structure and three texts. */
export interface DocSection {
  id: string;
  /** Paragraphs, in order. */
  text?: readonly string[];
  /** A numbered list, after the paragraphs. */
  steps?: readonly string[];
  /** A bulleted list, after the paragraphs. */
  points?: readonly string[];
  /** The third-party parts the app is made with, last on the page. */
  parts?: readonly ThirdPartyPart[];
}

export interface DocPage {
  /** The translation key every string of the page sits under. */
  id: 'about' | 'guide';
  sections: readonly DocSection[];
}

export interface ThirdPartyPart {
  name: string;
  licence: string;
  url: string;
}

/** Links a page's text may carry, by the tag that marks them in the translations. */
export const DOC_LINKS = {
  sigame: 'https://vladimirkhil.com/si/game',
  mit: 'https://opensource.org/license/mit',
} as const;
