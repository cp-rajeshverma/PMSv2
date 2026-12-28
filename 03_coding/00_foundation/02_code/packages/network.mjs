// The network address of a browser, to limit how often one network may try something. It is never saved or logged.
import { isIP } from 'node:net';

const MAPPED = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i; // how Node.js writes an IPv4 address on an IPv6 connection
const WITH_PORT = /^(\d+\.\d+\.\d+\.\d+):\d+$|^\[([^\]]+)\](?::\d+)?$/;

/**
 * remote: the other end of the connection. forwarded: the header X-Forwarded-For, which anybody can send. It counts only
 * when the connection comes from webServer, and then only its last place, because the web server wrote that one itself.
 */
export function networkOf({ remote, forwarded = '', webServer }) {
  const direct = oneForm(remote);
  const last = forwarded.split(',').at(-1).trim();
  const [, ipv4, ipv6] = WITH_PORT.exec(last) ?? [];
  const named = webServer && direct === oneForm(webServer) ? oneForm(ipv4 ?? ipv6 ?? last) : undefined;
  return shared(named ?? direct);
}

/** The same address can be written in several ways. Undefined when it is none. */
function oneForm(text = '') {
  const address = text.replace(/%.*$/, ''); // the name of the network card
  const mapped = MAPPED.exec(address)?.[1];
  if (mapped) return mapped;
  if (isIP(address) === 6) return new URL(`http://[${address}]`).hostname.slice(1, -1);
  return isIP(address) === 4 ? address : undefined;
}

/** With IPv6 one computer has countless addresses, and one customer of a provider up to 65,536 networks. Their beginning is the same. */
function shared(address = 'unknown') {
  if (!address.includes(':')) return address;
  const [start, end] = address.split('::').map((part) => part.split(':').filter(Boolean));
  const groups = end ? [...start, ...Array(8 - start.length - end.length).fill('0'), ...end] : start;
  return groups.slice(0, 3).join(':');
}
