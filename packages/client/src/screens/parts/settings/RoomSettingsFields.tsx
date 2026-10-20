import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormRow } from '@/components/forms/FormRow';
import { Input } from '@/components/forms/Input';
import { Slider } from '@/components/forms/Slider';
import { Switch } from '@/components/forms/Switch';
import {
  ROOM_SETTINGS,
  type RoomSetting,
  type RoomSettings,
  type RoomSettingsChange,
} from '@/screens/parts/settings/roomSettings';

/** `draft`: every change goes straight to a draft, as the new-game form keeps one.
 *  `live`: a running game — only the settings that may change mid-game are drawn, and a
 *  slider or a text is sent once it is let go or left, not on every step of a drag or
 *  every key (each change is a line in the feed). */
type Mode = 'draft' | 'live';

/** A value as the field holds it while it is being changed, put back to the room's own
 *  whenever that changes underneath it. */
function useDraft<Value>(value: Value) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return [draft, setDraft] as const;
}

function SliderField({
  setting,
  settings,
  mode,
  onChange,
}: {
  setting: Extract<RoomSetting, { control: 'slider' }>;
  settings: RoomSettings;
  mode: Mode;
  onChange: (change: RoomSettingsChange) => void;
}) {
  const { t } = useTranslation();
  const value = setting.read(settings);
  const [draft, setDraft] = useDraft(value);
  const commit = () => {
    if (draft !== value) onChange(setting.write(draft));
  };

  return (
    <FormRow label={t(setting.label)} {...(setting.hint ? { hint: t(setting.hint) } : {})}>
      <Slider
        value={draft}
        min={setting.min}
        max={setting.max}
        step={setting.step}
        suffix={t('newGame.seconds')}
        aria-label={t(setting.label)}
        onChange={(event) => {
          const next = Number(event.target.value);
          setDraft(next);
          if (mode === 'draft') onChange(setting.write(next));
        }}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
      />
    </FormRow>
  );
}

function TextField({
  setting,
  settings,
  mode,
  onChange,
}: {
  setting: Extract<RoomSetting, { control: 'text' }>;
  settings: RoomSettings;
  mode: Mode;
  onChange: (change: RoomSettingsChange) => void;
}) {
  const { t } = useTranslation();
  const value = setting.read(settings);
  const [draft, setDraft] = useDraft(value);
  const problem = setting.problem?.(draft) ?? null;
  const commit = () => {
    if (draft !== value && problem === null) onChange(setting.write(draft));
  };

  return (
    <Input
      label={t(setting.label)}
      {...(problem ? { error: t(problem) } : setting.hint ? { hint: t(setting.hint) } : {})}
      value={draft}
      maxLength={setting.maxLength}
      autoComplete="off"
      {...(setting.placeholder ? { placeholder: setting.placeholder } : {})}
      onChange={(event) => {
        setDraft(event.target.value);
        if (mode === 'draft') onChange(setting.write(event.target.value));
      }}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
      }}
    />
  );
}

function SwitchField({
  setting,
  settings,
  onChange,
}: {
  setting: Extract<RoomSetting, { control: 'switch' }>;
  settings: RoomSettings;
  onChange: (change: RoomSettingsChange) => void;
}) {
  const { t } = useTranslation();
  const on = setting.read(settings);

  return (
    <FormRow
      label={t(setting.label)}
      {...(setting.hint ? { hint: t(setting.hint) } : {})}
      control="fit"
    >
      <Switch
        checked={on}
        label={on ? t('newGame.on') : t('newGame.off')}
        name={t(setting.label)}
        onChange={(checked) => onChange(setting.write(checked))}
      />
    </FormRow>
  );
}

/** The room's settings as one list of fields (`ROOM_SETTINGS`): all of them on the new-game
 *  form, the live ones in the host's tools — each written once, so the two never drift. */
export function RoomSettingsFields({
  settings,
  mode,
  onChange,
}: {
  settings: RoomSettings;
  mode: Mode;
  onChange: (change: RoomSettingsChange) => void;
}) {
  const shown = ROOM_SETTINGS.filter(
    (setting) => (mode === 'draft' || setting.live) && (setting.shownWhen?.(settings) ?? true),
  );

  return (
    <>
      {shown.map((setting) => {
        if (setting.control === 'switch') {
          return (
            <SwitchField
              key={setting.id}
              setting={setting}
              settings={settings}
              onChange={onChange}
            />
          );
        }
        if (setting.control === 'slider') {
          return (
            <SliderField
              key={setting.id}
              setting={setting}
              settings={settings}
              mode={mode}
              onChange={onChange}
            />
          );
        }
        return (
          <TextField
            key={setting.id}
            setting={setting}
            settings={settings}
            mode={mode}
            onChange={onChange}
          />
        );
      })}
    </>
  );
}
