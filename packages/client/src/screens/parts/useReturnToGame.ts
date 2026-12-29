import { useNavigate } from 'react-router';
import { roomRoute } from '@/routes';
import type { ContinueOffer } from '@/state/continue';
import { useRoom } from '@/state/room';
import { rememberedRoom } from '@/state/roomMemory';

/** Goes back into a game this browser was in. Someone who walked out goes back as who they were
 *  (D-177); the room asks only if that role is taken by now. */
export function useReturnToGame(): (game: Pick<ContinueOffer, 'roomId' | 'returning'>) => void {
  const navigate = useNavigate();
  const join = useRoom((state) => state.join);
  return ({ roomId, returning }) => {
    const memory = rememberedRoom(roomId);
    if (!returning && memory) join({ roomId, role: memory.role });
    void navigate(roomRoute(roomId));
  };
}
