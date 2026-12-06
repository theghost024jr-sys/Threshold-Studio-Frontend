import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

const website = new URL("../", import.meta.url);
const configuration = JSON.parse(await readFile(new URL("config/living-pages.json", website), "utf8"));
const vault = JSON.parse(await readFile(new URL("data/threshold-vault.json", website), "utf8"));

test.beforeEach(async ({ page }) => {
  await page.route("https://threshold.test/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const configured = configuration.pages.find((entry) => entry.route.slice(0, -5) === path);
    const file = configured ? configured.route : path;
    const mime = file.endsWith(".js") ? "text/javascript"
      : file.endsWith(".json") ? "application/json"
        : file.endsWith(".css") ? "text/css"
          : file.endsWith(".html") ? "text/html" : "application/octet-stream";
    try {
      const body = await readFile(new URL(`.${file}`, website));
      await route.fulfill({ status: 200, contentType: mime, body });
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      await route.fulfill({ status: 404, body: "Not found" });
    }
  });
});

test("published living pages retain their identity on clean URLs and refresh", async ({ page }) => {
  for (const entry of configuration.pages) {
    const note = vault.documents.find((document) => document.id === entry.noteId);
    await page.goto(`https://threshold.test${entry.route.slice(0, -5)}`);
    for (let visit = 0; visit < 2; visit += 1) {
      await expect(page.locator("[data-living-page-status]")).toHaveText("Published vault note");
      await expect(page.locator("[data-living-page-title]")).toHaveText(note.title);
      await expect(page.locator("[data-living-page-navigation] a").first()).toHaveAttribute("href", entry.branches[0].route);
      if (visit === 0) await page.reload();
    }
  }
});

for (const width of [390, 1280]) {
  test(`the first seed can be tended and reset at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("https://threshold.test/pages/learning-spring");

    const tend = page.getByRole("button", { name: "Offer a little water" });
    const message = page.locator("[data-seed-message]");
    await expect(page.getByRole("heading", { name: "The first seed." })).toBeVisible();
    await tend.focus();
    await page.keyboard.press("Enter");
    await expect(message).toHaveText("A little water finds the seed.");
    await page.keyboard.press("Space");
    await expect(message).toHaveText("A root begins to reach.");
    await page.keyboard.press("Enter");
    await expect(message).toHaveText("A first green reaches into the light.");
    const reset = page.getByRole("button", { name: "Begin again" });
    await expect(reset).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(message).toHaveText("A seed rests below the surface.");
    await expect(tend).toBeFocused();
    await expect(page.locator("[data-seed-earth]")).toHaveAttribute("data-stage", "0");
    await expect(page.locator("[data-living-page-status]")).toHaveText("Published vault note");
    await expect(page.locator("[data-living-page-navigation] a")).toHaveAttribute("href", "/learningwheel.html");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}
