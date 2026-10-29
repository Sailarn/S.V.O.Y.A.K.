import { createReadStream } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { MEDIA_EDIT_PARAM, MEDIA_EXTENSION_HEADER, MediaEdit } from '@svoyak/protocol';
import { clientAddress } from '../limits/address.ts';
import { takeConvertTurn } from '../limits/gates.ts';
import { contentTypeFor, STRANGERS_BYTES_HEADERS } from '../packs/serve.ts';
import { fail, refuse } from '../reply.ts';
import { saveBody } from '../requestBody.ts';
import { editPlan, NothingToEdit } from './editPlan.ts';
import { hasFfmpeg, probe, runFfmpeg } from './ffmpeg.ts';
import { MAX_CONVERT_BYTES } from './routes.ts';

type Edited =
  | { ok: true; path: string; extension: string }
  | { ok: false; status: 413 | 415 | 422; message: string };

function editOf(url: URL): MediaEdit | null {
  try {
    const parsed = MediaEdit.safeParse(JSON.parse(url.searchParams.get(MEDIA_EDIT_PARAM) ?? ''));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** The request's file, written to `folder` as it comes, and the part asked for made of it. */
async function editIn(folder: string, req: IncomingMessage, edit: MediaEdit): Promise<Edited> {
  const source = join(folder, 'source');
  try {
    await saveBody(req, source, MAX_CONVERT_BYTES);
  } catch {
    return { ok: false, status: 413, message: 'The file is too large to edit.' };
  }
  try {
    const plan = editPlan(edit, await probe(source));
    const path = join(folder, `edited.${plan.extension}`);
    await runFfmpeg([...plan.input, '-i', source, ...plan.output, path]);
    return { ok: true, path, extension: plan.extension };
  } catch (error) {
    if (error instanceof NothingToEdit) return { ok: false, status: 422, message: error.message };
    return { ok: false, status: 415, message: 'ffmpeg could not read the file.' };
  }
}

/** The media editor's one part of a file (D-186), under the converter's turns (D-187). */
export async function editRoute(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
): Promise<void> {
  const edit = editOf(url);
  if (!edit) {
    fail(res, 400, 'The edit is not one the media editor makes.');
    return;
  }
  if (!(await hasFfmpeg())) {
    fail(res, 503, 'ffmpeg is not installed on this machine.');
    return;
  }
  const turn = takeConvertTurn(clientAddress(req));
  if (!turn.ok) {
    refuse(req, res, turn.refusal);
    return;
  }
  const folder = await mkdtemp(join(tmpdir(), 'svoyak-edit-'));
  try {
    const edited = await editIn(folder, req, edit).finally(turn.release);
    if (!edited.ok) {
      fail(res, edited.status, edited.message);
      return;
    }
    res.writeHead(200, {
      ...STRANGERS_BYTES_HEADERS,
      'content-type': contentTypeFor(edited.path),
      [MEDIA_EXTENSION_HEADER]: edited.extension,
    });
    await pipeline(createReadStream(edited.path), res).catch(() => res.destroy());
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
