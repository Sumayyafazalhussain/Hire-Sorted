import "server-only";

import { lookup } from "node:dns/promises";
import { BlockList, isIP, isIPv4 } from "node:net";
import { domainToASCII } from "node:url";
import { MailError } from "./problems";

// People type the name of their mail server, and our server connects to it.
// Without these checks, someone could point it at our own network. So only
// names of public servers are accepted, every address behind the name is
// checked each time, and the connection goes to exactly the checked address.

/** IPv4 addresses that aren't on the public internet. */
const notPublic = new BlockList();
for (const [network, bits] of [
  ["0.0.0.0", 8], // this network
  ["10.0.0.0", 8], // private
  ["100.64.0.0", 10], // shared by internet providers
  ["127.0.0.0", 8], // this computer
  ["169.254.0.0", 16], // local, and where clouds keep their secrets
  ["172.16.0.0", 12], // private
  ["192.0.0.0", 24], // special use
  ["192.0.2.0", 24], // examples
  ["192.31.196.0", 24], // special use
  ["192.52.193.0", 24], // special use
  ["192.88.99.0", 24], // old IPv6 relays
  ["192.168.0.0", 16], // private
  ["192.175.48.0", 24], // special use
  ["198.18.0.0", 15], // speed tests
  ["198.51.100.0", 24], // examples
  ["203.0.113.0", 24], // examples
  ["224.0.0.0", 4], // groups
  ["240.0.0.0", 4], // reserved
] as const) {
  notPublic.addSubnet(network, bits, "ipv4");
}

/** The only part of IPv6 used on the public internet, and what's special inside it. */
const publicV6 = new BlockList();
publicV6.addSubnet("2000::", 3, "ipv6");
const specialV6 = new BlockList();
for (const [network, bits] of [
  ["2001::", 23], // special use, with Teredo, which hides an IPv4 address
  ["2001:db8::", 32], // examples
  ["2002::", 16], // hides an IPv4 address
  ["2620:4f:8000::", 48], // special use
  ["3fff::", 20], // examples
] as const) {
  specialV6.addSubnet(network, bits, "ipv6");
}

export function isPublicAddress(address: string): boolean {
  const kind = isIP(address);
  if (kind === 4) return !notPublic.check(address, "ipv4");
  // An address with a zone, such as fe80::1%eth0, only works on a local network.
  if (kind === 6 && !address.includes("%")) return publicV6.check(address, "ipv6") && !specialV6.check(address, "ipv6");
  return false;
}

/** Endings that only exist inside a company or on one computer. */
const LOCAL_ENDINGS = ["local", "localhost", "localdomain", "internal", "intranet", "private", "corp", "home", "lan", "arpa", "onion", "invalid"];

/**
 * The server's name in its plain form, or null when it can't be a public mail
 * server: an address in numbers, a name without a dot, or a local name.
 */
export function cleanHost(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 300) return null;
  const host = domainToASCII(value.trim().replace(/\.$/, "")).toLowerCase();
  if (!host || host.length > 253 || isIP(host)) return null;
  const labels = host.split(".");
  if (labels.length < 2 || !labels.every((l) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(l))) return null;
  const ending = labels[labels.length - 1];
  if (!/[a-z]/.test(ending) || LOCAL_ENDINGS.includes(ending)) return null;
  return host;
}

/**
 * Looks the name up now and gives back one checked address to connect to.
 * If any address behind the name isn't public, the whole name is refused.
 */
export async function publicAddressOf(name: string, timeoutMs = 8000): Promise<{ host: string; address: string }> {
  const host = cleanHost(name);
  if (!host) throw new MailError("address");

  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new MailError("no-answer")), timeoutMs);
  });
  let found: { address: string; family: number }[];
  try {
    found = await Promise.race([lookup(host, { all: true, verbatim: true }), late]);
  } catch (error) {
    if (error instanceof MailError) throw error;
    // EAI_AGAIN means the lookup itself failed, not that there's no such name.
    throw new MailError((error as NodeJS.ErrnoException).code === "EAI_AGAIN" ? "no-answer" : "server");
  } finally {
    clearTimeout(timer);
  }
  if (found.length === 0) throw new MailError("server");
  if (!found.every(({ address }) => isPublicAddress(address))) throw new MailError("address");
  // Not every host can reach IPv6, so use IPv4 when there is one.
  const address = (found.find((f) => isIPv4(f.address)) ?? found[0]).address;
  return { host, address };
}
