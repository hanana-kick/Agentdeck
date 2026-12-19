import streamDeck from "@elgato/streamdeck";

import { ArcUsage } from "./actions/ai-usage";
import { TextUsage } from "./actions/text";

// Trace logging records every message between Stream Deck and the plugin; keep it for --debug runs only.
streamDeck.logger.setLevel(process.argv.includes("--debug") ? "trace" : "info");

// Register the usage actions.
streamDeck.actions.registerAction(new ArcUsage());
streamDeck.actions.registerAction(new TextUsage());

// Finally, connect to the Stream Deck.
streamDeck.connect();
