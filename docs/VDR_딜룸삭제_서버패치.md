# 🗑 VDR 딜룸 삭제 — Apps Script 서버 패치 (2026-12-02)

프런트(`vdr.js`)에 **관리자 전용 `🗑️ 딜룸 삭제`** 버튼과 `deleteRoom()` 을 넣었습니다.
서버에 `vdr_room_delete` 가 아직 없어도 **즉시 동작**합니다 — 이 문서의 패치를 넣기 전까지는
프런트가 `vdr_room_save` 로 `stage='__DELETED__'` · `status='삭제'` 를 저장하는 폴백을 쓰고,
`GET ?type=vdr_rooms` 를 받은 화면이 그 행을 목록에서 뺍니다(자료·LOI 기록은 시트에 보존).

> 이 패치를 배포하면 삭제가 **서버 시트에서도** 명시적으로 표시되고, 감사 로그에 `vdr_room_delete` 가
> 남습니다. 프런트 폴백은 그대로 남겨 두어도 무해합니다(서버 액션이 성공하면 폴백을 타지 않음).

## 현재 상태 (2026-12-02 확인)

| 항목 | 상태 |
| --- | --- |
| `work/jk-qa-gs-work/Hub.gs` (서버 원본) | `vdr_room_save` · `vdr_doc_save` · `vdr_doc_delete` · `vdr_bid_submit` · `vdr_bid_status` 만 있음 — **`vdr_room_delete` 없음** |
| `work/jk-qa-gs-work/Code.gs` `doPost` | `hubPost_` → `homePost_` → 레거시(자산 upsert) 순. 모르는 액션은 관리자에게 `{ok:false, error:'unknown_action'}` |
| `GET ?type=vdr_rooms` | `stage`/`status` 필터 없이 전 행 반환 |
| `vdr.js` | 삭제 표시(`__DELETED__`) 행을 `loadRooms` 단계에서 제외 — 관리자·내부·외부 모두 |

## 권한 규칙

| 계정 | 딜룸 삭제 | 비고 |
| --- | --- | --- |
| 관리자(`role === 'admin'`) | ✅ | 버튼 노출 + `confirm` 확인 후 실행 |
| 내부 CM·물류TF·개인·게스트·외부 | ✗ | 버튼 자체가 없고, 서버도 `readonly` 로 거절 |

삭제는 **소프트 삭제**입니다. `vdr_rooms` 행과 `vdr_docs`·`vdr_bids`·`vdr_cas` 의 연결 기록은 그대로 두고
`stage` · `status` 만 바꿉니다. 되돌리려면 그 두 칸을 원래 값(예: `자료 배포` / `진행`)으로 되돌리면 됩니다.

## 붙일 코드 — `Hub.gs`

`hubPost_` 안의 `vdr_room_save` 블록 **바로 아래**에 추가합니다.

```javascript
  /* 🏢 VDR — 딜룸 삭제 (관리자 · 소프트 삭제, 2026-12-02) */
  if (act === 'vdr_room_delete') {
    if (role !== 'admin') return out_({ ok: false, error: 'readonly', role: role });
    var rid2 = String(b.id || '');
    if (!rid2) return out_({ ok: false, error: 'no_id' });
    var rsh3 = sheet_(VDR_ROOM_SHEET, VDR_ROOM_FIELDS);
    var rrow = indexBy_(rsh3, VDR_ROOM_FIELDS)[rid2];
    if (!rrow) return out_({ ok: false, error: 'not_found' });
    var rname = String(rsh3.getRange(rrow, VDR_ROOM_FIELDS.indexOf('name') + 1).getValue() || '');
    rsh3.getRange(rrow, VDR_ROOM_FIELDS.indexOf('stage') + 1).setValue('__DELETED__');
    rsh3.getRange(rrow, VDR_ROOM_FIELDS.indexOf('status') + 1).setValue('삭제');
    rsh3.getRange(rrow, VDR_ROOM_FIELDS.indexOf('updated_at') + 1).setValue(nowIso_());
    logRow_(who, 'vdr_room_delete', rid2 + ' · ' + rname, '');
    return out_({ ok: true, role: role, id: rid2, deleted: 1 });
  }
```

`GET ?type=vdr_rooms` 블록은 정렬 뒤에 필터를 넣습니다.

```javascript
    var rooms = hubRows_(rsh, VDR_ROOM_FIELDS);
    rooms.sort(function (a, b) { return String(b.updated_at || '').localeCompare(String(a.updated_at || '')); });
    /* 삭제 표시된 딜룸은 목록에서 제외(시트 행은 보존) */
    rooms = rooms.filter(function (r) {
      return String(r.stage || '').toUpperCase() !== '__DELETED__' && String(r.status || '') !== '삭제';
    });
    return out_({ ok: true, role: role, type: 'vdr_rooms', count: rooms.length, updated_at: nowIso_(), items: rooms });
```

`doPost` 라우터는 손대지 않습니다 — `hubPost_` 가 이미 `Code.gs` 509행에서 호출됩니다.

## 배포

1. Apps Script 편집기 → `Hub.gs` 에 위 두 조각 반영.
2. **배포 관리 → 새 버전** (기존 웹앱 URL·배포 ID 유지).
3. 라이브에서 관리자 세션으로 `🏢 VDR` → 딜룸 선택 → `🗑️ 딜룸 삭제` → `확인`.
4. 같은 목록에서 사라지고, 시트 `vdr_rooms` 의 그 행은 `stage=__DELETED__` · `status=삭제` 로 남습니다.
5. 다른 관리자 화면·다른 기기에서 `↻ 새로고침` 후에도 보이지 않는지 확인.
6. 🛰️ 관리자 → 접근·감사 로그에 `vdr_room_delete` 1건이 남는지 확인.

## 확인할 것

- `vdr_rooms` 시트에 `stage` · `status` 컬럼이 실제로 있는지(둘 다 `VDR_ROOM_FIELDS` 에 포함되어 있음).
- 삭제 후 같은 딜룸에 연결된 `vdr_docs`(문서작성 산출물 포함)·`vdr_bids` 는 남아 있지만 화면에서는
  딜룸이 없으므로 접근되지 않습니다. 완전 삭제가 필요하면 별도 정리 작업으로 진행합니다(파괴적).
- 딜룸 **이름만** 실수로 지우고 싶은 경우는 삭제 대신 `✏️ 딜룸·블라인드 정보` 에서 수정하세요.
