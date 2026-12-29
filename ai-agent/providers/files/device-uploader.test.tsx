import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, waitFor } from "@testing-library/react";

const getFilesSettings = vi.fn();

vi.mock("@onlyoffice/ai-chat", () => ({
  ATTACHMENT_ACCEPT: ".doc,.docx,.rtf",
  useStores: () => ({ useAttachmentsStore: {} }),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("../../../providers/api", () => ({
  useApi: () => ({
    foldersApi: {},
    filesApi: {},
    operationsApi: {},
    filesSettingsApi: { getFilesSettings },
  }),
}));
vi.mock("./attachment-limit", () => ({
  useAttachmentLimit: () => ({ limit: 5 }),
}));
vi.mock("./upload-files", () => ({ uploadFilesToChat: vi.fn() }));

const { default: DeviceUploader } = await import("./device-uploader");

const getInput = (container: HTMLElement) => {
  const input = container.querySelector("input[type=file]");
  if (!(input instanceof HTMLInputElement)) throw new Error("no file input");
  return input;
};

beforeEach(() => {
  getFilesSettings.mockReset();
});

describe("DeviceUploader accept list", () => {
  it("offers the formats the portal's AI backend reads", async () => {
    getFilesSettings.mockResolvedValue({
      data: { response: { extsFilesVectorized: [".docx", ".pdf", ".md"] } },
    });
    const { container } = render(<DeviceUploader />);
    await waitFor(() =>
      expect(getInput(container).accept).toBe(".docx,.pdf,.md"),
    );
  });

  it("keeps the widget's list when the settings name no formats", async () => {
    getFilesSettings.mockResolvedValue({ data: { response: {} } });
    const { container } = render(<DeviceUploader />);
    await waitFor(() => expect(getFilesSettings).toHaveBeenCalled());
    expect(getInput(container).accept).toBe(".doc,.docx,.rtf");
  });

  it("keeps the widget's list when the settings request fails", async () => {
    getFilesSettings.mockRejectedValue(new Error("offline"));
    const { container } = render(<DeviceUploader />);
    await waitFor(() => expect(getFilesSettings).toHaveBeenCalled());
    expect(getInput(container).accept).toBe(".doc,.docx,.rtf");
  });

  it("asks for the settings only once the session may use AI", async () => {
    getFilesSettings.mockResolvedValue({
      data: { response: { extsFilesVectorized: [".pdf"] } },
    });
    const { container, rerender } = render(<DeviceUploader canUseAi={false} />);
    expect(getFilesSettings).not.toHaveBeenCalled();
    expect(getInput(container).accept).toBe(".doc,.docx,.rtf");

    rerender(<DeviceUploader canUseAi />);
    await waitFor(() => expect(getInput(container).accept).toBe(".pdf"));
  });
});
