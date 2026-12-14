import React from "react";
import type { Decorator } from "@storybook/react-vite";
import { hrefTo, linkTo } from "@storybook/addon-links";

import { NoticeBanner, noticeStyles } from "./NoticeBanner";

/**
 * What a story file sets as `parameters.deprecated` when its component is
 * deprecated: the docs page and every story of it then open with the banner.
 */
export type TDeprecatedParameter = {
  /** The component to use instead, as the banner names it. */
  instead: string;
  /** The Storybook title of that component's stories; the button opens its docs. */
  insteadTitle: string;
};

const DOCS = "Docs";

/**
 * Says the component on the page is deprecated, what replaces it, and opens the
 * replacement's docs page.
 */
export const DeprecatedBanner = ({
  instead,
  insteadTitle,
}: TDeprecatedParameter) => {
  const [href, setHref] = React.useState<string>();

  React.useEffect(() => {
    let live = true;
    // hrefTo always writes a story path, and `?path=/story/…--docs` opens
    // "No Preview" in a new tab; a docs entry wants `/docs/`.
    hrefTo(insteadTitle, DOCS).then(
      (url) => live && setHref(url.replace("path=/story/", "path=/docs/")),
    );
    return () => {
      live = false;
    };
  }, [insteadTitle]);

  const open = (event: React.MouseEvent) => {
    event.preventDefault();
    linkTo(insteadTitle, DOCS)();
  };

  return (
    <NoticeBanner
      title="Deprecated"
      icon="!"
      testId="deprecated-banner"
      actions={
        <a className={noticeStyles.button} href={href} onClick={open}>
          Open {instead}
        </a>
      }
    >
      Use <b>{instead}</b> instead. This component stays for code that already
      uses it and is removed in the next major version.
    </NoticeBanner>
  );
};

// Playwright's visual specs and the story tests photograph and query the canvas
// as it was before the banner; it is for a reader, not for them.
const isTestRun = (): boolean =>
  "__vitest_browser__" in globalThis ||
  /StorybookTestRunner/.test(globalThis.navigator?.userAgent ?? "") ||
  globalThis.navigator?.webdriver === true;

/**
 * Puts `DeprecatedBanner` above a story opened on its own. A docs page draws
 * it once, under the title (`blocks/DocsPage.tsx`), not above every story.
 */
export const withDeprecatedBanner: Decorator = (Story, context) => {
  const deprecated = context.parameters.deprecated as
    TDeprecatedParameter | undefined;

  if (!deprecated || context.viewMode !== "story" || isTestRun()) {
    return <Story />;
  }

  return (
    <>
      <DeprecatedBanner {...deprecated} />
      <Story />
    </>
  );
};
