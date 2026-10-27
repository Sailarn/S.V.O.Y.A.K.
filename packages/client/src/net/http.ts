/** How the app's own requests say what they send. */
export const ContentType = {
  json: 'application/json',
  binary: 'application/octet-stream',
} as const;

export const CONTENT_TYPE_HEADER = 'content-type';

export const JSON_BODY = { [CONTENT_TYPE_HEADER]: ContentType.json };
export const BINARY_BODY = { [CONTENT_TYPE_HEADER]: ContentType.binary };
