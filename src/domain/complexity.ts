import type { JsonObject, MetaExtension, Preset, PresetOption } from "./types";
import { DEFAULT_META_EXTENSION } from "./constants";
import { normalizeMetaExtension, resolvePresetTemplate } from "./preset-template";
import { FLIGHT_METHODS, FLIGHT_SATISFIED_REQUIREMENTS, getEnabledRelics } from "./relic-locks";
import { RELIC_LOCATION_CHECKS } from "./relic-location-checks";
import { isJsonObject } from "./json";

const VLAD_RELICS = new Set(["Heart of Vlad", "Tooth of Vlad", "Rib of Vlad", "Ring of Vlad", "Eye of Vlad"]);

/** Longest sequence of check-opening pickups, plus final Vlad completion.
 * Relic placement is unknown: setup pickups are allowed, but score zero.
 */
export function calculateMaxComplexity(
  template: JsonObject | null,
  selected: PresetOption[] = [],
  extension: MetaExtension = DEFAULT_META_EXTENSION,
  customLockLocations: ReadonlySet<string> = new Set()
): number {
  let locations = template?.lockLocation;
  let complexityGoal = template?.complexityGoal;
  for (const option of selected) {
    if (option.previewJson && Object.hasOwn(option.previewJson, "lockLocation")) {
      locations = option.previewJson.lockLocation;
      customLockLocations = new Set();
    }
    if (option.previewJson && Object.hasOwn(option.previewJson, "complexityGoal")) complexityGoal = option.previewJson.complexityGoal;
  }
  if (!Array.isArray(locations)) return 0;
  const allowedLocations = new Set(RELIC_LOCATION_CHECKS[normalizeMetaExtension(extension)]);
  const routes: { alternatives: string[][]; custom: boolean }[] = [];
  for (const location of locations) {
    if (!isJsonObject(location) || typeof location.location !== "string" || !allowedLocations.has(location.location)) continue;
    if (Array.isArray(location.locks)) {
      routes.push({
        alternatives: location.locks.filter((lock): lock is string => typeof lock === "string")
          .map((lock) => lock.split("+").map((relic) => relic.trim()).filter(Boolean)),
        custom: customLockLocations.has(location.location)
      });
    }
  }
  const enabled = getEnabledRelics(selected, template);
  const goals = isJsonObject(complexityGoal) && Array.isArray(complexityGoal.goals)
    ? complexityGoal.goals.filter((goal): goal is string => typeof goal === "string") : [];
  // The last required Vlad completes the goal rather than opening a check.
  // Count that terminal step once, not once for each missing Vlad relic.
  const finalVladStep = goals.length > 0 && goals.every((goal) => goal.split("+")
    .some((requirement) => VLAD_RELICS.has(requirement.trim()) && !enabled.has(requirement.trim())));
  const requiredRelics = routes.flatMap(({ alternatives }) => alternatives.flat());
  const movementRelics = FLIGHT_SATISFIED_REQUIREMENTS.flat();
  const usesMovement = requiredRelics.some((relic) => movementRelics.includes(relic));
  const relics = [...new Set([...requiredRelics, ...(usesMovement ? movementRelics : [])])];
  const bits = new Map(relics.map((relic, index) => [relic, 1n << BigInt(index)]));
  const mask = (names: string[]) => names.reduce((value, name) => value | (bits.get(name) ?? 0n), 0n);
  const flightMasks = usesMovement ? FLIGHT_METHODS.map(mask) : [];
  const jumpMask = mask(["Leap Stone", "Gravity Boots"]);
  const methods = FLIGHT_SATISFIED_REQUIREMENTS.map((names) => ({ names, mask: mask(names) }));
  const checkRoutes = routes.map(({ alternatives, custom }) => {
    // If every route needs Mist and some use another movement method, Mist
    // serves as entry as well as flight (for example, Soul of Bat's location).
    const mistEntry = alternatives.length > 0 && alternatives.every((route) => route.includes("Form of Mist")) &&
      alternatives.some((route) => !route.includes("Power of Mist"));
    return alternatives.map((requirements) => {
      const required = mask(requirements);
      // A modded castle's source rules may give movement relics a different
      // purpose. Only actual starting inventory satisfies those requirements.
      if (custom) return { required, withFlight: required };
      let withFlight = required & ~jumpMask;
      for (const method of methods) {
        // Bat still has a distinct use with Echo; standalone Mist is a barrier.
        if (method.names.includes("Soul of Bat") && requirements.includes("Echo of Bat")) continue;
        if ((required & method.mask) === method.mask) withFlight &= ~method.mask;
      }
      if (mistEntry) withFlight |= mask(["Form of Mist"]);
      return { required, withFlight };
    });
  });
  // Identical access rules always open together and score just one step.
  // Collapse them so larger extensions do not repeat the same inventory checks.
  const checks = [...new Map(checkRoutes.map((alternatives) => [
    [...new Set(alternatives.map(({ required, withFlight }) => `${required}:${withFlight}`))].sort().join("|"),
    alternatives
  ])).values()];
  const allChecks = (1n << BigInt(checks.length)) - 1n;
  const allRelics = mask(relics);
  const start = mask([...enabled]);
  const accessCache = new Map<bigint, bigint>();
  const access = (inventory: bigint): bigint => {
    const cached = accessCache.get(inventory);
    if (cached !== undefined) return cached;
    const flight = flightMasks.some((method) => (inventory & method) === method);
    let accessible = 0n;
    checks.forEach((alternatives, index) => {
      if (!alternatives.length || alternatives.some((route) => {
        const required = flight ? route.withFlight : route.required;
        return (inventory & required) === required;
      })) accessible |= 1n << BigInt(index);
    });
    accessCache.set(inventory, accessible);
    return accessible;
  };
  const memo = new Map<bigint, number>();
  const longest = (inventory: bigint): number => {
    const cached = memo.get(inventory);
    if (cached !== undefined) return cached;
    const before = access(inventory);
    if (before === allChecks) return 0;
    let best = 0;
    let remaining = allRelics & ~inventory;
    while (remaining) {
      const nextRelic = remaining & -remaining;
      remaining &= ~nextRelic;
      const next = inventory | nextRelic;
      const opensCheck = access(next) !== before;
      best = Math.max(best, Number(opensCheck) + longest(next));
    }
    memo.set(inventory, best);
    return best;
  };
  return longest(start) + Number(finalVladStep);
}

export function calculatePresetMaxComplexity(template: JsonObject | null, preset: Preset | null, options: PresetOption[]): number {
  if (!preset) return 0;
  const resolved = resolvePresetTemplate(template, preset);
  const selected = options.filter((option) => preset.optionIds.includes(option.id));
  return calculateMaxComplexity(resolved?.source ?? null, selected, preset.metaExtension, resolved?.customLockLocations);
}
