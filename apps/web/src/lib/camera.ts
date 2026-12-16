import { computed, type Ref, reactive } from 'vue';
import { type Box, centerOf, holds, type Pt, type Size } from './box';
import { entryUnit, fitView, frameAt, freeArea, type Insets, seenIn, zoomAt } from './viewport';

const STEP = 1.25;
/** 상자를 보여 줄 때 테두리에 붙지 않게 남기는 빈 자리 비율. */
const SHOW_FILL = 0.8;

export interface CameraOptions {
  insets: () => Insets;
  /** 처음·자동 맞춤의 배율 하한(full → 첫 상자가 넘치면 least까지 축소). */
  minScale: { full: number; least: number };
  start: () => Box | undefined;
  onJump: () => void;
}
export type Camera = ReturnType<typeof useCamera>;

export function useCamera(bounds: Ref<Box>, opts: CameraOptions) {
  const view = reactive<Box>({ x: 0, y: 0, w: 1, h: 1 });
  const size = reactive<Size>({ w: 0, h: 0 });
  const unit = computed(() => view.w / (size.w || 1));
  const percent = computed(() => Math.round(100 / unit.value));
  /** 사용자가 조작하기 전까지 true; 리사이즈 시 배율·중심 유지 여부 결정. */
  let fitted = true;
  let whole = false;

  const area = () => freeArea(size, opts.insets());
  const visible = () => seenIn(view, unit.value, area());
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
  const refit = () => fitted && fit(whole);

  function resize(w: number, h: number) {
    if (w === size.w && h === size.h) return;
    const [p, k, first] = [middle(), unit.value, !size.w];
    Object.assign(size, { w, h });
    if (fitted || first) fit(whole);
    else Object.assign(view, frameAt(p, k, size, area()));
  }

  function pan(dx: number, dy: number) {
    const k = unit.value;
    view.x -= dx * k;
    view.y -= dy * k;
    fitted = false;
  }
  function zoom(factor: number, c: Pt) {
    const min = Math.min(200, size.w * 0.25 || 200);
    Object.assign(view, zoomAt(view, factor, c.x, c.y, min, Math.max(bounds.value.w, view.w) * 3));
    fitted = false;
  }
  function centerAt(p: Pt) {
    opts.onJump();
    const { x, y } = frameAt(p, unit.value, size, area());
    Object.assign(view, { x, y });
    fitted = false;
  }
  function show(b: Box) {
    const v = visible();
    const over = Math.max(b.w / v.w, b.h / v.h) / SHOW_FILL;
    if (over > 1) zoom(over, middle());
    centerAt(centerOf(b));
  }
  /** 이미 다 보이면 그대로 두고, 가려졌을 때만 보여 준다. */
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
