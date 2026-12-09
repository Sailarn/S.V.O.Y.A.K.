import { LiveRules, type RoomView, type SetAccess } from '@svoyak/protocol';
import { useState } from 'react';
import { TabStrip } from '@/components/core/TabStrip';
import { RoomSettingsFields } from '@/screens/parts/settings/RoomSettingsFields';
import {
  liveTabs,
  type RoomSettingsChange,
  type SettingsTab,
} from '@/screens/parts/settings/roomSettings';

const LIVE_TABS = liveTabs();

/** The settings a running game can still change (D-57, D-152), drawn by the same fields and
 *  under the same tabs as the new-game form: a rule goes as a live rule, the way in as the
 *  room's access. */
export function LiveRoomSettings({
  room,
  onLiveRules,
  onSetAccess,
}: {
  room: RoomView;
  onLiveRules: (rules: Partial<LiveRules>) => void;
  onSetAccess: (access: Omit<SetAccess, 't'>) => void;
}) {
  const [tab, setTab] = useState<SettingsTab>('access');
  const send = ({ rules, password, listed, voiceLink }: RoomSettingsChange) => {
    // Only the live rules are drawn here; anything else would be refused, and is dropped.
    const live = rules ? LiveRules.partial().parse(rules) : {};
    if (Object.keys(live).length > 0) onLiveRules(live);
    const access = {
      ...(password === undefined ? {} : { password }),
      ...(listed === undefined ? {} : { listed }),
      ...(voiceLink === undefined
        ? {}
        : { voiceLink: voiceLink.trim() === '' ? null : voiceLink.trim() }),
    };
    if (Object.keys(access).length > 0) onSetAccess(access);
  };

  return (
    <div className="flex flex-col gap-3">
      <TabStrip tabs={LIVE_TABS} tab={tab} onTab={setTab} />
      <RoomSettingsFields
        view={{ mode: 'live', tab }}
        settings={{
          rules: room.rules,
          password: room.password ?? '',
          listed: room.listed,
          voiceLink: room.voiceLink ?? '',
        }}
        onChange={send}
      />
    </div>
  );
}
