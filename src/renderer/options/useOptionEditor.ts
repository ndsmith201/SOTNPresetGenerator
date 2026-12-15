import { useState, type Dispatch, type SetStateAction } from "react";
import { isJsonObject } from "../../domain/json";
import { unifiedOption } from "../../domain/option-writes";
import { isDatabaseOption, sortPresetOptions, toPresetOptions } from "../../domain/option-catalog";
import type { CreateOptionInput, DatabaseOption, Preset, PresetOption } from "../../domain/types";

export async function fetchOptions(): Promise<PresetOption[]> {
  const response = await window.presetApp.listOptions();
  if (!isJsonObject(response)) throw new Error("Invalid response from the options database.");
  if (response.status === "error" && typeof response.error === "string") throw new Error(response.error);
  if (response.status !== "ok" || !Array.isArray(response.options))
    throw new Error("The options database returned invalid data.");
  return sortPresetOptions(
    toPresetOptions(
      response.options.map((option) => (isJsonObject(option) ? unifiedOption(option) : option)).filter(isDatabaseOption)
    )
  );
}

export function useOptionEditor(
  activePresetId: string | null,
  setPresets: Dispatch<SetStateAction<Preset[]>>,
  showToast: (message: string) => void
) {
  const [options, setOptions] = useState<PresetOption[]>([]);
  const [createOptionOpen, setCreateOptionOpen] = useState(false);
  const [optionToDelete, setOptionToDelete] = useState<PresetOption | null>(null);
  const [editingOption, setEditingOption] = useState<DatabaseOption | null>(null);

  const saveOption = async (input: CreateOptionInput, enableInPreset: boolean) => {
    const result = editingOption
      ? await window.presetApp.updateOption(editingOption.id, input)
      : await window.presetApp.createOption(input);
    if (!isJsonObject(result)) throw new Error("Invalid response from the options database.");
    if (result.status === "error" && typeof result.error === "string") throw new Error(result.error);
    const expectedStatus = editingOption ? "updated" : "created";
    if (result.status !== expectedStatus || !isDatabaseOption(result.option))
      throw new Error(`The option could not be ${editingOption ? "updated" : "created"}.`);
    const savedOption = toPresetOptions([result.option])[0];
    setOptions((current) => sortPresetOptions([...current.filter((item) => item.id !== savedOption.id), savedOption]));
    if (!editingOption && enableInPreset && activePresetId) {
      setPresets((current) =>
        current.map((preset) =>
          preset.id === activePresetId
            ? {
                ...preset,
                optionIds: [...new Set([...preset.optionIds, savedOption.id])],
                updatedAt: new Date().toISOString()
              }
            : preset
        )
      );
    }
    setCreateOptionOpen(false);
    setEditingOption(null);
    showToast(editingOption ? "Option updated" : "Option added");
  };

  const deleteOption = async () => {
    if (!optionToDelete) return;
    const result = await window.presetApp.deleteOption(optionToDelete.source.id);
    if (!isJsonObject(result) || result.status !== "deleted")
      throw new Error(
        isJsonObject(result) && typeof result.error === "string" ? result.error : "Unable to delete option."
      );
    const deletedId = optionToDelete.id;
    setOptions((current) => current.filter((option) => option.id !== deletedId));
    // Retain template matches so deselected inherited writes stay disabled.
    setPresets((current) =>
      current.map((preset) =>
        preset.optionIds.includes(deletedId)
          ? {
              ...preset,
              optionIds: preset.optionIds.filter((id) => id !== deletedId),
              updatedAt: new Date().toISOString()
            }
          : preset
      )
    );
    setOptionToDelete(null);
    showToast("Option deleted");
  };

  const closeOptionDialog = () => {
    setCreateOptionOpen(false);
    setEditingOption(null);
  };

  return {
    options,
    setOptions,
    editingOption,
    createOptionOpen,
    optionToDelete,
    setOptionToDelete,
    openOptionDialog: (option?: PresetOption) => {
      setEditingOption(option?.source ?? null);
      setCreateOptionOpen(true);
    },
    saveOption,
    deleteOption,
    closeOptionDialog
  };
}
