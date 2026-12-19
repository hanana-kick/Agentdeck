import streamDeck from "@elgato/streamdeck";
import { FETCHERS } from "./fetchers";
import type { Provider, UsageSnapshot } from "./types";

const REFRESH_MS = 5 * 60_000;
const MAX_AGE_MS = 24 * 60 * 60_000;
const CACHE_KEY = "lastSnapshots";

type Persisted = { provider: Provider; snapshot: UsageSnapshot; at: number };

export type UsageState = { snapshot: UsageSnapshot | undefined; stale: boolean };

type Listener = (state: UsageState) => void;

type Entry = {
	snapshot?: UsageSnapshot;
	stale: boolean;
	updatedAt?: number;
	listeners: Set<Listener>;
	timer?: NodeJS.Timeout;
	pending?: Promise<void>;
};

const entries = new Map<Provider, Entry>();
let loaded: Promise<void> | undefined;
let saveQueue: Promise<void> = Promise.resolve();

function entryFor(provider: Provider): Entry {
	let entry = entries.get(provider);
	if (entry === undefined) {
		entry = { stale: true, listeners: new Set() };
		entries.set(provider, entry);
	}
	return entry;
}

function state(entry: Entry): UsageState {
	return { snapshot: entry.snapshot, stale: entry.stale };
}

function notify(entry: Entry): void {
	const current = state(entry);
	for (const listener of entry.listeners) listener(current);
}

async function load(): Promise<void> {
	if (loaded !== undefined) return loaded;
	loaded = (async () => {
		try {
			const settings = await streamDeck.settings.getGlobalSettings();
			const saved = (settings[CACHE_KEY] as Record<string, Persisted> | undefined) ?? {};
			for (const item of Object.values(saved)) {
				if (Date.now() - item.at > MAX_AGE_MS) continue;
				const entry = entryFor(item.provider);
				if (entry.snapshot !== undefined) continue;
				entry.snapshot = item.snapshot;
				entry.stale = true;
				entry.updatedAt = item.at;
				notify(entry);
			}
		} catch (error) {
			streamDeck.logger.error("failed to load usage snapshots", error);
		}
	})();
	return loaded;
}

function persist(provider: Provider, snapshot: UsageSnapshot): void {
	saveQueue = saveQueue.then(async () => {
		try {
			const settings = await streamDeck.settings.getGlobalSettings();
			const saved = (settings[CACHE_KEY] as Record<string, Persisted> | undefined) ?? {};
			await streamDeck.settings.setGlobalSettings({
				...settings,
				[CACHE_KEY]: { ...saved, [provider]: { provider, snapshot, at: Date.now() } },
			});
		} catch (error) {
			streamDeck.logger.error("failed to persist usage snapshot", error);
		}
	});
}

export async function refresh(provider: Provider): Promise<void> {
	const entry = entryFor(provider);
	if (entry.pending !== undefined) return entry.pending;
	if (!entry.stale && entry.updatedAt !== undefined && Date.now() - entry.updatedAt < REFRESH_MS) return;
	entry.pending = (async () => {
		try {
			const snapshot = await FETCHERS[provider]();
			entry.snapshot = snapshot;
			entry.stale = false;
			entry.updatedAt = Date.now();
			persist(provider, snapshot);
		} catch (error) {
			streamDeck.logger.error(`${provider} usage request failed`, error);
			entry.stale = true;
		} finally {
			entry.pending = undefined;
			notify(entry);
		}
	})();
	return entry.pending;
}

export function subscribe(provider: Provider, listener: Listener): () => void {
	const entry = entryFor(provider);
	entry.listeners.add(listener);
	listener(state(entry));
	void load().then(() => {
		if (entry.listeners.has(listener)) listener(state(entry));
	});
	if (entry.timer === undefined) {
		entry.timer = setInterval(() => void refresh(provider), REFRESH_MS);
		entry.timer.unref();
	}
	void refresh(provider);
	return () => {
		entry.listeners.delete(listener);
		if (entry.listeners.size === 0) {
			clearInterval(entry.timer);
			entry.timer = undefined;
		}
	};
}
