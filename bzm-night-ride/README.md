# BZM NIGHT RIDE — 바즐모 빗속 야간 라이딩

> 바즐모(@bajeulmo) 빗속 야간 고속도로 라이딩 미니게임 — 설치 없이 브라우저에서 바로 실행되는 Three.js 3D 웹 게임.

**Live:** https://jyj0108844-arch.github.io/lotto-analyzer/bzm-night-ride/

> 호스팅 메모: 현재 GitHub 연결(앱 토큰)에 새 저장소 생성 권한(`repository_creation`)이 없어, 사용 중인 GitHub Pages 사이트인 `lotto-analyzer` 저장소의 `bzm-night-ride/` 폴더로 배포했습니다. 나중에 별도 `bzm-night-ride` 저장소를 만들면 이 폴더를 그대로 옮겨 푸시하고 Pages를 켜면 됩니다(모든 경로가 상대 경로라 수정 불필요).
> 자산 캐시는 GitHub Pages 기본 10분(`max-age=600`)입니다. 수정 후 즉시 반영이 필요하면 `index.html` 의 `?v=` 와 `js/main.js`·`js/game.js` 의 import `?v=` 숫자를 올리세요.

## 플레이 방법

| 환경 | 조종 | 니트로 | 일시정지 / 음소거 |
| --- | --- | --- | --- |
| PC | `A` / `D` 또는 `←` / `→` | `SPACE` (누르고 있기) | `P` / `Esc`, `M` |
| 모바일 | 화면 왼쪽·오른쪽 누르기 또는 ◀ ▶ 버튼 | `NITRO` 버튼 (누르고 있기) | 우측 상단 버튼 |

- 3차선 야간 고속도로에서 느린 차량과 공사 배럴(콘)을 피하세요. 차량과 충돌하면 라이드가 끝납니다. 배럴과 부딪히면 속도가 줄고 콤보가 끊기며 잠깐 무적 상태가 됩니다.
- 길 위의 발광하는 **BZM 토큰**을 모으면 점수(콤보 배율 최대 ×3.0)와 니트로 연료가 쌓입니다. 콤보는 3초 안에 다음 토큰을 먹어야 이어집니다.
- **NITRO**를 누르고 있으면 연료를 소모해 최고 속도가 26% 올라가고, 시야(FOV)·속도선·엔진음이 함께 달아오릅니다.
- 점수 = 주행 거리(m) + 토큰/콤보 보너스. 최고 기록(BEST)은 브라우저 `localStorage`에 저장됩니다.
- 게임 오버 화면에서 점수·거리·최고 속도·최대 콤보와 **공유 문구(복사/공유)** 를 확인할 수 있습니다.

## 기술 메모

- 의존성 없음(빌드 스텝 없음): `index.html` + `css/style.css` + `js/*.js` (ES modules), Three.js `0.169.0`은 jsDelivr CDN에서 **importmap**으로 고정 로드합니다.
- 절차적 그래픽/사운드: 아스팔트 색상·러프니스(젖은 웅덩이) 맵, 노면 표식, 가드레일, 도시 창문, 간판, 환경 반사맵(PMREM), 그리고 Web Audio API 엔진/빗소리/니트로/토큰/충돌 효과음을 모두 코드로 생성합니다(외부 이미지·음원 없음).
- 렌더링: WebGL2 + `EffectComposer` + `UnrealBloomPass`(은은한 네온·테일램프 번짐) + ACES Filmic 톤매핑, `FogExp2` 원경 안개.
- `requestAnimationFrame` + 고정 타임스텝(1/60s, `dt` clamp) 게임 루프, DPR 상한 2 + FPS 기반 동적 해상도 조절.
- 모바일: 포인터 이벤트 멀티터치(좌우 버튼 + NITRO 동시 입력), 화면 좌우 탭 조종, 세이프 에어리어 대응, 세로 화면 전용 카메라(FOV·추적 거리 보정).

## 파일 구조

```
index.html          # 화면(HUD·타이틀·일시정지·게임오버) + importmap
css/style.css       # 다크 카본 / BZM 실버 / 레이싱 레드(#E11D48) / 네온 시안(#22D3EE) 테마
js/main.js          # UI·입력·localStorage·공유
js/game.js          # 3D 씬·고정 타임스텝 루프·스폰·충돌·점수·파티클
js/entities.js      # 바이크·차량(세단/SUV/트럭)·배럴·토큰·가로등·건물·간판 메시
js/textures.js      # 절차적 캔버스 텍스처
js/audio.js         # Web Audio API 절차적 사운드 엔진
favicon.svg
```

## 로컬 실행

```bash
python3 -m http.server 8080
# open http://localhost:8080
```

CDN(Three.js, Rajdhani 폰트)을 쓰므로 인터넷 연결이 필요합니다.

---

BZM · BAJEULMO — Rain · Night · Highway
