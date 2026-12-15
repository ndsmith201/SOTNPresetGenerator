import { execFile } from "node:child_process";
import { readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export async function isDirectory(directoryPath: string): Promise<boolean> {
  try {
    return (await stat(directoryPath)).isDirectory();
  } catch {
    return false;
  }
}

export async function isFile(filePath: string): Promise<boolean> {
  try {
    return (await stat(filePath)).isFile();
  } catch {
    return false;
  }
}

export async function validateSotnRandoPath(rootPath: string): Promise<string | null> {
  if (!(await isDirectory(rootPath))) return "The selected SOTNRando directory does not exist.";
  if (!(await isDirectory(path.join(rootPath, "presets")))) {
    return "The selected directory does not contain a presets folder.";
  }
  if (!(await isFile(path.join(rootPath, "package.json"))) || !(await isFile(path.join(rootPath, "tools", "build-presets")))) {
    return "The selected directory does not appear to be a complete SOTNRando repository.";
  }
  return null;
}

export async function registerPreset(rootPath: string, presetId: string): Promise<void> {
  const packagePath = path.join(rootPath, "package.json");
  const packageJson = JSON.parse(await readFile(packagePath, "utf8")) as Record<string, unknown>;
  if (!Array.isArray(packageJson.presets) || !packageJson.presets.every((item) => typeof item === "string")) {
    throw new Error("SOTNRando package.json does not contain a valid presets list.");
  }
  if (!packageJson.presets.includes(presetId)) {
    packageJson.presets.push(presetId);
    await writeFile(packagePath, `${JSON.stringify(packageJson, null, 2)}\n`, "utf8");
  }
}

export async function buildPresetFiles(rootPath: string): Promise<void> {
  const buildScript = path.join(rootPath, "tools", "build-presets");
  await execFileAsync(process.execPath, [buildScript], {
    cwd: rootPath,
    env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
    maxBuffer: 20 * 1024 * 1024,
    windowsHide: true
  });
}
