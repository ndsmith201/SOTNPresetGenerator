import { BrowserWindow, ipcMain, shell } from "electron";
import type { CommunityRequest } from "../shared/community-types";
import type { CommunityService } from "./community/community-service";
import type { AppUpdater } from "./updates/app-updater";

export function registerShellHandlers(updater: AppUpdater, community: CommunityService | null): void {
  ipcMain.handle("updates:state", () => updater.getState());
  const updateActions: Record<string, () => void | Promise<void>> = {
    "updates:install": () => updater.install(),
    "updates:restart": () => updater.restart(),
    "updates:download": async () => {
      const release = updater.getState().release;
      if (!release) throw new Error("No update is available.");
      await shell.openExternal(release.pageUrl);
    }
  };
  for (const [channel, action] of Object.entries(updateActions)) {
    ipcMain.handle(channel, async event => {
      if (event.senderFrame !== event.sender.mainFrame) return { status: "error", error: "Invalid update request." };
      try { await action(); return { status: "ok" }; }
      catch (error) { return { status: "error", error: error instanceof Error ? error.message : "Unable to update." }; }
    });
  }
  ipcMain.handle("community:request", (event, request: CommunityRequest) => {
    if (event.senderFrame !== event.sender.mainFrame || !community) return { status: "error", error: "Community service is unavailable." };
    return community.request(request);
  });
  ipcMain.on("window:minimize", (event) => {
    BrowserWindow.fromWebContents(event.sender)?.minimize();
  });

  ipcMain.on("window:toggle-maximize", (event) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    if (!window) return;
    if (window.isMaximized()) window.unmaximize();
    else window.maximize();
  });

  ipcMain.on("window:close", (event) => {
    BrowserWindow.fromWebContents(event.sender)?.close();
  });
}
