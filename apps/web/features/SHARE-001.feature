@SHARE-001
Feature: 참여자 화면 갈래

  Scenario Outline: 주소와 이 기기 기억이 첫 화면을 정한다
    Given 주소가 "<주소>"이고 이 기기는 들어온 적이 "<기억>"
    When 참여자 화면을 열면
    Then 화면은 "<화면>"이고 그리는 칸은 "<칸>"이다

    Examples:
      | 주소                   | 기억 | 화면    | 칸      |
      | #join/abcdefghijklmnop | 없다 | invite  | account |
      | #home                  | 있다 | loading | none    |
      | #welcome               | 없다 | welcome | gate    |
      | #home                  | 없다 | expired | gate    |

  Scenario Outline: 방장 화면이 참여자에게 열리면 연결 끊김 대신 참여자 화면으로 다시 연다
    Given 방장 화면이 열렸다
    When host가 "<코드>" 오류로 답하면
    Then 이 기기는 "<화면>"으로 다시 열린다

    Examples:
      | 코드              | 화면        |
      | share.ownerOnly   | welcome     |
      | share.notAllowed  | member      |
      | share.paused      | stay        |

  Scenario Outline: 환영 화면에 붙여넣은 글에서 초대 코드를 찾는다
    When 환영 화면에 "<글>"을 붙여넣으면
    Then 초대 코드는 "<코드>"이다

    Examples:
      | 글                                                  | 코드             |
      | https://pc.example.ts.net/#join/abcdefghijklmnop    | abcdefghijklmnop |
      | abcdefghijklmnop                                    | abcdefghijklmnop |
      | 안녕하세요                                          | 없음             |

  Scenario Outline: host 오류 코드가 다음 화면을 정한다
    When host가 "<코드>" 오류로 답하면
    Then 화면은 "<화면>"이고 기억은 "<기억>"이다

    Examples:
      | 코드                | 화면    | 기억 |
      | share.inviteExpired | expired | 지움 |
      | share.inviteUsed    | expired | 지움 |
      | share.sessionEnded  | expired | 지움 |
      | share.ownerOnly     | signin  | 유지 |
      | share.off           | offline | 유지 |
      | 없음                | offline | 유지 |

  Scenario Outline: 만료 화면에서 새 링크를 부탁한다
    Given 이 기기의 공유 시트는 "<시트>"이다
    When 새 링크 부탁하기를 누르면
    Then 결과는 "<결과>"이다

    Examples:
      | 시트 | 결과      |
      | 있음 | shared    |
      | 닫음 | cancelled |
      | 없음 | copied    |

  Scenario: 대기열이 차면 화면은 그대로 두고 알린다
    Given 참여자가 들어와 있다
    When host가 "share.queueFull" 오류로 답하면
    Then 화면은 "in"이고 알림은 "share.mine.queueFull"이다

  Scenario Outline: 만들기 실패는 입력 문제면 그 자리에, PC 문제면 화면으로
    When 만들기가 "<코드>" 오류로 실패하면
    Then 만들기 자리 알림은 "<자리>"이다

    Examples:
      | 코드               | 자리 |
      | run.rejected       | 있음 |
      | request.invalid    | 있음 |
      | workflow.notFound  | 있음 |
      | engine.unreachable | 없음 |
      | 없음               | 없음 |

  Scenario: 이름을 넣으면 들어가고 초대 코드는 주소에 남지 않는다
    Given 주소가 "#join/abcdefghijklmnop"이고 host가 참여를 받는다
    When 이름 "민지"로 들어가면
    Then 화면은 "in", 이름은 "민지"이고 주소에 초대 코드가 없다

  Scenario Outline: 방 이름표 칸은 입력마다 미리보기·오류·바꾸기 가능 여부를 정한다
    Given 저장된 방 이름표가 "KKA"다
    When 제공자가 이름표 칸에 "<입력>"을 넣으면
    Then 미리보기는 "<미리보기>", 오류는 "<오류>", 바꾸기는 "<바꾸기>"다

    Examples:
      | 입력 | 미리보기   | 오류 | 바꾸기 |
      | KKA  | bitten-KKA | 없음 | 불가   |
      | K    | bitten-K   | 없음 | 가능   |
      | KKAB | bitten-KKA | 있음 | 불가   |
      | 민수 | bitten-KKA | 있음 | 불가   |
      | 빈칸 | bitten-KKA | 없음 | 불가   |

  Scenario: 이름표를 바꾸면 새 이름과 이미 설치한 친구 안내를 알린다
    When 제공자가 이름표를 "K"로 바꾸면
    Then 알림에 새 이름 "bitten-K"와 다시 설치 안내가 담긴다

  Scenario Outline: 방장과 참여자는 같은 규칙으로 만들 엔진을 고른다
    Given 엔진이 "<엔진>"이고 고른 것은 "<고른것>"이다
    When 엔진 목록이 바뀌면
    Then 만들 엔진은 "<결과>"이고 고르기 칸은 "<칸>"이다

    Examples:
      | 엔진                  | 고른것 | 결과 | 칸   |
      | a:up:0                | 없음   | a    | 숨김 |
      | a:up:3,b:down:0,c:up:1 | 없음   | c    | 보임 |
      | a:up:5,b:up:0         | a      | a    | 보임 |
      | a:down:0,b:up:0       | a      | b    | 보임 |
      | a:down:0              | 없음   | 없음 | 숨김 |

  Scenario Outline: 친구가 실행할 수 없는 워크플로는 공개 목록에서 까닭을 보이고 새로 공개할 수 없다
    Given 친구 실행 판정이 "<판정>"이고 지금 "<공개>" 상태다
    Then 줄 설명은 "<설명>"이고 누를 수 "<누름>"

    Examples:
      | 판정        | 공개   | 설명                         | 누름 |
      | 가능        | 공개   | share.workflow.public        | 있다 |
      | 가능        | 비공개 | share.workflow.private       | 있다 |
      | noResult    | 비공개 | share.workflow.noResult      | 없다 |
      | unsupported | 비공개 | share.workflow.unsupported   | 없다 |
      | nodeMissing | 비공개 | share.workflow.nodeMissing   | 없다 |
      | nodeMissing | 공개   | share.workflow.nodeMissing   | 있다 |
