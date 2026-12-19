import { fetchAntigravityUsage } from "./antigravity";
import { fetchClaudeUsage } from "./claude";
import { fetchCodexUsage } from "./codex";
import type { Provider, UsageSnapshot } from "./types";

export const FETCHERS: Record<Provider, () => Promise<UsageSnapshot>> = {
	codex: fetchCodexUsage,
	claude: fetchClaudeUsage,
	antigravity: fetchAntigravityUsage,
};
