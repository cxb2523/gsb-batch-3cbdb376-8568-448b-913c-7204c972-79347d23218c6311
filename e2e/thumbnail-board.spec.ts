import { test, expect, type Page } from "@playwright/test";

/**
 * End-to-end acceptance probe for the per-shot thumbnail pipeline:
 *  A1 - each strip thumbnail is rendered from its own shot's pose/transform
 *       (the two shots show visibly different silhouettes and updates replace
 *       the previous image instead of stacking).
 *  A2 - after many edit rounds the IndexedDB thumb entry count stays at the
 *       number of shots, never growing with the round count.
 *  A3 - deleting a shot reclaims its blob; Undo restores the thumbnail (the
 *       missing blob is re-rendered under a recovery key); deleting another
 *       shot leaves the restored shot's image intact.
 *  A4 - a rapid edit burst converges to the final state with a stable store
 *       count (serial/coalescing semantics themselves are covered by
 *       src/viewport/thumbnail-coordinator.test.ts).
 *  A5 - a second tab on the same project acquires the read-only lock, shows
 *       the read-only notice, displays existing thumbnails and never writes
 *       new thumb entries.
 *
 * Run: npm run build && npx playwright test e2e/thumbnail-board.spec.ts --project=chromium
 */

const THUMB_IMG_SELECTOR = "img.h-6.w-12";

async function thumbEntryCount(page: Page): Promise<number> {
  return page.evaluate(() => {
    return new Promise<number>((resolve, reject) => {
      const open = indexedDB.open("sb3d");
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction("blobs", "readonly");
        const request = tx.objectStore("blobs").getAllKeys();
        request.onsuccess = () => {
          const keys = request.result as string[];
          resolve(keys.filter((key) => key.startsWith("thumb:")).length);
        };
        request.onerror = () => reject(request.error);
      };
      open.onerror = () => reject(open.error);
    });
  });
}

type Signature = { natural: [number, number]; mask: number[] };

/**
 * Coarse luminance "ink" mask of every loaded strip thumbnail, in strip
 * order. The thumbnail background is black/transparent while the mannequin
 * and props are lit and warm, so a luminance threshold separates content
 * from background robustly; a binary mask is far more sensitive to limb
 * pose changes than a mean RGBA distance diluted by the empty background.
 */
async function thumbnailSignatures(page: Page): Promise<Signature[]> {
  return page.evaluate((selector) => {
    const cols = 32;
    const rows = 14;
    // The offscreen target clears to black/transparent; the lit mannequin
    // (warm orange, standard materials under lights) sits well above this
    // luminance even in shaded cells after the coarse downscale average.
    const inkLuminance = 30;
    const imgs = Array.from(document.querySelectorAll<HTMLImageElement>(selector));
    return imgs.map((img) => {
      if (!img.complete || img.naturalWidth === 0) {
        return { natural: [0, 0] as [number, number], mask: [] };
      }
      const canvas = document.createElement("canvas");
      canvas.width = cols;
      canvas.height = rows;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(img, 0, 0, cols, rows);
      const data = ctx.getImageData(0, 0, cols, rows).data;
      const mask: number[] = [];
      for (let y = 0; y < rows; y += 1) {
        for (let x = 0; x < cols; x += 1) {
          const i = (y * cols + x) * 4;
          const luminance = 0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!;
          mask.push(luminance > inkLuminance ? 1 : 0);
        }
      }
      return { natural: [img.naturalWidth, img.naturalHeight] as [number, number], mask };
    });
  }, THUMB_IMG_SELECTOR);
}

/** Fraction of mask cells that differ (Hamming distance in [0,1]). */
function signatureDistance(a: Signature, b: Signature): number {
  if (a.mask.length === 0 || b.mask.length === 0 || a.mask.length !== b.mask.length) return Infinity;
  let differing = 0;
  for (let i = 0; i < a.mask.length; i += 1) {
    if (a.mask[i] !== b.mask[i]) differing += 1;
  }
  return differing / a.mask.length;
}

/** Number of ink cells, used to assert a thumbnail actually contains content. */
function inkCount(signature: Signature): number {
  return signature.mask.reduce((sum, cell) => sum + cell, 0);
}

async function waitForThumbs(page: Page, shotCount: number, dbCount = shotCount): Promise<void> {
  const deadline = Date.now() + 60_000;
  let last = "";
  while (Date.now() < deadline) {
    const sigs = await thumbnailSignatures(page);
    const loaded = sigs.filter((s) => s.natural[0] === 320 && s.natural[1] === 136);
    const db = await thumbEntryCount(page);
    last = `loaded=${loaded.length}/${shotCount} imgs=${sigs.length} db=${db}/${dbCount}`;
    if (sigs.length === shotCount && loaded.length === shotCount && db === dbCount) return;
    await page.waitForTimeout(300);
  }
  throw new Error(`Thumbnails did not settle (${last})`);
}

