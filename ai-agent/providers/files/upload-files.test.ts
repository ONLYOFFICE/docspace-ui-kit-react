import { beforeEach, describe, expect, it, vi } from "vitest";

const mockToastError = vi.fn();
const mockToastWarning = vi.fn();
vi.mock("../../../components/toast", () => ({
  toastr: {
    error: (...args: unknown[]) => mockToastError(...args),
    warning: (...args: unknown[]) => mockToastWarning(...args),
  },
}));

const mockAttachFilesToChat = vi.fn(async (..._args: unknown[]) => undefined);
vi.mock("./attach-files", () => ({
  attachFilesToChat: (...args: unknown[]) => mockAttachFilesToChat(...args),
}));

import { uploadFilesToChat, type UploadFilesToChatDeps } from "./upload-files";

// ---------------------------------------------------------------------------
// Fake attachments store — just the lease surface the uploader touches.
// ---------------------------------------------------------------------------

let nextLease = 0;
// The loading chips still on screen: a lease leaves when it fails or the
// user dismisses its chip.
let pending: { id: string; kind: "file" | "image" }[] = [];
const beginPendingAttachments = vi.fn((inputs: { title: string }[]): string[] =>
  inputs.map(() => {
    const id = `pnd-${++nextLease}`;
    pending.push({ id, kind: "file" });
    return id;
  }),
);
const failPendingAttachments = vi.fn((ids: string[]) => {
  pending = pending.filter((p) => !ids.includes(p.id));
});

// `pendingAttachments` is what the cap-drift check reads back off the store
// when a reservation comes back short (see limits.reserveAttachmentChips),
// and what tells the uploader a chip is still wanted.
const makeStore = () => ({
  getState: () => ({
    beginPendingAttachments,
    failPendingAttachments,
    attachmentFiles: [],
    attachmentImages: [],
    pendingAttachments: pending,
  }),
});

// ---------------------------------------------------------------------------
// Stub API clients. Uploads resolve through the chunked-session flow; a test
// overrides individual mocks to simulate failures.
// ---------------------------------------------------------------------------

let nextFileId = 0;
const createUploadSessionInFolder = vi.fn(async () => ({
  data: { response: { id: "session-1" } },
}));
const uploadSession = vi.fn(async (args: { file: File }) => ({
  data: {
    response: { file: { id: ++nextFileId, title: args.file.name } },
  },
}));
const insertFileToMyFromBody = vi.fn(async (args: { title: string }) => ({
  data: { response: { id: ++nextFileId, title: args.title } },
}));
const deleteFile = vi.fn(async () => ({ data: { response: [] } }));
const getFilesSettings = vi.fn(async () => ({
  data: {
    response: {
      chunkUploadSize: 1024 * 1024,
      extsFilesVectorized: [".docx", ".md", ".json"],
      extsImage: [".png", ".heic"],
    },
  },
}));

const makeDeps = (): UploadFilesToChatDeps => {
  const deps = {
    entityId: "42",
    foldersApi: { insertFileToMyFromBody },
    filesApi: { deleteFile },
    operationsApi: { createUploadSessionInFolder, uploadSession },
    filesSettingsApi: { getFilesSettings },
    useAttachmentsStore: makeStore(),
    t: (key: string, opts?: { defaultValue?: string }) =>
      opts?.defaultValue ?? key,
  };
  // The stubs cover the exact call surface uploadFilesToChat touches; the
  // generated API clients' full shapes are irrelevant to these tests.
  return deps as unknown as UploadFilesToChatDeps;
};

const makeFile = (name: string, content = "data", type = "text/plain") =>
  new File([content], name, { type });

beforeEach(() => {
  vi.clearAllMocks();
  mockToastWarning.mockClear();
  // The fake store enforces whatever a test tells it to, so a truncated
  // reservation legitimately reports cap drift here. Silence it: the check
  // has its own test in use-attach-to-chat.test.ts.
  vi.spyOn(console, "warn").mockImplementation(() => {});
  nextLease = 0;
  nextFileId = 0;
  pending = [];
});

