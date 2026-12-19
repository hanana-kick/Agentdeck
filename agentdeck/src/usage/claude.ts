import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { UsageSnapshot, UsageWindow } from "./types";

const execFileAsync = promisify(execFile);

const USAGE_URL = "https://api.anthropic.com/api/oauth/usage";
const CREDENTIAL_SERVICE = "Claude Code-credentials";
const USAGE_BETAS =
	"claude-code-20250219,oauth-2025-04-20,interleaved-thinking-2025-05-14,redact-thinking-2026-02-12,context-management-2025-06-27,prompt-caching-scope-2026-01-05,advanced-tool-use-2025-11-20,effort-2025-11-24,extended-cache-ttl-2025-04-11";

type ClaudeCredential = {
	claudeAiOauth?: {
		accessToken?: string;
		subscriptionType?: string;
	};
};

type UsageBucket = {
	utilization?: number;
	resets_at?: string;
};

type UsageResponse = {
	five_hour?: UsageBucket | null;
	seven_day?: UsageBucket | null;
	limits?: { percent?: number; severity?: string }[];
	cedar_ember?: { grants?: unknown[] } | null;
	juniper_tide?: { available?: boolean } | null;
};

export async function fetchClaudeUsage(): Promise<UsageSnapshot> {
	const { stdout } = await execFileAsync("security", ["find-generic-password", "-s", CREDENTIAL_SERVICE, "-w"]);
	const credential = JSON.parse(stdout) as ClaudeCredential;
	const token = credential.claudeAiOauth?.accessToken;
	if (!token) throw new Error("AUTH MISSING");

	const response = await fetch(USAGE_URL, {
		headers: {
			accept: "application/json",
			"anthropic-beta": USAGE_BETAS,
			authorization: `Bearer ${token}`,
			"user-agent": "claude-cli/2.0.0",
		},
		signal: AbortSignal.timeout(15_000),
	});
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	const usage = (await response.json()) as UsageResponse;

	const windows = [
		toWindow("5h", usage.five_hour),
		toWindow("W", usage.seven_day),
	].filter((window): window is UsageWindow => window !== undefined);
	const percents = [
		...windows.map((window) => window.percent),
		...(usage.limits ?? []).map((limit) => limit.percent ?? 0),
	];
	const resetCredits = (usage.cedar_ember?.grants?.length ?? 0) + (usage.juniper_tide?.available ? 1 : 0);

	return {
		provider: "claude",
		plan: credential.claudeAiOauth?.subscriptionType ?? "claude",
		windows,
		reached: percents.some((percent) => percent >= 100),
		resetCredits,
	};
}

function toWindow(label: UsageWindow["label"], bucket: UsageBucket | null | undefined): UsageWindow | undefined {
	if (!bucket) return undefined;
	const resetsAt = bucket.resets_at ? Date.parse(bucket.resets_at) : undefined;
	return {
		label,
		percent: bucket.utilization ?? 0,
		...(resetsAt !== undefined && Number.isFinite(resetsAt) ? { resetsAt } : {}),
	};
}
