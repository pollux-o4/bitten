import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { type Box, IDLE_RATIO, stageGeometry, windowOf } from '../split-geometry';
import { createFrameSource } from './frame-source';
import { createScene, pathsAt, pointsAt, type Scene } from './morph';
import { seeded } from './rand';

// ui_006_idle: UI-006 대기 그림 사례의 정본은 apps/web/features/UI-006.feature.
const feature = await loadFeature('apps/web/features/UI-006.feature');

/** 손으로 돌리는 프레임 시계: 예약된 콜백을 직접 부른다. */
const manualClock = () => {
  const queue = new Map<number, (ms: number) => void>();
  let id = 0;
  return {
    request: (cb: (ms: number) => void) => {
      queue.set(++id, cb);
      return id;
    },
    cancel: (h: number) => void queue.delete(h),
    pending: () => queue.size,
    run(ms: number) {
      const cbs = [...queue.values()];
      queue.clear();
      for (const cb of cbs) cb(ms);
    },
  };
};

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  Scenario('따로 붙은 두 벌은 같은 프레임에 같은 윤곽을 받는다', ({ Given, When, Then }) => {
    const clock = manualClock();
    const got: string[][] = [[], []];
    let computed = 0;
    Given('한 장면을 보는 대기 그림 두 벌', () => {
      const scene = createScene(seeded(1));
      const source = createFrameSource((ms) => {
        computed++;
        return pathsAt(scene, ms / 1000);
      }, clock);
      source.subscribe((f) => got[0]?.push(f.join()));
      source.subscribe((f) => got[1]?.push(f.join()));
    });
    When('한 프레임이 지나면', () => clock.run(16));
    Then('두 벌은 같은 윤곽을 받고 윤곽 계산은 한 번뿐이다', () => {
      expect(got[0]).toEqual(got[1]);
      expect(got[0]).toHaveLength(1);
      expect(computed).toBe(1);
    });
  });

  Scenario('윤곽은 끊김 없이 변하고 구슬 밖으로 나가지 않는다', ({ Given, When, Then }) => {
    let scene: Scene;
    let maxStep = 0;
    let maxRadius = 0;
    Given('한 장면', () => {
      scene = createScene(seeded(2));
    });
    When('1분 동안 한 프레임씩 윤곽을 재면', () => {
      const frames = Array.from({ length: 3600 }, (_, i) => pointsAt(scene, i / 60).flat());
      for (const [i, pts] of frames.entries())
        for (const [k, [x, y]] of pts.entries()) {
          maxRadius = Math.max(maxRadius, Math.hypot(x, y));
          const [px, py] = frames[i - 1]?.[k] ?? [x, y];
          maxStep = Math.max(maxStep, Math.hypot(x - px, y - py));
        }
    });
    Then('한 프레임 사이 이동은 작고 모든 점이 구슬 안에 있다', () => {
      expect(maxStep).toBeLessThan(0.01);
      expect(maxRadius).toBeLessThan(1);
    });
  });

  Scenario('불러올 때마다 다른 모양으로 시작한다', ({ Given, When, Then }) => {
    let a: Scene;
    let b: Scene;
    Given('서로 다른 씨앗으로 만든 두 장면', () => {
      a = createScene(seeded(3));
      b = createScene(seeded(4));
    });
    let same = true;
    When('같은 시각의 윤곽을 비교하면', () => {
      same = pathsAt(a, 0).join() === pathsAt(b, 0).join();
    });
    Then('둘은 다르다', () => expect(same).toBe(false));
  });

  Scenario('보는 그림이 없으면 프레임 루프도 멈춘다', ({ Given, When, Then }) => {
    const clock = manualClock();
    let off = () => {};
    Given('대기 그림 하나가 프레임을 받는 중', () => {
      off = createFrameSource(() => 0, clock).subscribe(() => {});
      clock.run(16);
      expect(clock.pending()).toBe(1);
    });
    When('그 그림이 사라지면', () => off());
    Then('예약된 프레임이 없다', () => expect(clock.pending()).toBe(0));
  });

  const sampleTiles = (ratio: string, axis: string): readonly [Box, Box] => {
    if (axis === 'y') {
      return [
        { left: 0, top: 0, width: 400, height: 100 },
        { left: 0, top: 112, width: 400, height: 300 },
      ];
    }
    const h = ratio === '3:4' ? 260 : 194;
    return [
      { left: 0, top: 0, width: 194, height: h },
      { left: 206, top: 0, width: 194, height: h },
    ];
  };

  ScenarioOutline(
    'ui_006_split_seam 대기 상태에서 두 창은 비율과 축에 무관하게 대기 사각형 전체로 겹친다',
    ({ Given, When, Then }, variables) => {
      let tiles: readonly [Box, Box];
      let geom: ReturnType<typeof stageGeometry>;
      Given('폭 400 무대의 "<비율>" "<축>" 배치', () => {
        tiles = sampleTiles(variables.비율, variables.축);
      });
      When('대기 상태의 무대 기하를 계산하면', () => {
        geom = stageGeometry(400, tiles, false, '26px');
      });
      Then('두 창은 모두 대기 사각형 전체로 같고 이음선이 없다', () => {
        const expected = windowOf({ left: 0, top: 0, width: 400, height: 400 * IDLE_RATIO }, 400, geom.layerH, '26px');
        expect(geom.clips[0]).toBe(expected);
        expect(geom.clips[1]).toBe(expected);
      });
    },
  );

  ScenarioOutline('대기 무대는 옆 열 높이까지 늘고 그보다 줄지는 않는다', ({ Given, When, Then }, variables) => {
    let tiles: readonly [Box, Box];
    let geom: ReturnType<typeof stageGeometry>;
    Given('폭 400 무대의 "1:1" "x" 배치', () => {
      tiles = sampleTiles('1:1', 'x');
    });
    When('옆 열 높이 <옆> 에 맞춰 대기 무대 기하를 계산하면', () => {
      geom = stageGeometry(400, tiles, false, '26px', Number(variables.옆));
    });
    Then('대기 높이는 <높이> 이다', () => expect(geom.idleH).toBe(Number(variables.높이)));
  });

  Scenario('실행 상태에서 두 창은 각 칸 상자로 잘린다', ({ Given, When, Then }) => {
    let tiles: readonly [Box, Box];
    let geom: ReturnType<typeof stageGeometry>;
    Given('폭 400 무대의 "1:1" "x" 배치', () => {
      tiles = sampleTiles('1:1', 'x');
    });
    When('실행 상태의 무대 기하를 계산하면', () => {
      geom = stageGeometry(400, tiles, true, '26px');
    });
    Then('두 창은 서로 다르고 아래 여백 보정은 0이다', () => {
      expect(geom.clips[0]).not.toBe(geom.clips[1]);
      expect(geom.marginBottom).toBe(0);
    });
  });
});
