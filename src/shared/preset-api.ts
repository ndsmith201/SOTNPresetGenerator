import type { CreateOptionInput } from "../domain/types";
import type { UpdateApi, UpdateState } from "./update-types";
import type { SuccessfulExport } from "./export-state";
import type { CommunityRequest, CommunityResult } from "./community-types";

export interface PresetAppApi {
  updates: UpdateApi;
  community: (request: CommunityRequest) => Promise<CommunityResult>;
  platform: NodeJS.Platform;
  version: string;
  getPresetTemplate: () => Promise<unknown>;
  getDefaultSotnRandoPath: () => Promise<string | null>;
  listInstalledPresets: (sotnRandoPath: string) => Promise<unknown>;
  listOptions: () => Promise<unknown>;
  deleteOption: (id: number) => Promise<unknown>;
  createOption: (request: CreateOptionInput) => Promise<unknown>;
  updateOption: (id: number, request: CreateOptionInput) => Promise<unknown>;
  chooseSotnRandoPath: (currentPath?: string) => Promise<unknown>;
  chooseRandoToolsPath: (currentPath?: string) => Promise<unknown>;
  exportPreset: (request: { sotnRandoPath: string; randoToolsPath?: string; presetName: string; json: string; localPresetId: string }) => Promise<unknown>;
  getSuccessfulExports: () => Promise<Record<string, SuccessfulExport>>;
  generatePreset: (buildToken: string, seedName?: string) => Promise<unknown>;
  windowControls: {
    minimize: () => void;
    toggleMaximize: () => void;
    close: () => void;
  };
}
