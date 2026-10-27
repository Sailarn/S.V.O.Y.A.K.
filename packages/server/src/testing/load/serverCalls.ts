import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import {
  type CreatedRoom,
  PACK_NAME_HEADER,
  PACKS_PATH,
  type PackUploadResult,
  ROOMS_PATH,
} from '@svoyak/protocol';
import { folderFor, type Pack } from '@svoyak/siq';
import { base, PLAYERS, packFile, RULES } from './settings.ts';
import { media } from './tally.ts';

/** What the bots ask the server over HTTP: the pack, a room, a round's media. */

export async function uploadPack(): Promise<PackUploadResult> {
  const response = await fetch(`${base}${PACKS_PATH}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/octet-stream',
      [PACK_NAME_HEADER]: encodeURIComponent(basename(packFile)),
    },
    body: readFileSync(packFile),
  });
  if (response.status !== 201)
    throw new Error(`upload: ${response.status} ${await response.text()}`);
  return (await response.json()) as PackUploadResult;
}

export async function openRoom(packId: string): Promise<CreatedRoom> {
  const response = await fetch(`${base}${ROOMS_PATH}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Навантаження', packId, players: PLAYERS, rules: RULES }),
  });
  if (response.status !== 201) throw new Error(`room: ${response.status} ${await response.text()}`);
  return (await response.json()) as CreatedRoom;
}

export function roundEntries(pack: Pack, roundIndex: number): string[] {
  const entries = new Set<string>();
  for (const theme of pack.rounds[roundIndex]?.themes ?? []) {
    for (const question of theme.questions) {
      const items = [
        ...question.prompt,
        ...(question.options ?? []).flatMap((option) => option.content),
        ...question.answerContent,
      ];
      for (const item of items) {
        if (item.source === 'pack' && item.kind !== 'text') {
          entries.add(`${folderFor(item.kind)}/${item.value}`);
        }
      }
    }
  }
  return [...entries];
}

/** One screen loading a round's media, a file at a time, as the app's preload does. */
export async function preload(packId: string, entries: string[]): Promise<void> {
  for (const entry of entries) {
    const path = entry.split('/').map(encodeURIComponent).join('/');
    const startedAt = Date.now();
    try {
      const response = await fetch(`${base}${PACKS_PATH}/${packId}/media/${path}`);
      const body = await response.arrayBuffer();
      if (!response.ok) throw new Error(String(response.status));
      media.files += 1;
      media.bytes += body.byteLength;
      media.ms.push(Date.now() - startedAt);
    } catch {
      media.failed += 1;
    }
  }
}
