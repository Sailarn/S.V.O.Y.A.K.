import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Button } from '@/components/core/Button';
import { Icon } from '@/components/core/Icon';
import { IconButton } from '@/components/core/IconButton';
import { FormRow } from '@/components/forms/FormRow';
import { Input } from '@/components/forms/Input';
import { Slider } from '@/components/forms/Slider';
import { Switch } from '@/components/forms/Switch';
import { BarSpacer, Screen, ScreenBar, Wordmark } from '@/components/Screen';
import { useIndexable } from '@/lib/useIndexable';
import { useLayout } from '@/lib/useLayout';
import { createRoom } from '@/net/rooms';
import { roomRoute } from '@/routes';
import { PackPanel } from '@/screens/parts/PackPanel';
import { ScreenTools } from '@/screens/parts/ScreenTools';
import { FALSE_START_SECONDS, isReadyToCreate, PLAYER_LIMITS, useNewGame } from '@/state/newGame';
import { useRoom } from '@/state/room';
import { rememberCreatedRoom } from '@/state/roomMemory';

const THINK_SECONDS = { min: 5, max: 60, step: 5 } as const;
const ANSWER_SECONDS = { min: 5, max: 60, step: 5 } as const;

/** Screen 2 — New game. Choose a pack, set the rules, create. Whoever creates the game is
 *  its host, and the host never plays, so there is no role row here.
 *
 *  Desktop puts the pack and the rules side by side; the phone is one scrolling column
 *  with the same rows and a pinned Create. Nothing is hidden on the phone.
 *
 *  The pack is only picked here — reading it, checking its media and reporting what is
 *  missing arrives with the importer. */
