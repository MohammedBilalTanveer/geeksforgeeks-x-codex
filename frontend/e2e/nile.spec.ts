import { expect, test } from "@playwright/test";
import { enterWorld, prepare, problems, say } from "./helpers";

test.beforeEach(async ({ page }) => { await prepare(page); });

test("walk the Nile, compare seasons at a farm and inspect the village grain store", async ({ page }) => {
  const errors = problems(page);
  await enterWorld(page, "/history/ancient-egypt?place=nile");
  const season = page.getByRole("group", { name: "Change Nile season" });
  await expect(season.getByRole("button", { name: "Akhet (flood)" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: /^Pause: controls/ }).click();
  await season.getByRole("button", { name: "Shemu (harvest)" }).click();
  await expect(season.getByRole("button", { name: "Shemu (harvest)" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Farm path", exact: true }).click();
  await season.getByRole("button", { name: "Peret (growing)" }).click();
  await expect(season.getByRole("button", { name: "Peret (growing)" })).toHaveAttribute("aria-pressed", "true");
  await say(page, "show the harvest season");
  await expect(season.getByRole("button", { name: "Shemu (harvest)" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: /^Pause: controls/ }).click();
  await page.getByRole("button", { name: "Grain store", exact: true }).click();
  await page.getByRole("button", { name: /^Pause: controls/ }).click();
  await page.getByRole("button", { name: "Inspect the grain store" }).click();
  await expect(page.getByText(/A model from the tomb of Meketre shows workers/).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("mobile readers can compare all Nile seasons and inspect farms without WebGL", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...args: unknown[]) {
      if (type === "webgl" || type === "webgl2") return null;
      return Reflect.apply(original, this, [type, ...args]);
    } as typeof original;
  });
  await page.goto("/history/ancient-egypt?place=nile");
  const season = page.getByRole("group", { name: "Change Nile season" });
  for (const [label, text] of [
    ["Akhet (flood)", "Water covers the low fields."],
    ["Peret (growing)", "Green shoots line the damp fields."],
    ["Shemu (harvest)", "Cut sheaves stand in the field."],
  ]) {
    await season.getByRole("button", { name: label }).click();
    await expect(page.getByText(text, { exact: false }).first()).toBeVisible();
  }
  await page.getByRole("button", { name: "Inspect the seasonal fields" }).click();
  await expect(page.getByText(/Egyptians called the fertile valley/).first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
