import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import type { UsageSnapshot, UsageWindow } from "./types";

const USAGE_URL = "https://chatgpt.com/backend-api/wham/usage";

type RateWindow = {
	used_percent?: number;
	limit_window_seconds?: number;
	reset_after_seconds?: number;
	reset_at?: number;
};

type UsageResponse = {
	plan_type?: string;
	rate_limit?: {
		limit_reached?: boolean;
		primary_window?: RateWindow | null;
		secondary_window?: RateWindow | null;
	} | null;
	rate_limit_reset_credits?: {
		available_count?: number;
	} | null;
};

type AuthFile = {
	tokens?: {
		access_token?: string;
		account_id?: string;
	};
};

export async function fetchCodexUsage(): Promise<UsageSnapshot> {
	const root = process.env.CODEX_HOME ?? join(homedir(), ".codex");
	const auth = JSON.parse(await readFile(join(root, "auth.json"), "utf8")) as AuthFile;
	const token = auth.tokens?.access_token;
	const accountId = auth.tokens?.account_id;
	if (!token || !accountId) throw new Error("AUTH MISSING");

	const response = await fetch(USAGE_URL, {
		headers: {
			Accept: "application/json",
			Authorization: `Bearer ${token}`,
			"ChatGPT-Account-Id": accountId,
			"User-Agent": "codex-cli",
		},
		signal: AbortSignal.timeout(15_000),
	});
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	const usage = (await response.json()) as UsageResponse;

	const windows = [usage.rate_limit?.primary_window, usage.rate_limit?.secondary_window].filter(
		(window): window is RateWindow => window != null,
	);
	const weekly = windows.find((window) => (window.limit_window_seconds ?? 0) >= 3 * 24 * 60 * 60);
	const fiveHour = windows.find((window) => (window.limit_window_seconds ?? 0) < 24 * 60 * 60);

	return {
		provider: "codex",
		plan: usage.plan_type ?? "?",
		windows: [toWindow("W", weekly), toWindow("5h", fiveHour)].filter(
			(window): window is UsageWindow => window !== undefined,
		),
		reached:
			usage.rate_limit?.limit_reached === true || windows.some((window) => (window.used_percent ?? 0) >= 100),
		resetCredits: usage.rate_limit_reset_credits?.available_count ?? 0,
	};
}

function toWindow(label: UsageWindow["label"], window: RateWindow | undefined): UsageWindow | undefined {
	if (!window) return undefined;
	const resetsAt =
		window.reset_at !== undefined
			? window.reset_at * 1_000
			: window.reset_after_seconds !== undefined
				? Date.now() + window.reset_after_seconds * 1_000
				: undefined;
	return {
		label,
		percent: window.used_percent ?? 0,
		...(resetsAt !== undefined ? { resetsAt } : {}),
		...(window.limit_window_seconds !== undefined ? { windowSeconds: window.limit_window_seconds } : {}),
	};
}
