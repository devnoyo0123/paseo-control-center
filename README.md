# 컨트롤 센터 (Paseo 플러그인)

Paseo 세션을 한곳에서 보고, 필요한 세션으로 바로 가는 플러그인입니다.

| 화면 | 단축키 (macOS) | 하는 일 |
|---|---|---|
| Dashboard | ⌃⌘1 | 워크스페이스별 세션을 내 반응 필요 · 확인 필요 · 실행 중 · 대기로 나눠 보여 줍니다 |
| Operator | ⌃⌘2 | 모든 세션을 읽고 답하는 관제 에이전트입니다. 짚은 세션은 「열기」 카드로 바로 갑니다 |
| Map | ⌃⌘3 | 부모 세션과 하위 세션을 선으로 이어 보여 줍니다 |

채팅에서 글을 드래그하면 「채팅에 추가」 버튼(Cmd+Shift+K)으로 입력창에 인용할 수 있습니다.

답변 아래 「선택지 보기」를 누르면 LLM 이 다음 선택지를 장점·단점·추천과 함께 제안합니다. 고르면 답장이 바로 전송됩니다. 선택지에 없는 답은 「직접 답하기」에 써서 보냅니다. 모델과 effort 는 Settings → Plugins 에서 고릅니다.

세션 탭을 우클릭해 나오는 메뉴나 Dashboard 카드의 「제목 추천」을 누르면 LLM 이 대화 주제로 제목 후보를 냅니다. 고르면 그 세션의 제목이 바뀝니다.

권한과 데이터 처리 방식은 [OVERVIEW.md](OVERVIEW.md)를 읽어 주세요.

## 요구 사항

- Paseo 0.22.4 이상
- Operator 와 선택지 제안은 Claude 프로바이더가 필요합니다

## 설치

Paseo 플러그인은 격리 없이 내 계정 권한으로 실행됩니다. 설치 전에 코드를 확인하세요.

플러그인 기능은 기본으로 꺼져 있습니다. Paseo 의 Settings → Plugins 에서 **Enable plugins** 를 켠 뒤 설치합니다.

```bash
paseo plugin add git:devnoyo0123/paseo-control-center
```

Operator 를 쓰던 중에 플러그인을 업데이트했다면, 새 기능이 적용되도록 Operator 화면에서 「새 대화」를 누르세요.

## 개발

```bash
git clone https://github.com/devnoyo0123/paseo-control-center.git
cd paseo-control-center
npm install
npm run typecheck
npm test
paseo plugin add "$PWD"
paseo plugin reload control-center   # 코드를 고친 뒤
```

## 라이선스

[MIT](LICENSE)