describe("uploadFilesToChat", () => {
  it("rejects archives before any reservation — no chip flash", async () => {
    await uploadFilesToChat([makeFile("bundle.zip")], makeDeps());
    expect(beginPendingAttachments).not.toHaveBeenCalled();
    expect(mockAttachFilesToChat).not.toHaveBeenCalled();
    expect(mockToastError).toHaveBeenCalledTimes(1);
  });

  it("rejects a format the chat cannot read before uploading it and keeps the rest of the batch", async () => {
    await uploadFilesToChat(
      [makeFile("voice.ogg", "data", "audio/ogg"), makeFile("a.docx")],
      makeDeps(),
    );
    expect(mockToastError).toHaveBeenCalledTimes(1);
    expect(mockToastError).toHaveBeenCalledWith(
      "Unsupported file type: {{files}}",
    );
    expect(createUploadSessionInFolder).toHaveBeenCalledTimes(1);
    expect(beginPendingAttachments).toHaveBeenCalledWith([
      expect.objectContaining({ title: "a.docx" }),
    ]);
    const [, inputs] = mockAttachFilesToChat.mock.calls[0] as unknown[];
    expect(inputs).toEqual([expect.objectContaining({ title: "a.docx" })]);
  });

  it("uploads an image dropped into the chat", async () => {
    await uploadFilesToChat(
      [makeFile("photo.PNG", "data", "image/png")],
      makeDeps(),
    );
    expect(mockToastError).not.toHaveBeenCalled();
    const [, inputs, imageIndices] = mockAttachFilesToChat.mock
      .calls[0] as unknown[];
    expect(inputs).toHaveLength(1);
    expect(imageIndices).toEqual(new Set([0]));
  });

  it("accepts every format the portal lists for vectorization and as images", async () => {
    await uploadFilesToChat(
      [
        makeFile("data.json", "{}", "application/json"),
        makeFile("photo.heic", "data", "image/heic"),
      ],
      makeDeps(),
    );
    expect(mockToastError).not.toHaveBeenCalled();
    const [, inputs] = mockAttachFilesToChat.mock.calls[0] as unknown[];
    expect(inputs).toHaveLength(2);
  });

  it("leaves the format to the server when the files settings cannot be read", async () => {
    getFilesSettings.mockRejectedValueOnce(new Error("offline"));
    await uploadFilesToChat(
      [makeFile("voice.ogg", "data", "audio/ogg")],
      makeDeps(),
    );
    expect(createUploadSessionInFolder).toHaveBeenCalledTimes(1);
    expect(mockToastError).not.toHaveBeenCalled();
  });

  it("reserves chips up front and hands the leases to attachFilesToChat", async () => {
    await uploadFilesToChat(
      [makeFile("a.docx"), makeFile("b.docx")],
      makeDeps(),
    );
    expect(beginPendingAttachments).toHaveBeenCalledTimes(1);
    expect(mockAttachFilesToChat).toHaveBeenCalledTimes(1);
    const [, inputs, , settledIds] = mockAttachFilesToChat.mock
      .calls[0] as unknown[];
    expect(inputs).toHaveLength(2);
    expect(settledIds).toEqual(["pnd-1", "pnd-2"]);
    expect(failPendingAttachments).not.toHaveBeenCalled();
  });

  it("truncates the batch to what the reservation accepted", async () => {
    beginPendingAttachments.mockImplementationOnce(() => {
      pending.push({ id: "pnd-1", kind: "file" });
      return ["pnd-1"];
    });
    await uploadFilesToChat(
      [makeFile("a.docx"), makeFile("b.docx")],
      makeDeps(),
    );
    // Only the accepted file was uploaded and attached.
    expect(createUploadSessionInFolder).toHaveBeenCalledTimes(1);
    const [, inputs] = mockAttachFilesToChat.mock.calls[0] as unknown[];
    expect(inputs).toHaveLength(1);
    // The refused tail was reported through the shared limit notice.
    expect(mockToastWarning).toHaveBeenCalledTimes(1);
    expect(mockToastError).not.toHaveBeenCalled();
  });

  it("fails exactly the lease of a file whose upload threw", async () => {
    createUploadSessionInFolder
      .mockRejectedValueOnce(
        Object.assign(new Error("boom"), { response: { status: 500 } }),
      )
      .mockImplementationOnce(async () => ({
        data: { response: { id: "session-2" } },
      }));
    await uploadFilesToChat(
      [makeFile("bad.docx"), makeFile("good.docx")],
      makeDeps(),
    );
    expect(failPendingAttachments).toHaveBeenCalledWith(["pnd-1"]);
    const [, inputs, , settledIds] = mockAttachFilesToChat.mock
      .calls[0] as unknown[];
    expect(inputs).toHaveLength(1);
    expect(settledIds).toEqual(["pnd-2"]);
    expect(mockToastError).toHaveBeenCalledTimes(1); // upload-failure toast
  });

  it("falls back to My documents on 403 without touching leases", async () => {
    createUploadSessionInFolder.mockRejectedValueOnce(
      Object.assign(new Error("forbidden"), { response: { status: 403 } }),
    );
    await uploadFilesToChat([makeFile("a.docx")], makeDeps());
    expect(insertFileToMyFromBody).toHaveBeenCalledTimes(1);
    expect(failPendingAttachments).not.toHaveBeenCalled();
    const [, , , settledIds] = mockAttachFilesToChat.mock.calls[0] as unknown[];
    expect(settledIds).toEqual(["pnd-1"]);
  });

  it("sends a file the folder refuses (400) to My documents and keeps the folder for the rest", async () => {
    createUploadSessionInFolder.mockRejectedValueOnce(
      Object.assign(new Error("format"), { response: { status: 400 } }),
    );
    await uploadFilesToChat([makeFile("a.md"), makeFile("b.docx")], makeDeps());
    expect(insertFileToMyFromBody).toHaveBeenCalledTimes(1);
    // The second file still goes to the folder.
    expect(createUploadSessionInFolder).toHaveBeenCalledTimes(2);
    expect(failPendingAttachments).not.toHaveBeenCalled();
  });

  it("fails the settled leases when the final attach throws", async () => {
    mockAttachFilesToChat.mockRejectedValueOnce(new Error("attach failed"));
    await uploadFilesToChat([makeFile("a.docx")], makeDeps());
    expect(failPendingAttachments).toHaveBeenCalledWith(["pnd-1"]);
    expect(mockToastError).toHaveBeenCalledTimes(1);
  });

  it("removes, past the trash, a file whose loading chip was dismissed while it uploaded", async () => {
    // The user dismisses the second chip while the first file uploads.
    uploadSession.mockImplementationOnce(async (args: { file: File }) => {
      pending = pending.filter((p) => p.id !== "pnd-2");
      return {
        data: {
          response: { file: { id: ++nextFileId, title: args.file.name } },
        },
      };
    });

    await uploadFilesToChat(
      [makeFile("a.docx"), makeFile("b.docx")],
      makeDeps(),
    );

    expect(deleteFile).toHaveBeenCalledTimes(1);
    expect(deleteFile).toHaveBeenCalledWith({
      fileId: 2,
      _delete: { deleteAfter: false, immediately: true },
      returnSingleOperation: true,
    });
    const [, inputs, , settledIds] = mockAttachFilesToChat.mock
      .calls[0] as unknown[];
    expect(inputs).toHaveLength(1);
    expect(settledIds).toEqual(["pnd-1"]);
  });
});
