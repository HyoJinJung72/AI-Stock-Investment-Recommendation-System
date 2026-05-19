# Financial AI Advisor

해외주식과 한국주식 종목을 입력하면 가격, 거래량, RSI, OBV, 이동평균, MACD, 변동성 등을 분석해 `적극 매수`, `매수`, `보류`, `매도`, `적극 매도` 중 하나의 의사결정 보조 의견을 보여주는 웹 앱입니다.

이 앱은 투자 조언을 대체하지 않습니다. 실제 매매 전에는 재무제표, 뉴스, 공시, 환율, 세금, 포트폴리오 위험을 함께 확인해야 합니다.

## 주요 기능

- 미국주식, 한국주식 종목 검색
- 티커, 코드, 영문 회사명, 한글 회사명 기반 검색과 추천
- 공식 회사명 기준 결과 표시
- RSI, OBV, 이동평균, MACD, 변동성, 낙폭 분석
- 개인 전략 카테고리: RSI와 OBV가 모두 상승하면 매수 쪽으로 판단
- 투자 스타일 렌즈별 판단 근거 설명
- 차트 확대, 축소, 좌우 기간 이동, 상세 툴팁
- USD/KRW 표시 통화 전환
- 일봉, 5분봉, 1분봉 선택
- 자동 새로고침
- 뉴스, 공시, 실적 참고 링크
- `OPENAI_API_KEY`가 있으면 OpenAI API로 AI 코멘트 보강
- API 키가 없어도 로컬 판단 엔진으로 기본 분석 가능

## 로컬 실행

```powershell
npm install
npm start
```

브라우저에서 아래 주소로 접속합니다.

```text
http://localhost:4173
```

테스트는 아래 명령으로 실행합니다.

```powershell
npm test
```

## 환경변수

`.env.example`을 참고해 배포 서비스의 환경변수 화면에 값을 넣습니다.

```text
OPENAI_API_KEY=선택 사항
OPENAI_MODEL=gpt-4.1-mini
PORT=4173
HOST=0.0.0.0
```

`OPENAI_API_KEY`는 선택 사항입니다. 입력하지 않아도 앱은 작동하지만, AI 문장 보강은 로컬 설명으로 대체됩니다. OpenAI API는 사용량 기반 유료입니다.

## Render로 배포하기

가장 쉬운 배포 방식입니다.

1. 이 프로젝트를 GitHub 저장소에 올립니다.
2. [Render](https://render.com)에 로그인합니다.
3. `New +` → `Blueprint`를 선택합니다.
4. GitHub 저장소를 연결합니다.
5. Render가 `render.yaml`을 읽어 웹 서비스를 생성합니다.
6. 환경변수에서 `OPENAI_API_KEY`를 입력합니다. 선택 사항입니다.
7. 배포가 끝나면 Render가 제공하는 URL로 접속합니다.

수동으로 Web Service를 만들 경우 설정값은 아래처럼 입력하면 됩니다.

```text
Build Command: npm install
Start Command: npm start
Health Check Path: /api/health
```

Render는 `PORT` 값을 자동으로 주기 때문에 코드에서 별도로 포트를 고정할 필요가 없습니다.

## Railway로 배포하기

1. [Railway](https://railway.app)에 로그인합니다.
2. `New Project` → `Deploy from GitHub repo`를 선택합니다.
3. 이 프로젝트 저장소를 연결합니다.
4. Railway가 `npm start`로 서버를 실행합니다.
5. `Variables`에서 필요한 환경변수를 입력합니다.
6. `Settings` 또는 `Deployments`에서 생성된 공개 도메인으로 접속합니다.

필요한 변수:

```text
OPENAI_API_KEY=선택 사항
OPENAI_MODEL=gpt-4.1-mini
```

## Fly.io로 배포하기

Fly.io는 Docker 기반 배포에 잘 맞습니다. 이 프로젝트에는 `Dockerfile`이 포함되어 있습니다.

```powershell
fly launch
fly secrets set OPENAI_API_KEY=your_api_key
fly deploy
```

`OPENAI_API_KEY` 없이 배포해도 기본 분석 기능은 사용할 수 있습니다.

## Docker로 실행하기

```powershell
docker build -t financial-ai-advisor .
docker run --rm -p 4173:4173 --env-file .env.example financial-ai-advisor
```

실행 후 아래 주소로 접속합니다.

```text
http://localhost:4173
```

## 배포 후 사용 방법

배포가 끝나면 다른 컴퓨터에서는 배포 서비스가 제공하는 URL로 접속하면 됩니다.

예:

```text
https://financial-ai-advisor.onrender.com
```

같은 URL을 노트북, 회사 컴퓨터, 태블릿에서 열 수 있습니다. 다만 현재 즐겨찾기는 브라우저 저장소에 저장되므로, 컴퓨터나 브라우저가 바뀌면 즐겨찾기가 공유되지 않습니다. 여러 기기에서 같은 즐겨찾기를 쓰려면 추후 로그인과 데이터베이스 저장 기능이 필요합니다.

## 운영 시 주의사항

- 투자 판단은 참고용으로만 제공해야 합니다.
- OpenAI API 키는 서버 환경변수에만 저장하고 브라우저 코드에 넣으면 안 됩니다.
- 실시간 시세, 한국 주식 분봉, 상세 실적 데이터는 안정적인 유료 데이터 API가 필요할 수 있습니다.
- 사용자가 많아지면 서버 비용, API 사용량 제한, 데이터 캐싱, 로그인, DB 저장을 추가하는 것이 좋습니다.
