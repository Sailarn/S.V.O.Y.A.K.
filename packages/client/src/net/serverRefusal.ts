/** What the server answered instead of what was asked of it: its status. A request that never
 *  got an answer fails with the browser's own error instead. */
export class ServerRefusal extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`The server answered ${status}`);
    this.name = 'ServerRefusal';
    this.status = status;
  }
}

/** The answer's body is only worth reading when the server gave what was asked for. */
export function acceptedOnly(response: Response): Response {
  if (!response.ok) throw new ServerRefusal(response.status);
  return response;
}
