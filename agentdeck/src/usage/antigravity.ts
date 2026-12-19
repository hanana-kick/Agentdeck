import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { homedir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";
import type { UsageSnapshot, UsageWindow } from "./types";

const execFileAsync = promisify(execFile);

const SERVICE_PATH = "/exa.language_server_pb.LanguageServerService";
const REMOTE_QUOTA_URL = "https://cloudcode-pa.googleapis.com/v1internal:retrieveUserQuotaSummary";
const SERVER_START_COOLDOWN_MS = 5 * 60_000;
const SERVER_START_WAIT_MS = 20_000;

type Hub = {
	pid?: number;
	httpPort?: number;
	httpsPort?: number;
	csrfToken?: string;
};

type QuotaBucket = {
	bucketId?: string;
	displayName?: string;
	window?: string;
	remainingFraction?: number;
	resetTime?: string;
	disabled?: boolean;
};

type QuotaGroup = {
	displayName?: string;
	buckets?: QuotaBucket[];
};

type QuotaSummary = {
	buckets?: QuotaBucket[];
	groups?: QuotaGroup[];
};

type QuotaEnvelope = {
	response?: QuotaSummary;
};

type UnifiedCredential = {
	token?: {
		access_token?: string;
		expiry?: string;
	};
};

type StatusEnvelope = {
	userStatus?: {
		planStatus?: {
			planInfo?: {
				planName?: string;
			};
		};
	};
};

let lastServerStartAt = 0;

export async function fetchAntigravityUsage(): Promise<UsageSnapshot> {
	const token = await readUnifiedToken();
	if (token) {
		try {
			const response = await fetch(REMOTE_QUOTA_URL, {
				method: "POST",
				headers: {
					Authorization: `Bearer ${token}`,
					"Content-Type": "application/json",
					"User-Agent": await antigravityUserAgent(),
				},
				body: "{}",
				signal: AbortSignal.timeout(15_000),
			});
			if (response.ok) {
				const buckets = collectBuckets((await response.json()) as QuotaSummary);
				if (buckets.some((bucket) => bucket.window || bucket.resetTime)) return toSnapshot("Antigravity", buckets);
			}
		} catch {
			// Fall back to the local daemon when the direct request fails.
		}
	}

	const hub = await findHub();
	if (!hub?.csrfToken) {
		return { provider: "antigravity", plan: "antigravity OFF", windows: [], reached: false };
	}

	const ports = [hub.httpPort, hub.httpsPort].filter((port): port is number => port !== undefined && port > 0);
	if (ports.length === 0) throw new Error("NO PORT");

	for (const port of ports) {
		const secure = port === hub.httpsPort;
		try {
			const [quota, status] = await Promise.all([
				requestJson<QuotaEnvelope>(hub.csrfToken, port, secure, "RetrieveUserQuotaSummary", "{}"),
				requestJson<StatusEnvelope>(hub.csrfToken, port, secure, "GetUserStatus", "{}").catch(() => undefined),
			]);
			const plan = status?.userStatus?.planStatus?.planInfo?.planName ?? "antigravity";
			return toSnapshot(plan, collectBuckets(quota.response ?? {}));
		} catch {
			// Try the next daemon port.
		}
	}
	throw new Error("QUOTA UNAVAILABLE");
}

async function readUnifiedToken(): Promise<string | undefined> {
	try {
		const { stdout } = await execFileAsync("security", [
			"find-generic-password",
			"-s",
			"gemini",
			"-a",
			"antigravity-unified",
			"-w",
		]);
		const separator = stdout.indexOf(":");
		if (separator < 0) return undefined;
		const credential = JSON.parse(
			Buffer.from(stdout.slice(separator + 1), "base64url").toString("utf8"),
		) as UnifiedCredential;
		const expiry = credential.token?.expiry ? Date.parse(credential.token.expiry) : undefined;
		if (expiry !== undefined && expiry <= Date.now()) return undefined;
		return credential.token?.access_token;
	} catch {
		return undefined;
	}
}

async function antigravityUserAgent(): Promise<string> {
	let version = "2.26.0";
	try {
		const { stdout } = await execFileAsync("defaults", [
			"read",
			"/Applications/Antigravity.app/Contents/Info",
			"CFBundleShortVersionString",
		]);
		version = stdout.trim() || version;
	} catch {
		// Use the pinned client version when the app is unavailable.
	}
	const os = process.platform === "darwin" ? "darwin" : process.platform === "win32" ? "windows" : "linux";
	const arch = process.arch === "arm64" ? "arm64" : "amd64";
	return `antigravity/hub/${version} (aidev_client; os_type=${os}; arch=${arch}; cl=1005016104)`;
}

function toSnapshot(plan: string, buckets: QuotaBucket[]): UsageSnapshot {
	const byWindow = new Map<UsageWindow["label"], UsageWindow>();
	for (const bucket of buckets) {
		if (bucket.disabled) continue;
		const label = classifyWindow(bucket);
		const percent = (1 - (bucket.remainingFraction ?? 1)) * 100;
		const resetsAt = bucket.resetTime ? Date.parse(bucket.resetTime) : undefined;
		const current = byWindow.get(label);
		if (!current || percent > current.percent) {
			byWindow.set(label, {
				label,
				percent,
				...(resetsAt !== undefined && Number.isFinite(resetsAt) ? { resetsAt } : {}),
			});
		}
	}
	return {
		provider: "antigravity",
		plan,
		windows: [...byWindow.values()],
		reached: buckets.some((bucket) => bucket.disabled !== true && (bucket.remainingFraction ?? 1) <= 0),
	};
}

async function findHub(): Promise<Hub | undefined> {
	const hub = await readHub();
	if (hub) return hub;
	if (Date.now() - lastServerStartAt < SERVER_START_COOLDOWN_MS) return undefined;

	const cli = [
		process.env.ANTIGRAVITY_CLI_PATH,
		join(homedir(), ".local", "bin", "agy"),
		"/opt/homebrew/bin/agy",
		"/usr/local/bin/agy",
	].find((path): path is string => path !== undefined && existsSync(path));
	if (!cli) return undefined;

	lastServerStartAt = Date.now();
	await execFileAsync(cli, ["server", "start"], { timeout: 30_000 }).catch(() => undefined);
	const deadline = Date.now() + SERVER_START_WAIT_MS;
	while (Date.now() < deadline) {
		await delay(500);
		const started = await readHub();
		if (started) return started;
	}
	return undefined;
}

async function readHub(): Promise<Hub | undefined> {
	for (const directory of [
		join(homedir(), ".gemini", "antigravity", "daemon"),
		join(homedir(), ".gemini", "antigravity-cli", "daemon"),
	]) {
		const hub = await readHubFrom(directory);
		if (hub) return hub;
	}
	return undefined;
}

async function readHubFrom(directory: string): Promise<Hub | undefined> {
	const entries = await readdir(directory).catch(() => [] as string[]);
	for (const entry of entries) {
		if (!/^(hub|cli)_.*\.json$/.test(entry)) continue;
		const raw = await readFile(join(directory, entry), "utf8").catch(() => undefined);
		if (!raw) continue;
		try {
			const hub = JSON.parse(raw) as Hub;
			if (!hub.csrfToken) continue;
			if (hub.pid !== undefined) {
				try {
					process.kill(hub.pid, 0);
				} catch {
					continue;
				}
			}
			return hub;
		} catch {
			// Ignore a partially written daemon file.
		}
	}
	return undefined;
}

function requestJson<T>(csrfToken: string, port: number, secure: boolean, method: string, body: string): Promise<T> {
	const { promise, resolve, reject } = Promise.withResolvers<T>();
	const request = secure ? httpsRequest : httpRequest;
	const req = request(
		{
			host: "127.0.0.1",
			port,
			path: `${SERVICE_PATH}/${method}`,
			method: "POST",
			rejectUnauthorized: false,
			timeout: 5_000,
			headers: {
				"Connect-Protocol-Version": "1",
				"Content-Type": "application/json",
				"X-Codeium-Csrf-Token": csrfToken,
			},
		},
		(response) => {
			let responseBody = "";
			response.setEncoding("utf8");
			response.on("data", (chunk: string) => (responseBody += chunk));
			response.on("end", () => {
				if (!response.statusCode || response.statusCode >= 400) {
					reject(new Error(`HTTP ${response.statusCode}`));
					return;
				}
				try {
					resolve(JSON.parse(responseBody) as T);
				} catch {
					reject(new Error("BAD JSON"));
				}
			});
		},
	);
	req.on("timeout", () => req.destroy(new Error("TIMEOUT")));
	req.on("error", reject);
	req.end(body);
	return promise;
}

function collectBuckets(summary: QuotaSummary): QuotaBucket[] {
	const primary = summary.groups?.find((group) => /gemini/i.test(group.displayName ?? "")) ?? summary.groups?.[0];
	return [...(summary.buckets ?? []), ...(primary?.buckets ?? [])];
}

function classifyWindow(bucket: QuotaBucket): UsageWindow["label"] {
	const source = `${bucket.window ?? ""} ${bucket.bucketId ?? ""} ${bucket.displayName ?? ""}`.toLowerCase();
	if (/week|7d|seven/.test(source)) return "W";
	if (/5h|five|session/.test(source)) return "5h";
	const resetsAt = bucket.resetTime ? Date.parse(bucket.resetTime) : NaN;
	return Number.isFinite(resetsAt) && resetsAt - Date.now() > 24 * 60 * 60 * 1_000 ? "W" : "5h";
}
