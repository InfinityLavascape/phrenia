import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function createProject(page: Page, prefix: string) {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "no account yet? create one" }).click();
  await page.getByRole("textbox", { name: "name" }).fill("Step 8/9 QA");
  await page.getByRole("textbox", { name: "email" }).fill(`${prefix}-${Date.now()}@example.test`);
  await page.getByRole("textbox", { name: "password" }).fill("correct-horse-battery");
  await page.getByRole("button", { name: "create account" }).click();
  await page.getByLabel("first project").fill("Step 8/9 project");
  await page.getByLabel("first project").press("Enter");
}

test("AI stays off until opted in and Settings/Planner are accessible", async ({ page }) => {
  let localProviderRequests = 0;
  page.on("request", (request) => {
    if (request.url().startsWith("http://localhost:11434/")) localProviderRequests += 1;
  });
  await createProject(page, "step8");

  await page.goto("/#/settings");
  const enabled = page.getByRole("checkbox", { name: /turn on AI suggestions/ });
  await expect(enabled).not.toBeChecked();
  let accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);

  await page.goto("/#/planner");
  await expect(page.getByText("AI is off.", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "estimate a task" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "what should i do first" })).toBeDisabled();
  expect(localProviderRequests).toBe(0);
  accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
});

test("Ollama settings download a model and Planner accepts, modifies, and rejects suggestions", async ({ page }) => {
  let modelInstalled = false;
  let chatRequests = 0;
  await page.route("http://localhost:11434/**", async (route) => {
    const request = route.request();
    const headers = {
      "access-control-allow-origin": "http://localhost:5173",
      "access-control-allow-methods": "GET, POST, DELETE, OPTIONS",
      "access-control-allow-headers": "content-type",
    };
    if (request.method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers });
      return;
    }
    if (new URL(request.url()).pathname === "/api/tags") {
      await route.fulfill({
        status: 200, headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify({ models: modelInstalled ? [{ name: "gemma4:e2b", size: 1024 }] : [] }),
      });
      return;
    }
    if (new URL(request.url()).pathname === "/api/pull") {
      modelInstalled = true;
      await route.fulfill({
        status: 200, headers: { ...headers, "content-type": "application/x-ndjson" },
        body: '{"status":"pulling manifest"}\n{"status":"success"}\n',
      });
      return;
    }
    if (new URL(request.url()).pathname === "/api/chat") {
      chatRequests += 1;
      await route.fulfill({
        status: 200, headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify({ message: { content: JSON.stringify({
          minutesLow: 60, minutesHigh: 120,
          steps: [{ title: "Review notes", minutes: 60 }],
          assumptions: ["The task is familiar"], confidence: "medium", usedHistory: false,
        }) } }),
      });
      return;
    }
    await route.fulfill({ status: 404, headers, body: "not found" });
  });

  await createProject(page, "ollama");
  await page.goto("/#/settings");
  const enabled = page.getByRole("checkbox", { name: /turn on AI suggestions/ });
  await enabled.click();
  await expect(enabled).toBeChecked();
  await page.getByRole("button", { name: "check Ollama" }).click();
  await expect(page.getByText("Ollama running · 0 models installed")).toBeVisible();
  await page.getByRole("button", { name: "download gemma4:e2b" }).click();
  await expect(page.getByText("Ollama running · 1 model installed")).toBeVisible();
  await expect(page.getByRole("button", { name: "download gemma4:e2b" })).toBeVisible();
  const taskText = page.getByRole("checkbox", { name: /task titles and notes/ });
  await taskText.click();
  await expect(taskText).toBeChecked();

  await page.getByRole("link", { name: "backlog" }).click();
  await page.getByLabel("Add a task").fill("review chemistry");
  await page.getByLabel("Add a task").press("Enter");
  await page.getByRole("checkbox", { name: "select review chemistry" }).check();
  await page.getByRole("button", { name: "plan on timeline" }).click();
  await page.getByRole("link", { name: "AI suggest" }).click();
  const estimate = page.getByRole("button", { name: "estimate a task" });
  await expect(estimate).toBeEnabled();
  await estimate.click();
  await expect(page.getByText("60–120 minutes of focus")).toBeVisible();
  expect(chatRequests).toBe(1);
  let accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);

  await page.getByRole("button", { name: "modify" }).click();
  await page.getByLabel("minimum minutes").fill("90");
  await page.getByLabel("maximum minutes").fill("150");
  await page.getByRole("button", { name: "save modification" }).click();
  await expect(page.getByText("modified · accept to apply")).toBeVisible();
  await page.getByRole("button", { name: "accept" }).click();
  await expect(page.getByText("accepted", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "new chat" }).click();
  await page.getByRole("button", { name: "estimate a task" }).click();
  await expect(page.getByText("60–120 minutes of focus")).toBeVisible();
  await page.getByRole("button", { name: "reject" }).click();
  await expect(page.getByText("rejected", { exact: true })).toBeVisible();
  expect(chatRequests).toBe(2);
});

test("Integrations exposes unconfigured providers and accessible empty evidence", async ({ page }) => {
  await createProject(page, "step7");
  await page.goto("/#/integrations");
  await expect(page.getByRole("heading", { name: "canvas" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "google docs" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "wakatime" })).toBeVisible();
  await expect(page.getByText("No connection evidence yet. Activity is shown here after a provider sync.")).toBeVisible();
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
});

