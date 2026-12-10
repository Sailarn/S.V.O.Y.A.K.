/** How many characters behind the reading's edge are still fading in, so the text glides
 *  on rather than ticking a letter at a time. */
const FADE_CHARACTERS = 6;

/** Text being read out, `read` characters of it so far (a fraction mid-letter). The whole
 *  text is laid out from the start, the unread part kept invisible, so its lines break
 *  where they will once it is all shown and never jump while it grows. */
export function ReadText({ text, read: readSoFar }: { text: string; read: number }) {
  // Stretched so the fade is over, the last letter solid, the moment all of it is read.
  const read = text.length === 0 ? 0 : (readSoFar * (text.length + FADE_CHARACTERS)) / text.length;
  const edge = Math.min(text.length, Math.max(0, Math.ceil(read)));
  const solid = Math.min(edge, Math.max(0, Math.floor(read) - FADE_CHARACTERS));
  const fading = Array.from({ length: edge - solid }, (_, offset) => solid + offset);

  return (
    <>
      {text.slice(0, solid)}
      {fading.map((position) => (
        <span key={position} style={{ opacity: fadeAt(read, position) }}>
          {text[position]}
        </span>
      ))}
      <span className="invisible" aria-hidden>
        {text.slice(edge)}
      </span>
    </>
  );
}

/** How far a character at `position` has faded in, 0 to 1. */
function fadeAt(read: number, position: number): number {
  return Math.min(1, Math.max(0, (read - position) / FADE_CHARACTERS));
}
