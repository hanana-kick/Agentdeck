# Agentdeck

A Stream Deck plugin that keeps your AI coding subscription usage visible at a glance for **Codex**, **Claude**, and **Antigravity**.

[한국어](README.ko.md)

## Actions

| Action | What it shows |
| --- | --- |
| **Arc** | Two concentric donut gauges: the outer ring is the 5-hour window, the inner ring is the weekly window. Rings show the remaining quota, a radial hand tracks time until reset, and the provider icon sits in the middle. With only one window, the ring is drawn thicker. |
| **Text** | The same data as numbers: remaining percent and reset countdown (`D-n` on another day, `H-n` in another hour today, `M-n` within the hour). |

Both actions share one provider setting in the property inspector. Adding more buttons does not add more requests: the plugin keeps the state globally and only fetches once per provider per refresh cycle.

## Requirements

- Stream Deck software 7.1 or later (macOS 12+, Windows 10+)
- The matching tool signed in locally:
  - **Codex**: `~/.codex/auth.json` (or `$CODEX_HOME/auth.json`)
  - **Claude**: Claude Code credentials in the macOS keychain
  - **Antigravity**: Antigravity OAuth credentials, or a running local daemon

## Install

### From a package

Open `com.hana.agentdeck.streamDeckPlugin` (double-click on macOS/Windows).

### From source (development)

```sh
npm install
npm run build
npx streamdeck link com.hana.agentdeck.sdPlugin
npm run watch
```

## Build and package

```sh
npm run build
npx streamdeck validate com.hana.agentdeck.sdPlugin
npx streamdeck pack com.hana.agentdeck.sdPlugin
```

## Behavior notes

- One shared poll per provider every 5 minutes, plus a fetch when you press a key.
- If a request fails (rate limit, offline), the last successful snapshot is shown in gray; it is persisted across plugin restarts for up to 24 hours.
- The plugin is read-only: it reads local credentials and queries the providers' usage endpoints. No prompts or content are sent anywhere else.

## Author

Hananakick
