import type { WorkflowLayoutDto } from '@bitten/contracts';
import type { MapRow } from './workflowLibrary';

export interface MapGraphProps {
  layout: WorkflowLayoutDto;
  rows: ReadonlyMap<string, readonly MapRow[]>;
  editable: ReadonlySet<string>;
  enterable: Readonly<Record<string, unknown>>;
  labels: ReadonlyMap<string, string>;
  descs: ReadonlyMap<string, string>;
}
