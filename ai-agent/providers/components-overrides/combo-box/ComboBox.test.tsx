import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";

import type { TOption } from "../../../../components/combobox/ComboBox.types";

const { comboBox } = vi.hoisted(() => ({ comboBox: vi.fn() }));

vi.mock("@onlyoffice/ai-chat", () => ({
  useImages: () => ({
    getIconComponent: () => undefined,
    getImageSrc: () => undefined,
  }),
  useTheme: () => ({ themeType: "light", scale: 1 }),
}));

vi.mock("../../../../components/combobox", () => ({
  ComboBox: (props: { selectedOption: TOption }) => {
    comboBox(props);
    return <div data-testid="combo-box">{props.selectedOption.label}</div>;
  },
}));

import { ComboBoxOverride } from "./ComboBox";

type Props = React.ComponentProps<typeof ComboBoxOverride>;

// The AI Models sort as the library draws it: the button names the pick in
// a word, the rows spell it out.
const sortItems = (checked: number): Props["items"] =>
  ["Date added (newest first)", "Name (A–Z)", "Provider"].map((text, i) => ({
    text,
    checked: i === checked,
    onClick: vi.fn(),
  }));

const lastProps = () =>
  comboBox.mock.calls.at(-1)?.[0] as {
    selectedOption: TOption;
    withLabel: boolean;
  };

describe("ComboBoxOverride", () => {
  beforeEach(() => comboBox.mockClear());

  it("shows the value and marks the ticked row when the two differ", () => {
    const { getByTestId } = render(
      <ComboBoxOverride value="Date added" items={sortItems(0)} />,
    );
    expect(getByTestId("combo-box")).toHaveTextContent("Date added");
    expect(lastProps().selectedOption.key).toBe("0");
    expect(lastProps().withLabel).toBe(false);
  });

  it("draws the caption before the value", () => {
    const { getByTestId } = render(
      <ComboBoxOverride
        value="Name"
        valuePrefix="Sort:"
        items={sortItems(1)}
      />,
    );
    expect(getByTestId("combo-box")).toHaveTextContent("Sort:Name");
    expect(lastProps().selectedOption.key).toBe("1");
  });

  it("still matches a row by its text when none is ticked", () => {
    const items = sortItems(-1);
    render(<ComboBoxOverride value="Provider" items={items} />);
    expect(lastProps().selectedOption.key).toBe("2");
  });

  it("falls back to the placeholder with no value and no match", () => {
    const { getByTestId } = render(
      <ComboBoxOverride placeholder="Pick one" items={sortItems(-1)} />,
    );
    expect(getByTestId("combo-box")).toHaveTextContent("Pick one");
  });
});
