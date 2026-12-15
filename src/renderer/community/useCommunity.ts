import { useEffect, useMemo, useRef, useState } from "react";
import { unifiedOption } from "../../domain/option-writes";
import { isDatabaseOption } from "../../domain/option-catalog";
import type { PresetOption } from "../../domain/types";
import type { CatalogItem, CommunityStatus } from "../../shared/community-types";
import { communityRequest, subscribeCommunityStatus } from "./community-api";
import { fetchOptions } from "../options/useOptionEditor";

export function useCommunity(showToast: (message: string) => void, setOptions: (options: PresetOption[]) => void) {
  const [loginOpen, setLoginOpen] = useState(false);
  const [communityItem, setCommunityItem] = useState<CatalogItem | null>(null);
  const [communityBusy, setCommunityBusy] = useState(false);
  const communityPending = useRef(false);
  const [communityError, setCommunityError] = useState("");
  const [votes, setVotes] = useState<Record<string, number>>({});
  const afterLogin = useRef<(() => void) | null>(null);
  const [signedInUsername, setSignedInUsername] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = subscribeCommunityStatus((status) =>
      setSignedInUsername(status.signedIn ? status.email : null)
    );
    // Restore the saved session's author without requiring the login dialog.
    void communityRequest<CommunityStatus>({ action: "status" }).catch(() => {});
    return unsubscribe;
  }, []);

  const communityOption = useMemo(() => {
    if (communityItem?.kind !== "options") return null;
    // Public definitions omit local IDs and can omit optional write fields.
    const candidate = unifiedOption({
      description: "",
      gameInit: false,
      statEdit: false,
      rawJson: false,
      ...communityItem.data,
      id: 0,
      readOnly: true
    });
    return isDatabaseOption(candidate) ? candidate : null;
  }, [communityItem]);

  const requireLogin = async (next: () => void) => {
    try {
      const status = await communityRequest<CommunityStatus>({ action: "status" });
      if (status.signedIn) next();
      else {
        afterLogin.current = next;
        setLoginOpen(true);
      }
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : "Unable to check login.");
    }
  };
  const viewCommunity = (item: CatalogItem) => {
    setCommunityItem(item);
    setCommunityError("");
    void communityRequest<CatalogItem>({ action: "get", kind: item.kind, id: item.id })
      .then((fresh) => {
        setCommunityItem((current) => (current?.id === item.id && current.kind === item.kind ? fresh : current));
      })
      .catch((cause) => showToast(cause instanceof Error ? cause.message : "Unable to refresh preset."));
  };
  const vote = (value: -1 | 0 | 1) => {
    const item = communityItem;
    if (!item || communityPending.current) return;
    void requireLogin(() => {
      if (communityPending.current) return;
      communityPending.current = true;
      setCommunityBusy(true);
      setCommunityError("");
      void communityRequest<CatalogItem>({ action: "vote", kind: item.kind, id: item.id, value })
        .then((fresh) => {
          setCommunityItem((current) => (current?.id === item.id && current.kind === item.kind ? fresh : current));
          setVotes((current) => ({ ...current, [`${item.kind}:${item.id}`]: value }));
        })
        .catch((cause) => setCommunityError(cause instanceof Error ? cause.message : "Unable to save vote."))
        .finally(() => {
          communityPending.current = false;
          setCommunityBusy(false);
        });
    });
  };

  const importOption = async () => {
    if (!communityItem || communityPending.current) return;
    communityPending.current = true;
    setCommunityBusy(true);
    setCommunityError("");
    try {
      const result = await communityRequest<{ alreadyImported: boolean }>({
        action: "importOption",
        kind: "options",
        id: communityItem.id
      });
      setOptions(await fetchOptions());
      showToast(result.alreadyImported ? "This option is already in your catalog" : "Option added to your catalog");
    } catch (cause) {
      setCommunityError(cause instanceof Error ? cause.message : "Unable to import option.");
    } finally {
      communityPending.current = false;
      setCommunityBusy(false);
    }
  };

  const openLogin = () => {
    afterLogin.current = null;
    setLoginOpen(true);
  };
  const closeLogin = (signedIn: boolean) => {
    setLoginOpen(false);
    setVotes({});
    const next = afterLogin.current;
    afterLogin.current = null;
    if (signedIn) next?.();
  };
  const closeCommunity = () => {
    setCommunityItem(null);
    setCommunityError("");
  };
  const communityVote = communityItem ? votes[`${communityItem.kind}:${communityItem.id}`] : undefined;

  return {
    signedInUsername,
    loginOpen,
    openLogin,
    closeLogin,
    requireLogin,
    communityItem,
    communityOption,
    communityBusy,
    communityError,
    communityVote,
    viewCommunity,
    closeCommunity,
    importOption,
    vote
  };
}
