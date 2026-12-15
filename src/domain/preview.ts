import type { JsonObject, Preset, PresetOption } from "./types";
import { BUILT_IN_TOGGLES, DEFAULT_BUILT_IN_SETTINGS } from "./constants";
import { calculatePresetMaxComplexity } from "./complexity";
import { presetIdFromName } from "./preset-names";
import {
  hasPresetEdits, normalizeComplexity, normalizeMetaExtension, resolvePresetTemplate, templateExtension
} from "./preset-template";
import { assembleWrites } from "./preset-writes";
import { getEnabledRelics, removeEnabledRelicsFromLocks } from "./relic-locks";
import { RELIC_LOCATION_CHECKS } from "./relic-location-checks";
import { detectStartingRelics } from "./starting-relics";
import { isJsonObject } from "./json";

const EARLY_TRANSFORM_OPTION_LABELS = new Set([
  "Enable Soul of Bat",
  "Enable Soul of Wolf",
  "Enable Form of Mist"
]);

export function buildPreviewPreset(
  template: JsonObject | null,
  preset: Preset | null,
  options: PresetOption[],
  author?: string,
  maximumComplexity?: number
): JsonObject | null {
  if (!preset) return null;
  const resolved = resolvePresetTemplate(template, preset);
  if (!resolved) return null;
  const { source } = resolved;
  const preview = structuredClone(source);
  const extension = normalizeMetaExtension(preset.metaExtension);
  const selected = options.filter((option) => preset.optionIds.includes(option.id));
  const complexityLimit = maximumComplexity ?? calculatePresetMaxComplexity(template, preset, options);
  const complexity = normalizeComplexity(preset.complexity, complexityLimit);
  const matchedIds = new Set(preset.templateOptionMatches?.map((match) => match.optionId));
  const additions = selected.filter((option) => !matchedIds.has(option.id));
  const extensionChanged = !preset.baseTemplate || extension !== templateExtension(source);
  const enabledRelics = getEnabledRelics(selected, source);
  const earlyTransformEnabled = [...EARLY_TRANSFORM_OPTION_LABELS].some((label) => enabledRelics.has(label.slice("Enable ".length)));
  const originalRelics = detectStartingRelics(preset.baseTemplate ?? null);
  const removedEarlyTransform = [...EARLY_TRANSFORM_OPTION_LABELS].some((label) => originalRelics.has(label.slice("Enable ".length)) && !enabledRelics.has(label.slice("Enable ".length)));
  const metadata = isJsonObject(preview.metadata) ? preview.metadata : {};
  metadata.id = presetIdFromName(preset.name);
  metadata.name = preset.name;
  metadata.metaComplexity = complexity.toString();
  if (extensionChanged || !Object.hasOwn(metadata, "metaExtension")) metadata.metaExtension = extension;
  if (!preset.baseTemplate || earlyTransformEnabled || removedEarlyTransform) {
    metadata.transformEarly = earlyTransformEnabled;
    metadata.transformFocus = earlyTransformEnabled;
  }
  preview.metadata = metadata;
  if (extensionChanged || !Object.hasOwn(source, "relicLocationsExtension")) {
    preview.relicLocationsExtension = extension === "Classic" ? false : extension.toLowerCase();
  }

  const complexityGoal = isJsonObject(preview.complexityGoal) ? preview.complexityGoal : {};
  complexityGoal.min = complexity;
  preview.complexityGoal = complexityGoal;
  BUILT_IN_TOGGLES.forEach(({ key }) => {
    // Some randomizer settings also accept structured values. Keep those until
    // the user changes that toggle, and fill absent settings with app defaults.
    if (!Object.hasOwn(source, key) || typeof source[key] === "boolean" ||
      preset.builtInSettings[key] !== DEFAULT_BUILT_IN_SETTINGS[key]) {
      const removed = preset.templateOptionMatches?.some((match) => !preset.optionIds.includes(match.optionId) && match.jsonKeys.includes(key)) && !Object.hasOwn(source, key);
      preview[key] = removed ? DEFAULT_BUILT_IN_SETTINGS[key] : preset.builtInSettings[key];
    }
  });

  // Presets without writes still need the default startup routine and anchors.
  const sourceWrites = Array.isArray(preview.writes) && preview.writes.length > 0
    ? preview.writes : template?.writes;
  preview.writes = assembleWrites(sourceWrites, selected, additions, Boolean(preset.baseTemplate));
  const merged = additions.reduce(
    (merged, option) => option.previewJson ? { ...merged, ...structuredClone(option.previewJson) } : merged,
    preview
  );
  const mergedMetadata = isJsonObject(merged.metadata) ? merged.metadata : {};
  mergedMetadata.id = presetIdFromName(preset.name);
  mergedMetadata.name = preset.name;
  if (typeof preset.description === "string") mergedMetadata.description = preset.description;
  mergedMetadata.metaComplexity = complexity.toString();
  if (extensionChanged || !Object.hasOwn(mergedMetadata, "metaExtension")) mergedMetadata.metaExtension = extension;
  const configuredAuthor = author?.trim();
  if (configuredAuthor && template && hasPresetEdits(template, preset, options, complexity, complexityLimit)) {
    const existingAuthors = Array.isArray(mergedMetadata.author) ? mergedMetadata.author : [];
    if (!existingAuthors.some(existing => typeof existing === "string" && existing.trim().toLowerCase() === configuredAuthor.toLowerCase())) {
      mergedMetadata.author = [...existingAuthors, configuredAuthor];
    }
  }
  merged.metadata = mergedMetadata;
  merged.complexityGoal = { ...(isJsonObject(merged.complexityGoal) ? merged.complexityGoal : {}), min: complexity };
  if (preset.baseTemplate) delete merged.inherits;
  // Enforce the selected extension after raw options, so they cannot reintroduce
  // excluded checks or change the extension behind the selector's back.
  if (Object.hasOwn(preview, "relicLocationsExtension")) merged.relicLocationsExtension = preview.relicLocationsExtension;
  if (Array.isArray(merged.lockLocation)) {
    const allowedLocations = new Set(RELIC_LOCATION_CHECKS[extension]);
    merged.lockLocation = merged.lockLocation.filter((entry) =>
      isJsonObject(entry) && typeof entry.location === "string" && allowedLocations.has(entry.location)
    );
  }
  const customLockLocations = additions.some((option) => option.previewJson && Object.hasOwn(option.previewJson, "lockLocation"))
    ? new Set<string>() : resolved.customLockLocations;
  removeEnabledRelicsFromLocks(merged, enabledRelics, customLockLocations);
  return merged;
}
