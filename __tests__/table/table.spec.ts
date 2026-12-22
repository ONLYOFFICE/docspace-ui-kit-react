import { type Page, expect, test } from "@playwright/test";

// Table (deprecated in favour of DataTable) is seven sub-components, each with
// its own Storybook title, so this spec carries a prefix per group rather than a
// single STORY_BASE. TableGroupMenu and GroupMenuItem are in
// __tests__/table-group-menu:
//   "UI/Table/TableContainer"  -> "ui-table-tablecontainer"
//   "UI/Table/TableHeaderCell" -> "ui-table-tableheadercell"
//   ... and so on.
//
// Coverage is representative rather than exhaustive, matching the rest of the
// suite: across the existing specs roughly a third of stories are covered, at
// about four screenshots per component.
const BASE = {
  container: "ui-table-tablecontainer",
  header: "ui-table-tableheader",
  headerCell: "ui-table-tableheadercell",
  body: "ui-table-tablebody",
  row: "ui-table-tablerow",
  cell: "ui-table-tablecell",
  settings: "ui-table-tablesettings",
} as const;

async function gotoStory(page: Page, base: string, storyId: string) {
  const url = `/iframe.html?id=${base}--${storyId}&viewMode=story`;
  await page.goto(url);
  // Storybook answers 200 for an unknown id and shows its error display
  // instead of the story: fail on that now, not on a timeout further down.
  await page.waitForSelector("body.sb-show-main, body.sb-show-errordisplay", {
    state: "attached",
  });
  await expect(page.locator("body")).not.toHaveClass(/sb-show-errordisplay/);
  // Screenshot the end state: wait until the story's play function, if it
  // has one, is done (playDelay.ts runs it at full speed under Playwright).
  // Under load Storybook may render the story a second time and run play
  // again, so the render has to stay finished for a while, not just get there.
  await page.waitForFunction(
    () => {
      const w = window as {
        __STORYBOOK_PREVIEW__?: { currentRender?: { phase?: string } };
        __settled?: { render: unknown; since: number };
      };
      const render = w.__STORYBOOK_PREVIEW__?.currentRender;
      if (render?.phase !== "finished") {
        w.__settled = undefined;
        return false;
      }
      if (w.__settled?.render !== render) {
        w.__settled = { render, since: performance.now() };
      }
      return performance.now() - w.__settled.since > 500;
    },
    undefined,
    { polling: 50 },
  );
  await page.waitForSelector("#storybook-root", { state: "visible" });
  await page.waitForLoadState("networkidle");
  // A tooltip or menu the play function left open was placed before the
  // web font arrived, a pixel off where it lands once the text settles; have
  // it place itself again on the final layout. floating-ui's autoUpdate, which
  // react-tooltip uses, listens for scroll, not resize.
  await page.evaluate(async () => {
    await document.fonts.ready;
    window.dispatchEvent(new Event("resize"));
    window.dispatchEvent(new Event("scroll"));
  });
}

type Case = { name: string; base: string; story: string; shot: string };

const CASES: Case[] = [
  {
    name: "container",
    base: BASE.container,
    story: "default",
    shot: "table-container",
  },
  { name: "header", base: BASE.header, story: "default", shot: "table-header" },
  {
    name: "header without sorting",
    base: BASE.header,
    story: "without-sorting",
    shot: "table-header-without-sorting",
  },
  {
    name: "header right to left",
    base: BASE.header,
    story: "right-to-left",
    shot: "table-header-right-to-left",
  },
  {
    name: "header cell",
    base: BASE.headerCell,
    story: "default",
    shot: "table-header-cell",
  },
  {
    name: "header cell sorted",
    base: BASE.headerCell,
    story: "sorted-by-this-column",
    shot: "table-header-cell-sorted",
  },
  {
    name: "header cell checked",
    base: BASE.headerCell,
    story: "with-checked-checkbox",
    shot: "table-header-cell-checked",
  },
  { name: "body", base: BASE.body, story: "default", shot: "table-body" },
  { name: "row", base: BASE.row, story: "default", shot: "table-row" },
  {
    name: "row index editing",
    base: BASE.row,
    story: "index-editing-mode",
    shot: "table-row-index-editing",
  },
  { name: "cell", base: BASE.cell, story: "default", shot: "table-cell" },
  {
    name: "cell with element checked",
    base: BASE.cell,
    story: "with-element-checked",
    shot: "table-cell-with-element-checked",
  },
  {
    name: "settings",
    base: BASE.settings,
    story: "default",
    shot: "table-settings",
  },
  {
    name: "settings disabled",
    base: BASE.settings,
    story: "disabled",
    shot: "table-settings-disabled",
  },
  {
    name: "settings with locked columns",
    base: BASE.settings,
    story: "with-locked-columns",
    shot: "table-settings-with-locked-columns",
  },
];

test.describe("Table — light", () => {
  for (const { name, base, story, shot } of CASES) {
    test(name, async ({ page }) => {
      await gotoStory(page, base, story);
      await expect(page).toHaveScreenshot(`${shot}.png`);
    });
  }
});

test.describe("Table — dark", () => {
  test.beforeEach(async ({ page }) => {
    // The theme is set the way the dark-mode toolbar sets it, so the preview
    // decorator paints the story's surface and ThemeProvider themes it; a
    // class on <body> alone leaves a dark component on a white page.
    await page.addInitScript(() => {
      localStorage.setItem(
        "sb-addon-themes-3",
        JSON.stringify({ current: "dark" }),
      );
    });
  });

  for (const { name, base, story, shot } of CASES) {
    test(`${name} dark`, async ({ page }) => {
      await gotoStory(page, base, story);
      await expect(page).toHaveScreenshot(`${shot}-dark.png`);
    });
  }
});
