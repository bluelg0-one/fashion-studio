# 028 — 기본 누끼 엔진을 Photoroom으로 (사장님 결정)

- 기준: `claude/integration-002`(hanger-v2 최신 포함). 옷걸이 v2 기준, `?v1`은 그대로(자동 보정 누끼 = BiRefNet).
- 실제 Photoroom 호출 0회(검사는 모의 응답). 새 패키지 없음.

## 원인 (팀장 확인과 같음)

- 수동 기본값(`DEFAULT_RETOUCH_V1.cutout`)과 사진 설정 칸은 이미 Photoroom이었습니다.
- 그런데 자동 보정이 두 군데에서 BiRefNet으로 바꿔 돌렸습니다.
  - `AutoStudio.jsx`의 `autoOptions`가 유료 대체가 아니면 누끼를 `'birefnet'`으로 강제했습니다.
  - `autoPipeline.js`의 1차 단계가 BiRefNet 연결을 기다렸습니다.
- 또 자동 보정 시작 조건(`AutoFixPanel`)이 BiRefNet 연결을 요구했습니다. 그래서 실제로는 BiRefNet이 기본처럼 돌았습니다.

## ① 무엇이 되는지

1. **자동 보정 1차 누끼**: 사장님이 그 사진(또는 상품)에 직접 고른 엔진이 있으면 그 엔진을 씁니다. 없으면 **Photoroom**을 씁니다(`cutoutEngine`).
   - Photoroom 컷은 BiRefNet 연결을 기다리거나 확인하지 않고 바로 진행합니다.
   - BiRefNet을 고른 사진만 예전처럼 BiRefNet을 씁니다. 꺼져 있으면 그 컷만 ‘대기’가 됩니다.
2. **자동 보정 준비 화면**
   - 시작 조건에서 BiRefNet 필수를 뺐습니다. 2차용 IOPaint는 그대로 필요합니다.
   - ‘1차 누끼: Photoroom N장 · Photoroom 예상 $X ($0.10/장 · 이미 받은 사진은 다시 과금 안 함)’을 표시합니다. 단가는 `pricing.js`의 기존 값입니다.
   - BiRefNet을 고른 사진이 없으면 ‘BiRefNet 필요 없음(누끼는 Photoroom)’이라고 표시합니다.
   - 끝난 요약에 ‘Photoroom 누끼 $X’를 따로 보여 줍니다.
   - ‘유료 대체’는 무료 엔진(IOPaint·BiRefNet)이 꺼졌을 때만 쓰는 선택으로 문구를 정리했습니다. 그 상한은 Photoroom 누끼 비용과 따로 셉니다.
3. **사진 설정의 엔진 선택칸**: 기본 표시가 Photoroom입니다(기존). BiRefNet은 ‘BiRefNet (무료 · 내 PC에서 실행)’으로 계속 고를 수 있습니다.
4. **중복 과금 방지**: 그대로입니다. 사진에 저장된 Photoroom 결과(`rawCut`)와 같은 입력 캐시를 다시 쓰므로, 다시 보정해도 다시 과금하지 않습니다. 예상 비용에서도 그런 컷은 뺍니다.
5. **예전에 사진별로 BiRefNet을 저장한 경우**는 그대로 BiRefNet을 씁니다(사진별 선택 > 상품 선택 > Photoroom 기본).

## ② 테스트 결과

- `npm test`: 240개 통과. 028 단위 검사 2개 추가:
  - 엔진 선택 순서, Photoroom 컷은 BiRefNet을 기다리지 않음, BiRefNet을 고른 컷만 대기.
  - 컷당 Photoroom 1회. 비용이 유료 대체 상한과 따로 집계되는지.
  - 저장된 결과가 있으면 예상·과금 0.
- 기존 ‘무료 엔진 끊김 대기’ 검사는 BiRefNet을 고른 상품으로 바꿔 그대로 확인합니다.
- `npm run build`: 통과.
- 새 브라우저 검사 `tests/studio-v2-auto-photoroom.mjs`(모의 Photoroom·IOPaint, BiRefNet 꺼짐): 통과
  - BiRefNet이 꺼져 있어도 시작되고(IOPaint만 필요), 준비 화면에 ‘Photoroom 2장 · $0.20’이 나옵니다.
  - 컷 2개에 Photoroom 2회, BiRefNet 누끼 요청 0회입니다. 요약에 ‘Photoroom 누끼 $0.20’이 나옵니다.
  - ‘다시 보정’을 하면 예상 $0.00이고 추가 호출이 0회입니다(재과금 없음).
- 기존 검사 재통과: `?v1` studio-auto(예전 화면·BiRefNet 그대로), studio-v2-tabs, studio-autosave, studio-v2-restore.
  - 처음에는 ‘무료 엔진’ 줄 문구 순서가 `?v1`에서도 바뀌어 studio-auto가 실패했습니다. 바뀐 문구를 모두 옷걸이 v2에서만 보이게 고쳐 `?v1` 화면은 예전 그대로입니다.

## ③ 아직 안 된 것·위험한 점

- **CLAUDE.md 규칙과의 관계**: 규칙은 ‘무료 방식을 먼저’입니다. 이번 변경은 사장님 결정(팀장 전달)에 따라 누끼만 Photoroom을 기본으로 합니다. 비용은 준비 화면과 요약에 분명히 표시합니다. CLAUDE.md 문구 수정이 필요하면 사장님·팀장 판단에 맡깁니다.
- 비용: 컷당 약 $0.10입니다. 예를 들어 상품 100개 × 2컷이면 약 $20(약 2만 8천 원)입니다. 예전에 말씀하신 월 예산(5만 원)과 함께 봐 주세요.
- Photoroom 키(`PHOTOROOM_API_KEY`)가 서버에 없으면 그 컷은 실패로 표시됩니다. 자동으로 BiRefNet으로 바꾸지는 않습니다.

## ④ 사장님이 해 주셔야 할 일

- 자동 보정 준비 화면에서 Photoroom 예상 비용을 확인하고 시작해 주세요.
- 특정 사진을 무료로 하려면 그 사진의 ‘배경 지우기 엔진’에서 BiRefNet을 고르면 됩니다.
