/** How long the connection waits on the server, and how often it asks (D-116, D-135). */

export const RETRY_SECONDS = 5;

/** How long a socket has to answer when the page comes back to the front (D-116). A phone
 *  freezes a page in the background, and its socket can read open while it is dead; one
 *  that says nothing in this time is replaced at once. */
export const PROBE_TIMEOUT_MS = 2_500;
/** How long a page may spend in the background and still be probed on its return; past it,
 *  its socket is replaced without asking (D-178). iOS freezes a backgrounded app's socket
 *  within seconds and kills it on lock, so the probe would only wait out its own timeout. */
export const LONG_AWAY_MS = 5_000;
/** How long a new socket has to say hello. A phone waking up can leave one connecting for
 *  minutes; given up on, it goes the way of any dropped socket — the countdown, then again. */
export const CONNECT_TIMEOUT_MS = 10_000;
/** How often a connection that is up asks the server for a sign of life. */
export const HEARTBEAT_MS = 10_000;
/** How long a ping may go unanswered — the server saying nothing at all since — before its
 *  socket is taken for dead and replaced (D-135). A phone in front can lose its socket
 *  without ever being told — a mesh handing it to another router — and would otherwise sit
 *  "online", hearing nothing, until the browser gave up minutes later. A live server answers
 *  in milliseconds, through a busy tunnel too. */
export const SILENCE_LIMIT_MS = 15_000;