/** Shot ids in strip order, read from the strip links' /shot/<id> hrefs. */
async function stripShotIds(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href*="/shot/"]'))
      .map((anchor) => anchor.getAttribute("href")?.match(/\/shot\/([^/?#]+)/)?.[1] ?? "")
      .filter(Boolean)
  );
}

async function shotThumbSrc(page: Page, shotId: string): Promise<string | null> {
  const img = page.locator(`img[data-shot-thumb="${shotId}"]`);
  if ((await img.count()) === 0) return null;
  return img.getAttribute("src");
}

/**
 * Waits until the named card's thumbnail is a fully loaded 320x136 image
 * whose object URL differs from previousSrc (so a pose/position edit has been
 * rendered and committed rather than the previous generation still showing).
 */
async function waitForShotThumbUpdated(
  page: Page,
  shotId: string,
  previousSrc: string | null
): Promise<void> {
  const deadline = Date.now() + 60_000;
  let last: string | null = null;
  while (Date.now() < deadline) {
    const img = page.locator(`img[data-shot-thumb="${shotId}"]`);
    if ((await img.count()) > 0) {
      const state = await img
        .evaluate((element) => ({
          width: (element as HTMLImageElement).naturalWidth,
          height: (element as HTMLImageElement).naturalHeight,
          src: (element as HTMLImageElement).src,
        }))
        .catch(() => null);
      if (state) {
        last = state.src;
        if (state.width === 320 && state.height === 136 && state.src && state.src !== previousSrc) {
          return;
        }
      }
    }
    await page.waitForTimeout(200);
  }
  throw new Error(`Thumbnail for shot ${shotId} did not update (last=${last}, prev=${previousSrc})`);
}

async function createProjectWithDollAndTwoShots(page: Page, projectName: string): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByLabel("Project name").fill(projectName);
  await page.getByRole("button", { name: "Create" }).click();

  await expect(page.getByText("No scenes yet")).toBeVisible();
  await page.getByRole("button", { name: "Add scene" }).click();
  await page.getByRole("link", { name: /Scene 1/ }).first().click();

  // On the scene route the palette adds to the set (no shot override).
  await page.getByRole("button", { name: "Add doll" }).click();

  await page.getByRole("button", { name: "Add shot" }).click();
  await page.getByRole("button", { name: "Add shot" }).click();
  await expect(page.getByRole("link", { name: /Shot 1, Shot 01/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Shot 2, Shot 02/ })).toBeVisible();
  // Let the initial all-shots thumbnail pass finish for the default state.
  await waitForThumbs(page, 2, 2);
}

/** Selects the doll by clicking the canvas around its projected position,
 *  verifying selection by the appearance of the Pose radio group. The pose
 *  ToggleGroup is a single-select Radix group, so its items expose
 *  role="radio" (not "button"). */
async function selectDoll(page: Page): Promise<void> {
  const canvas = page.locator("canvas").first();
  await canvas.waitFor({ state: "visible" });
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  const runPose = page.getByRole("radio", { name: "run", exact: true });
  const candidates: Array<[number, number]> = [
    [0.5, 0.55],
    [0.5, 0.5],
    [0.5, 0.6],
    [0.48, 0.55],
    [0.52, 0.55],
    [0.5, 0.48],
  ];
  for (const [fx, fy] of candidates) {
    await page.mouse.click(box!.x + box!.width * fx, box!.y + box!.height * fy);
    // React commits the selection and mounts the Inspector's Pose group;
    // poll briefly so a click that selected is not followed by a stray
    // candidate click that lands on empty canvas and clears selection.
    for (let attempt = 0; attempt < 10; attempt += 1) {
      if (await runPose.isVisible().catch(() => false)) return;
      await page.waitForTimeout(100);
    }
  }
  throw new Error("Could not select the doll on the canvas");
}

async function setPose(page: Page, pose: string): Promise<void> {
  const radio = page.getByRole("radio", { name: pose, exact: true });
  await radio.click();
  await expect(radio).toBeChecked();
}

async function openShot(page: Page, index: number, name: string): Promise<void> {
  await page.getByRole("link", { name: new RegExp(`Shot ${index}, ${name}`) }).click();
  await expect(page.getByLabel("Name")).toHaveValue(name);
}

async function deleteShotViaCard(page: Page, index: number, name: string): Promise<void> {
  await page.getByRole("button", { name: `More actions for ${name}` }).click();
  const menu = page.getByRole("menu").last();
  await menu.getByRole("menuitem", { name: "Delete" }).click();
  // Radix AlertDialog.Content exposes role="alertdialog" (not "dialog").
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("link", { name: new RegExp(`Shot ${index}, ${name}`) })).toHaveCount(0);
}

