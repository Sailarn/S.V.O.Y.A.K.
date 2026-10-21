import { ServiceMode, type ServiceState } from '@svoyak/protocol';
import { create } from 'zustand';
import { connection } from '@/net/connection';

const OPEN: ServiceState = { mode: ServiceMode.open, by: null, since: null };

/** Whether the server takes games right now (D-169), as it says on every connection and
 *  whenever it changes. Open until it says otherwise. */
export const useService = create<{ state: ServiceState }>(() => ({ state: OPEN }));

connection.onMessage((message) => {
  // Every connection starts open; a stopped server says so right behind its welcome.
  if (message.t === 'welcome') useService.setState({ state: OPEN });
  if (message.t === 'service') useService.setState({ state: message.state });
});

export function useServiceState(): ServiceState {
  return useService((store) => store.state);
}
