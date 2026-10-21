const TELEGRAM_API = 'https://api.telegram.org';
const SEND_TIMEOUT_MS = 10_000;

/** Sends the owner a message from the server's own Telegram bot (D-165): the bot's token
 *  and the owner's chat are server settings. Whether it went. */
export async function tellOwner(text: string): Promise<boolean> {
  const token = process.env.SVOYAK_ADMIN_TELEGRAM_TOKEN;
  const chat = process.env.SVOYAK_ADMIN_TELEGRAM_CHAT;
  if (!token || !chat) return false;
  try {
    const response = await fetch(`${TELEGRAM_API}/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text }),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    return response.ok;
  } catch {
    return false;
  }
}
