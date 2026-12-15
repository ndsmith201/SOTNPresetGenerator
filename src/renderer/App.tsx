import { useToast } from "./shell/useToast";
import { useAppUpdates } from "./shell/useAppUpdates";
import { useInstalledPresets } from "./library/useInstalledPresets";
import { usePresetBuild } from "./editor/usePresetBuild";
import { fetchOptions, useOptionEditor } from "./options/useOptionEditor";
import { CommunityItemView } from "./community/CommunityItemView";
import { PRESET_AUTHOR_KEY } from "./storage-keys";
import { optionSubmission } from "../shared/community-options";
import { UpdateDialog } from "./shell/UpdateDialog";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CreateOptionDialog } from "./options/CreateOptionDialog";
import { AuthorSettingsDialog } from "./shell/AuthorSettingsDialog";
import { DeleteOptionDialog } from "./options/DeleteOptionDialog";
import { DeletePresetDialog } from "./library/DeletePresetDialog";
import { CreatePresetDialog } from "./library/CreatePresetDialog";
import { GeneratePresetDialog } from "./editor/GeneratePresetDialog";
import { PresetEditor } from "./editor/PresetEditor";
import { PresetLibrary } from "./library/PresetLibrary";
import { useCommunityHighlight } from "./community/community-highlight";
import { InstalledPresetDialog } from "./library/InstalledPresetDialog";
import { Toast } from "./shell/Toast";
import { TopBar } from "./shell/TopBar";
import { WindowBar } from "./shell/WindowBar";
import { buildPreviewPreset } from "../domain/preview";
import { calculatePresetMaxComplexity } from "../domain/complexity";
import { createPresetFromTemplate, normalizeComplexity } from "../domain/preset-template";
import { isJsonObject } from "../domain/json";
import { loadPresets, persistPresets } from "./library/draft-storage";
import { presetNameError } from "../domain/preset-names";
import type { JsonObject, Preset, PresetOption } from "../domain/types";
import { selectTemplateOptions } from "../domain/template-options";
import { exportMatchesCurrent } from "../shared/export-state";
import type { CatalogItem, CommunityStatus } from "../shared/community-types";
import { communityRequest } from "./community/community-api";
import { communityItemName } from "./community/CommunityPresets";
import { LoginDialog } from "./community/LoginDialog";
import { ShareDialog } from "./community/ShareDialog";
import { CommunityActions } from "./community/CommunityActions";
import { useCommunity } from "./community/useCommunity";

