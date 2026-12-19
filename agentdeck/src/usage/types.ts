export type Provider = "codex" | "claude" | "antigravity";

export type UsageWindow = {
	label: "W" | "5h";
	percent: number;
	resetsAt?: number;
	windowSeconds?: number;
};

export type UsageSnapshot = {
	provider: Provider;
	plan: string;
	windows: UsageWindow[];
	reached: boolean;
	resetCredits?: number;
};

export type AiUsageSettings = {
	provider?: Provider;
};
