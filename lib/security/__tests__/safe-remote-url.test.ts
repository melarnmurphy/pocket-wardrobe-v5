import { afterEach, describe, expect, it, vi } from "vitest";

const lookup = vi.fn();

vi.mock("node:dns", () => ({
  promises: { lookup }
}));

describe("safe remote URL guard", () => {
  it("rejects localhost before DNS resolution", async () => {
    const { assertSafeRemoteUrl } = await import("@/lib/security/safe-remote-url");

    await expect(assertSafeRemoteUrl("http://localhost:8000/image.jpg")).rejects.toThrow(/private/i);
    expect(lookup).not.toHaveBeenCalled();
  });

  it("rejects a hostname resolving to a private address", async () => {
    lookup.mockResolvedValueOnce([{ address: "192.168.1.20", family: 4 }]);
    const { assertSafeRemoteUrl } = await import("@/lib/security/safe-remote-url");

    await expect(assertSafeRemoteUrl("https://shop.example/image.jpg")).rejects.toThrow(/private/i);
  });

  it("limits streamed response bodies", async () => {
    const { readResponseTextWithLimit } = await import("@/lib/security/safe-remote-url");
    const response = new Response("this is too long");

    await expect(readResponseTextWithLimit(response, 4)).rejects.toThrow(/too large/i);
  });
});

describe("private address ranges", () => {
  it.each([
    "0.0.0.0", "10.1.2.3", "100.64.0.1", "127.0.0.1", "169.254.169.254", "172.31.0.1", "198.18.0.1",
    "224.0.0.1", "::", "::1", "fd00::1", "fe80::1", "febf::1", "::ffff:127.0.0.1", "::ffff:a9fe:a9fe"
  ])("rejects %s", async (address) => {
    lookup.mockResolvedValueOnce([{ address }]);
    const { assertSafeRemoteUrl } = await import("@/lib/security/safe-remote-url");

    await expect(assertSafeRemoteUrl("https://shop.example/")).rejects.toThrow(/private/);
  });

  it.each(["93.184.216.34", "100.128.0.1", "172.32.0.1", "2606:4700::1", "::ffff:8.8.8.8"])(
    "accepts %s",
    async (address) => {
      lookup.mockResolvedValueOnce([{ address }]);
      const { assertSafeRemoteUrl } = await import("@/lib/security/safe-remote-url");

      await expect(assertSafeRemoteUrl("https://shop.example/")).resolves.toBeInstanceOf(URL);
    }
  );
});

describe("fetchSafeRemoteUrl", () => {
  const fetchMock = vi.fn();
  const redirectTo = (location: string) => new Response(null, { status: 302, headers: { location } });
  const isPublic = (host: string) =>
    Promise.resolve([{ address: host.startsWith("internal") ? "10.0.0.5" : "93.184.216.34" }]);

  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
    lookup.mockReset();
  });

  it("follows a relative redirect to a public address", async () => {
    vi.stubGlobal("fetch", fetchMock);
    lookup.mockImplementation(isPublic);
    fetchMock.mockResolvedValueOnce(redirectTo("/new")).mockResolvedValueOnce(new Response("page"));
    const { fetchSafeRemoteUrl } = await import("@/lib/security/safe-remote-url");

    expect(await (await fetchSafeRemoteUrl("https://shop.example/old")).text()).toBe("page");
    expect(String(fetchMock.mock.calls[1][0])).toBe("https://shop.example/new");
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ redirect: "manual" });
  });

  it("never contacts a private address that a redirect names", async () => {
    vi.stubGlobal("fetch", fetchMock);
    lookup.mockImplementation(isPublic);
    fetchMock.mockResolvedValueOnce(redirectTo("http://internal.example/"));
    const { fetchSafeRemoteUrl } = await import("@/lib/security/safe-remote-url");

    await expect(fetchSafeRemoteUrl("https://shop.example/")).rejects.toThrow(/private/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("gives up on a redirect loop", async () => {
    vi.stubGlobal("fetch", fetchMock);
    lookup.mockImplementation(isPublic);
    fetchMock.mockImplementation(async () => redirectTo("/again"));
    const { fetchSafeRemoteUrl } = await import("@/lib/security/safe-remote-url");

    await expect(fetchSafeRemoteUrl("https://shop.example/", {}, 2)).rejects.toThrow(/too many times/);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
