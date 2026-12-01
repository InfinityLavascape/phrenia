export interface CanvasPage {
  id: number;
  name: string;
  [key: string]: unknown;
}

export interface CanvasItem extends CanvasPage {
  title: string;
  description?: string | null;
  due_at?: string | null;
  html_url?: string;
}

export class CanvasApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "CanvasApiError";
  }
}

type Fetcher = typeof fetch;
type Sleep = (milliseconds: number) => Promise<void>;

const sleep: Sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

function retryDelay(response: Response, attempt: number): number {
  const retryAfter = response.headers.get("retry-after");
  if (retryAfter && /^\d+(\.\d+)?$/.test(retryAfter)) return Math.min(Number(retryAfter) * 1000, 30_000);
  if (retryAfter) {
    const dateDelay = Date.parse(retryAfter) - Date.now();
    if (Number.isFinite(dateDelay)) return Math.max(0, Math.min(dateDelay, 30_000));
  }
  return Math.min(500 * 2 ** attempt, 8_000);
}

function nextLink(header: string | null): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(/,(?=\s*<)/)) {
    const match = part.match(/<([^>]+)>;\s*rel="?([^";]+)"?/i);
    if (match?.[2] === "next") return match[1];
  }
  return undefined;
}

export class CanvasClient {
  private readonly origin: string;
  private readonly apiRoot: URL;

  constructor(
    instanceUrl: string,
    private readonly accessToken: string,
    private readonly fetcher: Fetcher = fetch,
    private readonly wait: Sleep = sleep,
  ) {
    const instance = new URL(instanceUrl);
    if (instance.protocol !== "https:" || instance.username || instance.password || instance.port) {
      throw new Error("Canvas instance URL must be an HTTPS origin without credentials or a custom port");
    }
    this.origin = instance.origin;
    this.apiRoot = new URL("/api/v1/", instance);
    if (!accessToken) throw new Error("Canvas access token is required");
  }

  async list<T extends CanvasPage>(path: string): Promise<T[]> {
    const first = new URL(path.replace(/^\//, ""), this.apiRoot);
    if (first.origin !== this.origin || !first.pathname.startsWith(this.apiRoot.pathname)) {
      throw new Error("Canvas API path must stay under /api/v1/");
    }

    const results: T[] = [];
    const visited = new Set<string>();
    let url: URL | undefined = first;
    while (url) {
      if (visited.has(url.href)) throw new Error("Canvas pagination loop detected");
      if (visited.size >= 1000) throw new Error("Canvas pagination exceeded 1000 pages");
      visited.add(url.href);
      const response = await this.request(url);
      const page = await response.json() as T[];
      if (!Array.isArray(page)) throw new Error("Canvas API returned an invalid page");
      results.push(...page);

      const next = nextLink(response.headers.get("link"));
      if (!next) break;
      const nextUrl = new URL(next, url);
      if (nextUrl.origin !== this.origin || !nextUrl.pathname.startsWith(this.apiRoot.pathname)) {
        throw new Error("Canvas pagination link left the configured API origin");
      }
      url = nextUrl;
    }
    return results;
  }

  listCourses(): Promise<CanvasPage[]> {
    return this.list<CanvasPage>("courses?enrollment_state=active&per_page=100");
  }

  listAssignments(courseId: number): Promise<CanvasItem[]> {
    return this.list<CanvasItem>(`courses/${courseId}/assignments?per_page=100`);
  }

  listQuizzes(courseId: number): Promise<CanvasItem[]> {
    return this.list<CanvasItem>(`courses/${courseId}/quizzes?per_page=100`);
  }

  private async request(url: URL): Promise<Response> {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      let response: Response;
      try {
        response = await this.fetcher(url, {
          headers: { authorization: `Bearer ${this.accessToken}`, accept: "application/json" },
        });
      } catch (error) {
        if (attempt === 2) throw error;
        await this.wait(Math.min(500 * 2 ** attempt, 8_000));
        continue;
      }
      if (response.ok) return response;
      const retryable = response.status === 429 || response.status >= 500;
      if (!retryable || attempt === 2) {
        throw new CanvasApiError(`Canvas API request failed (${response.status})`, response.status);
      }
      await this.wait(retryDelay(response, attempt));
    }
    throw new Error("Canvas request retry loop ended unexpectedly");
  }
}
