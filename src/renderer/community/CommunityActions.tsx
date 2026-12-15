import type { CatalogItem } from "../../shared/community-types";
import { Icon } from "../ui/Icon";

interface Props {
  communityItem: CatalogItem;
  communityVote?: number;
  communityBusy: boolean;
  initialized: boolean;
  importCommunity: (openEditor?: boolean) => Promise<void>;
  vote: (value: -1 | 0 | 1) => void;
}

export function CommunityActions({
  communityItem,
  communityVote,
  communityBusy,
  initialized,
  importCommunity,
  vote
}: Props) {
  return (
    <>
      {communityItem.kind === "presets" && (
        <button
          className="button button-primary"
          disabled={communityBusy || !initialized}
          onClick={() => void importCommunity(false)}
        >
          Add to my presets
        </button>
      )}
      <button
        className={`button ${communityItem.kind === "presets" ? "button-ghost" : "button-primary"}`}
        disabled={communityBusy || !initialized}
        onClick={() => void importCommunity()}
      >
        {communityItem.kind === "presets" ? "Use as template" : "Add to my options"}
      </button>
      <div className="preset-votes" aria-label="Community votes">
        <button
          className="button button-ghost button-with-icon"
          disabled={communityBusy}
          aria-label={`Upvote, ${communityItem.upvotes} upvotes`}
          aria-pressed={communityVote === 1}
          onClick={() => vote(communityVote === 1 ? 0 : 1)}
        >
          <Icon name="thumb-up" />
          {communityItem.upvotes}
        </button>
        <button
          className="button button-ghost button-with-icon"
          disabled={communityBusy}
          aria-label={`Downvote, ${communityItem.downvotes} downvotes`}
          aria-pressed={communityVote === -1}
          onClick={() => vote(communityVote === -1 ? 0 : -1)}
        >
          <Icon name="thumb-down" />
          {communityItem.downvotes}
        </button>
        <button className="text-button" disabled={communityBusy} onClick={() => vote(0)}>
          Remove my vote
        </button>
      </div>
    </>
  );
}
