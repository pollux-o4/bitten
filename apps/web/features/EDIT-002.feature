@EDIT-002
Feature: 이미지 입력 칸

  Scenario Outline: edit_002_image_ref 엔진에서 고친 워크플로의 이미지 칸 값을 읽는다
    Given 이미지 칸 값 <값>
    When 칸을 그리면
    Then 썸네일 파일은 <파일>, 이름은 <이름>

    Examples:
      | 값                         | 파일 | 이름    |
      | null                       | -    | -       |
      | {"asset":"a1"}             | a1   | -       |
      | {"upload":"u1"}            | u1   | -       |
      | {"engineInput":"cat.png"}  | -    | cat.png |
      | "cat.png"                  | -    | cat.png |
