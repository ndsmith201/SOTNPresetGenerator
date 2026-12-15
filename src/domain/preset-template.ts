import type { BuiltInSettings, JsonObject, MetaExtension, Preset, PresetOption } from "./types";
import {
  BUILT_IN_TOGGLES, DEFAULT_BUILT_IN_SETTINGS, DEFAULT_COMPLEXITY,
  DEFAULT_META_EXTENSION, META_EXTENSIONS, MIN_COMPLEXITY
} from "./constants";
import { RELIC_LOCATION_CHECKS } from "./relic-location-checks";
import { matchTemplateOptions, selectTemplateOptions, templateWithOptionSelections } from "./template-options";
import { isJsonObject } from "./json";

export function normalizeComplexity(value: unknown, maximum = Number.MAX_SAFE_INTEGER): number {
  const candidate = typeof value === "number" && Number.isSafeInteger(value) ? value : DEFAULT_COMPLEXITY;
  return Math.min(maximum, Math.max(Math.min(MIN_COMPLEXITY, maximum), candidate));
}

export function normalizeMetaExtension(value: unknown): MetaExtension {
  return META_EXTENSIONS.includes(value as MetaExtension) ? (value as MetaExtension) : DEFAULT_META_EXTENSION;
}

export function normalizeBuiltInSettings(value: unknown): BuiltInSettings {
  const candidate = isJsonObject(value) ? value : {};
  const settings = { ...DEFAULT_BUILT_IN_SETTINGS };
  BUILT_IN_TOGGLES.forEach(({ key }) => {
    if (typeof candidate[key] === "boolean") settings[key] = candidate[key];
  });
  return settings;
}

export function templateExtension(template: JsonObject): MetaExtension {
  if (template.relicLocationsExtension === false) return "Classic";
  const metadata = isJsonObject(template.metadata) ? template.metadata : {};
  const value = template.relicLocationsExtension ?? metadata.metaExtension;
  return META_EXTENSIONS.find((extension) => extension.toLowerCase() === String(value).toLowerCase()) ?? DEFAULT_META_EXTENSION;
}

function templateComplexity(template: JsonObject): number {
  const goal = isJsonObject(template.complexityGoal) ? template.complexityGoal : {};
  const metadata = isJsonObject(template.metadata) ? template.metadata : {};
  const value = goal.min ?? Number(metadata.metaComplexity);
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : DEFAULT_COMPLEXITY;
}

export function createPresetFromTemplate(name: string, source?: JsonObject, options: PresetOption[] = []): Preset {
  const timestamp = new Date().toISOString();
  return selectTemplateOptions({
    id: crypto.randomUUID(), name, optionIds: [],
    complexity: source ? templateComplexity(source) : DEFAULT_COMPLEXITY,
    metaExtension: source ? templateExtension(source) : DEFAULT_META_EXTENSION,
    builtInSettings: normalizeBuiltInSettings(source),
    createdAt: timestamp, updatedAt: timestamp,
    ...(source ? { baseTemplate: structuredClone(source) } : {})
  }, options);
}

export function hasPresetEdits(template: JsonObject, preset: Preset, options: PresetOption[], complexity: number, maximumComplexity: number): boolean {
  const original = preset.baseTemplate ?? template;
  const metadata = isJsonObject(original.metadata) ? original.metadata : {};
  const inheritedIds = new Set(preset.baseTemplate
    ? (preset.templateOptionMatches ?? matchTemplateOptions(original, options)).map(match => match.optionId)
    : []);
  const selectedIds = new Set(preset.optionIds);
  const originalSettings = normalizeBuiltInSettings(original);
  return preset.name !== metadata.name
    || (preset.description !== undefined && preset.description !== (metadata.description ?? ""))
    || preset.metaExtension !== templateExtension(original)
    || BUILT_IN_TOGGLES.some(({ key }) => preset.builtInSettings[key] !== originalSettings[key])
    || selectedIds.size !== inheritedIds.size
    || [...selectedIds].some(id => !inheritedIds.has(id))
    // Automatic clamping on import is not a user edit.
    || complexity !== normalizeComplexity(templateComplexity(original), maximumComplexity);
}

export function resolvePresetTemplate(template: JsonObject | null, preset: Preset): {
  source: JsonObject;
  customLockLocations: ReadonlySet<string>;
} | null {
  if (!template) return null;
  const customLockLocations = new Set<string>();
  if (!preset.baseTemplate) return { source: template, customLockLocations };
  const { inherits: _inherits, ...source } = templateWithOptionSelections(preset)!;
  const metadata = isJsonObject(source.metadata) ? source.metadata : {};
  if (typeof metadata.castleType !== "string" || metadata.castleType.trim().toLowerCase() !== "modded") {
    return { source: { ...source, lockLocation: template.lockLocation ?? [] }, customLockLocations };
  }
  // Fill the selected extension from bundled rules, then let complete source
  // entries override matching locations. Rebuild from the saved source so
  // changing extensions never discards the original castle's rules.
  const allowedLocations = new Set(RELIC_LOCATION_CHECKS[normalizeMetaExtension(preset.metaExtension)]);
  const locations = new Map<string, JsonObject>();
  const bundledLocks = Array.isArray(template.lockLocation) ? template.lockLocation : [];
  const sourceLocks = Array.isArray(source.lockLocation) ? source.lockLocation : [];
  for (const entry of bundledLocks) {
    if (isJsonObject(entry) && typeof entry.location === "string" && allowedLocations.has(entry.location)) {
      locations.set(entry.location, entry);
    }
  }
  for (const entry of sourceLocks) {
    if (isJsonObject(entry) && typeof entry.location === "string" && allowedLocations.has(entry.location)) {
      locations.set(entry.location, entry);
      customLockLocations.add(entry.location);
    }
  }
  return { source: { ...source, lockLocation: [...locations.values()] }, customLockLocations };
}
