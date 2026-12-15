import type { PresetAppApi } from "../shared/preset-api";

declare global {
  interface Window {
    presetApp: PresetAppApi;
  }
}
