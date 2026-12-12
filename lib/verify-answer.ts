const NO_DATA = /no (?:posts|data|results|items)\b|\bnot found\b|could not find|couldn't find|nothing found|\b0 items\b/i;
const DRAFT_START = /^\s*(?:subject|to|cc|bcc|variant\s+[a-z0-9]+|draft|post|email|hook|hypothesis)\s*:/i;
const ANALYSIS_START = /^\s*(?:✅|⚠️|goal\s*:|done when\s*:)/i;

export function isFinalResearchTurn(toolNames: string[]): boolean {
  return toolNames.every((name) => name === "write_todos");
}

export function analysisExcerpt(text: string): string {
  let draft = false;
  const lines: string[] = [];
  for (const line of text.split("\n")) {
    if (ANALYSIS_START.test(line)) draft = false;
    else if (DRAFT_START.test(line)) {
      draft = true;
      continue;
    }
    if (!draft) lines.push(line);
  }
  return lines.join("\n");
}

export type StoredCount = { id: string; tool: string; itemCount: number };

export function claimsNoData(text: string): boolean {
  return NO_DATA.test(text);
}

export function storeCorrection(text: string, rows: StoredCount[]): string | null {
  const hits = rows.filter((row) => row.itemCount > 0);
  if (!claimsNoData(text) || hits.length === 0) return null;
  return `Stored results exist: ${hits.map((row) => `${row.id} ${row.itemCount}`).join(", ")}. Re-check before answering.`;
}

export function flagUncitedNumbers(text: string, refs: string[]): string {
  const usable = refs.map((ref) => ref.trim()).filter((ref) => ref.length >= 4);
  if (usable.length === 0) return text;
  let draft = false;
  return text
    .split("\n")
    .map((line) => {
      if (ANALYSIS_START.test(line)) {
        draft = false;
        return line;
      }
      if (DRAFT_START.test(line)) {
        draft = true;
        return line;
      }
      if (draft) return line;
      if (!/\d/.test(line)) return line;
      if (line.includes("[unverified]")) return line;
      if (line.startsWith("Stored results exist:")) return line;
      if (usable.some((ref) => line.includes(ref))) return line;
      return `${line.replace(/\s+$/, "")} [unverified]`;
    })
    .join("\n");
}
