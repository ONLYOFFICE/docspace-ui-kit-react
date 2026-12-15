import React from "react";
import classNames from "classnames";

import { InfiniteLoaderComponent } from "../../infinite-loader";

import { groupRoleWhenNamed, pickAriaProps } from "../../../utils/aria-props";
import { TableBodyProps } from "../Table.types";
import styles from "./TableBody.module.scss";

const TableBodyPure = (props: TableBodyProps) => {
  const {
    columnStorageName,
    columnInfoPanelStorageName,
    fetchMoreFiles,
    children,
    filesLength,
    hasMoreFiles,
    itemCount,
    itemHeight = 41,
    useReactWindow = true,
    onScroll,
    infoPanelVisible = false,
  } = props;

  if (!columnStorageName || !columnInfoPanelStorageName) return <div />;

  const classes = classNames(styles.tableBody, "table-container_body", {
    [styles.useReactWindow]: useReactWindow,
  });

  return useReactWindow ? (
    <div
      {...pickAriaProps(props)}
      role={groupRoleWhenNamed(props)}
      className={classes}
      data-testid="table-body"
    >
      <InfiniteLoaderComponent
        className="TableList"
        viewAs="table"
        hasMoreFiles={hasMoreFiles}
        filesLength={filesLength}
        itemCount={itemCount}
        loadMoreItems={fetchMoreFiles}
        columnStorageName={columnStorageName}
        columnInfoPanelStorageName={columnInfoPanelStorageName}
        itemSize={itemHeight}
        onScroll={onScroll}
        infoPanelVisible={infoPanelVisible}
      >
        {children}
      </InfiniteLoaderComponent>
    </div>
  ) : (
    <div
      {...pickAriaProps(props)}
      role={groupRoleWhenNamed(props)}
      data-testid="table-body"
      className={classes}
    >
      {children}
    </div>
  );
};

/** @deprecated Use DataTable instead. */
const TableBody = React.memo(TableBodyPure);

export { TableBody };
