@GAL-001
Feature: GAL-001 갤러리는 역할과 무관하게 한 화면

  Scenario Outline: gal_001_views 보기 차례는 하나이고 역할에 없는 보기만 빠진다
    Given 역할이 "<역할>"이고 함께 쓰기가 "<함께>"다
    Then 보기는 "<보기>"다

    Examples:
      | 역할   | 함께 | 보기                    |
      | owner  | 켜짐 | all,fav,shared,trash    |
      | owner  | 꺼짐 | all,fav,trash           |
      | member | 켜짐 | all,fav,shared,trash    |

  Scenario Outline: gal_001_acts 고른 사진 동작은 역할 표 차례이고 올리기는 한 장일 때만
    Given 역할이 "<역할>"이고 함께 쓰기가 "켜짐"이다
    When <장수>장을 고른다
    Then 쓸 수 있는 동작은 "<동작>"이다

    Examples:
      | 역할   | 장수 | 동작                                |
      | owner  | 1    | favorite,share,publish,vault,trash  |
      | owner  | 2    | favorite,share,vault,trash          |
      | member | 1    | favorite,publish,trash              |
      | member | 2    | favorite,trash                      |

  Scenario Outline: gal_001_viewer_acts 뷰어 아이콘은 고르기 막대와 같은 역할 표이고 격자 밖 사진은 즐겨찾기만
    Given 역할이 "<역할>"이고 함께 쓰기가 "켜짐"이다
    When 뷰어로 "<자리>" 사진을 연다
    Then 뷰어 동작은 "<동작>"이다

    Examples:
      | 역할   | 자리     | 동작                    |
      | owner  | 갤러리   | favorite,publish,trash  |
      | owner  | 비밀폴더 | favorite                |
      | member | 갤러리   | favorite,publish,trash  |

  Scenario: gal_001_member_cells 참여자 봉인본도 방장과 같은 날짜·더미 칸이 된다
    Given 참여자 작업 "노을"이 그림 2장을 냈다
    When 이 기기에서 두 장을 풀었다
    Then 칸은 더미 하나이고 2장을 든다
