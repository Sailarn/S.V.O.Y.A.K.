import { LiveRules, type RoomView, type SetAccess } from '@svoyak/protocol';
import { RoomSettingsFields } from '@/screens/parts/settings/RoomSettingsFields';
import type { RoomSettingsChange } from '@/screens/parts/settings/roomSettings';

/** The settings a running game can still change (D-57, D-152), drawn by the same fields as
 *  the new-game form: a rule goes as a live rule, the way in as the room's access. */
export function LiveRoomSettings({
  room,
  onLiveRules,
  onSetAccess,
}: {
  room: RoomView;
  onLiveRules: (rules: Partial<LiveRules>) => void;
  onSetAccess: (access: Omit<SetAccess, 't'>) => void;
}) {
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
      <RoomSettingsFields
        mode="live"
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
