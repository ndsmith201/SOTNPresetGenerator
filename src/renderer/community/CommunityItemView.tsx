import { useMemo } from "react";
import { calculatePresetMaxComplexity } from "../../domain/complexity";
import { createPresetFromTemplate } from "../../domain/preset-template";
import type { PresetOption, JsonObject, DatabaseOption } from "../../domain/types";
import type { CatalogItem } from "../../shared/community-types";
import { PresetEditor } from "../editor/PresetEditor";
import { CreateOptionDialog } from "../options/CreateOptionDialog";
import { JsonPreview } from "../ui/JsonPreview";
import { communityItemName } from "./CommunityPresets";

interface Props {
  communityItem: CatalogItem;
  communityError: string;
  communityOption: DatabaseOption | null;
  options: PresetOption[];
  template: JsonObject | null;
  showLibrary: () => void;
  showToast: (message: string) => void;
}

export function CommunityItemView({
  communityItem,
  communityError,
  communityOption,
  options,
  template,
  showLibrary,
  showToast
}: Props) {
  const communityPreset = useMemo(
    () =>
      communityItem?.kind === "presets"
        ? createPresetFromTemplate(communityItemName(communityItem), communityItem.data, options)
        : null,
    [communityItem, options]
  );
  return (
    <div className="community-preset-view">
      {communityError && (
        <p className="community-error" role="alert">
          {communityError}
        </p>
      )}
      {communityPreset ? (
        <PresetEditor
          key={communityItem.id}
          readOnly
          preset={communityPreset}
          maximumComplexity={Math.max(
            communityPreset.complexity,
            calculatePresetMaxComplexity(template, communityPreset, options)
          )}
          options={options.filter((option) => communityPreset.optionIds.includes(option.id))}
          preview={communityItem.data}
          onChange={() => {}}
          onNewOption={() => {}}
          onEditOption={() => {}}
          onShareOption={() => {}}
          onDeleteOption={() => {}}
          onCopy={() => {
            void navigator.clipboard.writeText(JSON.stringify(communityItem.data, null, 2)).then(
              () => showToast("Copied community JSON"),
              () => showToast("Unable to copy JSON")
            );
          }}
        />
      ) : communityOption ? (
        <CreateOptionDialog
          key={communityItem.id}
          inline
          open
          option={communityOption}
          options={[]}
          onClose={showLibrary}
        />
      ) : (
        <main className="workspace">
          <section className="options-pane">
            <span className="step-label">Community option</span>
            <h2>{communityItemName(communityItem)}</h2>
            <p>
              This definition cannot be displayed in the option editor. Its original JSON is available for inspection.
            </p>
          </section>
          <JsonPreview
            community
            preview={communityItem.data}
            onCopy={() => {
              void navigator.clipboard.writeText(JSON.stringify(communityItem.data, null, 2)).then(
                () => showToast("Copied option JSON"),
                () => showToast("Unable to copy JSON")
              );
            }}
          />
        </main>
      )}
      {communityItem.kind === "presets" && (
        <p className="community-template-note">
          Add to my presets saves a copy to your library. Use as template opens a copy in the editor. Your name is added
          to the authors only when you change the preset.
        </p>
      )}
    </div>
  );
}
