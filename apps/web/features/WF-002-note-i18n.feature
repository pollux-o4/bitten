@WF-002
Feature: 워크플로 노트 번역 — 앱 언어 설정에 따라 노트를 번역해 보여주고 원문을 보존한다

  Scenario Outline: wf_002_note_i18n_locale 언어 설정과 사전 등록 여부에 따라 번역 또는 원문을 반환한다
    Given 앱 언어가 "<언어>"이고 사전에 "<등록>"된 노트이다
    When 워크플로 노트를 변환하면
    Then 본문은 "<본문>"이고 원문 보존은 "<원문보존>"이다

    Examples:
      | 언어 | 등록 | 본문           | 원문보존 |
      | ko   | 있음 | 모델 설치 안내 | 있음     |
      | ko   | 없음 | Setup Guide    | 없음     |
      | en   | 있음 | Setup Guide    | 없음     |

  Scenario: wf_002_note_i18n_title 커스텀 노트 제목도 함께 번역하고 원문 제목을 보존한다
    Given 앱 언어가 "ko"이고 제목과 본문이 모두 사전에 등록된 노트이다
    When 워크플로 노트를 변환하면
    Then 번역된 제목과 원문 제목이 모두 유지된다