test("Backlog shows Canvas conflict values and resolves the reviewed choice", async ({ page }) => {
  await createProject(page, "canvas-review");
  const projectId = await page.evaluate(async () => {
    const response = await fetch("/api/v1/projects");
    const projects = await response.json() as { id: string }[];
    return projects[0]!.id;
  });
  const review = {
    objectId: "canvas-review-fixture",
    version: "canvas-review-version",
    taskId: "canvas-task-fixture",
    taskTitle: "essay draft",
    previousTitle: "essay draft",
    incomingTitle: "essay draft",
    currentDeadline: "2026-12-05T10:00:00Z",
    previousDeadline: "2026-12-01T10:00:00Z",
    incomingDeadline: "2026-12-02T10:00:00Z",
  };
  let resolved = false;
  await page.route(`**/api/v1/projects/${projectId}/backlog`, async (route) => {
    const response = await route.fetch();
    const data = await response.json() as { canvasReviews: unknown[] };
    await route.fulfill({
      response,
      body: JSON.stringify({ ...data, canvasReviews: resolved ? [] : [review] }),
    });
  });
  await page.route(`**/api/v1/projects/${projectId}/integrations/canvas/objects/${review.objectId}/review`, async (route) => {
    expect(route.request().method()).toBe("POST");
    expect(route.request().headers()["if-match"]).toBe(`"${review.version}"`);
    expect(route.request().postDataJSON()).toEqual({ decision: "keep_mine" });
    resolved = true;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ resolved: true }) });
  });

  await page.goto("/#/backlog");
  await expect(page.getByText(/Canvas moved deadline/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Use Canvas for essay draft" })).toBeVisible();
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
  await page.getByRole("button", { name: "Keep mine for essay draft" }).click();
  await expect(page.getByText("no Canvas changes need review.")).toBeVisible();
});

test("backlog task can be linked to a story and sprint, planned, and covered by burndown", async ({ page }) => {
  await createProject(page, "step9");
  await page.goto("/#/settings");
  const useSprints = page.getByRole("checkbox", { name: /use sprints/ });
  await useSprints.click();
  await expect(useSprints).toBeChecked();

  await page.getByRole("link", { name: "backlog" }).click();
  await page.getByLabel("Add a task").fill("research draft");
  await page.getByLabel("Add a task").press("Enter");
  await expect(page.getByRole("link", { name: "research draft" })).toBeVisible();
  await page.getByRole("checkbox", { name: "select research draft" }).check();
  await page.getByLabel("New story title").fill("as a student, finish research");
  await page.getByRole("button", { name: "link selected tasks" }).click();
  await expect(page.getByText("as a student, finish research")).toBeVisible();
  let accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);

  await page.getByRole("link", { name: "sprints" }).click();
  await page.getByRole("button", { name: "+ new sprint" }).click();
  await page.getByLabel("name", { exact: true }).fill("research week");
  await page.getByLabel("goal").fill("finish the first draft");
  await page.getByRole("button", { name: "create sprint" }).click();
  await expect(page.getByText("research week", { exact: true })).toBeVisible();

  await page.getByRole("link", { name: "backlog" }).click();
  await page.getByRole("checkbox", { name: "select research draft" }).check();
  await page.getByLabel("add selected to sprint").selectOption({ label: "research week" });
  await page.getByRole("button", { name: "add to sprint" }).click();
  const taskSelection = page.getByRole("checkbox", { name: "select research draft" });
  await expect(page.getByText("1 tasks · points are off")).toBeVisible();
  await expect(taskSelection).not.toBeChecked();
  await taskSelection.click();
  await expect(taskSelection).toBeChecked();
  await page.getByRole("button", { name: "remove selected from sprint" }).click();
  await expect(page.getByText("0 tasks · points are off")).toBeVisible();
  await expect(page.getByRole("button", { name: "remove selected from sprint" })).toBeDisabled();
  await taskSelection.click();
  await expect(taskSelection).toBeChecked();
  await page.getByRole("button", { name: "add to sprint" }).click();
  await expect(page.getByText("1 tasks · points are off")).toBeVisible();
  await expect(page.getByRole("button", { name: "remove selected from sprint" })).toBeDisabled();
  await taskSelection.click();
  await expect(taskSelection).toBeChecked();
  const taskHref = await page.getByRole("link", { name: "research draft" }).getAttribute("href");
  expect(taskHref).toBeTruthy();
  await expect(page.getByRole("button", { name: "plan on timeline" })).toBeEnabled();
  await page.getByRole("button", { name: "plan on timeline" }).click();
  await expect(page.getByRole("link", { name: "research draft" })).toHaveCount(0);
  await page.getByRole("link", { name: "timeline" }).click();
  await expect(page.getByRole("button", { name: "research draft", exact: true })).toBeVisible();
  await page.goto(`/${taskHref}`);
  await page.getByRole("button", { name: "done", exact: true }).click();

  await page.getByRole("link", { name: "sprints" }).click();
  await expect(page.locator(".sprint-task-list").getByText("research draft", { exact: true })).toBeVisible();
  await expect(page.getByText("burndown", { exact: true })).toBeVisible();
  const scopeHistory = page.locator(".scope-history-row");
  await expect(scopeHistory.filter({ hasText: "added research draft" })).toHaveCount(2);
  await expect(scopeHistory.filter({ hasText: "removed research draft" })).toHaveCount(1);
  await expect(page.getByText(/0 tasks remaining/)).toBeVisible();
  accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
  await page.getByLabel("Retrospective notes").fill("keep the scope small");
  await page.getByRole("button", { name: "save retrospective" }).click();
  await page.reload();
  await expect(page.getByLabel("Retrospective notes")).toHaveValue("keep the scope small");
  await page.setViewportSize({ width: 700, height: 900 });
  const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  const viewportWidth = await page.evaluate(() => document.documentElement.clientWidth);
  expect(pageWidth).toBeLessThanOrEqual(viewportWidth);
});
