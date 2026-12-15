import { stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { presetIdFromName } from "../../domain/preset-names";
import { presetSubmission } from "../../domain/preset-submission";
import { isJsonObject } from "../../domain/json";
import { buildPresetFiles, registerPreset, validateSotnRandoPath } from "./randomizer-repository";
import { exportRandoToolsPreset } from "./randotools-export";
import type { BuiltPresetStore } from "./preset-generation";

export async function exportPreset(
  request: unknown,
  builtPresets: BuiltPresetStore,
  confirmReplace: (filePath: string, destination: "sotnrando" | "randotools") => Promise<boolean>
) {
  if (!isJsonObject(request)) return { status: "error", error: "Invalid export request." };
  const { sotnRandoPath, randoToolsPath, presetName, json, localPresetId } = request;
  if (randoToolsPath !== undefined && typeof randoToolsPath !== "string") return { status: "error", error: "Invalid RandoTools directory." };
  if (typeof sotnRandoPath !== "string" || typeof presetName !== "string" || typeof json !== "string" || typeof localPresetId !== "string" || !localPresetId) {
    return { status: "error", error: "Invalid export request." };
  }

  const rootPath = path.resolve(sotnRandoPath);
  const pathError = await validateSotnRandoPath(rootPath);
  if (pathError) return { status: "error", error: pathError };

  let presetJson: unknown;
  try {
    presetJson = JSON.parse(json) as unknown;
  } catch {
    return { status: "error", error: "The generated preset is not valid JSON." };
  }

  if (!isJsonObject(presetJson)) {
    return { status: "error", error: "The generated preset must be a JSON object." };
  }
  const metadata = presetJson.metadata;
  if (!isJsonObject(metadata)) {
    return { status: "error", error: "The generated preset is missing metadata." };
  }
  const presetId = presetIdFromName(presetName);
  metadata.id = presetId;

  const presetsDirectory = path.resolve(rootPath, "presets");
  const exportPath = path.resolve(presetsDirectory, `${presetId}.json`);
  if (path.dirname(exportPath) !== presetsDirectory) {
    return { status: "error", error: "The preset filename is invalid." };
  }

  try {
    const existing = await stat(exportPath).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error;
      return null;
    });
    if (existing?.isDirectory()) return { status: "error", error: "A directory already uses that preset name." };
    if (existing && !await confirmReplace(exportPath, "sotnrando")) return { status: "canceled" };

    builtPresets.forget(rootPath, presetId);
    const exportedJson = `${JSON.stringify(presetSubmission(presetJson), null, 2)}\n`;
    await writeFile(exportPath, exportedJson, "utf8");
    await registerPreset(rootPath, presetId);
    await buildPresetFiles(rootPath);
    const buildToken = await builtPresets.remember(rootPath, presetId, { localPresetId, json });
    let toolsExportPath: string | undefined;
    let warning: string | undefined;
    try {
      if (randoToolsPath && path.resolve(randoToolsPath) === rootPath) {
        toolsExportPath = exportPath;
      } else {
        const result = await exportRandoToolsPreset(randoToolsPath, presetId, exportedJson,
          filePath => confirmReplace(filePath, "randotools"));
        if (result.status === "exported") toolsExportPath = result.path;
        else if (result.status === "canceled") warning = "Preset exported and built. RandoTools copy canceled.";
        else if (randoToolsPath) warning = "Preset exported and built. RandoTools directory no longer exists; copy skipped.";
      }
    } catch (error) {
      warning = `Preset exported and built, but the RandoTools copy failed: ${error instanceof Error ? error.message : "Unknown error"}`;
    }
    return { status: "exported", path: exportPath, presetId, buildToken, randoToolsPath: toolsExportPath, warning };
  } catch (error) {
    console.error("Unable to export preset", error);
    const detail = error instanceof Error ? error.message : "Unknown build error";
    return { status: "error", error: `The preset was not fully exported and built: ${detail}` };
  }
}
