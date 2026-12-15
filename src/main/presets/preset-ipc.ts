import { app, BrowserWindow, dialog, ipcMain, shell } from "electron";
import type { OpenDialogOptions } from "electron";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { listInstalledPresets } from "./installed-presets";
import { type BuiltPresetStore, generatePatch, normalizeSeedName } from "./preset-generation";
import { isDirectory, validateSotnRandoPath } from "./randomizer-repository";
import { exportPreset } from "./preset-export";

export function registerPresetHandlers(builtPresets: BuiltPresetStore, bundledSotnRandoPath: string | null): void {
  let generatingPreset = false;

  function defaultSotnRandoPath(): string {
    return bundledSotnRandoPath ?? path.join(app.getPath("documents"), "GitHub", "sotnrando");
  }

  ipcMain.handle("sotnrando:default-path", () => bundledSotnRandoPath);
  ipcMain.handle("preset:get-template", async () => {
    const templatePath = path.join(app.getAppPath(), "templates", "preset-template.json");
    return JSON.parse(await readFile(templatePath, "utf8")) as unknown;
  });

  ipcMain.handle("preset:list-installed", async (_event, rootPath: unknown) => {
    if (typeof rootPath !== "string" || !rootPath.trim()) return { status: "error", error: "Choose a SOTNRando directory first." };
    try {
      return { status: "ok", ...await listInstalledPresets(path.resolve(rootPath)) };
    } catch {
      return { status: "error", error: "Unable to read installed presets. Check the configured SOTNRando directory." };
    }
  });

  ipcMain.handle("sotnrando:choose-path", async (event, currentPath: unknown) => {
    const owner = BrowserWindow.fromWebContents(event.sender);
    const options: OpenDialogOptions = {
      title: "Choose the SOTNRando directory",
      defaultPath: typeof currentPath === "string" && currentPath.trim() ? currentPath : defaultSotnRandoPath(),
      properties: ["openDirectory"]
    };
    const result = owner ? await dialog.showOpenDialog(owner, options) : await dialog.showOpenDialog(options);
    if (result.canceled || result.filePaths.length === 0) return { canceled: true };

    const rootPath = path.resolve(result.filePaths[0]);
    const pathError = await validateSotnRandoPath(rootPath);
    if (pathError) {
      const messageOptions = { type: "error" as const, title: "Invalid SOTNRando directory", message: pathError };
      if (owner) await dialog.showMessageBox(owner, messageOptions);
      else await dialog.showMessageBox(messageOptions);
      return { canceled: false, error: pathError };
    }
    return { canceled: false, path: rootPath };
  });

  ipcMain.handle("randotools:choose-path", async (event, currentPath: unknown) => {
    try {
      const owner = BrowserWindow.fromWebContents(event.sender);
      const launcherPath = path.join(process.env.LOCALAPPDATA || path.join(app.getPath("home"), "AppData", "Local"),
        "Programs", "Symphony of the Night Randomizer Launcher", "apps", "RandoTools", "SotnRandoTools");
      const options: OpenDialogOptions = {
        title: "Choose the SotnRandoTools directory",
        defaultPath: typeof currentPath === "string" && await isDirectory(currentPath) ? currentPath
          : await isDirectory(launcherPath) ? launcherPath : app.getPath("home"),
        properties: ["openDirectory"]
      };
      const result = owner ? await dialog.showOpenDialog(owner, options) : await dialog.showOpenDialog(options);
      if (result.canceled || result.filePaths.length === 0) return { canceled: true };
      const rootPath = path.resolve(result.filePaths[0]);
      if (!(await isDirectory(rootPath))) return { error: "The selected RandoTools directory does not exist." };
      return { canceled: false, path: rootPath };
    } catch (error) {
      return { error: error instanceof Error ? error.message : "Unable to choose a RandoTools directory." };
    }
  });

  ipcMain.handle("preset:export", async (event, request: unknown) => {
    if (generatingPreset) return { status: "error", error: "Wait for patch generation to finish before exporting." };
    return exportPreset(request, builtPresets, async (filePath, destination) => {
      const owner = BrowserWindow.fromWebContents(event.sender);
      const tools = destination === "randotools";
      const confirmation = {
        type: "warning" as const,
        title: tools ? "Replace RandoTools preset?" : "Replace preset?",
        message: tools
          ? `${path.basename(filePath)} already exists in RandoTools.`
          : `${path.basename(filePath)} already exists.`,
        detail: tools ? filePath : "Exporting will replace the existing preset file.",
        buttons: ["Replace", "Cancel"],
        defaultId: 1,
        cancelId: 1
      };
      const response = owner ? await dialog.showMessageBox(owner, confirmation) : await dialog.showMessageBox(confirmation);
      return response.response === 0;
    });
  });

  ipcMain.handle("preset:successful-exports", () => builtPresets.listSuccessfulExports());

  ipcMain.handle("preset:generate", async (event, buildToken: unknown, seedName: unknown) => {
    if (generatingPreset) return { status: "error", error: "A patch is already being generated." };
    generatingPreset = true;
    try {
      const seed = normalizeSeedName(seedName);
      const build = await builtPresets.resolve(buildToken);
      const owner = BrowserWindow.fromWebContents(event.sender);
      const options = {
        title: "Save generated PPF patch",
        defaultPath: path.join(app.getPath("documents"), `${build.presetId}-${Date.now()}.ppf`),
        filters: [{ name: "PPF patch", extensions: ["ppf"] }]
      };
      const result = owner ? await dialog.showSaveDialog(owner, options) : await dialog.showSaveDialog(options);
      if (result.canceled || !result.filePath) return { status: "canceled" };
      await builtPresets.resolve(buildToken);
      await generatePatch(build, process.execPath, result.filePath, seed);
      shell.showItemInFolder(result.filePath);
      return { status: "generated", path: result.filePath };
    } catch (error) {
      console.error("Unable to generate patch", error);
      return { status: "error", error: error instanceof Error ? error.message : "Unable to generate the patch." };
    } finally {
      generatingPreset = false;
    }
  });
}
