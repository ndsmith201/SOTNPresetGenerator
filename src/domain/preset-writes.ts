import type { PresetOption, WriteEntry } from "./types";
import { mainBlockStart, matchTemplateOptions, writeLocations } from "./template-options";
import { ensureItemInitialization } from "./item-initialization";
import { ensureInjectedCode, ensureRelicInitialization } from "./injected-code";
import { hasAnchorValue } from "./write-anchors";
import { isJsonObject } from "./json";

function isReturnJump(write: WriteEntry): boolean {
  return hasAnchorValue(write, 0x0803924f);
}

function isGameInitAnchor(write: WriteEntry): boolean {
  return hasAnchorValue(write, 0x3c038004);
}

/** Include inherited selections when finding anchors, but insert only new options. */
export function assembleWrites(
  sourceWrites: unknown,
  selected: PresetOption[],
  additions: PresetOption[],
  fromTemplate: boolean
): WriteEntry[] {
  const templateWrites = Array.isArray(sourceWrites)
    ? sourceWrites.filter(isJsonObject).map((write) => structuredClone(write))
    : [];
  const needsInjectedCode = selected.some(option => option.injectedWrites.length > 0 ||
    option.gameInitWrites.length > 0 || (option.itemInitWrites?.length ?? 0) > 0);
  if (fromTemplate && needsInjectedCode) ensureInjectedCode(templateWrites);
  const itemInit = additions.flatMap(option => structuredClone(option.itemInitWrites ?? []));
  if (itemInit.length > 0) {
    const { start, end } = ensureItemInitialization(templateWrites);
    // Older copies of the armor block can reset startup to the save instruction.
    if (templateWrites[start].address !== undefined &&
      Number(templateWrites[end + 1]?.address) === Number(templateWrites[start].address)) delete templateWrites[end + 1].address;
    const firstAddressedWrite = itemInit.findIndex(write => write.address !== undefined);
    if (firstAddressedWrite >= 0 && templateWrites[end].address === undefined) {
      const address = writeLocations([...templateWrites.slice(0, end), ...itemInit.slice(0, firstAddressedWrite), templateWrites[end]]).at(-1)?.address;
      if (address !== undefined) templateWrites[end].address = `0x${address.toString(16).padStart(8, "0")}`;
    }
    templateWrites.splice(end, 0, ...itemInit);
  }
  // Keep each option's writes together, with all stat edits following the relics.
  const injectionOrder = [
    ...additions.filter((option) => !option.source?.statEdit),
    ...additions.filter((option) => option.source?.statEdit)
  ];
  const injected = injectionOrder.flatMap((option) => structuredClone(option.injectedWrites));
  const gameInit = additions.flatMap((option) => structuredClone(option.gameInitWrites));
  const appended = additions.flatMap((option) => structuredClone(option.appendedWrites));
  const returnIndex = templateWrites.findIndex(isReturnJump);
  let gameInitAnchorIndex = templateWrites.findIndex((write, index) =>
    isGameInitAnchor(write) && (returnIndex < 0 || index < returnIndex)
  );
  const selectedGameInit = selected.filter((option) => option.gameInitWrites.length > 0);
  if (gameInitAnchorIndex < 0 && selectedGameInit.length > 0) {
    // Installed presets may only initialize the relic bank (0x8009). Restore
    // the game bank before both new and already-inherited game init writes.
    const inheritedIndices = matchTemplateOptions({ writes: templateWrites }, selectedGameInit)
      .flatMap((match) => match.writeIndices)
      .filter((index) => returnIndex < 0 || index < returnIndex);
    gameInitAnchorIndex = inheritedIndices.length > 0 ? Math.min(...inheritedIndices)
      : returnIndex < 0 ? templateWrites.length : returnIndex;
    templateWrites.splice(gameInitAnchorIndex, 0, {
      type: "word", value: "0x3c038004", comment: "lui v1, 0x8004"
    });
  }
  let injectionIndex = gameInitAnchorIndex >= 0 ? gameInitAnchorIndex
    : returnIndex < 0 ? templateWrites.length : returnIndex;
  if (fromTemplate && injected.length > 0) {
    injectionIndex = ensureRelicInitialization(templateWrites, injectionIndex);
  }
  if (gameInitAnchorIndex >= 0) {
    templateWrites.splice(injectionIndex, 0, ...injected);
    const shiftedAnchorIndex = injectionIndex + injected.length;
    templateWrites.splice(shiftedAnchorIndex + 1, 0, ...gameInit);
  } else {
    templateWrites.splice(injectionIndex, 0, ...injected, ...gameInit);
  }
  // Default patches precede the return jump and keep its delay slot intact.
  const finalReturnIndex = templateWrites.findIndex(isReturnJump);
  const firstAddressedPatch = appended.findIndex((write) => write.address !== undefined);
  if (finalReturnIndex >= 0 && firstAddressedPatch >= 0 && templateWrites[finalReturnIndex].address === undefined) {
    // Addressed patches change the implicit write cursor. Resume the injected
    // routine at its original end, including any new unaddressed instructions.
    const locations = writeLocations([
      ...templateWrites.slice(0, finalReturnIndex), ...appended.slice(0, firstAddressedPatch),
      templateWrites[finalReturnIndex]
    ]);
    const address = locations.at(-1)?.address;
    if (address !== undefined) templateWrites[finalReturnIndex].address = `0x${address.toString(16).padStart(8, "0")}`;
  }
  templateWrites.splice(finalReturnIndex < 0 ? templateWrites.length : finalReturnIndex, 0, ...appended);
  const mainBlock = additions.flatMap(option => structuredClone(option.mainBlockWrites ?? []));
  if (mainBlock.length > 0) {
    const start = mainBlockStart(templateWrites) ?? templateWrites.length;
    const next = templateWrites[start];
    // Existing trailing writes retain their targets when new patches move the cursor.
    if (next && next.address === undefined) {
      const address = writeLocations(templateWrites)[start].address;
      if (address !== undefined) next.address = `0x${address.toString(16).padStart(8, "0")}`;
    }
    templateWrites.splice(start, 0, ...mainBlock);
  }
  return templateWrites;
}
