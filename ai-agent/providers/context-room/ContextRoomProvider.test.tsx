import React from "react";
import { describe, expect, it } from "vitest";
import { render, renderHook } from "@testing-library/react";

import {
  ContextRoomProvider,
  useContextRooms,
  type ContextRoom,
} from "./index";

const withProvider = (props: { rooms?: ContextRoom[] | null }) =>
  function Wrapper({ children }: { children: React.ReactNode }) {
    return <ContextRoomProvider {...props}>{children}</ContextRoomProvider>;
  };

const skills = { id: "12", name: "Skills" };
const legal = { id: "13", name: "Legal tone" };

describe("ContextRoomProvider", () => {
  it("offers no room when the host passes none", () => {
    const { result } = renderHook(() => useContextRooms(), {
      wrapper: withProvider({ rooms: null }),
    });
    expect(result.current).toEqual([]);
  });

  it("offers the rooms the host passes, in its order", () => {
    const { result } = renderHook(() => useContextRooms(), {
      wrapper: withProvider({ rooms: [skills, legal] }),
    });
    expect(result.current).toEqual([skills, legal]);
  });

  it("keeps the same value for the same rooms, and a new one when they change", () => {
    let seen: ContextRoom[] = [];
    const Reader = () => {
      seen = useContextRooms();
      return null;
    };
    const Tree = ({ rooms }: { rooms: ContextRoom[] }) => (
      <ContextRoomProvider rooms={rooms}>
        <Reader />
      </ContextRoomProvider>
    );
    const { rerender } = render(<Tree rooms={[{ ...skills }, { ...legal }]} />);
    const first = seen;
    expect(first).toEqual([skills, legal]);

    rerender(<Tree rooms={[{ ...skills }, { ...legal }]} />);
    expect(seen).toBe(first);

    rerender(
      <Tree
        rooms={[{ ...skills }, { id: "13", name: "Legal tone (renamed)" }]}
      />,
    );
    expect(seen).not.toBe(first);
    expect(seen[1].name).toBe("Legal tone (renamed)");

    rerender(<Tree rooms={[]} />);
    expect(seen).toEqual([]);
  });
});
