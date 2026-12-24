import * as React from "react";
import * as S from "@ds-stories/components/data-table/DataTable.stories";

function compose(S: any, key: string) {
  const meta: any = S.default ?? {};
  const st: any = S[key];
  const args: any = { ...(meta.args ?? {}), ...(st && st.args ? st.args : {}) };
  // Storybook resolves argTypes.mapping (control value -> real arg) before
  // rendering; mirror that so mapped args don't render raw.
  const at: any = {
    ...(meta.argTypes ?? {}),
    ...(st && st.argTypes ? st.argTypes : {}),
  };
  for (const k of Object.keys(args)) {
    const m = at[k] && at[k].mapping;
    if (m && typeof m === "object" && args[k] in m) args[k] = m[args[k]];
  }
  const title: string = typeof meta.title === "string" ? meta.title : "";
  const ctx: any = {
    args,
    name: key,
    title,
    kind: title,
    id: "",
    componentId: "",
    globals: {},
    viewMode: "story",
    parameters: (st && st.parameters) ?? meta.parameters ?? {},
  };
  let render: (() => any) | null = null;
  if (st && typeof st.render === "function")
    render = () => st.render(args, ctx);
  else if (typeof st === "function") render = () => st(args, ctx);
  else if (typeof meta.render === "function")
    render = () => meta.render(args, ctx);
  else {
    const C = (st && st.component) || meta.component;
    if (C) render = () => React.createElement(C, args);
  }
  if (!render) return () => null;
  // [].concat: a single function is legal CSF decorator shorthand. A
  // decorator returning undefined (stubbed addon) falls through to the inner
  // render — otherwise one unrecognized addon blanks the cell silently.
  const decorators: any[] = ([] as any[])
    .concat((st && st.decorators) ?? [])
    .concat(meta.decorators ?? []);
  return decorators.reduce(
    (inner: any, dec: any) => () => {
      const out = dec(inner, ctx);
      return out === undefined ? inner() : out;
    },
    render,
  );
}

// The stories' `play` functions leave the table in a state the first render
// does not show (a sort, a selected row, a reordered row, a scrolled list).
// Previews never run `play`, so these replay the same steps once after
// mount, through the DOM, as ErrorBoundary's owned preview does.
type Step = (root: HTMLElement) => void;

function fire(el: Element | null | undefined) {
  el?.dispatchEvent(
    new MouseEvent("click", { bubbles: true, cancelable: true, view: window }),
  );
}

function buttonByText(root: HTMLElement, text: string) {
  return Array.from(root.querySelectorAll("button")).find(
    (b) => b.textContent?.trim() === text,
  );
}

function rowAt(root: HTMLElement, i: number) {
  return root.querySelectorAll('[data-testid="data-table-row"]')[i] as
    HTMLElement | undefined;
}

function scrollToEnd(root: HTMLElement) {
  const scroller = root.querySelector(
    '[data-testid="scroller"]',
  ) as HTMLElement | null;
  if (scroller) scroller.scrollTop = scroller.scrollHeight;
}

function replayOnMount(Story: any, steps: Step[], gap = 150, start = 100) {
  return function Replayed() {
    const ref = React.useRef<HTMLDivElement>(null);
    React.useEffect(() => {
      const timers = steps.map((step, i) =>
        setTimeout(
          () => {
            if (ref.current) step(ref.current);
          },
          start + i * gap,
        ),
      );
      return () => timers.forEach(clearTimeout);
    }, []);
    return (
      <div ref={ref}>
        <Story />
      </div>
    );
  };
}

export const Default = /* Default */ replayOnMount(compose(S, "Default"), [
  // Name, then Author: the play leaves the rows sorted by Author, ascending.
  (root) => fire(root.querySelector('[data-testid="data-table-sort-Name"]')),
  (root) => fire(root.querySelector('[data-testid="data-table-sort-Author"]')),
]);
export const Compact = /* Compact */ compose(S, "Compact");
export const WithInfoPanel = /* With Info Panel */ compose(S, "WithInfoPanel");
export const SavedWidths = /* Saved Widths */ compose(S, "SavedWidths");
export const RememberedWidths = /* Remembered Widths */ compose(
  S,
  "RememberedWidths",
);
export const Resizing = /* Resizing */ compose(S, "Resizing");
export const RowsAndMenus = /* Rows And Menus */ replayOnMount(
  compose(S, "RowsAndMenus"),
  [
    // A click on the second row's Modified cell selects it.
    (root) => {
      const row = rowAt(root, 1);
      const cell = row
        ? Array.from(row.querySelectorAll("*")).find(
            (el) =>
              el.children.length === 0 &&
              el.textContent?.trim() === "2026-10-02",
          )
        : null;
      fire(cell ?? row);
    },
  ],
);
export const RowStates = /* Row States */ compose(S, "RowStates");
export const IndexEditing = /* Index Editing */ replayOnMount(
  compose(S, "IndexEditing"),
  [
    // Reorder, move the second row up, Done.
    (root) => fire(buttonByText(root, "Reorder")),
    (root) =>
      fire(rowAt(root, 1)?.querySelector('[data-testid="index-up-icon"]')),
    (root) => fire(buttonByText(root, "Done")),
  ],
  200,
);
export const Virtualized = /* Virtualized */ replayOnMount(
  compose(S, "Virtualized"),
  [
    (root) => fire(buttonByText(root, "Go to row 5000")),
    (root) => scrollToEnd(root),
  ],
  // Early: a jump this far is a fast scroll, and the table draws skeleton
  // rows for DATA_TABLE_FAST_SCROLL_HOLD (200 ms) after it; the capture
  // must land after they give way to the rows.
  60,
  30,
);
export const InfiniteScroll = /* Infinite Scroll */ replayOnMount(
  compose(S, "InfiniteScroll"),
  [(root) => scrollToEnd(root)],
);
export const HiddenColumns = /* Hidden Columns */ compose(S, "HiddenColumns");
export const CssCustomization = /* Css Customization */ compose(
  S,
  "CssCustomization",
);
