import type React from "react";

import type { ContextMenuModel } from "../context-menu";

/** One button of the group menu. */
export type TGroupMenuItem = {
  /** Text of the button and its accessible name. A phone draws the icon only. */
  label: string;
  /** Leaves the button out of the menu, rather than greying it. */
  disabled: boolean;
  /** Called when the button is clicked, before its menu opens. */
  onClick: (e: React.MouseEvent) => void;
  /** URL of the button's icon, fetched at runtime. */
  iconUrl: string;
  /** Hover tooltip of the button. Empty, the label is used. */
  title: string;
  /** Makes a click open `options` in a menu under the button. */
  withDropDown?: boolean;
  /** Items of the menu `withDropDown` opens. */
  options?: ContextMenuModel[];
  /** Identifier: the React key, the button's `id` and part of its test id. */
  id: string;
  /** Opens the button's menu in its phone form. Unset, the group menu's `isMobileView` applies. */
  isMobileView?: boolean;
  /** Gives the menu a fixed width and a height of five rows at most. */
  fixedDropdownStyles?: boolean;
};

interface TableGroupMenuBased extends React.AriaAttributes {
  /** Ticks the select-all checkbox. */
  isChecked: boolean;
  /** Draws the select-all checkbox partly ticked, for a selection that covers some rows but not all. */
  isIndeterminate: boolean;
  /** The action buttons, in order. An entry whose `disabled` is set is left out. */
  headerMenu: TGroupMenuItem[];
  /** Element whose children become the options of the menu the arrow after the checkbox opens. */
  checkboxOptions?: React.ReactElement<{ children?: React.ReactNode }>;
  /** Called on a click anywhere in the toolbar. */
  onClick?: () => void;
  /** Called with the new state when the select-all checkbox is clicked. */
  onChange: (isChecked: boolean) => void;
  /** Space before the checkbox or the label as a CSS length, such as `12px`. Tablets and phones always use 24px. */
  checkboxMargin?: string;
  /** Leaves out the info panel button at the end. */
  withoutInfoPanelToggler: boolean;
  /** Draws the info panel button in the accent colour on a round background. */
  isInfoPanelVisible?: boolean;
  /** Opens the selection menu and the action menus in their phone form. */
  isMobileView?: boolean;
  /** Greys every action button out and ignores clicks on them. */
  isBlocked?: boolean;
  /** Called when the info panel button is clicked. */
  toggleInfoPanel?: () => void;
  /** Shows the arrow after the checkbox that opens `checkboxOptions`.
   * @default true */
  withComboBox?: boolean;
  /** Text shown in place of the select-all checkbox. */
  headerLabel?: string;
}

export type TGroupMenuProps = Pick<
  TableGroupMenuBased,
  "headerMenu" | "isBlocked" | "isMobileView"
>;

export type TableGroupMenuProps =
  | (TableGroupMenuBased & {
      /** Adds a cross before the info panel button. It comes together with `onCloseClick`. */
      isCloseable?: undefined;
      /** Called when the cross is clicked. */
      onCloseClick?: undefined;
    })
  | (TableGroupMenuBased & {
      /** Adds a cross before the info panel button. It comes together with `onCloseClick`. */
      isCloseable: boolean;
      /** Called when the cross is clicked. */
      onCloseClick: () => void;
    });
