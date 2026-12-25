import React, { use } from "react";

import FolderSvg from "../../../assets/icons/32/folder.svg";
import { toastr, type TData } from "../../../components/toast";
import type { TSelectorItem } from "../../../components/selector";
import { useCommonTranslation } from "../../../utils/i18n";

import { LoadersContext } from "../../utils/contexts/Loaders";
import { SettingsContext } from "../../utils/contexts/Settings";
import useInputItemHelper from "../../utils/hooks/useInputItemHelper";
import type { UseSectionHelperProps } from "../FilesSelector.types";
import { convertSectionEntriesToItems } from "../FilesSelector.utils";

const useSectionHelper = ({
  section,
  sectionScope,
  searchValue,
  filterParam,

  setItems,
  setTotal,
  setHasNextPage,
  setIsRoot,
  setIsInit,
  onLoadError,
}: UseSectionHelperProps) => {
  const { finishFullLoad, setIsNextPageLoading } = use(LoadersContext);
  const { getIcon } = use(SettingsContext);

  const t = useCommonTranslation();

  const [isSubmitDisabled, setIsSubmitDisabled] = React.useState(false);

  const requestRunning = React.useRef(false);
  const requestIdRef = React.useRef(0);
  const loadedCountRef = React.useRef(0);
  const loadedScopeRef = React.useRef<typeof sectionScope>(null);
  // Read through refs so a host that rebuilds its sections on every render
  // does not rebuild getSectionList, whose identity the selector watches to
  // reload the folder.
  const sectionRef = React.useRef(section);
  // The rows are memoized and keep the handler of an earlier folder, so
  // createFolder reads the open one through a ref.
  const sectionScopeRef = React.useRef(sectionScope);
  const onLoadErrorRef = React.useRef(onLoadError);
  const getIconRef = React.useRef(getIcon);

  React.useEffect(() => {
    sectionRef.current = section;
    sectionScopeRef.current = sectionScope;
    onLoadErrorRef.current = onLoadError;
    getIconRef.current = getIcon;
  }, [section, sectionScope, onLoadError, getIcon]);

  // The host answers whenever it can, so a folder may be left before its rows
  // arrive: they must not land in the list opened since.
  React.useEffect(() => {
    return () => {
      requestIdRef.current += 1;
      requestRunning.current = false;
    };
  }, [sectionScope]);

  const createFolder = React.useCallback(async (title: string) => {
    const scope = sectionScopeRef.current;

    if (!sectionRef.current?.createFolder || !scope) return;

    // Another folder may be open by the answer: the new one is not in it, and
    // its input row is not the one that asked.
    const isLeft = () => scope !== sectionScopeRef.current;

    try {
      const folder = await sectionRef.current.createFolder({
        folderId: scope.folderId,
        title,
      });

      if (isLeft()) return null;

      return convertSectionEntriesToItems(
        scope.sectionId,
        [folder],
        getIconRef.current,
      )[0];
    } catch (error) {
      if (!isLeft()) throw error;

      toastr.error(error as TData);
      return null;
    }
  }, []);

  const withCreate = !!section?.createFolder;

  const { addInputItem } = useInputItemHelper({
    withCreate,
    setItems,
    createFolder,
  });

  const getSectionList = React.useCallback(
    async (sIndex: number) => {
      if (!sectionRef.current || !sectionScope) return;
      if (requestRunning.current && sIndex > 0) return;

      const requestId = ++requestIdRef.current;
      const startIndex = sIndex > 0 ? loadedCountRef.current : 0;

      requestRunning.current = true;
      setIsNextPageLoading(true);

      try {
        const page = await sectionRef.current.getItems({
          folderId: sectionScope.folderId,
          search: searchValue ?? "",
          startIndex,
        });

        if (requestId !== requestIdRef.current) return;

        const rows = convertSectionEntriesToItems(
          sectionScope.sectionId,
          page.items,
          getIconRef.current,
          filterParam,
        );
        // A page without rows would be asked for again and again.
        const hasNextPage = !!page.hasNextPage && rows.length > 0;
        const createRow: TSelectorItem[] =
          withCreate && !page.isCreateDisabled
            ? [
                {
                  isCreateNewItem: true,
                  label: t("NewFolder"),
                  id: "create-folder-item",
                  key: "create-folder-item",
                  hotkey: "f",
                  onCreateClick: () =>
                    addInputItem(
                      t("NewFolder"),
                      React.createElement(FolderSvg),
                    ),
                  onBackClick: () => {},
                },
              ]
            : [];

        loadedCountRef.current = startIndex + rows.length;
        loadedScopeRef.current = sectionScope;

        setItems((prev) => {
          if (startIndex === 0) return [...createRow, ...rows];

          // A folder created here is listed already when its page comes.
          const listed = new Set(prev.map(({ id }) => id));

          return [...prev, ...rows.filter(({ id }) => !listed.has(id))];
        });
        setTotal(loadedCountRef.current + createRow.length);
        setHasNextPage(hasNextPage);
        setIsSubmitDisabled(!!page.isSubmitDisabled);
        setIsRoot(false);
        setIsInit(false);
      } catch (error) {
        if (requestId !== requestIdRef.current) return;

        toastr.error(error as TData);
        setHasNextPage(false);

        // The root's own loading settles the loaders. A folder that opened
        // before keeps the user in it, with the rows it had.
        if (loadedScopeRef.current !== sectionScope) {
          requestRunning.current = false;
          onLoadErrorRef.current();
          return;
        }
      }

      requestRunning.current = false;
      setIsNextPageLoading(false);
      finishFullLoad();
    },
    [
      sectionScope,
      searchValue,
      filterParam,
      withCreate,
      addInputItem,
      t,
      setIsNextPageLoading,
      finishFullLoad,
      setItems,
      setTotal,
      setHasNextPage,
      setIsRoot,
      setIsInit,
    ],
  );

  return { getSectionList, isSubmitDisabled };
};

export default useSectionHelper;
