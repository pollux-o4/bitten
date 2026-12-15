// 좁은 화면의 버튼 글자 규칙(단일 원본). 업계 관례(iOS 도구 막대·Material 아이콘 버튼):
// 보조 동작은 아이콘만(이름은 읽기 프로그램용 이름으로), 화면의 주 동작 하나는 글자를 남긴다.
export const showsText = (at: { compact: boolean; primary: boolean }) => at.primary || !at.compact;
