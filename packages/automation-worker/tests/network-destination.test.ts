import { describe, expect, it } from "vitest";
import {
  assertPublicNetworkDestination,
  assertPublicServerAddress,
  isGloballyRoutableAddress,
  type ResolveHostname,
  type ResolvedAddress,
} from "../src/network-destination";

const publicDestinationError = {
  code: "NON_PUBLIC_NETWORK_DESTINATION",
  message: "This URL does not resolve to a public internet destination.",
};

function resolver(...addresses: ResolvedAddress[]): ResolveHostname {
  return async () => addresses;
}

describe("public network destination validation", () => {
  it.each([
    ["public IPv4", [{ address: "8.8.8.8", family: 4 }] as ResolvedAddress[]],
    [
      "public IPv6",
      [{ address: "2606:4700:4700::1111", family: 6 }] as ResolvedAddress[],
    ],
    [
      "mixed public IPv4 and IPv6",
      [
        { address: "1.1.1.1", family: 4 },
        { address: "2606:4700:4700::1111", family: 6 },
      ] as ResolvedAddress[],
    ],
  ])("accepts a hostname with %s results", async (_name, addresses) => {
    await expect(
      assertPublicNetworkDestination(
        new URL("https://jobs.example.com/apply"),
        resolver(...addresses),
      ),
    ).resolves.toBeUndefined();
  });

  it.each([
    ["localhost loopback", "127.0.0.1", 4],
    ["loopback", "127.0.0.2", 4],
    ["RFC1918 private IPv4", "10.12.0.4", 4],
    ["carrier-grade NAT", "100.64.0.1", 4],
    ["documentation IPv4", "192.0.2.10", 4],
    ["IPv6 unique-local", "fd00::1", 6],
    ["IPv6 link-local", "fe80::1", 6],
    ["IPv6 site-local", "fec0::1", 6],
    ["IPv6 documentation", "2001:db8::1", 6],
    ["unallocated IPv6 outside global unicast", "4000::1", 6],
    ["IPv4-mapped IPv6 private", "::ffff:192.168.1.4", 6],
  ])("rejects %s resolution", async (_name, address, family) => {
    await expect(
      assertPublicNetworkDestination(
        new URL("https://jobs.example.com/apply"),
        resolver({ address, family: family as 4 | 6 }),
      ),
    ).rejects.toEqual(publicDestinationError);
  });

  it("rejects mixed public and private results", async () => {
    await expect(
      assertPublicNetworkDestination(
        new URL("https://jobs.example.com/apply"),
        resolver(
          { address: "8.8.8.8", family: 4 },
          { address: "192.168.1.5", family: 4 },
        ),
      ),
    ).rejects.toEqual(publicDestinationError);
  });

  it("returns the same sanitized error for DNS failure and empty results", async () => {
    const dnsFailure: ResolveHostname = async () => {
      throw new Error("getaddrinfo ENOTFOUND jobs.example.com at 10.0.0.2");
    };

    await expect(
      assertPublicNetworkDestination(
        new URL("https://jobs.example.com/apply"),
        dnsFailure,
      ),
    ).rejects.toEqual(publicDestinationError);
    await expect(
      assertPublicNetworkDestination(
        new URL("https://jobs.example.com/apply"),
        resolver(),
      ),
    ).rejects.toEqual(publicDestinationError);
  });

  it("validates the actual connected server address without disclosing it", () => {
    expect(() => assertPublicServerAddress("8.8.8.8")).not.toThrow();
    expect(() => assertPublicServerAddress("192.168.10.7")).toThrowError();
    try {
      assertPublicServerAddress("192.168.10.7");
    } catch (error) {
      expect(error).toEqual(publicDestinationError);
      expect(JSON.stringify(error)).not.toContain("192.168.10.7");
    }
  });

  it("treats mapped IPv4 addresses by their underlying IPv4 range", () => {
    expect(isGloballyRoutableAddress("::ffff:8.8.8.8")).toBe(true);
    expect(isGloballyRoutableAddress("::ffff:10.0.0.1")).toBe(false);
    expect(isGloballyRoutableAddress("::ffff:100.64.0.1")).toBe(false);
  });
});
