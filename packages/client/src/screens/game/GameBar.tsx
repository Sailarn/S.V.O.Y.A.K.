import type { RoomView } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/core/Badge';
import { Button } from '@/components/core/Button';
import { IconButton } from '@/components/core/IconButton';
import { Logo } from '@/components/Logo';
import { BarSpacer, ScreenBar } from '@/components/Screen';
import { unlockSounds } from '@/lib/sound/soundBoard';
import { barState } from '@/screens/game/barState';
import { ProfileButton } from '@/screens/game/ProfilePanel';
import { ScreenTools } from '@/screens/parts/ScreenTools';

/** The game's top bar: the round, the sound's state, settings, profile and the way out. */
export function GameBar({
  room,
  soundOff,
  phone,
  onLeave,
}: {
  room: RoomView;
  soundOff: boolean;
  phone: boolean;
  onLeave: () => void;
}) {
  const { t } = useTranslation();
  const bar = barState(room);
  return (
    <ScreenBar tight>
      <Logo size="bar" />
      {/* Which round this is matters just as much on a phone as on the desk — it stays
          a real label on both, not a dot with the number hidden in a tooltip. */}
      <Badge tone={bar.tone} {...(room.game ? {} : { dot: true })}>
        {t(bar.key, bar.params)}
      </Badge>
      {soundOff && !phone ? (
        // Its own tap is what turns the sound on (D-136).
        <Button variant="danger" size="sm" icon="volume-x" onClick={unlockSounds}>
          {t('board.soundOff')}
        </Button>
      ) : null}
      <BarSpacer />
      {soundOff && phone ? (
        // A phone's bar has no room for the words: the same tap, as an icon by settings.
        <IconButton
          icon="volume-x"
          label={t('board.soundOff')}
          variant="danger"
          size="sm"
          className="phone:size-10"
          onClick={unlockSounds}
        />
      ) : null}
      <ScreenTools />
      <ProfileButton />
      <IconButton
        icon="log-out"
        label={t('lobby.leave')}
        variant="quiet"
        size="sm"
        className="phone:size-10"
        onClick={onLeave}
      />
    </ScreenBar>
  );
}
