// Criterion 17: posters, the download dialog and Follow by keyboard, Escape
// closing dialogs, no horizontal scroll at 320 px, and text contrast of at
// least 4.5:1.
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

// A 1×1 PNG, served for every poster so the tests don't reach RÚV.
const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

test.beforeEach(async ({ page }) => {
  await page.route("**/api/poster?**", (route) => route.fulfill({ contentType: "image/png", body: PIXEL }));
});

async function open(page: Page, path = "/shows") {
  await page.goto(path);
  await expect(page.getByRole("list", { name: "Series" }).or(page.getByRole("heading", { level: 1 }))).toBeVisible();
}

/** Tabs until `target` has focus (at most 60 presses). */
async function tabTo(page: Page, target: ReturnType<Page["getByRole"]>) {
  for (let i = 0; i < 60; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press("Tab");
  }
  throw new Error("never reached the element by Tab");
}

test("posters show each series with its image", async ({ page }) => {
  await open(page);
  const grid = page.getByRole("list", { name: "Series" });
  await expect(grid.getByRole("listitem")).toHaveCount(3);
  await expect(grid.getByRole("link", { name: "Ófærð" })).toBeVisible();
  const image = grid.getByRole("listitem").first().locator("img");
  await expect(image).toHaveAttribute("src", /\/api\/poster\?url=https%3A%2F%2Fmyndir\.ruv\.is/);
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1);
});

test("download dialog by keyboard; Escape closes it and focus returns", async ({ page }) => {
  await open(page);
  await tabTo(page, page.getByRole("link", { name: "Ófærð" }));
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Ófærð" })).toBeVisible();

  const download = page.getByRole("button", { name: "Download: Ófærð s01e03" });
  await tabTo(page, download);
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Download to this computer" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("checkbox", { name: /Icelandic/ })).toBeChecked();
  // Focus stays inside the modal.
  await page.keyboard.press("Tab");
  expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(download).toBeFocused();

  // A library download is queued at once, with every subtitle language the
  // episode has (only Icelandic here); the dry run completes it.
  await tabTo(page, page.getByRole("button", { name: "Library: Ófærð s01e03" }));
  const queued = page.waitForRequest((r) => r.url().endsWith("/api/downloads") && r.method() === "POST");
  await page.keyboard.press("Enter");
  expect((await queued).postDataJSON()).toMatchObject({ pid: "a3", mode: "library", subtitleLanguages: ["is"] });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // The queue starts collapsed so it doesn't cover the page; open it.
  await page.getByRole("button", { name: /^Downloads/ }).click();
  const queue = page.getByRole("complementary", { name: "Download queue" });
  await expect(page.getByRole("button", { name: "Close the download queue" })).toBeFocused();
  await expect(queue.getByText("Completed", { exact: true })).toBeVisible();
});

test("the main episode button has a label, the other only its icon", async ({ page }) => {
  await open(page, "/title/100");
  const download = page.getByRole("button", { name: "Download: Ófærð s01e03" });
  const library = page.getByRole("button", { name: "Library: Ófærð s01e03" });
  await expect(download).toHaveText("Download");
  await expect(library).toHaveText("");
  await expect(library).toHaveAttribute("title", "Download to library");

  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByRole("radio", { name: "Download to library" }).check();
  await page.goBack();
  await expect(library).toHaveText("Library");
  await expect(download).toHaveText("");
  await expect(download).toHaveAttribute("title", "Download to this computer");
});

