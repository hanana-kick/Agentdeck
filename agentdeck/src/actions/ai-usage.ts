import { action } from "@elgato/streamdeck";

import type { UsageSnapshot, UsageWindow } from "../usage/types";
import { iconMarkup, providerIcon, remainingColor } from "./key-visuals";
import { UsageAction, type KeyTarget } from "./usage-action";

@action({ UUID: "com.hana.agentdeck.ai-usage" })
export class ArcUsage extends UsageAction {
	protected async draw(key: KeyTarget, snapshot: UsageSnapshot, stale: boolean): Promise<void> {
		await key.setImage(`data:image/svg+xml,${encodeURIComponent(await renderSnapshot(snapshot, stale))}`);
	}
}

const CENTER = 36;

const WINDOW_MS: Record<UsageWindow["label"], number> = {
	"5h": 5 * 3_600_000,
	W: 7 * 86_400_000,
};

export async function renderSnapshot(snapshot: UsageSnapshot, stale = false): Promise<string> {
	const windows = new Map(snapshot.windows.map((window) => [window.label, window]));
	const fiveHour = windows.get("5h");
	const weekly = windows.get("W");
	const icon = await providerIcon(snapshot.provider, stale);

	const innerRadius = fiveHour === undefined ? 21 : 16;
	const innerStroke = fiveHour === undefined ? 13.5 : 5.5;

	const content = [
		`<rect width="72" height="72" rx="7" fill="#0f1216"/>`,
		ring(innerRadius, innerStroke, weekly, WINDOW_MS.W, stale),
		fiveHour === undefined ? "" : ring(25, 5.5, fiveHour, WINDOW_MS["5h"], stale),
		iconMarkup(icon, CENTER, CENTER, 10.5, snapshot.provider, stale),
	].join("");
	return `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="0 0 72 72">${content}</svg>`;
}

type RingSegment = { start: number; length: number; flatStart: boolean; flatEnd: boolean };

function ring(
	radius: number,
	stroke: number,
	window: UsageWindow | undefined,
	fallbackMs: number,
	gray = false,
): string {
	const inner = radius - stroke / 2;
	const hand = handFraction(window, fallbackMs);
	const gapWidth = Math.max(4.5, stroke * 0.6);
	const gap = gapWidth / (2 * Math.PI * inner);
	const remaining = window === undefined ? 0 : (100 - Math.min(100, Math.max(0, window.percent))) / 100;
	const color = gray ? "#8b949e" : remainingColor(remaining * 100);
	return [
		`<circle cx="${CENTER}" cy="${CENTER}" r="${radius}" fill="none" stroke="#1c2128" stroke-width="${stroke}"/>`,
		...splitAtHand(remaining, hand, gap).map((segment) =>
			segmentRing(radius, stroke, color, segment, hand, gapWidth),
		),
		hand === undefined ? "" : handLine(radius, stroke, hand),
	].join("");
}

function splitAtHand(arc: number, hand: number | undefined, gap: number): RingSegment[] {
	if (arc <= 0) return [];
	if (hand === undefined) return [{ start: 0, length: arc, flatStart: false, flatEnd: false }];
	const gapStart = (((hand - gap / 2) % 1) + 1) % 1;
	const gapEnd = gapStart + gap;
	const raw =
		gapEnd <= 1
			? [
					...(gapStart > 0 ? [{ start: 0, length: Math.min(arc, gapStart) }] : []),
					...(arc > gapEnd ? [{ start: gapEnd, length: arc - gapEnd }] : []),
				]
			: arc > gapEnd - 1
				? [{ start: gapEnd - 1, length: Math.min(arc, gapStart) - (gapEnd - 1) }]
				: [];
	return raw
		.filter((segment) => segment.length > 0)
		.map((segment) => ({
			...segment,
			flatStart: nearGap(segment.start, gapStart, gapEnd),
			flatEnd: nearGap(segment.start + segment.length, gapStart, gapEnd),
		}));
}

function nearGap(boundary: number, gapStart: number, gapEnd: number): boolean {
	const toStart = Math.abs(boundary - gapStart) % 1;
	const toEnd = Math.abs(boundary - gapEnd) % 1;
	return Math.min(toStart, 1 - toStart) < 1e-6 || Math.min(toEnd, 1 - toEnd) < 1e-6;
}

type Cut = { circle: string; line: string; control: string; angle: number };

