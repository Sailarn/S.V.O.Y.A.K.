import { PIN_LENGTH, ROOMS_PATH, type Role, type RoomListing } from '@svoyak/protocol';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/core/Badge';
import { Button } from '@/components/core/Button';
import { Icon } from '@/components/core/Icon';
import { IconButton } from '@/components/core/IconButton';
import { Input } from '@/components/forms/Input';
import { BarSpacer, Screen, ScreenBar, Wordmark } from '@/components/Screen';
import { useIndexable } from '@/lib/useIndexable';
import { connection } from '@/net/connection';
import { fetchRoom, findRoomByPin } from '@/net/rooms';
import { JoinRefusal } from '@/screens/parts/JoinRefusal';
import { ScreenTools } from '@/screens/parts/ScreenTools';
import { useRoom } from '@/state/room';

const ROLE_ICON = { host: 'users', player: 'keyboard', watcher: 'image' } as const;

/** Joining, the SIGame way: find the game by its code or in the list, then take whichever
 *  role is still free (D-39). Every failure is this same screen plus a line of text. */
export function JoinScreen({ roomId, onClose }: { roomId?: string; onClose: () => void }) {
  const { t } = useTranslation();
  const [pin, setPin] = useState('');
  const [query, setQuery] = useState('');
  const [rooms, setRooms] = useState<RoomListing[]>([]);
  const [chosen, setChosen] = useState<{
    roomId: string;
    name: string;
    locked: boolean;
    /** Set when the room was found by its code, which is a way in on its own (D-41). */
    pin?: string;
  } | null>(null);
  const [password, setPassword] = useState('');
  const [notFound, setNotFound] = useState(false);
  const join = useRoom((state) => state.join);
  const refused = useRoom((state) => state.refusedBecause);
  const freesAt = useRoom((state) => state.refusedFreesAt);
  const kicked = useRoom((state) => state.kickedFromRoomId);
  useIndexable(false);

  // Someone who opened a room's link is asked about that room, not shown the whole list.
  useEffect(() => {
    if (!roomId || chosen) return;
    void fetchRoom(roomId).then((room) => {
      if (room) setChosen({ roomId: room.roomId, name: room.name, locked: room.locked });
    });
  }, [roomId, chosen]);

  // The list is asked for once, then again whenever the server says it has changed (D-147)
  // — and on every (re)connection, which may have missed a change.
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const response = await fetch(`${ROOMS_PATH}?q=${encodeURIComponent(query)}`);
        if (!response.ok || cancelled) return;
        const body = (await response.json()) as { rooms: RoomListing[] };
        if (!cancelled) setRooms(body.rooms);
      } catch {
        // The server is out of reach: the next reconnection asks again.
      }
    };
    let online = false;
    const stopState = connection.subscribe((state) => {
      const nowOnline = state.status === 'online';
      if (nowOnline && !online) {
        connection.send({ t: 'watch_rooms', on: true });
        void load();
      }
      online = nowOnline;
    });
    const stopMessages = connection.onMessage((message) => {
      if (message.t === 'rooms_changed') void load();
    });
    void load();
    return () => {
      cancelled = true;
      stopState();
      stopMessages();
      connection.send({ t: 'watch_rooms', on: false });
    };
  }, [query]);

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

  if (chosen) {
    return (
      <Screen>
        <ScreenBar>
          <IconButton
            icon="arrow-left"
            label={t('bar.back')}
            variant="quiet"
            size="sm"
            className="phone:size-10"
            onClick={() => setChosen(null)}
          />
          <Wordmark>{chosen.name}</Wordmark>
          <BarSpacer />
          <ScreenTools />
        </ScreenBar>

        <div className="mx-auto flex w-full max-w-110 flex-col gap-3 p-4">
          {/* A code lets a player in by itself, so the password is only asked of someone
              who came by link or list — or who wants a role other than a seat. */}
          {chosen.locked && chosen.pin === undefined ? (
            <Input
              label={t('join.password')}
              type="password"
              value={password}
              autoComplete="off"
              onChange={(event) => setPassword(event.target.value)}
            />
          ) : null}
          <span className="sv-label">{t('join.pickRole')}</span>
          {(['host', 'player', 'watcher'] as Role[]).map((role) => (
            <Button
              key={role}
              size="lg"
              block
              icon={ROLE_ICON[role]}
              variant={role === 'player' ? 'primary' : 'secondary'}
              onClick={() =>
                join({
                  roomId: chosen.roomId,
                  role,
                  password,
                  ...(role === 'player' && chosen.pin ? { pin: chosen.pin } : {}),
                })
              }
            >
              {t(`join.role.${role}`)}
            </Button>
          ))}
          {refused ? <JoinRefusal reason={refused} freesAt={freesAt} /> : null}
        </div>
      </Screen>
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
          {kicked ? <p className="text-sm text-amber-300">{t('lobby.kicked')}</p> : null}
          {notFound ? <p className="text-sm text-red-300">{t('join.noSuchPin')}</p> : null}
          {refused ? <JoinRefusal reason={refused} freesAt={freesAt} /> : null}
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
              {room.locked ? <Icon name="keyboard" size={16} className="text-fg-muted" /> : null}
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
