// @ds-preview generated 66a71bc34d71 — generated; to OWN it, copy to .design-sync/previews/ and delete this line there.
import * as React from "react";
import * as S from "@ds-stories/components/toggle-button/ToggleButton.stories";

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
  const story = decorators.reduce(
    (inner: any, dec: any) => () => {
      const out = dec(inner, ctx);
      return out === undefined ? inner() : out;
    },
    render,
  );
  // OWNED: the toggle's label is position:absolute, so the control has no
  // size of its own. Storybook's wide canvas keeps a story's toggles on one
  // grid row and hides that; in a card cell the row wraps, every row is zero
  // tall and the toggles land on top of each other, clipped by the cell.
  // Putting the label back in flow here gives each toggle its real height.
  return () =>
    React.createElement(
      "div",
      { className: "ds-toggle-preview" },
      React.createElement("style", null, TOGGLE_IN_FLOW),
      story(),
    );
}

const TOGGLE_IN_FLOW =
  '.ds-toggle-preview [data-testid="toggle-button-container"]{position:relative}';

export const Default = /* Default */ compose(S, "Default");
export const ExternalCaption = /* External Caption */ compose(
  S,
  "ExternalCaption",
);
export const CheckedStates = /* Off and on */ compose(S, "CheckedStates");
export const DisabledStates = /* Disabled */ compose(S, "DisabledStates");
export const LoadingState = /* Loading */ compose(S, "LoadingState");
export const WithoutAnimation = /* Without animation */ compose(
  S,
  "WithoutAnimation",
);
export const CssCustomization = /* CSS customization */ compose(
  S,
  "CssCustomization",
);
