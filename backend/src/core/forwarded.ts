/**
 * Recognising mail that reached this mailbox through auto-forwarding
 * (e.g. college account → personal Gmail). Pure: unit-tested in Node.
 *
 * Gmail's auto-forwarding keeps the original "Delivered-To: <college address>"
 * header and adds "X-Forwarded-For: <college address> <personal address>".
 * Either one proves the mail came through the forward, even when it was sent
 * to a mailing list rather than to you by name.
 */
export interface ForwardingHeaders {
  deliveredTo: string[];
  xForwardedFor: string;
}

export function isForwardedFrom(h: ForwardingHeaders, addresses: string[]): boolean {
  const addrs = addresses.map((a) => a.trim().toLowerCase()).filter(Boolean);
  if (!addrs.length) return false;
  const hay = [...h.deliveredTo, h.xForwardedFor].join(' ').toLowerCase();
  return addrs.some((a) => new RegExp(`(^|[\\s<,;:])${a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[\\s>,;])`).test(hay));
}
