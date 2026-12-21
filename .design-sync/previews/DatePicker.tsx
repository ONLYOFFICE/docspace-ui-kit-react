import * as React from "react";
import * as S from "@ds-stories/components/date-picker/DatePicker.stories";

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

// OWNED: the story's play function opens the list/calendar, which previews do
// not run, so the cell showed only the closed trigger. Click the trigger once
// after mount - the state the play function reaches.
function openOnMount(Story: any, selector: string) {
  return function Opened() {
    const ref = React.useRef<HTMLDivElement>(null);
    React.useEffect(
      () =>
        whenFramed(() => {
          const el = ref.current?.querySelector(selector) as HTMLElement | null;
          el?.click();
        }),
      [],
    );
    return (
      <div ref={ref} style={{ display: "contents" }}>
        <Story />
      </div>
    );
  };
}

export const Default = /* Default */ compose(S, "Default");
export const WithInitialDate = /* With Initial Date */ compose(
  S,
  "WithInitialDate",
);
export const FutureDatesOnly = /* Future Dates Only */ openOnMount(
  compose(S, "FutureDatesOnly"),
  '[data-testid="date-selector"]',
);
export const SpecificYearRange = /* Specific Year Range */ compose(
  S,
  "SpecificYearRange",
);
export const WithoutCalendarIcon = /* Without Calendar Icon */ compose(
  S,
  "WithoutCalendarIcon",
);
export const WithoutClearButton = /* Without Clear Button */ compose(
  S,
  "WithoutClearButton",
);
export const AlignedToRightEdge = /* Aligned To Right Edge */ compose(
  S,
  "AlignedToRightEdge",
);
export const EndOfDayValue = /* End Of Day Value */ compose(S, "EndOfDayValue");
export const RightToLeft = /* Right To Left */ compose(S, "RightToLeft");
export const CssCustomization = /* Css Customization */ compose(
  S,
  "CssCustomization",
);

// OWNED: the artifact opens a card's frame at a guessed height and grows it
// to the content afterwards. A list opened at mount measured the short frame,
// found no room below its trigger and flipped up, out of the cell. Wait until
// the frame holds the whole page (or 3 s pass), then open.
function whenFramed(open: () => void): () => void {
  const start = Date.now();
  let frame = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tick = () => {
    const doc = document.documentElement;
    if (
      doc.scrollHeight <= window.innerHeight + 1 ||
      Date.now() - start > 3000
    ) {
      timer = setTimeout(open, 50);
      return;
    }
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(frame);
    if (timer) clearTimeout(timer);
  };
}
