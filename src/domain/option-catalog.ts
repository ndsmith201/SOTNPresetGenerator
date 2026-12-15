import type { DatabaseOption, JsonObject, PresetOption } from "./types";
import { OPTION_GROUPS } from "./constants";
import { unifiedOption } from "./option-writes";
import { isJsonObject } from "./json";

export function isDatabaseOption(value: unknown): value is DatabaseOption {
  if (!isJsonObject(value)) return false;
  return (
    typeof value.id === "number" &&
    Number.isSafeInteger(value.id) &&
    typeof value.comment === "string" &&
    typeof value.description === "string" &&
    typeof value.readOnly === "boolean" &&
    OPTION_GROUPS.some((group) => group.id === value.category) &&
    (!value.rawJson || typeof value.value === "string") &&
    typeof value.gameInit === "boolean" &&
    (value.itemInit === undefined || typeof value.itemInit === "boolean") &&
    (value.mainBlock === undefined || typeof value.mainBlock === "boolean") &&
    typeof value.statEdit === "boolean" &&
    typeof value.rawJson === "boolean" &&
    Array.isArray(value.writes) &&
    value.writes.every(isJsonObject)
  );
}

export function toPresetOptions(databaseOptions: DatabaseOption[]): PresetOption[] {
  return databaseOptions.map((input) => {
    const option = unifiedOption(input) as unknown as DatabaseOption;
    let previewJson: JsonObject | null = null;
    if (option.rawJson) {
      try {
        const parsed = JSON.parse(option.value!) as unknown;
        if (isJsonObject(parsed)) previewJson = parsed;
      } catch {
        previewJson = null;
      }
    }
    const writes = option.writes;
    const mainBlock = !option.rawJson && Boolean(option.mainBlock);
    const itemInit = !option.rawJson && !mainBlock && Boolean(option.itemInit);
    const injectRelicWrites = !option.rawJson && !mainBlock && !option.gameInit && !itemInit &&
      (option.statEdit || (option.category === "relics" && !writes[0]?.address));
    return {
      id: `option:${option.id}`,
      label: option.comment,
      description: option.description ?? "",
      category: option.category,
      injectedWrites: injectRelicWrites ? writes : [],
      gameInitWrites: option.gameInit && !itemInit && !mainBlock ? writes : [],
      itemInitWrites: itemInit ? writes : [],
      mainBlockWrites: mainBlock ? writes : [],
      appendedWrites: injectRelicWrites || option.gameInit || itemInit || mainBlock || option.rawJson ? [] : writes,
      previewJson,
      source: structuredClone(option)
    };
  });
}

// Use the same order after loading, creating, and editing options: write order
// affects the exported preset and must not change merely because the app restarts.
export function sortPresetOptions(options: PresetOption[]): PresetOption[] {
  const compare = (left: string, right: string) => left < right ? -1 : left > right ? 1 : 0;
  return [...options].sort((left, right) =>
    compare(left.category, right.category) || compare(left.label, right.label) || left.source.id - right.source.id
  );
}
