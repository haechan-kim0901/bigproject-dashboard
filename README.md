# 빅프로젝트 진행 대시보드

조원이 함께 쓰는 프로젝트 진행 화면입니다. 마감까지 남은 날, 이번 주 산출물, 막힌 일, 할 일을 한곳에서 봅니다.

## 예시 화면

주소 끝에 `?demo=1`을 붙이고 팀 코드에 `demo`를 넣으면 예시 데이터로 열립니다. 입력한 내용은 저장되지 않습니다.

## 실행과 테스트

Node 24 이상과 Microsoft Edge가 필요합니다.

```
npm install
npm start          # http://localhost:4173
npm run check      # 단위, 권한, 화면 테스트
```

## 구성

- 빌드 과정이 없는 HTML, CSS, JavaScript
- 데이터 저장: Supabase. 표와 권한 규칙은 `supabase/migrations`에 있습니다.
- `js/config.js`에는 공개되어도 되는 값만 둡니다. 데이터는 로그인한 팀 계정만 읽고 쓸 수 있습니다.
