import type { AiApi } from "../../../api/ai";

/**
 * A refusal (401, 403): the room is not the user's to read, so for them it
 * holds no skills. Any other failure says nothing of the room.
 */
export const isNoAccessError = (error: unknown): boolean => {
  const status = (error as { status?: number } | null)?.status;
  return status === 401 || status === 403;
};

/**
 * Whether the room's skills catalogue lists a skill: `true`, `false` (none,
 * not an Instructions room, or no access), or `null` — the check failed and
 * says nothing of the room, so a caller must not read it as "no skills".
 */
export const checkRoomSkills = (
  aiApi: Pick<AiApi, "hasRoomSkills">,
  roomId: string,
): Promise<boolean | null> =>
  aiApi
    .hasRoomSkills(roomId)
    .catch((error: unknown) => (isNoAccessError(error) ? false : null));
