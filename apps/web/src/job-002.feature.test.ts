import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { createStageSequencer, stageSteps } from '@bitten/ui';
import { expect } from 'vitest';
import { heroJob, STAGE_ORDER, stageShape, waitingCount } from './lib/home-layout';
import { useJobStop } from './lib/job-stop';

// JOB-002 홈 무대 모양 정본은 features/JOB-002.feature, 규칙 정본은 lib/home-layout.ts stageShape.
const feature = await loadFeature('apps/web/features/JOB-002.feature');
const cell = (c: { span: number; rows: number; ratio?: number }) =>
  `${c.span}x${c.rows}${c.ratio === undefined ? '' : `@${Math.round(c.ratio * 100) / 100}`}`;

const parse = (s: string) => {
  const [m, shape = ''] = s.split('·');
  return { split: m === '실행', shape };
};
const show = (s: { split: boolean; shape: string }) => `${s.split ? '실행' : '대기'}·${s.shape}`;

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  Scenario('job_002_stop 멈춤은 누르는 즉시 멈추는 중이 되고 두 번 눌러도 한 번만 보낸다', ({ Given, When, Then }) => {
    const sent: string[] = [];
    let s!: ReturnType<typeof useJobStop>;
    Given('생성 중인 작업 "a"', () => {
      s = useJobStop(
        () => 'a',
        () => async (id) => void sent.push(id),
      );
    });
    When('멈춤을 두 번 누르면', () => {
      void s.stop();
      void s.stop();
    });
    Then('멈추는 중이고 취소 요청은 "a" 한 번이다', () => {
      expect(s.stopping.value).toBe(true);
      expect(sent).toEqual(['a']);
    });
  });
  Scenario('job_002_stop_retry 멈춤 요청이 실패하면 다시 누를 수 있다', ({ Given, When, Then }) => {
    let s!: ReturnType<typeof useJobStop>;
    Given('생성 중인 작업 "a"이고 취소 요청이 실패한다', () => {
      s = useJobStop(
        () => 'a',
        () => () => Promise.reject(new Error('down')),
      );
    });
    When('멈춤을 누르면', async () => {
      await s.stop();
    });
    Then('멈추는 중이 풀린다', () => expect(s.stopping.value).toBe(false));
  });

  let got = '';
  ScenarioOutline('칸 모양이 바뀌면 늘 대기 사각형을 거친다', ({ Given, When, Then }, ex) => {
    let from = parse('');
    Given('무대가 "<지금>"이다', () => {
      from = parse(ex.지금);
    });
    When('"<원함>"을 원하면', () => {
      got = stageSteps(from, parse(ex.원함)).map(show).join(' > ');
    });
    Then('단계는 "<단계>"이다', () => expect(got).toBe(ex.단계));
  });
  ScenarioOutline('다음 단계는 앞 전환이 끝났다는 신호를 받고서야 보인다', ({ Given, When, Then }, ex) => {
    let seq = createStageSequencer(parse(''));
    Given('무대가 "실행·3/4"로 보인다', () => {
      seq = createStageSequencer(parse('실행·3/4'));
    });
    When('"실행·1/1"을 원하고 전환 끝 신호를 <신호>번 받으면', () => {
      seq.want(parse('실행·1/1'));
      for (let i = 0; i < Number(ex.신호); i++) seq.settled();
      got = show(seq.shown());
    });
    Then('보이는 무대는 "<보임>"이다', () => expect(got).toBe(ex.보임));
  });
  ScenarioOutline('그림 비율이 무대 모양 하나를 정한다', ({ When, Then }, ex) => {
    When('그림 비율이 <비율>이면', () => {
      const s = stageShape(ex.비율 === '없음' ? undefined : Number(ex.비율));
      got = [s.axis, cell(s.status), cell(s.result)].join('|');
    });
    Then('무대는 "<축>" 축으로 상태 "<상태>" · 결과 "<결과>" 칸이다', () =>
      expect(got).toBe([ex.축, ex.상태, ex.결과].join('|')),
    );
  });
  Scenario('상태가 결과보다 먼저 온다', ({ When, Then }) => {
    When('무대 칸 순서를 보면', () => {
      got = STAGE_ORDER.join(',');
    });
    Then('순서는 {string}이다', (_, want: string) => expect(got).toBe(want));
  });

  ScenarioOutline('홈 대기열 수는 내 작업을 엔진 대기열과 두 번 세지 않는다', ({ Given, Then }, ex) => {
    let n = 0;
    Given('엔진 대기열이 <엔진>개이고 이 엔진에서 도는 내 작업이 <내 작업>개다', () => {
      const mine = Array.from({ length: Number(ex['내 작업']) }, () => ({ engine: 'a' }));
      n = waitingCount([{ id: 'a', queue: Number(ex['엔진']) }], mine);
    });
    Then('홈 대기열 수는 <수>다', () => expect(n).toBe(Number(ex['수'])));
  });

  ScenarioOutline('결과 칸은 내 작업 중 도는 것을 먼저, 그다음 먼저 건 것을 띄운다', ({ Given, Then }, ex) => {
    Given('내 작업이 "<작업>"이다', () => {
      const jobs: { id: string; status: string; createdAt: number }[] = (ex.작업 ?? '')
        .split(',')
        .filter((x: string) => x.trim())
        .map((x: string) => {
          const [id, st, at] = x.trim().split(':');
          return { id: id ?? '', status: st === '실행' ? 'running' : 'queued', createdAt: Number(at) };
        });
      got = heroJob(jobs)?.id ?? '없음';
    });
    Then('결과 칸 작업은 "<띄움>"이다', () => expect(got).toBe(ex.띄움));
  });
});
