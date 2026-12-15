import { app, BrowserWindow, dialog, safeStorage, shell } from "electron";
import { mkdtemp, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import type { OptionStore } from "../options/option-store";
import type { BuiltPresetStore } from "../presets/preset-generation";
import { CommunityService } from "./community-service";

export function createCommunityService(database: DatabaseSync, builtPresets: BuiltPresetStore, store: OptionStore) {
  database.exec("CREATE TABLE IF NOT EXISTS community_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
  return new CommunityService({
    database,
    builds: builtPresets,
    createOption: (input) => ({ ...store.createOption(input) }),
    loadOption: (id) => ({ ...store.loadOption(id) }),
    saveFeaturedMod: async (fileName, download) => {
      const owner = BrowserWindow.getFocusedWindow();
      const options = {
        title: "Save featured mod PPF",
        defaultPath: path.join(app.getPath("downloads"), fileName),
        filters: [{ name: "PPF patch", extensions: ["ppf"] }]
      };
      const result = owner ? await dialog.showSaveDialog(owner, options) : await dialog.showSaveDialog(options);
      if (result.canceled || !result.filePath) return { canceled: true };
      const filePath = result.filePath;
      if (path.extname(filePath).toLowerCase() !== ".ppf") throw new Error("Choose a .ppf file for the featured mod.");
      const data = await download();
      const temporaryRoot = await mkdtemp(path.join(path.dirname(filePath), ".sotn-featured-mod-"));
      const temporary = path.join(temporaryRoot, "patch.ppf");
      try {
        await writeFile(temporary, data, { flag: "wx" });
        await rename(temporary, filePath);
      } finally { await rm(temporaryRoot, { recursive: true, force: true }); }
      shell.showItemInFolder(filePath);
      return { canceled: false, filePath };
    },
    storage: {
      read: (key) => database.prepare("SELECT value FROM community_settings WHERE key = ?").get(key)?.value as string | undefined,
      write: (key, value) => {
        if (value === null) database.prepare("DELETE FROM community_settings WHERE key = ?").run(key);
        else database.prepare("INSERT OR REPLACE INTO community_settings (key, value) VALUES (?, ?)").run(key, value);
      },
      encrypt: (value) => {
        if (!safeStorage.isEncryptionAvailable() || (process.platform === "linux" && safeStorage.getSelectedStorageBackend() === "basic_text")) return null;
        return safeStorage.encryptString(value).toString("base64");
      },
      decrypt: (value) => safeStorage.decryptString(Buffer.from(value, "base64"))
    }
  });
}
