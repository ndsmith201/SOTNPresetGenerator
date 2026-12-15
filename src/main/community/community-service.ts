import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { CommunityAuth, type CommunityStorage } from "./community-auth";
import { CommunityClient, CommunityHttpError, isRecord, validateCatalogId, validateConfig } from "./community-client";
import { optionSubmission } from "../../shared/community-options";
import { presetSubmission } from "../../domain/preset-submission";
import type { CommunityConfig, CommunityDownloadResult, CommunityFeaturedMod, CommunityRequest, CommunityResult } from "../../shared/community-types";
import type { BuiltPresetStore } from "../presets/preset-generation";

interface LocalOption { id: number; [key: string]: unknown }
interface Dependencies {
  database: DatabaseSync;
  storage: CommunityStorage;
  builds: BuiltPresetStore;
  createOption: (data: unknown) => LocalOption;
  loadOption: (id: number) => LocalOption;
  fetcher?: typeof fetch;
  saveFeaturedMod?: (fileName: string, download: () => Promise<Uint8Array>) => Promise<CommunityDownloadResult>;
}

export class CommunityService {
  readonly auth: CommunityAuth;
  private pending: Promise<unknown> = Promise.resolve();
  private featuredMods = new Map<string, Promise<CommunityFeaturedMod | null>>();
  private featuredArtworks = new Map<string, Promise<string>>();
  constructor(private deps: Dependencies) {
    this.auth = new CommunityAuth(deps.storage, deps.fetcher);
    deps.database.exec(`CREATE TABLE IF NOT EXISTS community_option_imports (
      api_url TEXT NOT NULL, catalog_id TEXT NOT NULL, local_id INTEGER NOT NULL,
      PRIMARY KEY (api_url, catalog_id)
    )`);
  }
  // Reads observe preceding account/config changes without queuing behind each
  // other. Mutations stay serialized, including duplicate local-option imports.
  request(request: CommunityRequest): Promise<CommunityResult> {
    const publicRead = isRecord(request) && ["status", "health", "list", "get", "featuredMod", "featuredArtwork"].includes(request.action);
    const result = this.pending.then(async (): Promise<CommunityResult> => {
      try { return { status: "ok", data: await this.perform(request) }; }
      catch (error) {
        if (error instanceof CommunityHttpError && error.status === 401 && !publicRead && request.action !== "downloadFeaturedMod") {
          this.auth.invalidateSession();
          return { status: "error", error: "Your community session was rejected. Sign in again." };
        }
        return { status: "error", error: error instanceof Error ? error.message : "Community operation failed." };
      }
    });
    if (!publicRead) this.pending = result;
    return result;
  }
  private featuredMod(apiUrl?: string): Promise<CommunityFeaturedMod | null> {
    const config = apiUrl === undefined ? this.auth.config : validateConfig({ ...this.auth.config, apiUrl, devUser: "" });
    let metadata = this.featuredMods.get(config.apiUrl);
    if (!metadata) {
      const client = new CommunityClient(config, () => this.auth.accessToken(), this.deps.fetcher);
      metadata = client.featuredMod().then(mod => {
        // Start retaining signed artwork immediately, without delaying text.
        void this.cacheFeaturedArtwork(config, mod);
        return mod;
      });
      // Keep successful, missing, and failed results: metadata is requested once
      // per configured API for the lifetime of the main process.
      this.featuredMods.set(config.apiUrl, metadata);
    }
    return metadata;
  }
  private featuredArtwork(apiUrl?: string): Promise<string> {
    const config = apiUrl === undefined ? this.auth.config : validateConfig({ ...this.auth.config, apiUrl, devUser: "" });
    return this.featuredMod(config.apiUrl).then(mod => this.cacheFeaturedArtwork(config, mod), () => this.cacheFeaturedArtwork(config, null));
  }
  private cacheFeaturedArtwork(config: CommunityConfig, mod: CommunityFeaturedMod | null): Promise<string> {
    let artwork = this.featuredArtworks.get(config.apiUrl);
    if (!artwork) {
      const client = new CommunityClient(config, () => this.auth.accessToken(), this.deps.fetcher);
      // Only the main-process metadata cache supplies image URLs. Return text
      // immediately; separately retain artwork bytes, including failed results.
      artwork = mod ? client.featuredArtwork(mod.image).catch(() => "") : Promise.resolve("");
      this.featuredArtworks.set(config.apiUrl, artwork);
    }
    return artwork;
  }
  private async perform(request: CommunityRequest): Promise<unknown> {
    if (!isRecord(request)) throw new Error("Invalid community request.");
    const { database, builds } = this.deps;
    const client = new CommunityClient(this.auth.config, () => this.auth.accessToken(), this.deps.fetcher);
    switch (request.action) {
      case "status": return this.auth.status();
      case "configure": return this.auth.configure(request.config);
      case "account": return this.auth.account(request.account);
      case "health": await client.health(); return { message: "Community service is reachable." };
      case "featuredMod": {
        const mod = await this.featuredMod(request.apiUrl);
        return mod ? { ...mod, image: "" } : null;
      }
      case "featuredArtwork": return this.featuredArtwork(request.apiUrl);
      case "downloadFeaturedMod": {
        const id = validateCatalogId(request.id);
        if (typeof request.title !== "string" || !request.title.trim() || Buffer.byteLength(request.title, "utf8") > 200) throw new Error("Invalid featured mod title.");
        if (!this.deps.saveFeaturedMod) throw new Error("Featured mod downloads are unavailable.");
        let name = request.title.trim().replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-").replace(/[. ]+$/, "").slice(0, 120).replace(/[. ]+$/, "");
        if (!name) name = "community-mod";
        if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)) name = `mod-${name}`;
        return this.deps.saveFeaturedMod(`${name}.ppf`, () => client.downloadFeaturedMod(id));
      }
      case "list": return client.list(request.kind, request.cursor);
      case "get": return client.get(request.kind, request.id);
      case "vote": return client.vote(request.kind, request.id, request.value);
      case "shareOption": {
        if (!Number.isSafeInteger(request.localId) || request.localId < 1) throw new Error("Select a local option to share.");
        const option = this.deps.loadOption(request.localId);
        return client.create("options", JSON.stringify(optionSubmission(option)));
      }
      case "sharePreset": {
        const build = await builds.resolve(request.buildToken);
        const json = await readFile(path.join(build.rootPath, "presets", `${build.presetId}.json`), "utf8");
        if (createHash("sha256").update(json).digest("hex") !== build.jsonHash) throw new Error("The exported preset changed. Export and build it again before sharing.");
        const preset = JSON.parse(json);
        const submission = presetSubmission(preset);
        return client.create("presets", submission === preset ? json : JSON.stringify(submission));
      }
      case "importOption": {
        if (request.kind !== "options") throw new Error("Only options can be imported into the option catalog.");
        const item = await client.get("options", request.id);
        const existing = database.prepare("SELECT local_id FROM community_option_imports WHERE api_url = ? AND catalog_id = ?").get(this.auth.config.apiUrl, item.id);
        if (existing) {
          try { return { option: this.deps.loadOption(Number(existing.local_id)), alreadyImported: true }; }
          catch { /* A removed local option can be imported again. */ }
        }
        database.exec("SAVEPOINT community_import");
        try {
          const option = this.deps.createOption(item.data);
          database.prepare("INSERT OR REPLACE INTO community_option_imports (api_url, catalog_id, local_id) VALUES (?, ?, ?)").run(this.auth.config.apiUrl, item.id, option.id);
          database.exec("RELEASE community_import");
          return { option, alreadyImported: false };
        } catch (error) {
          database.exec("ROLLBACK TO community_import");
          database.exec("RELEASE community_import");
          throw error;
        }
      }
      default: throw new Error("Unknown community operation.");
    }
  }
}