test.describe("per-shot thumbnails", () => {
  test("A1+A2: thumbnails follow each shot's pose/position and storage stays at shot count", async ({ page }) => {
    test.setTimeout(240_000);
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(String(error)));
    page.on("console", (message) => {
      if (message.type() === "error" && message.text().includes("Thumbnail")) {
        pageErrors.push(message.text());
      }
    });

    await createProjectWithDollAndTwoShots(page, "Thumb Consistency");
    const [shot1Id, shot2Id] = await stripShotIds(page);
    expect(shot1Id && shot2Id).toBeTruthy();

    // Shot 1: running pose + offset position.
    await openShot(page, 1, "Shot 01");
    await page.waitForTimeout(600); // let the shot camera rig settle
    await selectDoll(page);
    const src1Before = await shotThumbSrc(page, shot1Id!);
    await setPose(page, "run");
    await page.getByLabel("Position X").fill("1.25");
    await page.getByLabel("Position X").blur();
    await waitForShotThumbUpdated(page, shot1Id!, src1Before);

    // Shot 2: sitting pose + a different position.
    await openShot(page, 2, "Shot 02");
    await page.waitForTimeout(400);
    await expect(page.getByRole("radio", { name: "sit", exact: true })).toBeVisible();
    const src2Before = await shotThumbSrc(page, shot2Id!);
    await setPose(page, "sit");
    await page.getByLabel("Position Z").fill("-1.5");
    await page.getByLabel("Position Z").blur();
    await waitForShotThumbUpdated(page, shot2Id!, src2Before);
    await waitForThumbs(page, 2, 2);

    let sigs = await thumbnailSignatures(page);
    expect(sigs[0]!.natural).toEqual([320, 136]);
    expect(sigs[1]!.natural).toEqual([320, 136]);
    expect(inkCount(sigs[0]!)).toBeGreaterThanOrEqual(6);
    expect(inkCount(sigs[1]!)).toBeGreaterThanOrEqual(6);
    // run+offset vs sit+offset silhouettes differ on a meaningful cell fraction.
    expect(signatureDistance(sigs[0]!, sigs[1]!)).toBeGreaterThan(0.02);

    // Three cross-shot rounds: editing one shot while viewing the other must
    // never repaint the other card with the live screen state.
    const roundPoses: Array<[string, string]> = [
      ["walk", "crouch"],
      ["run", "sit"],
      ["point", "crouch"],
    ];
    for (const [pose1, pose2] of roundPoses) {
      await openShot(page, 1, "Shot 01");
      const before1 = await shotThumbSrc(page, shot1Id!);
      await setPose(page, pose1);
      await waitForShotThumbUpdated(page, shot1Id!, before1);

      await openShot(page, 2, "Shot 02");
      const before2 = await shotThumbSrc(page, shot2Id!);
      await setPose(page, pose2);
      await waitForShotThumbUpdated(page, shot2Id!, before2);
      expect(await thumbEntryCount(page)).toBe(2);
    }

    sigs = await thumbnailSignatures(page);
    // Final pair is point (shot 1) vs crouch (shot 2): clearly distinct.
    expect(inkCount(sigs[0]!)).toBeGreaterThanOrEqual(6);
    expect(signatureDistance(sigs[0]!, sigs[1]!)).toBeGreaterThan(0.02);
    expect(await thumbEntryCount(page)).toBe(2);

    // A2's explicit ten-round edit burst on one shot: each replacement lands
    // and the entry count never grows beyond the shot count.
    await openShot(page, 1, "Shot 01");
    const alternates = ["run", "walk"];
    for (let round = 0; round < 10; round += 1) {
      const before = await shotThumbSrc(page, shot1Id!);
      await setPose(page, alternates[round % 2]!);
      await waitForShotThumbUpdated(page, shot1Id!, before);
      expect(await thumbEntryCount(page)).toBe(2);
    }
    await waitForThumbs(page, 2, 2);
    expect(await thumbEntryCount(page)).toBe(2);

    // The live page survived the burst without an uncaught error or a
    // thumbnail pipeline failure.
    expect(pageErrors, pageErrors.join("\n")).toEqual([]);
  });

  test("A3: delete reclaims blobs, undo restores the thumbnail, another delete stays isolated", async ({ page }) => {
    test.setTimeout(240_000);
    await createProjectWithDollAndTwoShots(page, "Delete Undo GC");
    const [shot1Id, shot2Id] = await stripShotIds(page);

    await openShot(page, 1, "Shot 01");
    await page.waitForTimeout(500);
    await selectDoll(page);
    const src1Before = await shotThumbSrc(page, shot1Id!);
    await setPose(page, "run");
    await waitForShotThumbUpdated(page, shot1Id!, src1Before);

    await openShot(page, 2, "Shot 02");
    const src2Before = await shotThumbSrc(page, shot2Id!);
    await setPose(page, "sit");
    await waitForShotThumbUpdated(page, shot2Id!, src2Before);
    await waitForThumbs(page, 2, 2);

    const beforeDelete = await thumbnailSignatures(page);
    expect(inkCount(beforeDelete[0]!)).toBeGreaterThanOrEqual(6);

    // Delete Shot 1: its orphan blob is swept once the pass reconciles.
    await deleteShotViaCard(page, 1, "Shot 01");
    await waitForThumbs(page, 1, 1);
    const remainingAfterDelete1 = await thumbnailSignatures(page);
    expect(remainingAfterDelete1).toHaveLength(1);
    expect(remainingAfterDelete1[0]!.natural).toEqual([320, 136]);

    // Undo the deletion: Shot 1 returns. Its old key was reclaimed, so the
    // missing-blob recovery renders under a new key and the card refetches.
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByRole("link", { name: /Shot 1, Shot 01/ })).toBeVisible();
    await waitForThumbs(page, 2, 2);
    await waitForShotThumbUpdated(page, shot1Id!, null);
    const afterUndo = await thumbnailSignatures(page);
    expect(afterUndo[0]!.natural).toEqual([320, 136]);
    expect(afterUndo[1]!.natural).toEqual([320, 136]);
    expect(await thumbEntryCount(page)).toBe(2);

    // Move to the Set/scene route before deleting Shot 02: the page is still
    // viewing Shot 02's route, and deleting the active shot makes StageLayout
    // render its "shot gone" state and unmount the strip. On the scene route
    // the strip (and its thumbnail worker) stay mounted with both cards.
    await page.getByRole("link", { name: "Set", exact: true }).click();
    await page.waitForURL(/\/scene\//);
    await expect(page.getByRole("link", { name: /Shot 2, Shot 02/ })).toBeVisible({ timeout: 15_000 });

    // Delete the OTHER shot (card 2). Shot 1's restored image keeps working
    // and only Shot 2's entry is reclaimed.
    await deleteShotViaCard(page, 2, "Shot 02");
    await waitForThumbs(page, 1, 1);
    const finalSigs = await thumbnailSignatures(page);
    expect(finalSigs).toHaveLength(1);
    expect(finalSigs[0]!.natural).toEqual([320, 136]);
    // The surviving thumbnail is Shot 1's run pose and matches the
    // mask captured before the delete/undo dance (same deterministic render).
    expect(signatureDistance(finalSigs[0]!, beforeDelete[0]!)).toBeLessThan(0.2);
    expect(await thumbEntryCount(page)).toBe(1);
  });

  test("A5: a read-only second tab shows existing thumbs and never writes", async ({ page, context }) => {
    test.setTimeout(180_000);
    await createProjectWithDollAndTwoShots(page, "ReadOnly Tab");

    const reader = await context.newPage();
    const readerErrors: string[] = [];
    reader.on("pageerror", (error) => readerErrors.push(String(error)));
    await reader.goto(page.url());

    await expect(reader.getByRole("alert")).toContainText("Read-only", { timeout: 30_000 });
    await expect(reader.getByRole("button", { name: "Add shot" })).toBeDisabled({ timeout: 15_000 });

    // Existing thumbnails render from the shared IndexedDB in the reader.
    await reader.waitForFunction(
      (selector) => {
        const imgs = Array.from(document.querySelectorAll<HTMLImageElement>(selector));
        return imgs.length === 2 && imgs.every((img) => img.complete && img.naturalWidth === 320);
      },
      THUMB_IMG_SELECTOR,
      { timeout: 60_000 }
    );

    const countInReader = await thumbEntryCount(reader);
    expect(countInReader).toBe(2);
    await reader.waitForTimeout(2500);
    expect(await thumbEntryCount(reader)).toBe(2);
    expect(readerErrors).toEqual([]);

    await reader.close();
    expect(await thumbEntryCount(page)).toBe(2);
  });
});
