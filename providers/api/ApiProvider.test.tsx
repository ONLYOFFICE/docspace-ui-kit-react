import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, renderHook } from "@testing-library/react";

import ApiProvider, { createApiClient, useApi } from "./ApiProvider";

// What the provider hands to the SDK's Configuration, newest last.
const configurations = vi.hoisted(
  () => [] as Array<{ baseOptions?: Record<string, unknown> }>,
);

vi.mock("../../api/ai", () => ({
  AiApi: class MockAiApi {},
}));

vi.mock("@onlyoffice/docspace-api-sdk", () => {
  class MockConfiguration {
    constructor(params: { baseOptions?: Record<string, unknown> }) {
      configurations.push(params);
    }
  }
  class MockProfilesApi {
    getSelfProfile = vi.fn();
  }
  class MockCommonSettingsApi {
    getPortalSettings = vi.fn();
  }
  class MockFoldersApi {}
  class MockRoomsApi {}
  class MockFilesApi {}
  class MockFilesSettingsApi {}
  class MockGroupApi {}
  class MockPeopleSearchApi {}
  class MockSearchApi {}
  class MockOperationsApi {}
  class MockThirdPartyApi {}
  class MockPaymentApi {}
  class MockPortalQuotaApi {}
  return {
    Configuration: MockConfiguration,
    PeopleProfilesApi: MockProfilesApi,
    CommonSettingsApi: MockCommonSettingsApi,
    FoldersApi: MockFoldersApi,
    RoomsApi: MockRoomsApi,
    FilesApi: MockFilesApi,
    FilesSettingsApi: MockFilesSettingsApi,
    GroupApi: MockGroupApi,
    PeopleSearchApi: MockPeopleSearchApi,
    SearchApi: MockSearchApi,
    OperationsApi: MockOperationsApi,
    ThirdPartyApi: MockThirdPartyApi,
    PaymentApi: MockPaymentApi,
    PortalQuotaApi: MockPortalQuotaApi,
  };
});

const baseProps = {
  url: "https://example.com",
  apiKey: "test-api-key",
};

describe("ApiProvider", () => {
  it("renders children", () => {
    render(
      <ApiProvider {...baseProps}>
        <div data-testid="child">Hello</div>
      </ApiProvider>,
    );

    expect(screen.getByTestId("child")).toBeInTheDocument();
    expect(screen.getByText("Hello")).toBeInTheDocument();
  });

  it("useApi throws when used outside provider", () => {
    expect(() => {
      renderHook(() => useApi());
    }).toThrow("useApi must be used within an ApiProvider");
  });

  it("useApi returns profilesApi and commonSettingsApi", () => {
    const { result } = renderHook(() => useApi(), {
      wrapper: ({ children }) => (
        <ApiProvider {...baseProps}>{children}</ApiProvider>
      ),
    });

    expect(result.current.profilesApi).toBeDefined();
    expect(result.current.commonSettingsApi).toBeDefined();
  });

  // axios >= 1.21 reads the XSRF cookie through the asynchronous Cookie Store
  // API before a same-origin request, so with the default the request leaves a
  // task after the call instead of inside it. The API sets no such cookie.
  it("does not look up an XSRF cookie in the raw client", () => {
    const { instance } = createApiClient(baseProps.url, baseProps.apiKey);

    expect(instance.defaults.withXSRFToken).toBe(false);
  });

  it("does not look up an XSRF cookie in the SDK requests, with a key or without", () => {
    render(<ApiProvider {...baseProps}>child</ApiProvider>);

    expect(configurations.at(-1)?.baseOptions).toEqual({
      withXSRFToken: false,
      headers: { Authorization: "Bearer test-api-key" },
    });

    render(
      <ApiProvider url={baseProps.url} apiKey="">
        child
      </ApiProvider>,
    );

    expect(configurations.at(-1)?.baseOptions).toEqual({
      withXSRFToken: false,
    });
  });
});