test("each download has an X, and Clear asks before stopping active ones", async ({ page }) => {
  const job = (id: string, state: string) => ({
    id,
    clientId: null,
    pid: id,
    title: `Ófærð ${id}`,
    mode: "library",
    priority: "interactive",
    state,
    progress: 40,
    message: null,
    finalPath: null,
    files: [],
    ffmpegExit: null,
    error: null,
    subtitleLanguages: [],
    createdAt: "2026-12-12T10:00:00Z",
    startedAt: null,
    finishedAt: null,
  });
  const deleted: string[] = [];
  await page.route("**/api/jobs", (route) =>
    route.fulfill({ json: { jobs: [job("x1", "cancelled"), job("x2", "completed"), job("x3", "failed"), job("x4", "queued")] } }),
  );
  await page.route("**/api/jobs/*", (route) => {
    const id = route.request().url().split("/").pop()!;
    const first = !deleted.includes(id);
    deleted.push(id);
    // A queued job is cancelled by the first DELETE and removed by the next.
    if (id === "x4" && first) return route.fulfill({ json: { removed: false, job: job("x4", "cancelled") } });
    return route.fulfill({ json: { removed: true, job: null } });
  });
  await open(page);
  await page.getByRole("button", { name: /^Downloads/ }).click();
  const queue = page.getByRole("complementary", { name: "Download queue" });
  await expect(queue.getByRole("listitem")).toHaveCount(4);

  // The X removes a finished download; an active one's X stops it.
  await queue.getByRole("button", { name: "Remove Ófærð x1" }).click();
  await expect(queue.getByRole("listitem")).toHaveCount(3);
  await expect(queue.getByRole("button", { name: "Stop Ófærð x4" })).toBeVisible();

  // Clear asks first while something is active; Cancel keeps everything.
  await queue.getByRole("button", { name: "Clear", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "1 download is still in progress" });
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(queue.getByRole("listitem")).toHaveCount(3);

  // Clear finished leaves the active one.
  await queue.getByRole("button", { name: "Clear", exact: true }).click();
  await dialog.getByRole("button", { name: "Clear finished" }).click();
  await expect(queue.getByRole("listitem")).toHaveCount(1);
  expect(deleted.sort()).toEqual(["x1", "x2", "x3"]);

  // Stop and clear all empties the list.
  await queue.getByRole("button", { name: "Clear", exact: true }).click();
  await dialog.getByRole("button", { name: "Stop and clear all" }).click();
  await expect(queue.getByRole("listitem")).toHaveCount(0);
  expect(deleted.filter((id) => id === "x4")).toHaveLength(2);
});

test("Follow by keyboard from a poster, then on the Following page", async ({ page }) => {
  await open(page);
  const follow = page.getByRole("button", { name: "Follow Fréttir" });
  await tabTo(page, follow);
  // The follow bar shows when the poster has keyboard focus.
  await expect(follow).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(follow).toHaveAttribute("aria-pressed", "true");
  // Focused, a followed button says what Enter would do.
  await expect(follow).toContainText("Unfollow");

  await page.getByRole("link", { name: "Following" }).click();
  await expect(page.getByRole("heading", { name: "Following", level: 1 })).toBeFocused();
  await expect(page).toHaveTitle("Following – RÚV Sarpur");
  await expect(page.getByRole("heading", { name: "Fréttir" })).toBeVisible();

  // A new follow leaves out the episode that was already on RÚV.
  const earlier = page.getByRole("checkbox", { name: /Also download earlier episodes of Fréttir/ });
  await expect(earlier).not.toBeChecked();
  await expect(page.getByText("1 episode from before you followed")).toBeVisible();
  await page.getByRole("button", { name: "Preview" }).click();
  await expect(page.getByText(/Would download 0 episodes from/)).toBeVisible();
  await expect(page.getByText(/1 from before you followed\./)).toBeVisible();
  await earlier.click();
  await expect(earlier).toBeChecked();
  await page.getByRole("button", { name: "Preview" }).click();
  await expect(page.getByText(/Would download 1 episode from/)).toBeVisible();

  await page.getByRole("button", { name: "Unfollow" }).click();
  await expect(page.getByText("You don’t follow anything yet.")).toBeVisible();
  // Unfollowing can be undone.
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("heading", { name: "Fréttir" })).toBeVisible();
  await page.getByRole("button", { name: "Unfollow" }).click();
  await expect(page.getByText("You don’t follow anything yet.")).toBeVisible();
});

test.describe("in a short window", () => {
  test.use({ viewport: { width: 800, height: 300 } });

  test("Back returns to where the page was scrolled", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: "List" }).click();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    // The click scrolls the link into view first, so note where the page is when it lands.
    await page.evaluate(() => addEventListener("click", () => sessionStorage.setItem("scrolled", String(scrollY)), true));
    await page.getByRole("link", { name: "Ófærð" }).click();
    const scrolled = Number(await page.evaluate(() => sessionStorage.getItem("scrolled")));
    expect(scrolled).toBeGreaterThan(50);
    await expect(page.getByRole("heading", { name: "Ófærð" })).toBeVisible();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);

    await page.goBack();
    await expect(page.getByRole("button", { name: "List" })).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(scrolled);
  });
});

