import type { Role } from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { IconButton } from '@/components/core/IconButton';
import { Input } from '@/components/forms/Input';
import { BarSpacer, Screen, ScreenBar, Wordmark } from '@/components/Screen';
import { JoinRefusal } from '@/screens/parts/JoinRefusal';
import { ScreenTools } from '@/screens/parts/ScreenTools';
import { useRoom } from '@/state/room';
import { rememberedRoom } from '@/state/roomMemory';

const ROLE_ICON = { host: 'users', player: 'keyboard', watcher: 'image' } as const;

/** A game picked to join, by its code, its link or the list. */
export interface ChosenRoom {
  roomId: string;
  name: string;
  locked: boolean;
  /** Set when the room was found by its code, which is a way in on its own (D-41). */
  pin?: string;
}

/** The second step of joining (D-39): which role to take in the chosen game, and its
 *  password if it has one and this browser hasn't got in with it before (D-177). */
export function JoinRoleScreen({ room, onBack }: { room: ChosenRoom; onBack: () => void }) {
  const { t } = useTranslation();
  const [password, setPassword] = useState('');
  const join = useRoom((state) => state.join);
  const refused = useRoom((state) => state.refusedBecause);
  // A password this browser got in with before is not asked again — unless it has changed.
  const knownPassword = rememberedRoom(room.roomId)?.password;
  return (
    <Screen>
      <ScreenBar>
        <IconButton
          icon="arrow-left"
          label={t('bar.back')}
          variant="quiet"
          size="sm"
          className="phone:size-10"
          onClick={onBack}
        />
        <Wordmark>{room.name}</Wordmark>
        <BarSpacer />
        <ScreenTools />
      </ScreenBar>

      <div className="mx-auto flex w-full max-w-110 flex-col gap-3 p-4">
        {/* A code lets a player in by itself, so the password is only asked of someone
              who came by link or list — or who wants a role other than a seat. */}
        {room.locked &&
        room.pin === undefined &&
        (!knownPassword || refused === 'wrong_password') ? (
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
                roomId: room.roomId,
                role,
                password,
                ...(role === 'player' && room.pin ? { pin: room.pin } : {}),
              })
            }
          >
            {t(`join.role.${role}`)}
          </Button>
        ))}
        {refused ? <JoinRefusal reason={refused} /> : null}
      </div>
    </Screen>
  );
}
