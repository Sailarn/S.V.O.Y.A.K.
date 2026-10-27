/** The server turned a request away for now (D-163): too many from this address, or it is
 *  full. Worth trying again later, unlike a request that failed. */
export class ServerBusy extends Error {}

export function isServerBusy(status: number): boolean {
  return status === 429 || status === 503;
}