export function NewGameScreen({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const phone = useLayout() === 'p';
  useIndexable(false);

  const navigate = useNavigate();
  const state = useNewGame();
  const join = useRoom((room) => room.join);
  const ready = isReadyToCreate(state);

  async function create() {
    if (!ready || state.pack === null) return;
    state.setStatus('creating');

    try {
      const room = await createRoom({
        name: state.name.trim(),
        packId: state.pack.packId,
        players: state.players,
        rules: state.rules,
        ...(state.password === '' ? {} : { password: state.password }),
      });
      // Creating a room does not smuggle anyone past its own password: the host enters
      // it like everybody else.
      rememberCreatedRoom(room, state.name.trim());
      join({
        roomId: room.roomId,
        role: 'host',
        ...(state.password === '' ? {} : { password: state.password }),
      });
      void navigate(roomRoute(room.roomId));
    } catch {
      state.setStatus('unavailable');
    }
  }

  const rules = (
    <div className="flex flex-col gap-3">
      <Input
        label={t('newGame.name')}
        placeholder={t('newGame.namePlaceholder')}
        value={state.name}
        maxLength={40}
        onChange={(event) => state.setName(event.target.value)}
      />
      <Input
        label={t('newGame.password')}
        hint={t('newGame.passwordHint')}
        value={state.password}
        maxLength={40}
        autoComplete="off"
        onChange={(event) => state.setPassword(event.target.value)}
      />
      <FormRow label={t('newGame.players')}>
        <Slider
          value={state.players}
          min={PLAYER_LIMITS.min}
          max={PLAYER_LIMITS.max}
          step={1}
          aria-label={t('newGame.players')}
          onChange={(event) => state.setPlayers(Number(event.target.value))}
        />
      </FormRow>
      <FormRow label={t('newGame.thinkTime')} hint={t('newGame.thinkTimeHint')}>
        <Slider
          value={state.rules.thinkSeconds}
          min={THINK_SECONDS.min}
          max={THINK_SECONDS.max}
          step={THINK_SECONDS.step}
          suffix={t('newGame.seconds')}
          aria-label={t('newGame.thinkTime')}
          onChange={(event) => state.setRule('thinkSeconds', Number(event.target.value))}
        />
      </FormRow>
      <FormRow label={t('newGame.answerTime')}>
        <Slider
          value={state.rules.answerSeconds}
          min={ANSWER_SECONDS.min}
          max={ANSWER_SECONDS.max}
          step={ANSWER_SECONDS.step}
          suffix={t('newGame.seconds')}
          aria-label={t('newGame.answerTime')}
          onChange={(event) => state.setRule('answerSeconds', Number(event.target.value))}
        />
      </FormRow>
      <FormRow label={t('newGame.falseStart')} hint={t('newGame.falseStartHint')}>
        <Switch
          checked={state.rules.falseStart}
          label={state.rules.falseStart ? t('newGame.on') : t('newGame.off')}
          onChange={(checked) => state.setRule('falseStart', checked)}
        />
      </FormRow>
      {state.rules.falseStart ? (
        <FormRow label={t('newGame.falseStartSeconds')}>
          <Slider
            value={state.rules.falseStartSeconds}
            min={FALSE_START_SECONDS.min}
            max={FALSE_START_SECONDS.max}
            step={FALSE_START_SECONDS.step}
            suffix={t('newGame.seconds')}
            aria-label={t('newGame.falseStartSeconds')}
            onChange={(event) => state.setRule('falseStartSeconds', Number(event.target.value))}
          />
        </FormRow>
      ) : null}
      <FormRow label={t('newGame.penalty')} hint={t('newGame.penaltyHint')}>
        <Switch
          checked={state.rules.penalty}
          label={state.rules.penalty ? t('newGame.on') : t('newGame.off')}
          onChange={(checked) => state.setRule('penalty', checked)}
        />
      </FormRow>
      <FormRow label={t('newGame.automatic')} hint={t('newGame.automaticHint')}>
        <Switch
          checked={state.rules.automatic}
          label={state.rules.automatic ? t('newGame.on') : t('newGame.off')}
          onChange={(checked) => state.setRule('automatic', checked)}
        />
      </FormRow>
      <FormRow label={t('newGame.finalForEveryone')} hint={t('newGame.finalForEveryoneHint')}>
        <Switch
          checked={state.rules.finalForEveryone}
          label={state.rules.finalForEveryone ? t('newGame.on') : t('newGame.off')}
          onChange={(checked) => state.setRule('finalForEveryone', checked)}
        />
      </FormRow>
      <FormRow label={t('newGame.watchersOnlySound')} hint={t('newGame.watchersOnlySoundHint')}>
        <Switch
          checked={state.rules.watchersOnlySound}
          label={state.rules.watchersOnlySound ? t('newGame.on') : t('newGame.off')}
          onChange={(checked) => state.setRule('watchersOnlySound', checked)}
        />
      </FormRow>
      <p className="text-sm text-fg-muted">{t('newGame.moreRulesLater')}</p>
    </div>
  );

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
        <Wordmark>{t('newGame.title')}</Wordmark>
        <BarSpacer />
        <ScreenTools />
      </ScreenBar>

      <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto p-4 desk:grid-cols-[minmax(0,1fr)_430px] desk:content-start phone:grid-cols-1 phone:gap-3 phone:p-3">
        <section className="flex min-w-0 flex-col gap-2">
          <span className="sv-label">{t('newGame.pack')}</span>
          <PackPanel />
        </section>
        <section className="flex min-w-0 flex-col gap-2">
          <span className="sv-label">{t('newGame.rules')}</span>
          {rules}
        </section>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-line-subtle bg-[color-mix(in_oklab,var(--bg-sunken)_40%,transparent)] px-4 py-3">
        {state.status === 'unavailable' ? (
          <span className="text-sm text-amber-300">{t('newGame.notReady')}</span>
        ) : null}
        <BarSpacer />
        {phone ? null : (
          <Button variant="ghost" size="lg" onClick={onClose}>
            {t('newGame.cancel')}
          </Button>
        )}
        <Button
          variant="primary"
          size="lg"
          icon="check"
          block={phone}
          disabled={!ready || state.status === 'creating'}
          onClick={() => void create()}
        >
          {state.status === 'creating' ? t('newGame.creating') : t('newGame.create')}
        </Button>
      </div>

      {state.status === 'creating' ? (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-(--scrim) text-center backdrop-blur-[6px]">
          <Icon name="refresh-cw" size={28} className="motion-safe:animate-spin" />
          <span className="font-display text-xl font-bold tracking-display">
            {t('newGame.preparing')}
          </span>
        </div>
      ) : null}
    </Screen>
  );
}
