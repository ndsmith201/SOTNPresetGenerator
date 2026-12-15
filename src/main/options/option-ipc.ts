import { ipcMain } from "electron";
import type { OptionStore } from "./option-store";

export function registerOptionHandlers(store: OptionStore): void {
  ipcMain.handle("options:list", () => {
    try {
      return { status: "ok", options: store.listOptions() };
    } catch (error) {
      console.error("Unable to load options", error);
      return { status: "error", error: "Unable to load options from the database." };
    }
  });

  ipcMain.handle("options:create", (_event, request: unknown) => {
    try {
      return { status: "created", option: store.createOption(request) };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to create the option.";
      return { status: "error", error: message };
    }
  });

  ipcMain.handle("options:delete", (_event, id: unknown) => {
    try {
      store.deleteOption(id);
      return { status: "deleted" };
    } catch (error) {
      return { status: "error", error: error instanceof Error ? error.message : "Unable to delete the option." };
    }
  });

  ipcMain.handle("options:update", (_event, id: unknown, request: unknown) => {
    try {
      return { status: "updated", option: store.updateOption(id, request) };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to update the option.";
      return { status: "error", error: message };
    }
  });
}