test("a category chosen with the mouse filters the series", async ({ page }) => {
  await open(page);
  const grid = page.getByRole("list", { name: "Series" });
  await expect(grid.getByRole("listitem")).toHaveCount(3);
  // The filters are hidden until the Filters button shows them.
  const categories = page.getByRole("group", { name: "Category" });
  await expect(categories).toHaveCount(0);
  await page.getByRole("button", { name: "Filters" }).click();
  // On the label's text, not the checkbox.
  await categories.getByText("Barnaefni").click();
  await expect(categories.getByRole("checkbox", { name: /Barnaefni/ })).toBeChecked();
  await expect(grid.getByRole("listitem")).toHaveCount(1);
  await expect(grid.getByRole("link", { name: "Krakkafréttir" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Filters 1" })).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(grid.getByRole("listitem")).toHaveCount(3);
});

test("Home has a lane per type and goes to each type's page", async ({ page }) => {
  await open(page, "/");
  await expect(page.getByRole("heading", { level: 1, name: "Home" })).toBeVisible();
  for (const lane of ["Shows", "Movies & documentaries", "Sports"]) await expect(page.getByRole("heading", { level: 2, name: lane })).toBeVisible();
  await page.getByRole("link", { name: "See all Movies & documentaries" }).click();
  await expect(page).toHaveURL(/\/movies$/);
  await expect(page.getByRole("heading", { level: 1, name: "Movies" })).toBeFocused();
  await expect(page.getByRole("list", { name: "Series" }).getByRole("listitem")).toHaveCount(1);
});

test("a search from Home lists matches on the type's page", async ({ page }) => {
  await open(page, "/");
  await page.getByRole("textbox", { name: "Search by title" }).fill("Ófærð");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page).toHaveURL(/\/shows$/);
  await expect(page.getByRole("list", { name: "Series" }).getByRole("link", { name: "Ófærð" })).toBeVisible();
});

test("the series page filters episodes and selects them", async ({ page }) => {
  await open(page, "/title/100");
  const episodes = page.getByRole("list", { name: "Episode list" });
  await expect(episodes.getByRole("listitem")).toHaveCount(3);
  await page.getByRole("checkbox", { name: "Select every episode shown" }).check();
  await expect(page.getByText("3 selected")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add 3 to library" })).toBeEnabled();
  await page.getByRole("button", { name: /^In library/ }).click();
  await expect(page.getByText("None in the library yet.")).toBeVisible();
});

test("the search field shows keyboard focus", async ({ page }) => {
  await open(page);
  await page.getByRole("searchbox", { name: "Search by title" }).or(page.getByRole("textbox", { name: "Search by title" })).focus();
  const ring = await page.getByRole("search").evaluate((form) => getComputedStyle(form).boxShadow);
  expect(ring).not.toBe("none");
});

test("Settings is a page with every section, and links to each", async ({ page }) => {
  await open(page);
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeFocused();
  const links = page.getByRole("navigation", { name: "Settings sections" });
  for (const section of ["This browser", "Automatic downloads", "Library", "Plex", "Import"]) {
    await expect(page.getByRole("region", { name: section })).toBeVisible();
    await expect(links.getByRole("link", { name: section })).toBeVisible();
  }
  await links.getByRole("link", { name: "Plex" }).click();
  await expect(page).toHaveURL(/\/settings#plex$/);
  await expect(page.getByRole("heading", { name: "Plex" })).toBeFocused();
});

test("Settings save automatically and say so", async ({ page }) => {
  await open(page, "/settings");
  const saves: unknown[] = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/api/settings") && r.method() === "POST") saves.push(r.postDataJSON());
  });

  // Text is saved once typing pauses, not per keystroke.
  const plex = page.getByRole("region", { name: "Plex" });
  const folder = plex.getByLabel("Only this folder (optional)");
  await folder.fill("");
  await folder.pressSequentially("/plex-e2e");
  await expect(plex.getByRole("status")).toHaveText("Saved");
  expect(saves.length).toBeLessThanOrEqual(2);
  await page.reload();
  await expect(page.getByRole("region", { name: "Plex" }).getByLabel("Only this folder (optional)")).toHaveValue("/plex-e2e");

  // A too-short interval stays as typed and isn't saved until leaving the field corrects it.
  const automatic = page.getByRole("region", { name: "Automatic downloads" });
  const interval = automatic.getByRole("spinbutton", { name: "Check every (minutes)" });
  saves.length = 0;
  await interval.fill("3");
  await page.waitForTimeout(1000);
  await expect(interval).toHaveValue("3");
  expect(saves).toEqual([]);
  await interval.blur();
  await expect(interval).toHaveValue("5");
  await expect(automatic.getByRole("status")).toHaveText("Saved");
  expect(saves).toEqual([expect.objectContaining({ autoIntervalMinutes: 5 })]);

  // The browser's own choice is saved at once.
  const browser = page.getByRole("region", { name: "This browser" });
  await browser.getByRole("radio", { name: "Download to library" }).check();
  await expect(browser.getByRole("status")).toHaveText("Saved");
  await browser.getByRole("radio", { name: "Download to this computer" }).check();

  // An error from an action in Settings is shown on the page.
  const importing = page.getByRole("region", { name: "Import" });
  await importing.getByLabel("ruvsarpur’s folder").fill("/no/such/folder");
  await importing.getByRole("button", { name: "Preview" }).click();
  // The visible notice (a span), not its screen-reader copy in the live region.
  await expect(page.locator("span").filter({ hasText: /Couldn't preview the import/ })).toBeVisible();
});

test("a link to a Settings section goes to that section", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Follow Ófærð" }).click();
  await page.getByRole("link", { name: "Following" }).click();
  await page.getByRole("button", { name: "automatic downloads" }).click();
  await expect(page).toHaveURL(/\/settings#automatic-downloads$/);
  await expect(page.getByRole("heading", { name: "Automatic downloads" })).toBeFocused();
});

test("the default folder setting shows only where the browser can pick a folder", async ({ page }) => {
  await open(page, "/settings");
  const browser = page.getByRole("region", { name: "This browser" });
  await expect(browser.getByRole("button", { name: "Choose folder" })).toBeVisible();

  await page.addInitScript(() => {
    delete (window as { showDirectoryPicker?: unknown }).showDirectoryPicker;
  });
  await page.reload();
  await expect(browser.getByRole("radio", { name: "Download to this computer" })).toBeVisible();
  await expect(browser.getByText("Default folder for downloads")).toHaveCount(0);
  await expect(browser.getByRole("button", { name: "Choose folder" })).toHaveCount(0);
});

test.describe("at 320 px wide", () => {
  test.use({ viewport: { width: 320, height: 640 } });
  for (const path of ["/", "/shows", "/title/100", "/title/400", "/following", "/settings"]) {
    test(`no horizontal scroll on ${path}`, async ({ page }) => {
      await open(page, path);
      // Also with the list view and the download queue showing.
      if (path === "/shows") await page.getByRole("button", { name: "List" }).click();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
});

test.describe("text contrast is at least 4.5:1", () => {
  const check = async (page: Page) => {
    // Let colour transitions (150 ms) finish first.
    await page.waitForTimeout(300);
    const results = await new AxeBuilder({ page }).withRules(["color-contrast"]).analyze();
    const failures = results.violations.flatMap((v) => v.nodes.map((n) => `${n.target.join(" ")}: ${n.failureSummary}`));
    expect(failures).toEqual([]);
  };
  test("home", async ({ page }) => {
    await open(page, "/");
    await check(page);
  });
  test("browse (posters and list)", async ({ page }) => {
    await open(page);
    await check(page);
    await page.getByRole("button", { name: "List" }).click();
    await check(page);
  });
  test("series page and download dialog", async ({ page }) => {
    await open(page, "/title/100");
    await check(page);
    await page.getByRole("button", { name: "Download: Ófærð s01e03" }).click();
    await check(page);
  });
  test("following and settings", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: "Follow Ófærð" }).focus();
    await page.keyboard.press("Enter");
    await page.getByRole("link", { name: "Following" }).click();
    await check(page);
    await page.getByRole("link", { name: "Settings" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
    await check(page);
    // With a section's link marked as the current one.
    await page.getByRole("navigation", { name: "Settings sections" }).getByRole("link", { name: "Plex" }).click();
    await check(page);
  });
});
