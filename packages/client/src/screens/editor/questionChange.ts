import type { XmlElement } from '@svoyak/siq/document';

/** How a question's fields change the question they edit. */
export type QuestionChange = (edit: (question: XmlElement) => XmlElement) => void;
