// ComfyUI UI 워크플로(0.4) 파일 모양.
export interface UiInput {
  name: string;
  localized_name: string;
  type: string;
  link: number | null;
  shape?: number;
  widget?: { name: string };
}
interface UiOutput {
  name: string;
  localized_name: string;
  type: string;
  links: number[];
}
export interface UiNode {
  id: number;
  type: string;
  title: string;
  pos: [number, number];
  size: [number, number];
  flags: Record<string, never>;
  order: number;
  mode: 0;
  inputs: UiInput[];
  outputs: UiOutput[];
  properties: Record<string, unknown>;
  widgets_values: unknown[];
}
export interface Group {
  id: number;
  title: string;
  bounding: [number, number, number, number];
  color: string;
  flags: Record<string, never>;
}
export interface SubLink {
  id: number;
  origin_id: number;
  origin_slot: number;
  target_id: number;
  target_slot: number;
  type: string;
}
export interface Port {
  id: string;
  name: string;
  type: string;
  linkIds: number[];
  localized_name: string;
}
export interface Subgraph {
  id: string;
  version: 1;
  state: { lastGroupId: number; lastNodeId: number; lastLinkId: number; lastRerouteId: 0 };
  revision: 0;
  config: Record<string, never>;
  name: string;
  inputNode: { id: -10; bounding: [number, number, number, number] };
  outputNode: { id: -20; bounding: [number, number, number, number] };
  inputs: Port[];
  outputs: Port[];
  widgets: [];
  nodes: UiNode[];
  groups: Group[];
  links: SubLink[];
  extra: Record<string, never>;
}
export interface Workflow {
  last_node_id: number;
  last_link_id: number;
  nodes: UiNode[];
  links: [number, number, number, number, number, string][];
  groups: Group[];
  config: Record<string, never>;
  extra: { ds: { scale: number; offset: [number, number] } };
  version: 0.4;
  definitions?: { subgraphs: Subgraph[] };
}
