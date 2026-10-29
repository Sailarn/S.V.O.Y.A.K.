/** Hands a file the app made to the person, as a download. */
export function saveFile(bytes: Uint8Array, name: string, type: string): void {
  saveBlob(new Blob([bytes.slice()], { type }), name);
}

/** Hands a file already in memory to the person, as a download. */
export function saveBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // The click has handed the file over by the time the page is free again.
  setTimeout(() => URL.revokeObjectURL(url));
}
