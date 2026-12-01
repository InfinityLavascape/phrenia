import { describe, expect, it, vi } from "vitest";
import { CanvasApiError, CanvasClient } from "./canvas";

const response = (body: unknown, headers: HeadersInit = {}, status = 200) =>
  new Response(JSON.stringify(body), { status, headers });

describe("Canvas API client", () => {
  it("follows same-origin Link pagination and sends the token only to Canvas", async () => {
    const fetcher = vi.fn< typeof fetch>()
      .mockResolvedValueOnce(response([{ id: 1, name: "Course 1" }], {
        link: '<https://school.instructure.com/api/v1/courses?page=2>; rel="next"',
      }))
      .mockResolvedValueOnce(response([{ id: 2, name: "Course 2" }]));
    const client = new CanvasClient("https://school.instructure.com", "secret", fetcher);

    await expect(client.listCourses()).resolves.toHaveLength(2);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls[0]?.[1]).toMatchObject({
      headers: { authorization: "Bearer secret", accept: "application/json" },
    });
  });

  it("rejects pagination links to another origin", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response([], {
      link: '<https://attacker.example/api/v1/courses?page=2>; rel="next"',
    }));
    const client = new CanvasClient("https://school.instructure.com", "secret", fetcher);
    await expect(client.listCourses()).rejects.toThrow(/left the configured API origin/);
  });

  it("retries rate limits and surfaces authentication errors", async () => {
    const wait = vi.fn(async () => {});
    const retryingFetch = vi.fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError("temporary network error"))
      .mockResolvedValueOnce(response({ message: "slow down" }, { "retry-after": "1" }, 429))
      .mockResolvedValueOnce(response([{ id: 1, name: "Course" }]));
    const client = new CanvasClient("https://school.instructure.com", "secret", retryingFetch, wait);
    await expect(client.listCourses()).resolves.toHaveLength(1);
    expect(wait.mock.calls).toEqual([[500], [1000]]);

    const unauthorized = new CanvasClient("https://school.instructure.com", "secret", vi.fn<typeof fetch>()
      .mockResolvedValue(response({}, {}, 401)));
    await expect(unauthorized.listCourses()).rejects.toMatchObject<Partial<CanvasApiError>>({ status: 401 });
  });

  it("refuses insecure instance URLs and paths outside the Canvas API", async () => {
    expect(() => new CanvasClient("http://school.instructure.com", "secret")).toThrow(/HTTPS origin/);
    const client = new CanvasClient("https://school.instructure.com", "secret");
    await expect(client.list("https://other.example/collect")).rejects.toThrow(/stay under/);
  });
});
