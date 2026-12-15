@SHARE-010
Feature: 댓글·메시지 글 판정과 피드 안 자리

  Scenario Outline: share_010_text_rule 댓글·메시지는 앞뒤 공백을 빼고 길이를 사람이 보는 글자로 잰다
    Given <종류> 글 "<글>"을 <반복>번 이어 쓴다
    Then 판정은 "<판정>"이다

    Examples:
      | 종류   | 글  | 반복 | 판정  |
      | 댓글   | 🙂  | 300  | ok    |
      | 댓글   | 가  | 301  | long  |
      | 메시지 |     | 1    | empty |

  Scenario: share_010_place 피드 안 자리는 갤러리 항목 주소 하나로 오간다
    Then 주소 "@a1"은 프로필, "dm"은 대화 목록, "dm/a1"은 대화, "stack-3"은 피드다
    And 각 자리를 주소로 되돌리면 처음 주소와 같다
