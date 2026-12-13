import { expect, test } from "@playwright/test";
import { enterWorld, prepare, problems, say } from "./helpers";

test.beforeEach(async ({ page }) => { await prepare(page); });

test("Egypt places connect the walkable hall and quarry with sourced inspection stops", async ({ page }) => {
  const errors = problems(page);
  await enterWorld(page, "/history/ancient-egypt?place=karnak");
  await page.getByRole("button", { name: /^Pause: controls/ }).click();
  await page.getByRole("button", { name: "Inspect the high stone grilles" }).click();
  await expect(page.getByText(/Daylight entered through vertical stone grilles/).first()).toBeVisible();
  await page.getByRole("button", { name: "Places", exact: true }).click();
  const directory = page.getByRole("dialog", { name: "Choose a place" });
  await expect(directory.getByRole("link")).toHaveCount(5);
  await expect.poll(() => directory.locator("img").evaluateAll((items) =>
    items.every((img) => img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0))).toBe(true);
  await directory.getByRole("link", { name: /Aswan Obelisk Quarry/ }).click();
  await expect(page).toHaveURL(/place=aswan/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Aswan Obelisk Quarry");
  await page.getByRole("button", { name: "Explore without capturing the mouse" }).click();
  await page.getByRole("button", { name: /^Pause: controls/ }).click();
  await page.getByRole("button", { name: "Trace the fissure" }).click();
  await expect(page.getByText(/Fissures in the stone led workers to abandon/).first()).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Karnak Hypostyle Hall");
  expect(errors).toEqual([]);
});

test("the pyramid walking light, elevation and chamber stops work", async ({ page }) => {
  const errors = problems(page);
  await enterWorld(page, "/history/ancient-egypt?place=interior");
  const beam = page.getByRole("button", { name: "Walking light" });
  await expect(beam).toHaveAttribute("aria-pressed", "true");
  await beam.click();
  await expect(beam).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: /^Pause: controls/ }).click();
  await page.getByRole("button", { name: "Descending Passage", exact: true }).click();
  await expect(page.getByText(/^Crouching ·/)).toBeVisible();
  await page.getByRole("button", { name: /^Pause: controls/ }).click();
  await page.getByRole("button", { name: "Subterranean Chamber", exact: true }).click();
  await expect(page.getByText(/m below base$/)).toBeVisible();
  expect(errors).toEqual([]);
});

test("on a narrow screen the quarry is accessible through Places without WebGL", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type: string, ...args: unknown[]) {
      if (type === "webgl2" || type === "webgl") return null;
      return Reflect.apply(original, this, [type, ...args]);
    } as typeof original;
  });
  await page.goto("/history/ancient-egypt?place=giza");
  await page.getByRole("button", { name: "Places", exact: true }).click();
  await page.getByRole("link", { name: /Aswan Obelisk Quarry/ }).click();
  await page.getByRole("button", { name: "Trace the fissure" }).click();
  await expect(page.getByText(/Fissures in the stone led workers to abandon/).first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("Chirag opens both new Egypt tours from a typed request", async ({ page }) => {
  await page.goto("/");
  for (const [request, place, stop] of [
    ["take me to Karnak", "karnak", "Central aisle"],
    ["take me to the unfinished obelisk", "aswan", "The shaft"],
  ]) {
    await say(page, request);
    await expect(page).toHaveURL(new RegExp("place=" + place));
    await expect(page.getByRole("region", { name: "Guided tour controls" })).toContainText(stop, { timeout: 60_000 });
  }
});
