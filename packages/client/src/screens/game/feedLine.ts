import type { FeedEntry, FeedEvent } from '@svoyak/protocol';
import { minutesText } from '@/screens/game/feedTime';
import { signed } from '@/screens/game/scoreText';

type LineParams = Record<string, string | number>;

/** One translated piece of a line: its key, and what goes into it. */
export interface LinePiece {
  key: string;
  params: LineParams;
}

/** What follows a question nobody scored on: who held the answer, who passed — each its own short piece, read after the line itself. */
export function unscoredExtras(detail: { holder: string | null; passed: string[] }): LinePiece[] {
  const extras: LinePiece[] = [];
  if (detail.holder !== null)
    extras.push({ key: 'feed.unscored.holder', params: { name: detail.holder } });
  if (detail.passed.length > 0) {
    extras.push({ key: 'feed.unscored.passes', params: { names: detail.passed.join(', ') } });
  }
  return extras;
}

/** Which pair of lines (`…On` / `…Off`) a room switch's event reads as. */
const SWITCH_LINES: Partial<Record<FeedEvent, string>> = {
  mediaSoundChanged: 'mediaSound',
  autoPauseChanged: 'autoPause',
  passwordChanged: 'password',
  listedChanged: 'listed',
  voiceLinkChanged: 'voiceLink',
};

/** An appeal's line: who appealed and which way, or how the vote ended. */
function appealLine(event: FeedEvent | undefined, mine: boolean): string {
  if (event === 'appealStarted') return mine ? 'feed.appealMine' : 'feed.appealAgainst';
  return event === 'appealAccepted' ? 'feed.appealAccepted' : 'feed.appealRejected';
}

/** Which translation a room event reads as, and what goes into it. The entry carries names
 *  and numbers only; the sentence is each reader's own language (D-37). */
export function feedLine(entry: FeedEntry): LinePiece {
  const params: LineParams = { who: entry.who };
  const detail = entry.detail;

  switch (detail?.kind) {
    case 'moduleJudged':
      return {
        key: detail.outcome === 'right' ? 'feed.moduleRight' : 'feed.moduleWrong',
        params: { ...params, subject: detail.subject },
      };
    case 'verdict':
      return {
        key: 'feed.verdict',
        params: { ...params, subject: detail.subject, change: signed(detail.delta) },
      };
    case 'moduleScore':
      return {
        key: 'feed.moduleScore',
        params: { ...params, subject: detail.subject, change: signed(detail.delta) },
      };
    case 'score':
      return {
        key: detail.reason ? 'feed.scoreChangedBecause' : 'feed.scoreChanged',
        params: {
          ...params,
          subject: detail.subject,
          from: detail.from,
          to: detail.to,
          ...(detail.reason ? { reason: detail.reason } : {}),
        },
      };
    case 'seats': {
      const seats = { ...params, subject: detail.subject, from: detail.from, to: detail.to };
      return detail.other === null
        ? { key: 'feed.seatMoved', params: seats }
        : { key: 'feed.seatsSwapped', params: { ...seats, other: detail.other } };
    }
    case 'seat':
      if (detail.subject !== null) {
        return {
          key: 'feed.seatRemovedWith',
          params: { ...params, seat: detail.seat, subject: detail.subject },
        };
      }
      return {
        key: `feed.${entry.event ?? 'seatAdded'}`,
        params: { ...params, seat: detail.seat },
      };
    case 'round':
      return {
        key: `feed.${entry.event ?? 'roundStarted'}`,
        params: { ...params, number: detail.number, name: detail.name },
      };
    case 'appeal':
      return {
        key: appealLine(entry.event, detail.mine),
        params: { ...params, subject: detail.subject },
      };
    case 'appealRight':
      return {
        key: detail.allowed ? 'feed.appealRightOn' : 'feed.appealRightOff',
        params: { ...params, subject: detail.subject },
      };
    case 'switch': {
      const line = (entry.event && SWITCH_LINES[entry.event]) ?? 'mediaSound';
      return { key: `feed.${line}${detail.on ? 'On' : 'Off'}`, params };
    }
    case 'strike':
      return {
        key: 'feed.themeStruck',
        params: { ...params, subject: detail.subject, theme: detail.theme },
      };
    case 'verdictChange':
      return {
        key:
          detail.from.outcome === detail.to.outcome ? 'feed.pointsChanged' : 'feed.verdictChanged',
        params: { ...params, subject: detail.subject, change: signed(detail.delta) },
      };
    case 'question':
      return {
        key: detail.price === 0 ? 'feed.questionUnpriced' : 'feed.question',
        params: { theme: detail.theme, price: detail.price },
      };
    case 'unscored':
      return {
        key: `feed.unscored.${detail.ending}`,
        params: { ...params, theme: detail.theme, price: detail.price },
      };
    case 'renamed':
      return { key: 'feed.nameAccepted', params: { ...params, from: detail.from, to: detail.to } };
    case 'picker':
      return { key: 'feed.pickerChanged', params: { ...params, subject: detail.subject } };
    case 'cell':
      return {
        key: 'feed.autoPicked',
        params: { ...params, theme: detail.theme, price: detail.price },
      };
    case 'preload':
      return detail.failed > 0
        ? {
            key: 'feed.preloadedFailed',
            params: { ...params, number: detail.round, failed: detail.failed },
          }
        : { key: 'feed.preloaded', params: { ...params, number: detail.round } };
    case 'absence':
      return { key: 'feed.absence', params: { ...params, time: minutesText(detail.seconds) } };
    case 'falseStart':
      return detail.on
        ? { key: 'feed.falseStartOn', params: { ...params, seconds: detail.seconds } }
        : { key: 'feed.falseStartOff', params };
    default:
      return { key: `feed.${entry.event ?? 'joined'}`, params };
  }
}
