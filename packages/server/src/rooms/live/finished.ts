import type { WebSocket } from 'ws';
import { finishedQuestion } from '../finishedQuestion.ts';
import { packOf, send, senderOf } from './session.ts';

/** Anyone in the room looks at a question that is over (D-240): it goes to their screen alone. */
export async function handleOpenFinished(socket: WebSocket, heading: string): Promise<void> {
  const room = senderOf(socket)?.room;
  const pack = room ? await packOf(room) : null;
  if (!room) return;
  const question = pack ? finishedQuestion(room, pack, heading) : null;
  send(socket, { t: 'finished_opened', heading, question });
}
