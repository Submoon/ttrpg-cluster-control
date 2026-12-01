/** Makes text safe to serialize as XML 1.0, including malformed UTF-16 from imported data. */
export function xmlSafeText(value: string): string {
  // eslint-disable-next-line no-control-regex -- These ranges are excluded by XML 1.0.
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uD800-\uDFFF\uFFFE\uFFFF]/gu, '\uFFFD')
}
