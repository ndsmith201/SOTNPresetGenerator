export function syntaxHighlight(json: string): string {
  const escaped = json.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return escaped.replace(
    /("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"\s*:)|("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*")|\b(true|false|null)\b|\b(-?\d+(?:\.\d+)?)\b/g,
    (match, key: string | undefined, string: string | undefined, boolean: string | undefined, number: string | undefined) => {
      if (key) return `<span class="json-key">${match}</span>`;
      if (string) return `<span class="json-string">${match}</span>`;
      if (boolean) return `<span class="json-boolean">${match}</span>`;
      if (number) return `<span class="json-number">${match}</span>`;
      return match;
    }
  );
}

export function formatUpdatedDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Saved locally";
  const elapsedMinutes = Math.floor((Date.now() - date.getTime()) / 60_000);
  if (elapsedMinutes < 1) return "Updated just now";
  if (elapsedMinutes < 60) return `Updated ${elapsedMinutes}m ago`;
  if (elapsedMinutes < 1_440) return `Updated ${Math.floor(elapsedMinutes / 60)}h ago`;
  return `Updated ${date.toLocaleDateString(undefined, { month: "short", day: "numeric" })}`;
}
