import React from "react";

const defaultValue: {
  sectionWidth?: number;
  sectionHeight?: number;
  isFileDragOver?: boolean;
} = {};

export const Context = React.createContext(defaultValue);

export const { Provider, Consumer } = Context;
