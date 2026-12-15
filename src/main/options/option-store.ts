import type { DatabaseSync } from "node:sqlite";
import { optionWrites, unifiedOption } from "../../domain/option-writes";
import { isJsonObject } from "../../domain/json";
import { OPTION_GROUPS, WRITE_TYPES } from "../../domain/constants";
import type { DatabaseOption, OptionCategory, WriteType } from "../../domain/types";
import { deleteUserOption } from "./options-database";

type StoredOption = Required<Omit<DatabaseOption, "value">> & { value?: string };

interface StoredOptionRow {
  id: number; comment: string; description: string; category: OptionCategory;
  value: string; read_only: number; game_init: number; item_init: number; main_block: number; stat_edit: number;
  raw_json: number; writes_json: string;
}

function hydrateStoredOption(row: StoredOptionRow): StoredOption {
  const { writes_json: writesJson, read_only: readOnly, game_init: gameInit, item_init: itemInit, main_block: mainBlock, stat_edit: statEdit, raw_json: rawJson, ...option } = row;
  return unifiedOption({ ...option, readOnly: Boolean(readOnly), gameInit: Boolean(gameInit), itemInit: Boolean(itemInit), mainBlock: Boolean(mainBlock), statEdit: Boolean(statEdit), rawJson: Boolean(rawJson), writes: JSON.parse(writesJson) }) as unknown as StoredOption;
}

function validateOptionRequest(request: unknown): Omit<StoredOption, "id" | "readOnly"> {
  if (!isJsonObject(request)) {
    throw new Error("Invalid option request.");
  }

  const candidate = request;
  const comment = typeof candidate.comment === "string" ? candidate.comment.trim() : "";
  if (candidate.description !== undefined && typeof candidate.description !== "string") throw new Error("Description must be text.");
  const description = typeof candidate.description === "string" ? candidate.description.trim() : "";
  if (description.length > 10000) throw new Error("Description must be 10,000 characters or fewer.");
  const category = candidate.category;
  const value = typeof candidate.value === "string" ? candidate.value.trim() : "";
  const rawJson = candidate.rawJson ?? false;
  const requestedGameInit = candidate.gameInit ?? false;
  const requestedItemInit = candidate.itemInit ?? false;
  const requestedMainBlock = candidate.mainBlock ?? false;
  const requestedStatEdit = candidate.statEdit ?? false;
  const writes = optionWrites(candidate);

  if (!comment) throw new Error("Enter an option comment.");
  if (!OPTION_GROUPS.some(group => group.id === category)) throw new Error("Choose a valid category.");
  if (rawJson && !value) throw new Error("Enter JSON settings.");
  if (typeof rawJson !== "boolean") throw new Error("Raw JSON must be a checkbox value.");
  if (typeof requestedGameInit !== "boolean") throw new Error("Game init must be a checkbox value.");
  if (typeof requestedItemInit !== "boolean") throw new Error("Item init must be a checkbox value.");
  if (typeof requestedMainBlock !== "boolean") throw new Error("Main block must be a checkbox value.");
  if (typeof requestedStatEdit !== "boolean") throw new Error("Edits stats must be a checkbox value.");
  if (!rawJson && (writes.length < 1 || writes.length > 257)) throw new Error("Use between 1 and 257 writes.");
  for (const [index, write] of writes.entries()) {
    if (!WRITE_TYPES.includes(write.type as WriteType)) throw new Error(`Write ${index + 1}: choose a valid type.`);
    if (!(typeof write.value === "string" && write.value.trim()) && !(typeof write.value === "number" && Number.isFinite(write.value))) throw new Error(`Write ${index + 1}: enter a value.`);
    if (write.address !== undefined && !(typeof write.address === "string" && /^0x[0-9a-f]+$/i.test(write.address)) && !(typeof write.address === "number" && Number.isSafeInteger(write.address) && write.address >= 0)) throw new Error(`Write ${index + 1}: enter a hexadecimal address.`);
  }
  if (rawJson) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(value) as unknown;
    } catch {
      throw new Error("Raw JSON must contain valid JSON.");
    }
    if (!isJsonObject(parsed)) throw new Error("Raw JSON must be a JSON object.");
  }

  const mainBlock = rawJson ? false : requestedMainBlock;
  const itemInit = rawJson || mainBlock ? false : requestedItemInit;
  const gameInit = rawJson || mainBlock || itemInit ? false : requestedGameInit;
  const statEdit = rawJson || mainBlock || itemInit || gameInit ? false : requestedStatEdit;
  return { comment, description, category: category as OptionCategory, ...(rawJson ? { value } : {}), gameInit, itemInit, mainBlock, statEdit, rawJson, writes };
}

export function createOptionStore(database: DatabaseSync) {
  function listOptions(): StoredOption[] {
    const rows = database
      .prepare(
        "SELECT id, comment, description, read_only, category, value, game_init, item_init, main_block, stat_edit, raw_json, writes_json FROM options ORDER BY category, comment, id"
      )
      .all() as unknown as StoredOptionRow[];
    return rows.map(hydrateStoredOption);
  }

  function loadOption(id: number): StoredOption {
    const row = database
      .prepare(
        "SELECT id, comment, description, read_only, category, value, game_init, item_init, main_block, stat_edit, raw_json, writes_json FROM options WHERE id = ?"
      )
      .get(id) as unknown as StoredOptionRow | undefined;
    if (!row) throw new Error("The option could not be found.");
    return hydrateStoredOption(row);
  }

  function createOption(request: unknown): StoredOption {
    const option = validateOptionRequest(request);
    const writesJson = JSON.stringify(option.writes);

    const result = database
      .prepare(
        "INSERT INTO options (comment, description, category, type, value, game_init, item_init, main_block, stat_edit, raw_json, writes_json) VALUES (?, ?, ?, 'word', ?, ?, ?, ?, ?, ?, ?)"
      )
      .run(option.comment, option.description, option.category, option.value ?? '0', option.gameInit ? 1 : 0, option.itemInit ? 1 : 0, option.mainBlock ? 1 : 0, option.statEdit ? 1 : 0, option.rawJson ? 1 : 0, writesJson);
    return loadOption(Number(result.lastInsertRowid));
  }

  function updateOption(id: unknown, request: unknown): StoredOption {
    if (typeof id !== "number" || !Number.isSafeInteger(id) || id < 1) throw new Error("Invalid option id.");
    if (loadOption(id).readOnly) throw new Error("This registered option is read-only.");
    const option = validateOptionRequest(request);
    const writesJson = JSON.stringify(option.writes);
    const result = database
      .prepare(
        "UPDATE options SET comment = ?, description = ?, category = ?, type = 'word', value = ?, address = NULL, game_init = ?, item_init = ?, main_block = ?, stat_edit = ?, raw_json = ?, additional_writes_json = NULL, primary_write_json = NULL, writes_json = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND read_only = 0"
      )
      .run(option.comment, option.description, option.category, option.value ?? '0', option.gameInit ? 1 : 0, option.itemInit ? 1 : 0, option.mainBlock ? 1 : 0, option.statEdit ? 1 : 0, option.rawJson ? 1 : 0, writesJson, id);
    if (result.changes !== 1) throw new Error("The option could not be found.");
    return loadOption(id);
  }

  return {
    listOptions, loadOption, createOption, updateOption,
    deleteOption: (id: unknown) => deleteUserOption(database, id)
  };
}

export type OptionStore = ReturnType<typeof createOptionStore>;
