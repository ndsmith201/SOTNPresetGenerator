import { useCallback, useEffect, useState } from "react";
import { isJsonObject } from "../../domain/json";
import type { InstalledPreset } from "../../domain/types";
import { RANDOTOOLS_PATH_KEY, SOTNRANDO_PATH_KEY } from "../storage-keys";

export function useInstalledPresets(showToast: (message: string) => void) {
  const [exportPath, setExportPath] = useState(() => localStorage.getItem(SOTNRANDO_PATH_KEY) ?? "");
  const [randoToolsPath, setRandoToolsPath] = useState(() => localStorage.getItem(RANDOTOOLS_PATH_KEY) ?? "");
  const [installedPresets, setInstalledPresets] = useState<InstalledPreset[]>([]);
  const [installedLoading, setInstalledLoading] = useState(false);
  const [installedMessage, setInstalledMessage] = useState("");
  const [installedRevision, setInstalledRevision] = useState(0);
  const [viewingInstalled, setViewingInstalled] = useState<InstalledPreset | null>(null);
  useEffect(() => {
    let canceled = false;
    void window.presetApp
      .getDefaultSotnRandoPath()
      .then((directory) => {
        if (!canceled && directory) setExportPath((current) => current || directory);
      })
      .catch((error: unknown) => {
        console.error("Unable to locate bundled sotnrando", error);
        if (!canceled) showToast("Unable to locate the bundled SOTNRando directory");
      });
    // Save only explicit choices so moving a portable app does not leave a stale default.
    return () => {
      canceled = true;
    };
  }, [showToast]);

  useEffect(() => {
    let canceled = false;
    setInstalledPresets([]);
    setInstalledMessage("");
    setViewingInstalled(null);
    setInstalledLoading(Boolean(exportPath));
    if (exportPath) {
      void window.presetApp
        .listInstalledPresets(exportPath)
        .then((result) => {
          if (canceled) return;
          if (!isJsonObject(result)) throw new Error("Unable to load installed presets.");
          if (result.status === "error") throw new Error(String(result.error));
          if (result.status !== "ok" || !Array.isArray(result.presets))
            throw new Error("Invalid installed presets response.");
          const loaded = result.presets.filter(
            (item): item is InstalledPreset =>
              isJsonObject(item) &&
              typeof item.fileName === "string" &&
              typeof item.name === "string" &&
              isJsonObject(item.json)
          );
          setInstalledPresets(loaded);
          setInstalledMessage(
            Array.isArray(result.warnings)
              ? result.warnings.filter((warning) => typeof warning === "string").join("\n")
              : ""
          );
        })
        .catch((error: unknown) => {
          if (!canceled)
            setInstalledMessage(error instanceof Error ? error.message : "Unable to load installed presets.");
        })
        .finally(() => {
          if (!canceled) setInstalledLoading(false);
        });
    }
    return () => {
      canceled = true;
    };
  }, [exportPath, installedRevision]);

  const chooseExportPath = useCallback(async (): Promise<string | null> => {
    const result = await window.presetApp.chooseSotnRandoPath(exportPath || undefined);
    if (!isJsonObject(result)) {
      showToast("Unable to choose a directory");
      return null;
    }
    if (result.canceled === true) return null;
    if (typeof result.error === "string") {
      showToast(result.error);
      return null;
    }
    if (typeof result.path !== "string") return null;
    setExportPath(result.path);
    setInstalledRevision((value) => value + 1);
    localStorage.setItem(SOTNRANDO_PATH_KEY, result.path);
    showToast("SOTNRando directory updated");
    return result.path;
  }, [exportPath, showToast]);

  const chooseRandoToolsPath = async () => {
    try {
      const result = await window.presetApp.chooseRandoToolsPath(randoToolsPath || undefined);
      if (!isJsonObject(result)) throw new Error("Unable to choose a RandoTools directory");
      if (result.canceled === true) return;
      if (typeof result.error === "string") throw new Error(result.error);
      if (typeof result.path !== "string") throw new Error("Unable to choose a RandoTools directory");
      localStorage.setItem(RANDOTOOLS_PATH_KEY, result.path);
      setRandoToolsPath(result.path);
      showToast("RandoTools directory updated");
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Unable to choose a RandoTools directory");
    }
  };

  return {
    exportPath,
    randoToolsPath,
    chooseExportPath,
    chooseRandoToolsPath,
    installedPresets,
    installedLoading,
    installedMessage,
    viewingInstalled,
    setViewingInstalled,
    refreshInstalled: () => setInstalledRevision((value) => value + 1)
  };
}
