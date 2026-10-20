import type { CreatedRoom, CreateRoom, RoomListing } from '@svoyak/protocol';
import { ROOMS_PATH } from '@svoyak/protocol';
import { isServerBusy, ServerBusy } from '@/net/serverBusy';

export async function createRoom(request: CreateRoom): Promise<CreatedRoom> {
  const response = await fetch(ROOMS_PATH, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(request),
  });
  if (isServerBusy(response.status)) throw new ServerBusy();
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? '');
  }
  return (await response.json()) as CreatedRoom;
}

export async function fetchRoom(roomId: string) {
  const response = await fetch(`${ROOMS_PATH}/${roomId}`);
  if (!response.ok) return null;
  return (await response.json()) as RoomListing;
}

export async function findRoomByPin(pin: string) {
  const response = await fetch(`${ROOMS_PATH}/by-pin/${pin}`);
  if (!response.ok) return null;
  return (await response.json()) as { roomId: string; name: string; locked: boolean };
}
