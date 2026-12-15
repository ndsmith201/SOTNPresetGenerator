import { useCallback, useEffect, useState } from "react";
import type { UpdateState } from "../../shared/update-types";
import type { Preset } from "../../domain/types";
import { persistPresets } from "../library/draft-storage";

export function useAppUpdates(presets: Preset[]) {
  const [updateState, setUpdateState] = useState<UpdateState | null>(null);
  const [updateDismissed, setUpdateDismissed] = useState(false);
  useEffect(() => {
    let receivedEvent = false;
    let canceled = false;
    const unsubscribe = window.presetApp.updates.onState((state) => {
      receivedEvent = true;
      setUpdateState(state);
    });
    void window.presetApp.updates
      .getState()
      .then((state) => {
        if (!canceled && !receivedEvent) setUpdateState(state);
      })
      .catch(() => {});
    return () => {
      canceled = true;
      unsubscribe();
    };
  }, []);

  const restartForUpdate = useCallback(async () => {
    persistPresets(presets);
    const result = await window.presetApp.updates.restart();
    if (result.status === "error") throw new Error(result.error);
  }, [presets]);

  const pendingUpdate =
    !updateDismissed &&
    updateState?.release &&
    ["available", "downloading", "ready", "restarting", "error"].includes(updateState.phase)
      ? updateState
      : null;
  return { pendingUpdate, dismissUpdate: () => setUpdateDismissed(true), restartForUpdate };
}
