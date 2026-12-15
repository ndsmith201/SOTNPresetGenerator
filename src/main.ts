import { app, autoUpdater, BrowserWindow, dialog, shell } from "electron";
import { mkdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import squirrelStartup from "electron-squirrel-startup";
import { createCommunityService } from "./main/community/setup";
import { initializeOptionsCatalog } from "./main/options/options-database";
import { createOptionStore } from "./main/options/option-store";
import { registerOptionHandlers } from "./main/options/option-ipc";
import { initializeBundledRandomizer, randomizerInstallPath } from "./main/presets/bundled-randomizer";
import { BuiltPresetStore } from "./main/presets/preset-generation";
import { registerPresetHandlers } from "./main/presets/preset-ipc";
import { isFile } from "./main/presets/randomizer-repository";
import { registerShellHandlers } from "./main/shell-ipc";
import { AppUpdater } from "./main/updates/app-updater";

async function initializeOptionsDatabase(): Promise<DatabaseSync> {
  const schemaPath = path.join(app.getAppPath(), "database", "schema.sql");
  const dumpPath = path.join(app.getAppPath(), "database", "options-dump.sql");
  const databasePath = path.join(app.getPath("userData"), "options.sqlite");
  const schema = await readFile(schemaPath, "utf8");
  const database = new DatabaseSync(databasePath);
  try {
    await initializeOptionsCatalog(database, schema, () => readFile(dumpPath, "utf8"));
    return database;
  } catch (error) {
    database.close();
    throw error;
  }
}

function createWindow(): void {
  const window = new BrowserWindow({
    icon: path.join(app.getAppPath(), "assets", "icons", "castle-moon.ico"),
    width: 1320,
    height: 820,
    minWidth: 720,
    minHeight: 520,
    backgroundColor: "#0b0d10",
    title: "SOTN Preset Generator",
    frame: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      additionalArguments: [`--preset-app-version=${app.getVersion()}`]
    }
  });

  void window.loadFile(path.join(__dirname, "renderer/index.html"));

  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://")) void shell.openExternal(url);
    return { action: "deny" };
  });
}

if (squirrelStartup) {
  app.quit();
} else {
  if (process.platform === "win32") app.setAppUserModelId("com.squirrel.SOTNPresetGenerator.SOTNPresetGenerator");
  // Keep existing data when packaging adds a human-readable productName.
  const userDataPath = path.join(app.getPath("appData"), "sotn-preset-generator");
  mkdirSync(userDataPath, { recursive: true });
  app.setPath("userData", userDataPath);
  void app.whenReady().then(async () => {
    let database: DatabaseSync;
    let builtPresets: BuiltPresetStore;
    try {
      database = await initializeOptionsDatabase();
      app.once("before-quit", () => database.close());
      builtPresets = new BuiltPresetStore(database);
    } catch (error) {
      console.error("Unable to initialize the options database", error);
      dialog.showErrorBox("Database unavailable", "The options database could not be initialized.");
      app.quit();
      return;
    }
    const store = createOptionStore(database);
    let community = null;
    try {
      community = createCommunityService(database, builtPresets, store);
    } catch {
      console.error("Unable to initialize community settings. Local editing remains available.");
    }
    let squirrelInstalled = false;
    let bundledSotnRandoPath: string | null = null;
    if (app.isPackaged) {
      try {
        const executablePath = app.getPath("exe");
        const applicationDirectory = path.dirname(executablePath);
        const squirrelInstall = process.platform === "win32"
          && /^app-\d+\./.test(path.basename(applicationDirectory))
          && await isFile(path.join(applicationDirectory, "..", "Update.exe"));
        squirrelInstalled = squirrelInstall;
        bundledSotnRandoPath = await initializeBundledRandomizer(
          path.join(process.resourcesPath, "sotnrando"),
          randomizerInstallPath(executablePath, squirrelInstall)
        );
      } catch (error) {
        console.error("Unable to initialize bundled sotnrando", error);
        dialog.showErrorBox("SOTNRando unavailable", "The bundled randomizer could not be prepared. Make sure the application is installed in a writable directory. You can also choose an existing SOTNRando directory from the Settings menu.");
      }
    }
    const updater = new AppUpdater({
      currentVersion: app.getVersion(), enabled: app.isPackaged && process.platform === "win32",
      arch: process.arch, squirrelInstalled, updater: autoUpdater,
      onState: state => { for (const window of BrowserWindow.getAllWindows()) if (!window.isDestroyed()) window.webContents.send("updates:state-changed", state); },
      log: error => console.warn("App update", error)
    });
    registerShellHandlers(updater, community);
    registerOptionHandlers(store);
    registerPresetHandlers(builtPresets, bundledSotnRandoPath);
    createWindow();
    // The installer holds a lock during its first launch; let it finish first.
    const updateTimer = setTimeout(() => { void updater.check(); }, process.argv.includes("--squirrel-firstrun") ? 10_000 : 1_000);
    updateTimer.unref();

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
