import { PIN_LENGTH } from '@svoyak/protocol';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/core/Badge';
import { Button } from '@/components/core/Button';
import { Icon } from '@/components/core/Icon';
import { IconButton } from '@/components/core/IconButton';
import { Input } from '@/components/forms/Input';
import { BarSpacer, Screen, ScreenBar, Wordmark } from '@/components/Screen';
import { useIndexable } from '@/lib/useIndexable';
import { useRoomList } from '@/lib/useRoomList';
import { fetchRoom, findRoomByPin } from '@/net/rooms';
import { JoinRefusal } from '@/screens/parts/JoinRefusal';
import { type ChosenRoom, JoinRoleScreen } from '@/screens/parts/JoinRoleScreen';
import { QrScanner } from '@/screens/parts/QrScanner';
import { ScreenTools } from '@/screens/parts/ScreenTools';
import { useRoom } from '@/state/room';

/** Joining, the SIGame way: find the game by its code or in the list, then take whichever
 *  role is still free (D-39). Every failure is this same screen plus a line of text. */
export function JoinScreen({ roomId, onClose }: { roomId?: string; onClose: () => void }) {
  const { t } = useTranslation();
  const [pin, setPin] = useState('');
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<ChosenRoom | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [scanning, setScanning] = useState(false);
  const rooms = useRoomList(query);
  const refused = useRoom((state) => state.refusedBecause);
  const kicked = useRoom((state) => state.kickedFromRoomId);
  useIndexable(false);

  // Someone who opened a room's link is asked about that room, not shown the whole list.
  useEffect(() => {
    if (!roomId || chosen) return;
    void fetchRoom(roomId)
      .catch(() => null)
      .then((room) => {
        if (room) setChosen({ roomId: room.roomId, name: room.name, locked: room.locked });
      });
  }, [roomId, chosen]);

  /** Looking up a code shows which game it is; nobody is put in a room until they say
   *  who they want to be. */
  async function lookUpPin() {
    if (pin.length !== PIN_LENGTH) return;
    setNotFound(false);

    const found = await findRoomByPin(pin);
    if (!found) {
      setNotFound(true);
      return;
    }
    setChosen({ roomId: found.roomId, name: found.name, locked: found.locked, pin });
  }

  /** A room read off a game's QR code: asked about, as a room's own link is. */
  async function openScanned(scanned: string) {
    setScanning(false);
    setNotFound(false);
    const room = await fetchRoom(scanned).catch(() => null);
    if (room) setChosen({ roomId: room.roomId, name: room.name, locked: room.locked });
    else setNotFound(true);
  }

  if (chosen) {
    return (
      <JoinRoleScreen
        room={chosen}
        // A room's own link shows only that room: back leaves, rather than land on the
        // same room again.
        onBack={() => (roomId ? onClose() : setChosen(null))}
      />
    );
  }

  return (
    <Screen>
      <ScreenBar>
        <IconButton
          icon="arrow-left"
          label={t('bar.back')}
          variant="quiet"
          size="sm"
          className="phone:size-10"
          onClick={onClose}
        />
        <Wordmark>{t('join.title')}</Wordmark>
        <BarSpacer />
        <ScreenTools />
      </ScreenBar>

      <div className="mx-auto flex w-full max-w-160 min-w-0 flex-col gap-4 overflow-y-auto p-4">
        <section className="flex flex-col gap-2">
          <Input
            label={t('join.pin')}
            hint={t('join.pinHint')}
            value={pin}
            inputMode="numeric"
            maxLength={PIN_LENGTH}
            size="lg"
            className="font-mono"
            onChange={(event) => {
              setPin(event.target.value.replace(/\D/g, ''));
              setNotFound(false);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void lookUpPin();
            }}
          />
          <Button
            variant="primary"
            size="lg"
            block
            icon="arrow-right"
            disabled={pin.length !== PIN_LENGTH}
            onClick={() => void lookUpPin()}
          >
            {t('join.find')}
          </Button>
          {/* The camera exists only on a secure page, and not on every device. */}
          {'mediaDevices' in navigator ? (
            <Button size="lg" block icon="scan-qr-code" onClick={() => setScanning(true)}>
              {t('join.scan')}
            </Button>
          ) : null}
          {scanning ? (
            <QrScanner
              onRoom={(scanned) => void openScanned(scanned)}
              onClose={() => setScanning(false)}
            />
          ) : null}
          {kicked ? <p className="text-sm text-amber-300">{t('lobby.kicked')}</p> : null}
          {notFound ? <p className="text-sm text-red-300">{t('join.noSuchPin')}</p> : null}
          {refused ? <JoinRefusal reason={refused} /> : null}
        </section>

        <section className="flex flex-col gap-2">
          <span className="sv-label">{t('join.games')}</span>
          <Input
            placeholder={t('join.search')}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {rooms.length === 0 ? <p className="text-sm text-fg-muted">{t('join.noGames')}</p> : null}
          {rooms.map((room) => (
            <button
              key={room.roomId}
              type="button"
              onClick={() =>
                setChosen({ roomId: room.roomId, name: room.name, locked: room.locked })
              }
              className="flex cursor-pointer items-center gap-3 rounded-md border border-line-subtle bg-surface-1 px-3 py-2 text-left hover:border-line"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{room.name}</span>
                <span className="block truncate text-xs text-fg-muted">{room.packName}</span>
              </span>
              {room.locked ? (
                <Icon name="lock" size={16} title={t('join.password')} className="text-fg-muted" />
              ) : null}
              {room.startedAt !== null ? <Badge tone="warn">{t('join.playing')}</Badge> : null}
              <span className="text-sm text-fg-muted tabular-nums">
                {room.players}/{room.seats}
              </span>
            </button>
          ))}
        </section>
      </div>
    </Screen>
  );
}
