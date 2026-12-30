// What a link or an image in a message may do, as assistant-ui's registry decides it (registry: href), cut to images: one that the
// browser would fetch from another host as the message renders tells that host the chat was viewed, so it waits for a click.

const LOCAL_SCHEME = /^(?:data:image\/|blob:)/i;
const ANY_SCHEME = /^[a-z][a-z\d+.-]*:/i;
// A host no page is on: what resolves to it stayed on the page.
const PAGE = "relative.invalid";

/** Whether fetching `url` asks no other host: a `data:` image, a `blob:`, or a path on this page. */
export function isLocal(url: string): boolean {
  const trimmed = url.trim();
  if (LOCAL_SCHEME.test(trimmed)) {
    return true;
  }
  if (trimmed === "" || ANY_SCHEME.test(trimmed)) {
    return false;
  }
  // Resolved as a browser does, so that `//host`, `/\host` and tabs or newlines inside count as the host they reach.
  return URL.parse(trimmed, `https://${PAGE}/`)?.host === PAGE;
}

/** The host an `http:` or `https:` address points at, without a leading `www.`, or `undefined`. */
export function hostOf(url: string): string | undefined {
  const parsed = URL.parse(url.trim(), `https://${PAGE}/`);
  if (!parsed || parsed.host === PAGE || !["http:", "https:"].includes(parsed.protocol)) {
    return undefined;
  }
  return parsed.hostname.replace(/^www\./, "");
}
