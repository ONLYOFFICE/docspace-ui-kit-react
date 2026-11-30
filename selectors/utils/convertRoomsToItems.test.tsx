import type { FolderDtoInteger } from "@onlyoffice/docspace-api-sdk";
import { describe, expect, it } from "vitest";

import { convertRoomsToItems } from ".";

// Only the fields of a logo the row is drawn from are given.
const room = (
  logo: Partial<NonNullable<FolderDtoInteger["logo"]>>,
): FolderDtoInteger =>
  ({ id: 1, title: "Room", roomType: 2, logo }) as FolderDtoInteger;

const withPicture = room({ medium: "/logo.png", color: "FF6680" });
const withCover = room({
  color: "FF6680",
  cover: { id: "c", data: "<svg/>" },
});
const withColor = room({ color: "FF6680" });

type TDrawn = { icon?: unknown; color?: unknown; cover?: unknown };

const drawn = (item: unknown): TDrawn => {
  const { icon, color, cover } = item as TDrawn;
  return { icon, color, cover };
};

describe("convertRoomsToItems: the icon of a room's row", () => {
  it("is the room's own logo without getRoomIcon: its picture, else its cover and colour", () => {
    const [picture, cover, color] = convertRoomsToItems([
      withPicture,
      withCover,
      withColor,
    ]).map(drawn);

    expect(picture).toEqual({ icon: "/logo.png", cover: undefined });
    expect(cover).toEqual({ color: "FF6680", cover: withCover.logo?.cover });
    expect(color).toEqual({ color: "FF6680", cover: undefined });
  });

  it("is the icon getRoomIcon answers, with the room's picture, cover and colour left out", () => {
    const hostIcon = <span data-testid="host-icon" />;

    const items = convertRoomsToItems(
      [withPicture, withCover, withColor],
      undefined,
      undefined,
      undefined,
      () => hostIcon,
    ).map(drawn);

    items.forEach((item) => {
      expect(item.icon).toBe(hostIcon);
      expect(item.color).toBeUndefined();
      expect(item.cover).toBeUndefined();
    });
  });

  it("keeps the room's own logo for a room getRoomIcon answers undefined for", () => {
    const [item] = convertRoomsToItems(
      [withCover],
      undefined,
      undefined,
      undefined,
      () => undefined,
    ).map(drawn);

    expect(item).toEqual({ color: "FF6680", cover: withCover.logo?.cover });
  });
});