export function App() {
  const communityHighlight = useCommunityHighlight();
  const { toast, showToast } = useToast();
  const [presets, setPresets] = useState<Preset[]>([]);
  const [template, setTemplate] = useState<JsonObject | null>(null);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [initialized, setInitialized] = useState(false);
  const [createPresetOpen, setCreatePresetOpen] = useState(false);
  const [authorSettingsOpen, setAuthorSettingsOpen] = useState(false);
  const [shareTarget, setShareTarget] = useState<PresetOption | "preset" | null>(null);
  const [presetToDelete, setPresetToDelete] = useState<Preset | null>(null);
  const [author, setAuthor] = useState(() => localStorage.getItem(PRESET_AUTHOR_KEY) ?? "");
  const [initialTemplate, setInitialTemplate] = useState("");
  const [communityTemplate, setCommunityTemplate] = useState<{ item: CatalogItem; openPresetEditor: boolean } | null>(
    null
  );

  const { pendingUpdate, restartForUpdate, dismissUpdate } = useAppUpdates(presets);
  const {
    exportPath,
    randoToolsPath,
    chooseExportPath,
    chooseRandoToolsPath,
    refreshInstalled,
    installedPresets,
    installedLoading,
    installedMessage,
    viewingInstalled,
    setViewingInstalled
  } = useInstalledPresets(showToast);
  const {
    options,
    setOptions,
    editingOption,
    createOptionOpen,
    optionToDelete,
    setOptionToDelete,
    openOptionDialog,
    saveOption,
    deleteOption,
    closeOptionDialog
  } = useOptionEditor(activePresetId, setPresets, showToast);

  const {
    signedInUsername,
    loginOpen,
    openLogin,
    closeLogin,
    requireLogin,
    communityItem,
    communityOption,
    communityBusy,
    communityError,
    communityVote,
    viewCommunity,
    closeCommunity,
    importOption,
    vote
  } = useCommunity(showToast, setOptions);
  const effectiveAuthor = signedInUsername ?? author;
  const activePreset = useMemo(
    () => presets.find((preset) => preset.id === activePresetId) ?? null,
    [activePresetId, presets]
  );
  const optionLabels = useMemo(() => new Map(options.map((option) => [option.id, option.label])), [options]);
  const maximumComplexity = useMemo(
    () => calculatePresetMaxComplexity(template, activePreset, options),
    [template, options, activePreset?.baseTemplate, activePreset?.metaExtension, activePreset?.optionIds]
  );
  const preview = useMemo(
    () => buildPreviewPreset(template, activePreset, options, effectiveAuthor, maximumComplexity),
    [activePreset, options, template, effectiveAuthor, maximumComplexity]
  );
  const boundedComplexity = normalizeComplexity(activePreset?.complexity, maximumComplexity);
  const {
    exporting,
    generating,
    currentExport,
    setSuccessfulExports,
    canGenerate,
    generateDialogOpen,
    setGenerateDialogOpen,
    exportPreset,
    generatePreset
  } = usePresetBuild({
    activePreset,
    preview,
    exportPath,
    randoToolsPath,
    chooseExportPath,
    refreshInstalled,
    showToast
  });

  useEffect(() => {
    if (initialized) persistPresets(presets);
  }, [initialized, presets]);

  useEffect(() => {
    let canceled = false;
    void Promise.all([window.presetApp.getPresetTemplate(), fetchOptions(), window.presetApp.getSuccessfulExports()])
      .then(([loadedTemplate, loadedOptions, loadedExports]) => {
        if (canceled) return;
        if (!isJsonObject(loadedTemplate)) throw new Error("Preset template must contain a JSON object.");
        setTemplate(loadedTemplate);
        setOptions(loadedOptions);
        setSuccessfulExports(loadedExports);
        setPresets(
          loadPresets(new Set(loadedOptions.map((option) => option.id))).map((preset) =>
            selectTemplateOptions(preset, loadedOptions)
          )
        );
        setInitialized(true);
      })
      .catch((error: unknown) => {
        console.error("Unable to initialize the renderer", error);
        if (!canceled) {
          setPresets(loadPresets());
          setInitialized(true);
          showToast(error instanceof Error ? error.message : "Unable to initialize the app.");
        }
      });
    return () => {
      canceled = true;
    };
  }, [showToast]);

  const showLibrary = () => {
    setActivePresetId(null);
    closeCommunity();
  };
  const requestShare = (target: PresetOption | "preset") => {
    if (target === "preset" && !preview) {
      showToast("The preset preview is still loading");
      return;
    }
    void requireLogin(() => setShareTarget(target));
  };
  const importCommunity = async (openPresetEditor = true) => {
    if (!communityItem || communityBusy) return;
    if (!initialized) {
      showToast("The option catalog is still loading");
      return;
    }
    if (communityItem.kind === "presets") {
      const name = communityItemName(communityItem);
      const error = presetNameError(name, presets);
      if (error) {
        setCommunityTemplate({ item: communityItem, openPresetEditor });
        setCreatePresetOpen(true);
        showToast(error);
        return;
      }
      const preset = createPresetFromTemplate(name.trim(), communityItem.data, options);
      setPresets((current) => (presetNameError(preset.name, current) ? current : [...current, preset]));
      setActivePresetId(openPresetEditor ? preset.id : null);
      closeCommunity();
      showToast(
        openPresetEditor ? "Community preset copied to your local drafts" : "Community preset added to your presets"
      );
      return;
    }
    await importOption();
  };
  const saveAuthor = (value: string) => {
    setAuthor(value);
    localStorage.setItem(PRESET_AUTHOR_KEY, value);
    setAuthorSettingsOpen(false);
    showToast("Preset author updated");
  };

  const deletePreset = (id: string) => {
    setPresets((current) => current.filter((preset) => preset.id !== id));
    if (activePresetId === id) setActivePresetId(null);
    setPresetToDelete(null);
    showToast("Preset deleted");
  };

  const updateActivePreset = useCallback(
    (changes: Partial<Preset>) => {
      if (!activePresetId) return;
      if (changes.name !== undefined) {
        const error = presetNameError(changes.name, presets, activePresetId);
        if (error) {
          showToast(error);
          return error;
        }
        changes = { ...changes, name: changes.name.trim() };
      }
      setPresets((current) =>
        changes.name !== undefined && presetNameError(changes.name, current, activePresetId)
          ? current
          : current.map((preset) =>
              preset.id === activePresetId ? { ...preset, ...changes, updatedAt: new Date().toISOString() } : preset
            )
      );
    },
    [activePresetId, presets, showToast]
  );

  useEffect(() => {
    if (template && activePreset && activePreset.complexity !== boundedComplexity) {
      updateActivePreset({ complexity: boundedComplexity });
    }
  }, [template, activePreset, boundedComplexity, updateActivePreset]);

  const createPreset = (name: string, fileName: string) => {
    if (!initialized) return "The option catalog is still loading.";
    const error = presetNameError(name, presets);
    if (error) return error;
    const source = fileName ? installedPresets.find((preset) => preset.fileName === fileName) : undefined;
    if (!communityTemplate && fileName && !source) return "The selected template is unavailable.";
    const preset = createPresetFromTemplate(name.trim(), communityTemplate?.item.data ?? source?.json, options);
    setPresets((current) => (presetNameError(preset.name, current) ? current : [...current, preset]));
    closeCommunity();
    setActivePresetId(communityTemplate && !communityTemplate.openPresetEditor ? null : preset.id);
    showToast(
      communityTemplate
        ? communityTemplate.openPresetEditor
          ? "Community preset copied to your local drafts"
          : "Community preset added to your presets"
        : ""
    );
    setCommunityTemplate(null);
    setCreatePresetOpen(false);
    setInitialTemplate("");
  };

  const copyPreview = async () => {
    if (!preview) {
      showToast("Template is unavailable");
      return;
    }
    await navigator.clipboard.writeText(JSON.stringify(preview, null, 2));
    showToast("Copied to clipboard");
  };

  const updateOpen = Boolean(
    initialized &&
    pendingUpdate &&
    !exporting &&
    !generating &&
    !communityBusy &&
    !createPresetOpen &&
    !createOptionOpen &&
    !authorSettingsOpen &&
    !loginOpen &&
    !shareTarget &&
    !presetToDelete &&
    !optionToDelete &&
    !viewingInstalled
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (loginOpen || shareTarget || communityItem || optionToDelete || updateOpen) return;
      if (!(event.metaKey || event.ctrlKey)) return;
      const key = event.key.toLowerCase();
      if (key === "n") {
        event.preventDefault();
        setCreatePresetOpen(true);
      } else if (key === "s" && activePreset) {
        event.preventDefault();
        showToast("Preset saved locally");
      } else if (key === "k" && activePreset) {
        event.preventDefault();
        document.querySelector<HTMLInputElement>("#optionSearch")?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [activePreset, loginOpen, shareTarget, communityItem, optionToDelete, updateOpen, showToast]);

  const share = async (description?: string) => {
    if (!shareTarget) return;
    const account = await communityRequest<CommunityStatus>({ action: "status" });
    if (!account.signedIn) {
      openLogin();
      throw new Error("Sign in to share, then confirm again.");
    }
    let item: CatalogItem;
    if (shareTarget === "preset") {
      if (!activePreset || !description?.trim()) throw new Error("Enter a description before sharing.");
      const sharedPreset = { ...activePreset, description: description.trim() };
      const sharedPreview = buildPreviewPreset(template, sharedPreset, options, effectiveAuthor, maximumComplexity);
      if (!sharedPreview) throw new Error("Preset template is unavailable.");
      const sharedJson = JSON.stringify(sharedPreview);
      updateActivePreset({ description: sharedPreset.description });
      const built = exportMatchesCurrent(currentExport, activePresetId, exportPath, sharedJson)
        ? currentExport
        : await exportPreset(sharedJson);
      if (!built) throw new Error("Export and build the preset to continue sharing.");
      item = await communityRequest<CatalogItem>({ action: "sharePreset", buildToken: built.buildToken });
    } else {
      item = await communityRequest<CatalogItem>({ action: "shareOption", localId: shareTarget.source.id });
    }
    setShareTarget(null);
    showToast(`Shared “${communityItemName(item)}” with the community`);
  };
  const communityActions = communityItem && (
    <CommunityActions
      communityItem={communityItem}
      communityBusy={communityBusy}
      communityVote={communityVote}
      initialized={initialized}
      importCommunity={importCommunity}
      vote={vote}
    />
  );

  return (
    <>
      <div className="app-shell">
        <WindowBar
          onCommunity={openLogin}
          editing={Boolean(activePreset)}
          exportPath={exportPath}
          randoToolsPath={randoToolsPath}
          onChooseRandoToolsPath={() => void chooseRandoToolsPath()}
          author={author}
          onEditAuthor={() => setAuthorSettingsOpen(true)}
          onDeletePreset={() => setPresetToDelete(activePreset)}
          onNewPreset={() => setCreatePresetOpen(true)}
          onSavePreset={() => showToast("Preset saved locally")}
          onShowLibrary={showLibrary}
          onChooseExportPath={() => void chooseExportPath()}
        />
        <TopBar
          communityActions={communityActions}
          onShare={() => requestShare("preset")}
          editing={Boolean(activePreset || communityItem)}
          presetCount={presets.length}
          exporting={exporting}
          generating={generating}
          canGenerate={canGenerate}
          onNewPreset={() => setCreatePresetOpen(true)}
          onBack={showLibrary}
          onExport={() => {
            void exportPreset().catch(() => {});
          }}
          onGenerate={() => setGenerateDialogOpen(true)}
          onSave={() => showToast("Preset saved locally")}
        />
        {communityItem ? (
          <CommunityItemView
            communityItem={communityItem}
            communityError={communityError}
            communityOption={communityOption}
            options={options}
            template={template}
            showLibrary={showLibrary}
            showToast={showToast}
          />
        ) : activePreset ? (
          <PresetEditor
            key={activePreset.id}
            preset={{ ...activePreset, complexity: boundedComplexity }}
            maximumComplexity={maximumComplexity}
            options={options}
            preview={preview}
            onChange={updateActivePreset}
            onNewOption={() => openOptionDialog()}
            onEditOption={openOptionDialog}
            onShareOption={requestShare}
            onDeleteOption={setOptionToDelete}
            onCopy={() => void copyPreview()}
          />
        ) : (
          <PresetLibrary
            communityHighlight={communityHighlight}
            onViewCommunity={(item) => {
              setActivePresetId(null);
              viewCommunity(item);
            }}
            presets={presets}
            optionLabels={optionLabels}
            onCreate={() => setCreatePresetOpen(true)}
            onOpen={(preset) => setActivePresetId(preset.id)}
            onDelete={setPresetToDelete}
            installedPresets={installedPresets}
            installedConfigured={Boolean(exportPath)}
            installedLoading={installedLoading}
            installedMessage={installedMessage}
            onViewInstalled={setViewingInstalled}
            onRefreshInstalled={refreshInstalled}
          />
        )}
      </div>
      <CreatePresetDialog
        open={createPresetOpen}
        installedPresets={installedPresets}
        loading={installedLoading}
        message={installedMessage}
        initialTemplate={initialTemplate}
        initialName={communityTemplate ? communityItemName(communityTemplate.item) : ""}
        sourceName={communityTemplate ? communityItemName(communityTemplate.item) : undefined}
        onError={showToast}
        onClose={() => {
          setCreatePresetOpen(false);
          setInitialTemplate("");
          setCommunityTemplate(null);
          showToast("");
        }}
        onSubmit={createPreset}
      />
      {generateDialogOpen && (
        <GeneratePresetDialog
          onClose={() => setGenerateDialogOpen(false)}
          onSubmit={(seedName) => void generatePreset(seedName)}
        />
      )}
      <InstalledPresetDialog
        preset={viewingInstalled}
        onClose={() => setViewingInstalled(null)}
        onCreate={(preset) => {
          setViewingInstalled(null);
          setInitialTemplate(preset.fileName);
          setCreatePresetOpen(true);
        }}
        onCopy={(preset) => {
          void navigator.clipboard.writeText(JSON.stringify(preset.json, null, 2)).then(
            () => showToast("Copied installed JSON"),
            () => showToast("Unable to copy JSON")
          );
        }}
      />
      {!communityOption && (
        <CreateOptionDialog
          open={createOptionOpen}
          option={editingOption}
          options={options.map((item) => item.source)}
          onClose={closeOptionDialog}
          onSubmit={saveOption}
        />
      )}
      <AuthorSettingsDialog
        open={authorSettingsOpen}
        author={author}
        onClose={() => setAuthorSettingsOpen(false)}
        onSave={saveAuthor}
      />
      <DeletePresetDialog preset={presetToDelete} onClose={() => setPresetToDelete(null)} onDelete={deletePreset} />
      {optionToDelete && (
        <DeleteOptionDialog option={optionToDelete} onClose={() => setOptionToDelete(null)} onDelete={deleteOption} />
      )}
      <Toast message={toast} />
      {updateOpen && pendingUpdate && (
        <UpdateDialog state={pendingUpdate} onLater={dismissUpdate} onRestart={restartForUpdate} />
      )}
      {shareTarget && (shareTarget !== "preset" || preview) && (
        <ShareDialog
          name={shareTarget === "preset" ? (activePreset?.name ?? "Preset") : shareTarget.label}
          kind={shareTarget === "preset" ? "preset" : "option"}
          json={shareTarget === "preset" ? preview! : optionSubmission(shareTarget.source)}
          needsBuild={shareTarget === "preset" && !canGenerate}
          getPresetPreview={
            shareTarget === "preset" && activePreset
              ? (description) =>
                  buildPreviewPreset(
                    template,
                    { ...activePreset, description },
                    options,
                    effectiveAuthor,
                    maximumComplexity
                  )
              : undefined
          }
          onClose={() => setShareTarget(null)}
          onShare={share}
        />
      )}
      {loginOpen && <LoginDialog onClose={() => closeLogin(false)} onSignedIn={() => closeLogin(true)} />}
    </>
  );
}
