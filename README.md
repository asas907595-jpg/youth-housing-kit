# 청년주거랩 (YouthHousing Kit)

HUG 전세보증금반환보증·청년 버팀목 전세대출·청년주택드림 청약통장·전월세 전환을
2026년 공식 기준으로 계산하고 설명하는 정적 웹사이트입니다.

- 사이트: <https://asas907595-jpg.github.io/youth-housing-kit/>
- 성격: 순수 정적 HTML/CSS/JS (빌드 도구·외부 라이브러리 없음)
- 광고: Google AdSense (`ca-pub-2724184968728867`) — `ads.txt` 참고

## 구조

```
.
├── index.html                  허브 + 126% 빠른 진단 위젯
├── about.html                  사이트·편집 원칙
├── privacy.html                개인정보처리방침(쿠키·AdSense 고지)
├── terms.html                  이용약관
├── contact.html                문의
├── 404.html                    오류 페이지 (AdSense 스크립트 제외)
├── calculators/
│   ├── index.html              계산기 목록·기준값 표
│   ├── hug-guarantee.html      HUG 보증한도·보증료
│   ├── jeonse-loan.html        청년 버팀목 한도·이자
│   ├── dream-account.html      청년주택드림 통장·전용 대출
│   └── rent-check.html         전월세 전환율·관리비
├── guides/
│   ├── index.html              가이드 허브
│   ├── hug-126-rule.html       126% 룰·등기부
│   ├── jeonse-loan-guide.html  버팀목 자격·서류
│   ├── dream-account-guide.html 청년주택드림 전환
│   ├── first-contract-checklist.html 첫 계약
│   ├── sme-youth-loan.html     중기청 연장·대환
│   └── lease-report-renewal.html 신고제·갱신청구권
├── css/style.css               디자인 시스템 (스카이 블루·인디고·크림)
├── js/core.js                  계산 로직 (브라우저 + 테스트 공용)
├── js/app.js                   UI 바인딩
├── tests/                      단위 테스트·검증 스크립트
├── ads.txt / robots.txt / sitemap.xml / .nojekyll
```

## 디자인

- 스카이 블루 `#0284c7`, 인디고 `#4338ca`, 웜 크림 `#fdfbf7`
- 진단서(step · stamp · gauge) 모티프, 모바일 우선 반응형
- 외부 폰트·프레임워크 없음. 시스템 폰트(Pretendard 우선) 사용

## 경로 규칙

`/youth-housing-kit/` 서브패스와 커스텀 도메인 루트(`/`) 양쪽에서 동작하도록
**모든 CSS/JS/내부 링크를 상대경로**로 작성합니다.

- 루트 페이지: `./css/style.css`, `./calculators/...`
- 하위 페이지: `../css/style.css`, `../index.html`
- 예외: `404.html`은 404가 발생한 실제 URL을 기준으로 루트를 계산하는 인라인
  스크립트로 스타일·링크를 보정합니다.

## 테스트

```bash
python3 tests/run_all.py
```

1. `tests/test_core.js` — 계산 로직 단위 테스트(QuickJS로 실행)
2. `tests/validate.py` — HTML 구조·id·바인딩·상대경로·AdSense·sitemap·본문 분량 검증

`quickjs` 파이썬 모듈이 없으면 `pip install quickjs`로 설치합니다.

## 콘텐츠 기준

- HUG 전세반환보증: 보증한도 = 주택가격 × 90% − 선순위채권,
  주택가격은 시세 우선·없으면 공시가격 × 140% (→ 근저당 없을 때 126%)
- 보증료율: 2025.3.31 신청분부터 연 0.097~0.211%
- 청년 버팀목: 2025.6.28 이후 신규 계약 호당 1억 5,000만 원, 연 2.2~3.3%
- 청년주택드림: 2026.11.30부터 연소득 7,000만 원 이하, 최고 연 4.5%
- 전월세전환 상한: 기준금리 3.25% + 2%p = 5.25% (2026.11.26 이후)

기준일은 각 페이지 하단 ‘최종 검토’에 표시합니다.

## 배포

GitHub Pages `main` 브랜치 루트를 그대로 게시합니다. `.nojekyll`로 Jekyll 처리를
끄고, `ads.txt`·`sitemap.xml`을 루트에 둡니다. 저장소 생성·push는 상위 작업에서
처리합니다.
