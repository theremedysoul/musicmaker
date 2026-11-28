# 🎵 꼬마 작곡가

태블릿에서 오선지에 음표를 그리면 바로 연주되는 어린이용 작곡 웹앱.

## 실행
```
npm install
npm run dev      # 같은 와이파이의 태블릿에서 http://<PC IP>:5173 접속
npm run build    # dist/ 폴더를 GitHub Pages·Netlify 등에 올리면 어디서나 사용
```
태블릿 브라우저에서 "홈 화면에 추가"하면 앱처럼 전체 화면으로 열립니다.

## 단계
1. 음표 그리기 — 톡 누르면 음표, 위아래로 끌면 높이 변경, 음표를 누르면 길이·♯♭·쉼표·삭제
2. 마디 — 박자표(2/4·3/4·4/4), 자동 마디선 + 넘친 음표 빨간 표시, "내가 긋기"로 직접 마디 나누기 연습
3. 구간 — 마디 위 띠로 A/B/C/D 구간 지정, 연주 순서(A A B A …) 만들기
4. 화음 — 마디별 화음(C F G G7 Am Dm Em), 화음 음 위치 힌트 줄, ✨자동 추천, 반주(길게/쿵짝/펼침)

## 사용한 오픈소스
- [Tone.js](https://tonejs.github.io/) — 소리 재생·스케줄링
- [midi-js-soundfonts](https://github.com/gleitz/midi-js-soundfonts) (FluidR3_GM) — 악기 샘플 (인터넷 필요, 실패 시 기본 신스로 대체)
- Google Fonts: Jua, Noto Music
