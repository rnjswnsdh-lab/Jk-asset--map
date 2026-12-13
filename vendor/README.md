# vendor/ — 3D 시범 모드 의존 파일

| 파일 | 내용 | 출처 · 라이선스 |
| --- | --- | --- |
| `maplibre-gl.js` | MapLibre GL JS **4.7.1** (압축 배포본 그대로) | https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js · BSD-3-Clause (`maplibre-gl.LICENSE.txt`) |
| `maplibre-gl.css` | 같은 버전의 스타일시트 | 같은 패키지 |
| `maplibre-gl.LICENSE.txt` | 라이선스 전문 | 같은 패키지 |

## 왜 저장소에 넣었나

- 3D 시범 모드는 배경 지도 타일(OpenFreeMap)을 네트워크에서 받아야 하지만, **엔진 자체는
  외부 CDN 응답에 기대지 않도록** 저장소에 함께 두었습니다. CDN이 막힌 망에서도 2D 지도와
  나머지 화면은 그대로 쓰고, 3D만 안내 문구로 실패합니다.
- 지도 스타일은 `pilot3d/style.json`(OpenFreeMap `liberty` 기반, 아이콘·패턴 레이어 제거,
  건물 `fill-extrusion` 색·높이 조정). 스타일이 참조하는 타일·글리프는 OpenFreeMap 서버를 씁니다.

## 갱신 방법

```bash
V=4.7.1
curl -sL https://unpkg.com/maplibre-gl@$V/dist/maplibre-gl.js  -o vendor/maplibre-gl.js
curl -sL https://unpkg.com/maplibre-gl@$V/dist/maplibre-gl.css -o vendor/maplibre-gl.css
curl -sL https://unpkg.com/maplibre-gl@$V/LICENSE.txt          -o vendor/maplibre-gl.LICENSE.txt
```

버전을 올리면 `index.html`의 `pilot3d.js?v=` 캐시 버스터도 함께 올립니다.
