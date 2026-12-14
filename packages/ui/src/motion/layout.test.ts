import { describe, expect, it, vi } from 'vitest';
import { nextTick, ref } from 'vue';
import { useLayoutMorph } from './layout';

describe('useLayoutMorph', () => {
  it('job_002_layout_morph_wraps_change_in_view_transition', async () => {
    const src = ref(false);
    const start = vi.fn((cb: () => Promise<void>) => void cb());
    const shown = useLayoutMorph(src, { startViewTransition: start } as never);
    src.value = true;
    await nextTick();
    expect(start).toHaveBeenCalledOnce();
    expect(shown.value).toBe(true);
  });
  it('job_002_layout_morph_falls_back_without_support', async () => {
    const src = ref(1);
    const shown = useLayoutMorph(src, {} as never);
    src.value = 2;
    await nextTick();
    expect(shown.value).toBe(2);
  });
});
