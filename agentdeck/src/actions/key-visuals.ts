import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { Provider } from "../usage/types";

export const FONT = `font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"`;

const GLYPH_SIZE: Record<Provider, number> = {
	codex: 13.5,
	claude: 17.25,
	antigravity: 20.25,
};

const ICON_BACKGROUND: Record<Provider, string> = {
	codex: "#ffffff",
	claude: "#d97757",
	antigravity: "url(#antigravity-bg)",
};

const ANTIGRAVITY_STOPS = [
	{ offset: "0", color: "#ff7a00" },
	{ offset: "0.4", color: "#34c759" },
	{ offset: "0.75", color: "#2b82fe" },
	{ offset: "1", color: "#1a5cff" },
];

const ICON_CACHE = new Map<string, string | undefined>();

export async function providerIcon(provider: Provider, gray = false): Promise<string | undefined> {
	const name = gray ? `${provider}-gray` : provider;
	if (!ICON_CACHE.has(name)) {
		const path = fileURLToPath(new URL(`../imgs/providers/${name}.png`, import.meta.url));
		const data = await readFile(path).catch(() => undefined);
		ICON_CACHE.set(name, data === undefined ? undefined : `data:image/png;base64,${data.toString("base64")}`);
	}
	return ICON_CACHE.get(name);
}

export function iconMarkup(
	icon: string | undefined,
	cx: number,
	cy: number,
	radius: number,
	provider: Provider,
	gray = false,
): string {
	const gradient =
		provider === "antigravity" && !gray
			? `<defs><linearGradient id="antigravity-bg" x1="0" y1="0" x2="0" y2="1">${ANTIGRAVITY_STOPS.map((stop) => `<stop offset="${stop.offset}" stop-color="${stop.color}"/>`).join("")}</linearGradient></defs>`
			: "";
	const backdrop = `${gradient}<circle cx="${cx}" cy="${cy}" r="${radius}" fill="${gray ? "#3a3f45" : ICON_BACKGROUND[provider]}"/>`;
	if (icon === undefined) return backdrop;
	const size = (GLYPH_SIZE[provider] * radius) / 10.5;
	return [
		backdrop,
		`<image x="${cx - size / 2}" y="${cy - size / 2}" width="${size}" height="${size}" href="${icon}"/>`,
	].join("");
}

export function remainingColor(remaining: number): string {
	if (remaining <= 10) return "#f85149";
	if (remaining <= 30) return "#d29922";
	return "#3fb950";
}
