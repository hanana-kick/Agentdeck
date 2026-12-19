import { action } from "@elgato/streamdeck";
import type { UsageSnapshot, UsageWindow } from "../usage/types";
import { FONT, iconMarkup, providerIcon, remainingColor } from "./key-visuals";
import { UsageAction, type KeyTarget } from "./usage-action";

@action({ UUID: "com.hana.agentdeck.text" })
export class TextUsage extends UsageAction {
	protected async draw(key: KeyTarget, snapshot: UsageSnapshot, stale: boolean): Promise<void> {
		await key.setTitle("");
		await key.setImage(`data:image/svg+xml,${encodeURIComponent(await renderText(snapshot, stale))}`);
	}
}

async function renderText(snapshot: UsageSnapshot, stale: boolean): Promise<string> {
	const windows = new Map(snapshot.windows.map((window) => [window.label, window]));
	const icon = await providerIcon(snapshot.provider, stale);
	const visible = [
		{ label: "5Hours", window: windows.get("5h") },
		{ label: "Week", window: windows.get("W") },
	].filter((entry): entry is { label: string; window: UsageWindow } => entry.window !== undefined);
	const top = visible.length === 1 ? 36 : 30;
	const content = [
		`<rect width="72" height="72" rx="7" fill="#0f1216"/>`,
		iconMarkup(icon, 14, 14, 6, snapshot.provider, stale),
		...visible.map((entry, index) =>
			textBlock(entry.label, entry.window, top + index * 18, top + 9 + index * 18, stale),
		),
	].join("");
	return `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="0 0 72 72">${content}</svg>`;
}

function textBlock(label: string, window: UsageWindow, labelY: number, valueY: number, gray: boolean): string {
	const remaining = Math.round(100 - window.percent);
	const reset = window.resetsAt === undefined ? "--" : formatReset(window.resetsAt);
	return [
		`<text x="8" y="${labelY}" ${FONT} font-size="5.5" fill="#8b949e">${label}</text>`,
		`<text x="8" y="${valueY}" ${FONT} font-size="11" font-weight="700" fill="${gray ? "#8b949e" : remainingColor(remaining)}">${remaining}%</text>`,
		`<text x="64" y="${valueY}" ${FONT} text-anchor="end" font-size="11" fill="#f2f4f7">${reset}</text>`,
	].join("");
}

function formatReset(resetsAt: number): string {
	const now = new Date();
	const reset = new Date(resetsAt);
	const seconds = Math.max(0, (resetsAt - now.getTime()) / 1_000);
	const sameDay =
		now.getFullYear() === reset.getFullYear() &&
		now.getMonth() === reset.getMonth() &&
		now.getDate() === reset.getDate();
	if (!sameDay) {
		const dayMs = 86_400_000;
		const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
		const target = new Date(reset.getFullYear(), reset.getMonth(), reset.getDate()).getTime();
		return `D-${Math.round((target - today) / dayMs)}`;
	}
	if (now.getHours() !== reset.getHours()) return `H-${Math.max(1, Math.ceil(seconds / 3_600))}`;
	return `M-${Math.max(0, Math.ceil(seconds / 60))}`;
}
