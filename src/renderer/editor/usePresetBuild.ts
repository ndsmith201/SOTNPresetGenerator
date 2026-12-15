import { useMemo, useRef, useState } from "react";
import type { JsonObject, Preset } from "../../domain/types";
import { isJsonObject } from "../../domain/json";
import { presetIdFromName } from "../../domain/preset-names";
import { exportMatchesCurrent, type SuccessfulExport } from "../../shared/export-state";

interface BuildContext {
  activePreset: Preset | null;
  preview: JsonObject | null;
  exportPath: string;
  randoToolsPath: string;
  chooseExportPath: () => Promise<string | null>;
  refreshInstalled: () => void;
  showToast: (message: string) => void;
}

export function usePresetBuild({
  activePreset,
  preview,
  exportPath,
  randoToolsPath,
  chooseExportPath,
  refreshInstalled,
  showToast
}: BuildContext) {
  const [exporting, setExporting] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [generateDialogOpen, setGenerateDialogOpen] = useState(false);
  const [successfulExports, setSuccessfulExports] = useState<Record<string, SuccessfulExport>>({});
  const operationPending = useRef(false);

  const previewJson = useMemo(() => (preview ? JSON.stringify(preview) : ""), [preview]);
  const exportKey = JSON.stringify([exportPath, presetIdFromName(activePreset?.name ?? "")]);
  const currentExport = successfulExports[exportKey];
  const canGenerate = Boolean(
    preview && exportMatchesCurrent(currentExport, activePreset?.id ?? null, exportPath, previewJson)
  );

  const exportPreset = async (json = previewJson) => {
    if (!activePreset || !preview || operationPending.current) return;
    operationPending.current = true;
    setExporting(true);
    try {
      const destination = exportPath || (await chooseExportPath());
      if (!destination) return;
      const key = JSON.stringify([destination, presetIdFromName(activePreset.name)]);
      setSuccessfulExports((current) => {
        const next = { ...current };
        delete next[key];
        return next;
      });
      const result = await window.presetApp.exportPreset({
        sotnRandoPath: destination,
        randoToolsPath,
        presetName: activePreset.name,
        json,
        localPresetId: activePreset.id
      });
      if (!isJsonObject(result)) throw new Error("Export failed");
      if (result.status === "exported" && typeof result.path === "string" && typeof result.buildToken === "string") {
        const exported = {
          localPresetId: activePreset.id,
          directory: destination,
          json,
          buildToken: result.buildToken
        };
        setSuccessfulExports((current) => ({ ...current, [key]: exported }));
        showToast(
          typeof result.warning === "string"
            ? result.warning
            : `Exported and built ${result.path.split(/[\\/]/).pop() ?? "preset file"}${typeof result.randoToolsPath === "string" ? "; copied to RandoTools" : ""}`
        );
        refreshInstalled();
        return exported;
      } else if (result.status === "error" && typeof result.error === "string") throw new Error(result.error);
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Export failed");
      throw error;
    } finally {
      operationPending.current = false;
      setExporting(false);
    }
  };

  const generatePreset = async (seedName: string) => {
    if (!canGenerate || !currentExport || operationPending.current) return;
    setGenerateDialogOpen(false);
    operationPending.current = true;
    setGenerating(true);
    try {
      const result = await window.presetApp.generatePreset(currentExport.buildToken, seedName || undefined);
      if (!isJsonObject(result)) throw new Error("Patch generation failed");
      if (result.status === "generated" && typeof result.path === "string") {
        showToast(`Generated ${result.path.split(/[\\/]/).pop() ?? "PPF patch"}`);
      } else if (result.status !== "canceled") {
        throw new Error(typeof result.error === "string" ? result.error : "Patch generation failed");
      }
    } catch (error) {
      setSuccessfulExports((current) => {
        const next = { ...current };
        delete next[exportKey];
        return next;
      });
      showToast(error instanceof Error ? error.message : "Patch generation failed");
    } finally {
      operationPending.current = false;
      setGenerating(false);
    }
  };

  return {
    exporting,
    generating,
    currentExport,
    setSuccessfulExports,
    canGenerate,
    generateDialogOpen,
    setGenerateDialogOpen,
    exportPreset,
    generatePreset
  };
}
