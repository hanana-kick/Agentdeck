import {
	DidReceiveSettingsEvent,
	KeyDownEvent,
	SingletonAction,
	WillAppearEvent,
	WillDisappearEvent,
} from "@elgato/streamdeck";
import { refresh, subscribe } from "../usage/store";
import type { AiUsageSettings, UsageSnapshot } from "../usage/types";

export type KeyTarget = {
	id: string;
	setTitle(title?: string): Promise<void>;
	setImage(image?: string): Promise<void>;
};

/**
 * Shared lifecycle for key actions that display one provider's usage.
 */
export abstract class UsageAction extends SingletonAction<AiUsageSettings> {
	private readonly unsubscribers = new Map<string, () => void>();

	protected abstract draw(key: KeyTarget, snapshot: UsageSnapshot, stale: boolean): Promise<void>;

	override async onWillAppear(ev: WillAppearEvent<AiUsageSettings>): Promise<void> {
		if (!ev.action.isKey()) return;
		this.watch(ev.action, ev.payload.settings);
	}

	override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<AiUsageSettings>): Promise<void> {
		if (!ev.action.isKey()) return;
		this.watch(ev.action, ev.payload.settings);
	}

	override onWillDisappear(ev: WillDisappearEvent): void {
		this.unsubscribers.get(ev.action.id)?.();
		this.unsubscribers.delete(ev.action.id);
	}

	override async onKeyDown(ev: KeyDownEvent<AiUsageSettings>): Promise<void> {
		if (!ev.action.isKey()) return;
		await refresh(ev.payload.settings.provider ?? "codex");
	}

	private watch(key: KeyTarget, settings: AiUsageSettings): void {
		const provider = settings.provider ?? "codex";
		this.unsubscribers.get(key.id)?.();
		this.unsubscribers.set(
			key.id,
			subscribe(provider, ({ snapshot, stale }) => {
				const current = snapshot ?? { provider, plan: "", reached: false, windows: [] };
				void this.draw(key, current, stale || snapshot === undefined);
			}),
		);
	}
}
