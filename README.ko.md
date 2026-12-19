# Agentdeck

**Codex**, **Claude**, **Antigravity**의 AI 코딩 구독 사용량을 Stream Deck에서 한눈에 보여주는 플러그인입니다.

[English](README.md)

## 액션

| 액션 | 표시 내용 |
| --- | --- |
| **Arc** | 동심 도넛 게이지 두 개: 바깥쪽은 5시간 윈도우, 안쪽은 주간 윈도우. 남은 한도를 호로 표시하고, 방사형 핸드가 초기화까지의 진행을 나타내며, 가운데에 provider 아이콘이 들어갑니다. 윈도우가 하나뿐이면 링을 더 굵게 그립니다. |
| **Text** | 같은 데이터를 숫자로: 남은 퍼센트와 초기화 카운트다운 (다른 날은 `D-n`, 오늘 다른 시간대는 `H-n`, 같은 시간대는 `M-n`). |

두 액션은 프로퍼티 인스펙터에서 provider 설정을 공유합니다. 버튼을 더 추가해도 요청이 늘지 않습니다. 플러그인이 상태를 전역으로 관리하고, provider당 갱신 주기마다 한 번만 조회합니다.

## 요구 사항

- Stream Deck 7.1 이상 (macOS 12+, Windows 10+)
- 해당 도구에 로컬 로그인되어 있어야 함:
  - **Codex**: `~/.codex/auth.json` (또는 `$CODEX_HOME/auth.json`)
  - **Claude**: macOS 키체인의 Claude Code 자격증명
  - **Antigravity**: Antigravity OAuth 자격증명 또는 실행 중인 로컬 데몬

## 설치

### 패키지 파일로

`com.hana.agentdeck.streamDeckPlugin` 파일을 열면 됩니다 (macOS/Windows에서 더블클릭).

### 소스에서 (개발용)

```sh
npm install
npm run build
npx streamdeck link com.hana.agentdeck.sdPlugin
npm run watch
```

## 빌드 및 패키징

```sh
npm run build
npx streamdeck validate com.hana.agentdeck.sdPlugin
npx streamdeck pack com.hana.agentdeck.sdPlugin
```

## 동작 참고

- provider당 5분에 한 번 공유 폴링하고, 키를 누를 때도 한 번 조회합니다.
- 요청이 실패하면(레이트 리밋, 오프라인) 마지막 성공 스냅샷을 회색으로 표시합니다. 이 값은 플러그인 재시작 후에도 최대 24시간 유지됩니다.
- 읽기 전용입니다. 로컬 자격증명을 읽어 각 provider의 사용량 엔드포인트만 조회하며, 프롬프트나 콘텐츠는 어디에도 전송하지 않습니다.

## 제작자

Hananakick
