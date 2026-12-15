import type { JsonObject, PresetOption } from "./types";
import { detectStartingRelics } from "./starting-relics";
import { isJsonObject } from "./json";

export const FLIGHT_METHODS = [
  ["Soul of Bat"],
  ["Leap Stone", "Gravity Boots"],
  ["Form of Mist", "Power of Mist"]
];

export const FLIGHT_SATISFIED_REQUIREMENTS = [
  ...FLIGHT_METHODS,
  ["Soul of Wolf", "Power of Wolf"]
];

const STARTING_EQUIPMENT_REQUIREMENTS = new Map([
  ["Start with Gold Ring", "Gold ring"],
  ["Start with Silver Ring", "Silver ring"],
  ["Start with Holy Glasses", "Holy glasses"]
]);

export function getEnabledRelics(selected: PresetOption[], template: JsonObject | null = null): Set<string> {
  return new Set([...detectStartingRelics(template), ...selected.flatMap((option) => {
    const equipment = STARTING_EQUIPMENT_REQUIREMENTS.get(option.label);
    if (equipment) return [equipment];
    return option.category === "relics" && option.label.startsWith("Enable ")
      ? [option.label.slice("Enable ".length).trim()] : [];
  })]);
}

export function removeEnabledRelicsFromLocks(preview: JsonObject, enabledRelics: Set<string>, customLockLocations: ReadonlySet<string>): void {
  if (!enabledRelics.size || !Array.isArray(preview.lockLocation)) return;
  const enabledFlightMethods = FLIGHT_METHODS.filter((method) => method.every((relic) => enabledRelics.has(relic)));
  const hasFlight = enabledFlightMethods.length > 0;

  for (const location of preview.lockLocation) {
    if (!isJsonObject(location)) continue;
    // Escape entries are alternatives; every relic within one '+' combination
    // must be enabled. Keep unsatisfied alternatives intact for placement logic.
    if (Array.isArray(location.escapeRequires) && location.escapeRequires.some((escape: unknown) => {
      if (typeof escape !== "string") return false;
      const requirements = escape.split("+").map((relic) => relic.trim());
      return requirements.every((relic) => relic.length > 0 && enabledRelics.has(relic));
    })) {
      location.escapeRequires = [];
    }
    if (!Array.isArray(location.locks)) continue;
    if (typeof location.location === "string" && customLockLocations.has(location.location)) {
      const locks = location.locks.map((lock: unknown) => {
        if (typeof lock !== "string") return lock;
        const requirements = lock.split("+").map((relic) => relic.trim());
        const remaining = requirements.filter((relic) => !enabledRelics.has(relic));
        return remaining.length === requirements.length ? lock : remaining.join(" + ");
      });
      location.locks = locks.includes("") ? [] : [...new Set(locks)];
      continue;
    }
    // Rib of Vlad's jump routes need a transformation as well as height.
    // Use the enabled movement route, rather than substituting it for Bat.
    const useEnabledVladRoute = hasFlight && location.location === "Rib of Vlad" && !enabledRelics.has("Form of Mist");
    // Shotel keeps its entry requirements; Staurolite also keeps Holy glasses
    // when Mist is enabled instead of turning that route into an unlocked one.
    const preserveMistEntry = location.location === "Shotel" ||
      (location.location === "Staurolite" && enabledRelics.has("Form of Mist"));
    // The Elixir's jump route needs Spike Breaker, Bat needs Holy glasses,
    // and full Mist unlocks it. Prefer Mist, then Bat, when routes overlap.
    const elixirRoute = location.location === "Floating Catacombs Elixir"
      ? enabledFlightMethods.find((method) => method.includes("Form of Mist")) ?? enabledFlightMethods[0]
      : undefined;
    const locks = location.locks.flatMap((lock: unknown) => {
      if (typeof lock !== "string") return [lock];
      let requirements = lock.split("+").map((requirement) => requirement.trim());
      if (elixirRoute) {
        if (!elixirRoute.every((relic) => requirements.includes(relic))) return [];
        if (elixirRoute.includes("Form of Mist")) {
          requirements = requirements.filter((relic) => relic !== "Holy glasses");
        }
      }
      if (useEnabledVladRoute && !FLIGHT_METHODS.some((method) =>
        method.every((relic) => enabledRelics.has(relic) && requirements.includes(relic))
      )) return [];
      // Spike Breaker and the key still gate the spike corridor even with flight.
      const mistSpikeBarrier = requirements.includes("Form of Mist") && requirements.includes("Spike Breaker");
      if (mistSpikeBarrier || (preserveMistEntry && requirements.includes("Form of Mist"))) {
        requirements = ["Form of Mist", ...requirements.filter((relic) => relic !== "Form of Mist")];
      }
      if (hasFlight && !useEnabledVladRoute && !mistSpikeBarrier && !preserveMistEntry && requirements.includes("Form of Mist") && !requirements.includes("Power of Mist")) {
        // Flight satisfies the accompanying requirements, but Mist is still
        // needed for the barrier unless it is explicitly enabled as well.
        requirements = ["Form of Mist"];
      }
      const satisfied = new Set(enabledRelics);
      if (hasFlight) {
        // Flight also covers double-jump and high-jump requirements.
        satisfied.add("Leap Stone");
        satisfied.add("Gravity Boots");
        // Match whole methods before removing selected relics, so partial pairs
        // still require their missing relic when they serve another purpose.
        for (const method of FLIGHT_SATISFIED_REQUIREMENTS) {
          // Echo of Bat requires the actual Bat form, not another flight method.
          if (method.includes("Soul of Bat") && requirements.includes("Echo of Bat")) continue;
          if (method.every((relic) => requirements.includes(relic))) {
            method.forEach((relic) => {
              if (!preserveMistEntry || relic !== "Form of Mist") satisfied.add(relic);
            });
          }
        }
      }
      const remaining = requirements.filter((requirement) => !satisfied.has(requirement));
      // Discard redundant flight alternatives without erasing a remaining
      // barrier. Only explicitly enabled requirements can unlock all routes.
      if (!remaining.length && !requirements.every((relic) => enabledRelics.has(relic))) return [];
      return [remaining.join(" + ")];
    });
    // Lock entries are alternatives: one satisfied alternative unlocks the location.
    location.locks = locks.includes("") ? [] : [...new Set(locks)];
  }
}
