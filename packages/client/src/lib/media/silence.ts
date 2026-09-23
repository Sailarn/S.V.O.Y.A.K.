const SAMPLE_RATE = 8000;
const SAMPLES = 800;
const HEADER_BYTES = 44;
/** An 8-bit sample's own silence: the middle of its range. */
const SILENT_SAMPLE = 128;

function wavBytes(): Uint8Array {
  const bytes = new Uint8Array(HEADER_BYTES + SAMPLES);
  const view = new DataView(bytes.buffer);
  const ascii = (offset: number, text: string) => {
    for (let index = 0; index < text.length; index += 1) {
      view.setUint8(offset + index, text.charCodeAt(index));
    }
  };
  ascii(0, 'RIFF');
  view.setUint32(4, bytes.length - 8, true);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE, true); // bytes per second, one byte a sample
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  ascii(36, 'data');
  view.setUint32(40, SAMPLES, true);
  bytes.fill(SILENT_SAMPLE, HEADER_BYTES);
  return bytes;
}

/** A tenth of a second of silence, as a file a media element can play — what unlocks an
 *  element for sound without anybody hearing anything. */
export const SILENT_WAV = `data:audio/wav;base64,${btoa(String.fromCharCode(...wavBytes()))}`;
