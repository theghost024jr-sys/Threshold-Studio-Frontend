import { expect, test } from "@playwright/test";

const pageUrl = new URL("../conversations-coming-soon.html", import.meta.url).href;

for (const viewport of [{ width: 390, height: 600 }, { width: 1280, height: 720 }]) {
  test(`the underside responds to scrolling at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto(pageUrl);
    const layout = await page.evaluate(() => {
      const cut = document.querySelector(".edge__cut");
      const box = cut.getBBox();
      const point = cut.ownerSVGElement.createSVGPoint();
      point.y = box.y + box.height;
      return {
        lowestEdge: point.matrixTransform(cut.getScreenCTM()).y,
        heading: document.querySelector("#edge-title").getBoundingClientRect().top,
      };
    });
    expect(layout.heading).toBeGreaterThan(layout.lowestEdge);

    const edge = page.locator(".edge");
    const value = (name) => edge.evaluate((element, property) => getComputedStyle(element).getPropertyValue(property).trim(), name);
    const words = page.locator(".edge__words");
    const initialTurn = await value("--mycelium-turn");
    const initialColor = await value("--mycelium-hue");
    const initialText = await words.evaluate((element) => getComputedStyle(element).transform);

    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect.poll(() => value("--mycelium-turn")).not.toBe(initialTurn);
    await expect.poll(() => value("--mycelium-hue")).not.toBe(initialColor);
    await expect.poll(() => words.evaluate((element) => getComputedStyle(element).transform)).not.toBe(initialText);
    await expect(page.getByRole("link", { name: /return to the archive/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /world map/i })).toBeVisible();

    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(() => value("--mycelium-turn")).toBe(initialTurn);
    await expect.poll(() => value("--mycelium-hue")).toBe(initialColor);

    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect.poll(() => value("--mycelium-turn")).not.toBe(initialTurn);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect.poll(() => value("--mycelium-turn")).toBe(initialTurn);
    await expect.poll(() => words.evaluate((element) => getComputedStyle(element).transform)).toBe(initialText);
  });
}

test("the mycelium artifacts can be uncovered by keyboard", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(pageUrl);
  const diagramsLoaded = await page.locator(".edge__mycelium image").evaluateAll((images) =>
    Promise.all(images.map((element) => {
      const image = new Image();
      image.src = element.href.baseVal;
      return image.decode().then(() => image.naturalWidth > 0);
    })),
  );
  expect(diagramsLoaded).toEqual([true, true]);
  const first = page.getByRole("button", { name: "Move the first stone" });
  const second = page.getByRole("button", { name: "Move the second stone" });
  const third = page.getByRole("button", { name: "Move the third stone" });
  const artifact = page.locator(".edge__deposit--three img");
  const answer = page.locator(".edge__undertone");

  await first.focus();
  await page.keyboard.press("Enter");
  await expect(answer).toHaveText("A pause can hold its shape.");
  await expect(first).toHaveClass(/is-awake/);
  await second.focus();
  await page.keyboard.press("Space");
  await expect(answer).toHaveText("The trace is not a map.");
  await expect(first).not.toHaveClass(/is-awake/);
  await expect(second).toHaveClass(/is-awake/);
  await third.focus();
  await page.keyboard.press("Enter");
  await expect(artifact).not.toHaveAttribute("aria-hidden", "true");
  expect(await artifact.evaluate((image) => image.complete && image.naturalWidth > 0)).toBe(true);
});

test("dragging a stone uncovers its artifact and changes the soil", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(pageUrl);
  const stone = page.getByRole("button", { name: "Move the first stone" });
  await stone.scrollIntoViewIfNeeded();
  const before = await stone.boundingBox();
  await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
  await page.mouse.down();
  await page.mouse.move(before.x + before.width / 2 + 55, before.y + before.height / 2 + 25, { steps: 4 });
  await page.mouse.up();
  const after = await stone.boundingBox();
  expect(after.x).toBeGreaterThan(before.x + 40);
  await expect(page.locator(".edge__deposit--one")).toHaveClass(/is-revealed/);
  await expect(page.locator(".edge__soil")).toHaveCSS("filter", "hue-rotate(18deg)");
});

test("movement grows the veins and they contract again at rest", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 600 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(pageUrl);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const hair = page.locator(".edge__root-hairs path").first();
  const hairOffset = () => hair.evaluate((element) => Number(getComputedStyle(element).strokeDashoffset.replace("px", "")));
  await expect.poll(hairOffset, { timeout: 5000 }).toBeGreaterThan(0.8);

  await page.mouse.move(40, 350);
  await page.mouse.move(200, 400, { steps: 6 });
  await expect.poll(hairOffset).toBeLessThan(0.7);
  await expect.poll(hairOffset, { timeout: 5000 }).toBeGreaterThan(0.8);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(() => hair.evaluate((element) => getComputedStyle(element).strokeDasharray)).toBe("none");
});

test("some dust drifts down and rebounds from the edge", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.clock.install();
  await page.addInitScript(() => {
    const clear = CanvasRenderingContext2D.prototype.clearRect;
    const arc = CanvasRenderingContext2D.prototype.arc;
    CanvasRenderingContext2D.prototype.clearRect = function (...args) {
      if (this.canvas.classList.contains("edge__dust")) window.dustArcs = [];
      return clear.apply(this, args);
    };
    CanvasRenderingContext2D.prototype.arc = function (...args) {
      if (this.canvas.classList.contains("edge__dust") &&
          this.fillStyle.startsWith("rgba(255, 231, 184,") &&
          Math.abs(args[0] - this.canvas.clientWidth * 0.08) < 40) {
        window.dustArcs.push({ x: args[0], y: args[1] });
      }
      return arc.apply(this, args);
    };
  });
  await page.goto(pageUrl);
  const bouncingDust = () => page.evaluate(() => window.dustArcs[0]);
  await page.clock.fastForward(20_000);
  const falling = await bouncingDust();
  await page.clock.fastForward(9_000);
  const atEdge = await bouncingDust();
  await page.clock.fastForward(9_000);
  const rising = await bouncingDust();
  expect(atEdge.y).toBeGreaterThan(falling.y + 50);
  expect(rising.y).toBeLessThan(atEdge.y - 50);
  expect(rising.x).not.toBe(atEdge.x);
});

test("some pollen crosses the edge and grows into the soil", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.clock.install();
  await page.addInitScript(() => {
    const stroke = CanvasRenderingContext2D.prototype.stroke;
    CanvasRenderingContext2D.prototype.stroke = function (...args) {
      if (this.canvas.classList.contains("edge__seeds")) window.seedStrokes = (window.seedStrokes || 0) + 1;
      return stroke.apply(this, args);
    };
  });
  await page.goto(pageUrl);
  await page.clock.fastForward(12_000);
  expect(await page.evaluate(() => window.seedStrokes || 0)).toBeGreaterThan(0);
});
