import type { Preset } from "../../domain/types";
import { isJsonObject } from "../../domain/json";
import { normalizeBuiltInSettings, normalizeComplexity, normalizeMetaExtension } from "../../domain/preset-template";
import { STORAGE_KEY } from "../storage-keys";

function isPreset(value: unknown): value is Preset {
  if (!isJsonObject(value)) return false;
  return (
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    Array.isArray(value.optionIds) &&
    value.optionIds.every((id) => typeof id === "string") &&
    (value.complexity === undefined || typeof value.complexity === "number") &&
    (value.metaExtension === undefined || typeof value.metaExtension === "string") &&
    (value.builtInSettings === undefined || isJsonObject(value.builtInSettings)) &&
    (value.baseTemplate === undefined || isJsonObject(value.baseTemplate)) &&
    (value.templateOptionMatches === undefined || (Array.isArray(value.templateOptionMatches) && value.templateOptionMatches.every((match) =>
      isJsonObject(match) && typeof match.optionId === "string" && Array.isArray(match.writeIndices) && match.writeIndices.every((index) => Number.isSafeInteger(index) && index >= 0) &&
      Array.isArray(match.jsonKeys) && match.jsonKeys.every((key) => typeof key === "string")))) &&
    typeof value.createdAt === "string" &&
    typeof value.updatedAt === "string"
  );
}

export function loadPresets(validOptionIds?: Set<string>): Preset[] {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]") as unknown;
    if (!Array.isArray(stored)) return [];
    return stored.filter(isPreset).map((preset) => ({
      ...preset,
      optionIds: validOptionIds ? preset.optionIds.filter((id) => validOptionIds.has(id)) : preset.optionIds,
      complexity: normalizeComplexity(preset.complexity),
      metaExtension: normalizeMetaExtension(preset.metaExtension),
      builtInSettings: normalizeBuiltInSettings(preset.builtInSettings)
    }));
  } catch {
    return [];
  }
}

export function persistPresets(presets: Preset[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(presets));
}
