# 출고 엑셀 변환·운송장 연결

쇼핑몰 주문부터 택배사 운송장번호가 입력된 EMP 매출장부까지 연결하는 Vercel 웹앱입니다.

## 제공 기능

### 1단계: 주문 → 택배 양식

- 쇼핑몰 주문 원본 `.xls` 또는 `.xlsx` 업로드
- 택배사 입고용 9개 열로 변환
- 원본/변환 건수와 수량 합계 검증
- 쿠팡 분할 결제 주문(같은 이름·주소, 다른 안심번호)은 맨 위 행 번호로 맞춰 합포장되게 함
- 자동으로 맞추기 위험한 비슷한 경우는 "확인 필요"로 표시
- 원본, 변환 결과 및 좌우 비교
- 검증 통과 후 새 `.xlsx` 다운로드

### 2단계: 운송장 → EMP 매출장부

- 택배사 운송장 결과 파일과 EMP 매출장부 업로드
- 운송장 결과 파일은 CJ대한통운(`건별 출력데이터 상세`)과 한진택배(`재출력_세부내역`, 합배송을 모두 표기한 버전)를 자동으로 구분
- 한진은 이름과 품목(`주문선택사항`)으로 매칭하고, 이름·품목까지 같을 때만 주소로 구별
- `받는분`과 `수령자명`을 기준으로 운송장번호 연결
- 1단계에서 1글자 이름에 붙인 점(`가.`)은 매칭할 때 빼고 비교 (`1.홍길동` 같은 이름은 그대로)
- 합포장 주문의 여러 행에 같은 운송장번호 입력
- 동명이인은 택배사 `받는분주소`(시·구·동)가 매출장부 `배송지주소`에 모두 들어 있는지로 구별
- EMP 매출장부 E열에 `운송장번호` 추가
- 미매칭, 빈 값, 같은 이름의 서로 다른 운송장번호 충돌 검사
- 검증 통과 후 새 `.xlsx` 다운로드

## 안전 원칙

- 원본 파일을 수정하거나 덮어쓰지 않습니다.
- 변환은 브라우저에서 하고, 결과는 새 파일로만 다운로드합니다.
- 검증을 통과해 다운로드할 때만 슈파베이스 `conversion_jobs`에 작업 로그(단계, 파일명, 건수, 수량 합계)가 남습니다.
- 이름·전화·주소 같은 개인정보는 다운로드 엑셀에만 있고 슈파베이스에는 올리지 않습니다.
- 실제 Excel 주문 파일은 `.gitignore`로 GitHub 업로드가 차단됩니다.
- 지금은 로그인 없이 바로 변환 화면이 열립니다.

## 로컬 실행

1. Node.js 20 이상을 설치합니다.
2. `.env.example`을 복사해 `.env.local`을 만들고, 매출 대시보드와 같은 슈파베이스 URL·키를 넣습니다.

```
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-publishable-or-anon-key
```

3. 아래를 실행합니다.

```powershell
npm install
npm run dev
```

브라우저에서 `http://localhost:3000`을 엽니다.

## 검사

```powershell
npm test
npm run lint
npm run build
```

## 웹 배포

이 저장소는 Vercel Next.js 앱입니다. Streamlit의 `app.py`와 Google 로그인은 제거했습니다.

- Repository: `chowooori/courier-excel-converter`
- Branch: `main`
- Framework: Next.js
- 환경변수:
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
  - `SUPABASE_SECRET_KEY` (서버 로그 저장용, 브라우저로 나가지 않음)

Vercel 프로젝트에도 위 값을 넣어야 배포본이 로그를 남깁니다. URL은 매출 대시보드 슈파베이스와 같습니다.

다운로드하면 `conversion_jobs`에 작업 로그만 쌓입니다. 변환 행은 저장하지 않습니다.

## 기술

- Next.js
- TypeScript
- SheetJS (`xlsx`)
- Supabase (`conversion_jobs` 작업 로그)

화면은 Airbnb-inspired 밝은 테마와 Plus Jakarta Sans 글꼴을 사용합니다.
