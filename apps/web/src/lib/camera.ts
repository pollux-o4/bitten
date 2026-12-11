// 그래프 지도의 카메라: 지금 보는 상자(view)와 배율, 맞추기·확대·따라가기. DOM·손짓을 모른다(손짓은 mapGestures).
import { computed, type Ref, reactive } from 'vue';
import { type Box, centerOf, holds, type Pt, type Size } from './box';
import { entryUnit, fitView, frameAt, freeArea, type Insets, seenIn, zoomAt } from './viewport';

const STEP = 1.25;
/** 상자를 보여 줄 때 빈 자리의 이만큼까지만 채운다(테두리에 붙지 않게). */
const SHOW_FILL = 0.8;

export interface CameraOptions {
  /** 지도를 덮는 떠 있는 면(호출할 때 읽는다). */
  insets: () => Insets;
  /** 처음·자동 맞춤의 배율 하한(1 = 100%). 큰 그래프도 읽고 누를 수 있게 full에서 멈추되, 첫 상자가 더 넓으면 다 보일 때까지 least까지 줄인다. 맞춤 단추는 전체를 보여 준다. */
  minScale: { full: number; least: number };
  /** 그 배율에 걸려 다 담지 못할 때 먼저 보일 상자(그래프 좌표). */
  start: () => Box | undefined;
  /** 카메라가 한 번에 옮겨 가기 직전(진행 중인 움직임을 끊는다). */
  onJump: () => void;
}
export type Camera = ReturnType<typeof useCamera>;

export function useCamera(bounds: Ref<Box>, opts: CameraOptions) {
  const view = reactive<Box>({ x: 0, y: 0, w: 1, h: 1 });
  /** 칸의 화면 크기(px). */
  const size = reactive<Size>({ w: 0, h: 0 });
  /** 화면 1px당 그래프 단위. 옮기기만 하면 그대로다(배율에 기대는 그리기가 다시 돌지 않는다). */
  const unit = computed(() => view.w / (size.w || 1));
  /** 확대율(%): 그래프 1단위 = 화면 1px이 100%. */
  const percent = computed(() => Math.round(100 / unit.value));
  /**
   * 맞춘 그대로인가(사람이 아직 옮기거나 확대하지 않음). 칸 크기가 바뀌면 맞춘 상태일 때만 다시 맞추고,
   * 아니면 배율과 보던 가운데를 지킨다(주소 막대·회전·패널 열고 닫기에 화면이 튀지 않게).
   */
  let fitted = true;
  /** 맞춤 단추로 전체를 본 상태(자동 다시 맞춤도 전체로). */
  let whole = false;

  const area = () => freeArea(size, opts.insets());
  /** 덮이지 않은 자리에 보이는 그래프 상자. */
  const visible = () => seenIn(view, unit.value, area());
  /** 확대 단추·따라가기의 고정점. */
  const middle = () => centerOf(visible());

  function fit(all = false) {
    opts.onJump();
    whole = all;
    const start = opts.start();
    const room = area();
    const maxUnit = entryUnit(start?.w ?? 0, room.w, opts.minScale);
    Object.assign(view, fitView(bounds.value, size, room, whole ? {} : { maxUnit, start }));
    fitted = true;
  }
  /** 가리는 면의 크기가 바뀌었을 때: 사람이 아직 손대지 않았으면 다시 맞춘다. */
  const refit = () => fitted && fit(whole);

  /** 새 칸 크기(px). */
  function resize(w: number, h: number) {
    if (w === size.w && h === size.h) return;
    const [p, k, first] = [middle(), unit.value, !size.w];
    Object.assign(size, { w, h });
    if (fitted || first) fit(whole);
    else Object.assign(view, frameAt(p, k, size, area()));
  }

  /** 화면 px만큼 옮긴다. */
  function pan(dx: number, dy: number) {
    const k = unit.value;
    view.x -= dx * k;
    view.y -= dy * k;
    fitted = false;
  }
  /** c(그래프 좌표)를 고정점으로 보이는 폭을 factor배. */
  function zoom(factor: number, c: Pt) {
    const min = Math.min(200, size.w * 0.25 || 200);
    Object.assign(view, zoomAt(view, factor, c.x, c.y, min, Math.max(bounds.value.w, view.w) * 3));
    fitted = false;
  }
  /** 그래프 점을 빈 자리 가운데로(미니맵 누르기·노드 따라가기). */
  function centerAt(p: Pt) {
    opts.onJump();
    const { x, y } = frameAt(p, unit.value, size, area());
    Object.assign(view, { x, y });
    fitted = false;
  }
  /** 상자를 가운데로. 넘치면 들어갈 만큼만 줄인다(지금보다 크게 확대하지는 않는다). */
  function show(b: Box) {
    const v = visible();
    const over = Math.max(b.w / v.w, b.h / v.h) / SHOW_FILL;
    if (over > 1) zoom(over, middle());
    centerAt(centerOf(b));
  }
  /** 이미 다 보이면 그대로 두고, 가려졌을 때만 보여 준다(시트가 올라와 고른 노드를 덮을 때). */
  const reveal = (b: Box) => {
    if (!holds(visible(), b)) show(b);
  };

  return {
    view,
    size,
    unit,
    percent,
    visible,
    fit: () => fit(),
    /** 맞춤 단추·단축키: 배율 하한 없이 전체. */
    fitAll: () => fit(true),
    refit,
    resize,
    pan,
    zoom,
    zoomIn: () => zoom(1 / STEP, middle()),
    zoomOut: () => zoom(STEP, middle()),
    actual: () => zoom(1 / unit.value, middle()),
    centerAt,
    show,
    reveal,
  };
}