function segmentRing(
	radius: number,
	stroke: number,
	color: string,
	segment: RingSegment,
	hand: number | undefined,
	gapWidth: number,
): string {
	if (segment.length >= 1) {
		return `<circle cx="${CENTER}" cy="${CENTER}" r="${radius}" fill="none" stroke="${color}" stroke-width="${stroke}"/>`;
	}
	const outer = radius + stroke / 2;
	const inner = radius - stroke / 2;
	const half = stroke / 2;
	const theta = (hand ?? 0) * 2 * Math.PI;
	const gapHalf = gapWidth / 2;
	const start = segment.start * 2 * Math.PI;
	const end = (segment.start + segment.length) * 2 * Math.PI;
	const fillet = Math.min(1.2, half, ((end - start) * radius) / 2);

	const startOuter = segment.flatStart ? cut(outer, outer - fillet, fillet, theta, gapHalf, 1) : undefined;
	const startInner = segment.flatStart ? cut(inner, inner + fillet, fillet, theta, gapHalf, 1) : undefined;
	const endOuter = segment.flatEnd ? cut(outer, outer - fillet, fillet, theta, gapHalf, -1) : undefined;
	const endInner = segment.flatEnd ? cut(inner, inner + fillet, fillet, theta, gapHalf, -1) : undefined;
	const outerLarge = (endOuter?.angle ?? end) - (startOuter?.angle ?? start) > Math.PI ? 1 : 0;
	const innerLarge = (endInner?.angle ?? end) - (startInner?.angle ?? start) > Math.PI ? 1 : 0;

	const path = [
		`M ${startOuter?.circle ?? point(outer, start)}`,
		`A ${outer} ${outer} 0 ${outerLarge} 1 ${endOuter?.circle ?? point(outer, end)}`,
		segment.flatEnd
			? `Q ${endOuter!.control} ${endOuter!.line} L ${endInner!.line} Q ${endInner!.control} ${endInner!.circle}`
			: `A ${half} ${half} 0 0 1 ${point(inner, end)}`,
		`A ${inner} ${inner} 0 ${innerLarge} 0 ${startInner?.circle ?? point(inner, start)}`,
		segment.flatStart
			? `Q ${startInner!.control} ${startInner!.line} L ${startOuter!.line} Q ${startOuter!.control} ${startOuter!.circle}`
			: `A ${half} ${half} 0 0 1 ${point(outer, start)}`,
		"Z",
	].join(" ");
	return `<path d="${path}" fill="${color}"/>`;
}

function cut(edge: number, centerRadius: number, fillet: number, theta: number, gapHalf: number, side: number): Cut {
	const ratio = Math.max(-1, Math.min(1, (side * (gapHalf + fillet)) / centerRadius));
	const phi = theta + Math.asin(ratio);
	const cx = CENTER + centerRadius * Math.sin(phi);
	const cy = CENTER - centerRadius * Math.cos(phi);
	const nx = Math.cos(theta);
	const ny = Math.sin(theta);
	const corner = Math.max(-1, Math.min(1, (side * gapHalf) / edge));
	return {
		circle: point(edge, phi),
		line: `${(cx - side * fillet * nx).toFixed(2)} ${(cy - side * fillet * ny).toFixed(2)}`,
		control: point(edge, theta + Math.asin(corner)),
		angle: phi,
	};
}

function point(radius: number, angle: number): string {
	return `${(CENTER + radius * Math.sin(angle)).toFixed(2)} ${(CENTER - radius * Math.cos(angle)).toFixed(2)}`;
}

function handFraction(window: UsageWindow | undefined, fallbackMs: number): number | undefined {
	if (window?.resetsAt === undefined) return undefined;
	const windowMs = window.windowSeconds === undefined ? fallbackMs : window.windowSeconds * 1_000;
	return Math.min(1, Math.max(0, 1 - (window.resetsAt - Date.now()) / windowMs));
}

function handLine(radius: number, stroke: number, fraction: number): string {
	const angle = fraction * 2 * Math.PI;
	const inner = radius - stroke / 2 - 1.5;
	const outer = radius + stroke / 2 + 1.5;
	const sin = Math.sin(angle);
	const cos = Math.cos(angle);
	return `<line x1="${(CENTER + inner * sin).toFixed(1)}" y1="${(CENTER - inner * cos).toFixed(1)}" x2="${(CENTER + outer * sin).toFixed(1)}" y2="${(CENTER - outer * cos).toFixed(1)}" stroke="#f2f4f7" stroke-width="2" stroke-linecap="round"/>`;
}
