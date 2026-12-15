import type { Preset } from "./types";

export function presetIdFromName(name: string): string {
  const id = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
  return id || "preset";
}

export function presetNameError(name: string, presets: readonly Pick<Preset, "id" | "name">[], excludeId?: string): string {
  if (!name.trim()) return "Enter a name to continue.";
  // Names that produce the same export filename must be unique in the library.
  const id = presetIdFromName(name);
  const collision = presets.find(preset => preset.id !== excludeId && presetIdFromName(preset.name) === id);
  return collision ? `A preset named “${collision.name}” already exists in your library. Choose a different name.` : "";
}
