import type { Profile } from "@onlyoffice/ai-chat";

import { Badge } from "../../../components/badge";

import styles from "./ByokBadge.module.scss";

// `byokProvider` comes from the server's `profiles/list`; the chat lib's
// `Profile` does not declare it.
export const isByokProfile = (profile: Profile) =>
  !!(profile as { byokProvider?: string | null }).byokProvider;

/** The mark after a model on the customer's own key in the model picker. */
export const ByokBadge = ({ label }: { label: string }) => (
  <Badge
    className={styles.badge}
    label={label}
    backgroundColor="var(--ai-chat-byok-badge-background)"
    color="var(--ai-chat-byok-badge-color)"
    fontSize="10px"
    fontWeight={700}
    borderRadius="9px"
    padding="1px 8px"
    maxWidth="none"
    noHover
    dataTestId="ai-chat-model-byok-badge"
  />
);
