# SHARE-013 · 게시물과 채널

- 상태: draft · 상위: `PRD` 함께 쓰기 · 근거: `ADR-0031` · 확장: `SHARE-006`(올리기·내리기·봉인) · 계약 코드: `packages/contracts/src/feed.ts`

## 게시물

1. 게시물 = 본문(최대 `POST_TEXT_MAX`자) + 첨부 0~`POST_ATTACH_MAX`개. 둘 다 비면 `400`.
2. 첨부 종류는 MIME으로만 정한다(`attachmentKind`): image·video·audio·file. 종류별 한 개 상한 `ATTACH_BYTES`, 넘으면 보내기 전에 막고 host도 `400`.
3. 내 생성 결과를 첨부하면 첨부마다 「설정값도 함께」를 고른다(`SHARE-006` 2). 영상은 보내는 쪽이 첫 장면 포스터를 함께 보낸다.
4. 첨부는 올리기 전에 빼고 순서를 바꾼다. 민감 표시·동의는 게시물 단위(`SHARE-006` 3·5a).
5. 쓴 사람·방장이 내린다(`SHARE-006` 7·8). 방장은 게시물을 고정한다(피드 맨 위, 여러 개면 고정한 순).

## 보기

6. 이미지 여러 장은 옆으로 넘긴다. 영상은 소리 없이 미리 보이고 누르면 소리와 재생. 오디오는 재생 막대. 파일은 이름·크기, 눌러 받는다.
7. 열 수 없는 첨부는 「재생할 수 없어요」 자리표시. 피드는 시간순, 고정 게시물이 먼저.

## 채널

8. 구성원은 채널을 `CHANNEL_MEMBER_MAX`(2)개까지 만든다. 넘으면 `409 channel.limit`. 지운 채널은 개수에서 빠진다. 방장은 제한 없음(`remaining: null`).
9. 채널 = 이름(최대 `CHANNEL_NAME_MAX`자, 방 안에서 대소문자 무시 유일, 겹치면 `409 channel.duplicate`) + 설명(최대 `CHANNEL_ABOUT_MAX`자).
10. 만든 사람과 방장은 이름·설명을 바꾸고 지운다. 그 밖은 `403 channel.forbidden`. 방장만 순서를 바꾼다.
11. 채널을 지우면 그 안의 게시물은 남고 채널 없음(「전체」)이 된다. 지우기 전에 확인을 묻는다. 감사 기록: `channel.create` · `channel.update` · `channel.delete`.
12. 나간 사람이 만든 채널은 방장 소유가 된다(`SHARE-007`).

## 채널에 보내기·거르기

13. 글 쓸 때 채널 0~1개를 고른다. 없는 채널이면 `404 channel.notFound`.
14. 피드 머리 채널 칩으로 거른다. 기본 「전체」= 모든 게시물. 칩이 넘치면 옆으로 민다.

## 화면(검수: `App/공통/피드`)

- 조각: `PostCard` · `AttachmentView`(종류별 Strategy) · `AttachmentStrip` · `PostComposer` · `ChannelBar` · `ChannelSheet`(만들기·관리).
- 극단 상태: 긴 본문, 첨부 10개, 긴 채널 이름, 채널 12개 넘침, 영상 실패, 민감 가림.

## 검증

- host `SHARE-013.feature`: 2개 상한·방장 무제한, 중복 이름, 남의 채널 수정 `403`, 방장 관리, 채널 지우면 게시물 「전체」로, 빈 게시물 `400`, 첨부 상한.
- web `SHARE-013.feature`: 여러 첨부 올리기, 채널 고르기·거르기, 채널 만들기 한도 안내.
