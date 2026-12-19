# Marketplace submission

The package is ready locally. Publishing is a manual step in Elgato's Maker Console with your account.

## What to submit

- `com.hana.agentdeck.streamDeckPlugin` (created with `npx streamdeck pack`)
- Plugin icon: `imgs/plugin/marketplace.png` (bundled)
- Screenshots of the Arc and Text keys (recommended 1440x900 or similar)
- Short and long description (see below)
- Privacy policy and support URL / email

## Listing copy

### English

**Agentdeck** keeps your AI coding subscription usage on your Stream Deck. See remaining Codex, Claude, and Antigravity limits as concentric arc gauges or as numbers, with reset countdowns, and let every button share one poll so you never hit the API twice.

### 한국어

**Agentdeck**는 AI 코딩 구독 사용량을 Stream Deck에 표시합니다. Codex, Claude, Antigravity의 남은 한도를 동심 아크 게이지 또는 숫자로 보고, 초기화 카운트다운을 확인하세요. 모든 버튼이 하나의 조회를 공유해 중복 호출이 없습니다.

## Steps

1. Build and validate: `npm run build && npx streamdeck validate com.hana.agentdeck.sdPlugin`
2. Package: `npx streamdeck pack com.hana.agentdeck.sdPlugin`
3. Sign in to the Elgato Maker Console and create a new plugin submission.
4. Upload the package and listing assets, then submit for review.

Marketplace review requires the plugin to run on both macOS and Windows and to follow Elgato's plugin guidelines.
