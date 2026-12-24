import type {
  ModuleControls,
  ModuleCue,
  ModuleManifest,
  ModuleMedia,
  ModuleProposal,
  ModuleViewer,
  ToModule,
} from '@svoyak/protocol';

export interface TablePlayer {
  seat: number;
  name: string;
  pic: string | null;
}

/** The cell the test plays: its module, what the author put in it, and who is at the table. */
export interface TableCell {
  manifest: ModuleManifest;
  content: unknown;
  settings: unknown;
  players: TablePlayer[];
  picker: number | null;
  price: number;
  language: 'uk' | 'ru' | 'en';
  assets: Record<string, string>;
}

/** One copy of the module: who it is, and how to reach its frame. */
export interface TableCopy {
  viewer: ModuleViewer;
  post: (message: ToModule) => void;
}

/** What the game draws around the module's stage (D-155): its controls, and the buzzer
 *  while a race is open — the seats it is open for. */
export interface TableScreen {
  controls: ModuleControls;
  race: number[] | null;
  /** Seats that passed the whole question. */
  passedAll: number[];
  /** What each seat last typed in the game's answer field — for the host's verdict. */
  answers: Record<number, string>;
  /** The module's proposed result, once it has finished, for the host to accept or decline. */
  proposal: ModuleProposal | null;
  /** What the module is playing; null when nothing is. */
  media: ModuleMedia | null;
  /** The module's last short sound; null before its first. */
  cue: ModuleCue | null;
}

export type TableEvent =
  | ({ kind: 'result' } & ModuleProposal)
  | { kind: 'refused'; copy: string; reason: string }
  /** The module's own code threw: the author is told what, and where, to take to the chat. */
  | { kind: 'threw'; copy: string; reason: string };
