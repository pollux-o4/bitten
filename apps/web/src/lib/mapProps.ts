import type { WorkflowLayoutDto } from '@bitten/contracts';
import type { MapRow } from './workflowLibrary';

/** 지도(WorkflowMap)와 그 그림(MapScene)이 같이 받는 그래프 자료(SSoT). */
export interface MapGraphProps {
  layout: WorkflowLayoutDto;
  /** 노드별 위젯 줄(mapRows). */
  rows: ReadonlyMap<string, readonly MapRow[]>;
  /** 바꿀 수 있는 값이 있는 노드: 제목 점을 강조색으로, 누르면 select. */
  editable: ReadonlySet<string>;
  /** 들어갈 수 있는 서브그래프 컨테이너(키 = 노드 id). */
  enterable: Readonly<Record<string, unknown>>;
  /** 노드 id → 보일 이름(작성자 제목 → 용어집 한국어 이름 → 원래 이름). */
  labels: ReadonlyMap<string, string>;
  /** 노드 id → 한 줄 설명(가리키면 보임). */
  descs: ReadonlyMap<string, string>;
}
