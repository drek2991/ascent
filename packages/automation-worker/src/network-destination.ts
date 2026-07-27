import { lookup } from "node:dns/promises";
import ipaddr from "ipaddr.js";
import type { AutomationProtocolError } from "@ascent/shared";

export interface ResolvedAddress {
  address: string;
  family: 4 | 6;
}

export type ResolveHostname = (
  hostname: string,
) => Promise<readonly ResolvedAddress[]>;

const NON_PUBLIC_DESTINATION_MESSAGE =
  "This URL does not resolve to a public internet destination.";

function destinationError(): AutomationProtocolError {
  return {
    code: "NON_PUBLIC_NETWORK_DESTINATION",
    message: NON_PUBLIC_DESTINATION_MESSAGE,
  };
}

export function isGloballyRoutableAddress(address: string) {
  try {
    const parsed = ipaddr.process(address);
    if (parsed.range() !== "unicast") return false;
    if (parsed.kind() === "ipv4") return true;
    const first = parsed.toByteArray()[0];
    return first !== undefined && (first & 0xe0) === 0x20;
  } catch {
    return false;
  }
}

export const resolveHostname: ResolveHostname = async (hostname) => {
  const addresses = await lookup(hostname, { all: true, verbatim: true });
  return addresses.flatMap((entry) =>
    entry.family === 4 || entry.family === 6
      ? [{ address: entry.address, family: entry.family }]
      : [],
  );
};

export async function assertPublicNetworkDestination(
  url: URL,
  resolve: ResolveHostname = resolveHostname,
) {
  let addresses: readonly ResolvedAddress[];
  try {
    addresses = await resolve(url.hostname.replace(/^\[|\]$/g, ""));
  } catch {
    throw destinationError();
  }
  if (
    addresses.length === 0 ||
    addresses.some((entry) => !isGloballyRoutableAddress(entry.address))
  ) {
    throw destinationError();
  }
}

export function assertPublicServerAddress(address: string | undefined) {
  if (!address || !isGloballyRoutableAddress(address)) {
    throw destinationError();
  }
}
