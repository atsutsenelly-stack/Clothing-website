const store: Record<string, string> = {};
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async (k: string) => store[k] ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => { store[k] = v; }),
  deleteItemAsync: jest.fn(async (k: string) => { delete store[k]; }),
}));

import { api, ApiError, clearTokens, restoreSession, saveTokens } from "@/lib/api";

const json = (status: number, body: unknown) =>
  ({ status, ok: status >= 200 && status < 300, json: async () => body }) as Response;

describe("mobile API client", () => {
  let fetchMock: jest.Mock;
  beforeEach(async () => {
    fetchMock = jest.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    await clearTokens();
  });

  it("identifies itself as the mobile client and sends the bearer token", async () => {
    await saveTokens({ access_token: "acc-1", refresh_token: "ref-1" });
    fetchMock.mockResolvedValueOnce(json(200, { id: 1 }));
    await api("/me");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/api\/v1\/me$/);
    expect(init.headers["X-Client-Type"]).toBe("mobile");
    expect(init.headers.Authorization).toBe("Bearer acc-1");
    expect(store["nellyshop.refresh"]).toBe("ref-1"); // refresh token lives in secure storage
  });

  it("rotates the refresh token once on 401 and retries", async () => {
    await saveTokens({ access_token: "old", refresh_token: "ref-1" });
    fetchMock
      .mockResolvedValueOnce(json(401, { detail: "expired" }))
      .mockResolvedValueOnce(json(200, { access_token: "new", refresh_token: "ref-2" }))
      .mockResolvedValueOnce(json(200, { ok: true }));
    await expect(api("/orders")).resolves.toEqual({ ok: true });
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ refresh_token: "ref-1" });
    expect(fetchMock.mock.calls[2][1].headers.Authorization).toBe("Bearer new");
    expect(store["nellyshop.refresh"]).toBe("ref-2");
  });

  it("forgets a rejected refresh token", async () => {
    await saveTokens({ access_token: null, refresh_token: "stolen-or-reused" });
    fetchMock.mockResolvedValueOnce(json(401, { detail: "Session expired" }));
    expect(await restoreSession()).toBe(false);
    expect(store["nellyshop.refresh"]).toBeUndefined();
  });

  it("turns API errors and network failures into readable messages", async () => {
    fetchMock.mockResolvedValueOnce(json(422, { detail: "Please check the highlighted fields.", errors: [{ field: "address.phone", message: "Invalid phone" }] }));
    const err = (await api("/checkout", { method: "POST", body: {} }).catch((e: unknown) => e)) as ApiError;
    expect(err).toBeInstanceOf(ApiError);
    expect(err.fieldError("phone")).toBe("Invalid phone");
    fetchMock.mockRejectedValueOnce(new TypeError("Network request failed"));
    await expect(api("/products")).rejects.toThrow(/internet connection/);
  });
});
