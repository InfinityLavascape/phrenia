import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("execution status, subtasks, evidence and Pomodoro persist", async ({ page, context }) => {
  const email = `step5-${Date.now()}@example.test`;
  await page.goto("/");
  await page.getByRole("button", { name: "no account yet? create one" }).click();
  await page.getByRole("textbox", { name: "name" }).fill("Execution QA");
  await page.getByRole("textbox", { name: "email" }).fill(email);
  await page.getByRole("textbox", { name: "password" }).fill("correct-horse-battery");
  await page.getByRole("button", { name: "create account" }).click();
  await page.getByLabel("first project").fill("Execution project");
  await page.getByLabel("first project").press("Enter");

  await page.getByLabel("add a task to main").fill("lit worksheet");
  await page.getByLabel("add a task to main").press("Enter");
  await page.getByRole("link", { name: "kanban" }).click();
  await expect(page.getByRole("button", { name: "lit worksheet" })).toBeVisible();
  await page.getByLabel("Move lit worksheet").selectOption("in_progress");

  await page.getByRole("button", { name: "lit worksheet" }).click();
  await expect(page.getByText("lit worksheet", { exact: true }).first()).toBeVisible();
  await page.getByLabel("add a subtask").fill("read poems");
  await page.getByLabel("add a subtask").press("Enter");
  await expect(page.getByText("read poems")).toBeVisible();
  await page.getByRole("checkbox", { name: "read poems" }).check();
  await page.getByLabel("progress note").fill("finished the first section");
  await page.getByLabel("progress note").press("Enter");
  await expect(page.getByText("finished the first section")).toBeVisible();

  await page.getByRole("link", { name: "pomodoro" }).click();
  await page.getByRole("button", { name: "Start the timer" }).click();
  await expect(page.getByRole("button", { name: "pause" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "pause" })).toBeVisible();

  await page.getByRole("link", { name: "activity" }).click();
  await expect(page.getByText("finished the first section", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "mark read" }).click();
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);

  await context.close();
});

test("timeline branch edit persists and accessibility remains clean", async ({ page }) => {
  const email = `step3-${Date.now()}@example.test`;
  await page.goto("/");
  await page.getByRole("button", { name: "no account yet? create one" }).click();
  await page.getByRole("textbox", { name: "name" }).fill("Timeline QA");
  await page.getByRole("textbox", { name: "email" }).fill(email);
  await page.getByRole("textbox", { name: "password" }).fill("correct-horse-battery");
  await page.getByRole("button", { name: "create account" }).click();
  await expect(page.getByText("start with a project")).toBeVisible();

  await page.getByLabel("first project").fill("Step 3 QA");
  await page.getByLabel("first project").press("Enter");
  await expect(page.getByText("add a task to main")).toBeVisible();

  const quickAdd = page.getByLabel("add a task to main");
  await quickAdd.fill("lit worksheet #12/10-12/14 ~3h !p1");
  await quickAdd.press("Enter");
  await expect(page.getByRole("button", { name: "lit worksheet, main" })).toBeVisible();

  await page.getByRole("button", { name: "+ branch" }).click();
  await page.getByLabel("name").fill("exam-week");
  await page.getByRole("button", { name: "create branch" }).click();
  await expect(page.getByText("add a task to exam-week")).toBeVisible();

  await page.getByRole("button", { name: "lit worksheet, exam-week" }).click();
  await page.getByLabel("window ends").fill("2026-12-16");
  await page.getByRole("textbox", { name: "what changed? (optional)" }).fill("moved lit");
  await page.getByRole("button", { name: "save to exam-week" }).click();
  await expect(page.getByText("moved lit")).toBeVisible();

  await page.reload();
  await expect(page.getByRole("button", { name: "exam-week", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "lit worksheet, exam-week" })).toBeVisible();

  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
});

test("stale branch save keeps the edit and shows a refused-save alert", async ({ page, context }) => {
  const email = `stale-${Date.now()}@example.test`;
  await page.goto("/");
  await page.getByRole("button", { name: "no account yet? create one" }).click();
  await page.getByRole("textbox", { name: "name" }).fill("Stale QA");
  await page.getByRole("textbox", { name: "email" }).fill(email);
  await page.getByRole("textbox", { name: "password" }).fill("correct-horse-battery");
  await page.getByRole("button", { name: "create account" }).click();
  await expect(page.getByText("start with a project")).toBeVisible();
  await page.getByLabel("first project").fill("Stale project");
  await page.getByLabel("first project").press("Enter");

  const quickAdd = page.getByLabel("add a task to main");
  await quickAdd.fill("review #today");
  await quickAdd.press("Enter");
  await expect(page.getByRole("button", { name: "review, main" })).toBeVisible();

  await page.getByRole("button", { name: "+ branch" }).click();
  await page.getByLabel("name").fill("exam-week");
  await page.getByRole("button", { name: "create branch" }).click();
  await expect(page.getByText("add a task to exam-week")).toBeVisible();

  await page.getByRole("button", { name: "review, exam-week" }).click();
  await expect(page.getByLabel("deadline")).toBeVisible();

  const second = await context.newPage();
  await second.goto("/#/timeline");
  await second.getByRole("button", { name: "exam-week", exact: true }).click();
  await second.getByRole("button", { name: "review, exam-week" }).click();
  await expect(second.getByLabel("deadline")).toBeVisible();

  await page.getByLabel("deadline").fill("2026-12-16");
  await page.getByRole("button", { name: "save to exam-week" }).click();
  await expect(page.getByText("changed \"review\"", { exact: false })).toBeVisible();

  await second.getByLabel("deadline").fill("2026-12-17");
  await second.getByRole("button", { name: "save to exam-week" }).click();
  await expect(second.getByRole("alert")).toContainText("changed since you opened it");
  await expect(second.getByRole("button", { name: "keep my edit open" })).toBeVisible();
});

test("compare and clean merge creates a merge commit", async ({ page }) => {
  const email = `merge-${Date.now()}@example.test`;
  await page.goto("/");
  await page.getByRole("button", { name: "no account yet? create one" }).click();
  await page.getByRole("textbox", { name: "name" }).fill("Merge QA");
  await page.getByRole("textbox", { name: "email" }).fill(email);
  await page.getByRole("textbox", { name: "password" }).fill("correct-horse-battery");
  await page.getByRole("button", { name: "create account" }).click();
  await expect(page.getByText("start with a project")).toBeVisible();
  await page.getByLabel("first project").fill("Merge project");
  await page.getByLabel("first project").press("Enter");

  await page.getByRole("button", { name: "+ branch" }).click();
  await page.getByLabel("name").fill("exam-week");
  await page.getByRole("button", { name: "create branch" }).click();
  await expect(page.getByText("add a task to exam-week")).toBeVisible();

  const quickAdd = page.getByLabel("add a task to exam-week");
  await quickAdd.fill("calc revision #today ~4h");
  await quickAdd.press("Enter");
  await expect(page.getByRole("button", { name: "calc revision, exam-week" })).toBeVisible();

  await page.getByRole("button", { name: "compare" }).click();
  await expect(page.getByText("merge", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "merge into main" })).toBeEnabled();
  await page.getByRole("button", { name: "merge into main" }).click();
  await expect(page.getByRole("status")).toContainText("Merged");

  await page.getByRole("button", { name: "cancel" }).click();
  await expect(page.getByText("add a task to main")).toBeVisible();
});
