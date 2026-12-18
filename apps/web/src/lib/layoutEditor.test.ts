import type { PlacementDto, WorkflowDetailDto } from '@bitten/contracts';
import { describe, expect, it, vi } from 'vitest';
import { effectScope, ref } from 'vue';
import { type LayoutPort, useLayoutEditor } from './layoutEditor';

const makeWorkflow = (): WorkflowDetailDto =>
  ({
    id: 'wf-1',
    name: 'test',
    modified: 100,
    layout: {
      nodes: [
        { id: '1', type: 'CLIPTextEncode', title: 'Prompt', x: 10, y: 20, w: 200, h: 100, inputs: [], outputs: [] },
      ],
      edges: [],
      groups: [],
    },
  }) as unknown as WorkflowDetailDto;

const makeKey = (opts: { key: string; shiftKey?: boolean; ctrlKey?: boolean; metaKey?: boolean; repeat?: boolean }) => {
  let prevented = false;
  const event = {
    key: opts.key,
    shiftKey: opts.shiftKey ?? false,
    ctrlKey: opts.ctrlKey ?? false,
    metaKey: opts.metaKey ?? false,
    repeat: opts.repeat ?? false,
    preventDefault: () => {
      prevented = true;
    },
  } as unknown as KeyboardEvent;
  return { event, prevented: () => prevented };
};

function setupEditor(overrides: Partial<LayoutPort> = {}, getDefaults: () => Record<string, unknown> = () => ({})) {
  const workflow = ref(makeWorkflow());
  const focus = ref('1');
  const port: LayoutPort = {
    arrange: vi.fn(async () => undefined),
    save: vi.fn(async () => workflow.value),
    reload: vi.fn(async () => undefined),
    ...overrides,
  };
  const scope = effectScope();
  const editor = scope.run(() => useLayoutEditor(workflow, focus, port, getDefaults));
  if (!editor) throw new Error('expected editor');
  return { editor, port, workflow, focus, stop: () => scope.stop() };
}

describe('wf_003_layout_editor', () => {
  it('wf_003_arrange_updates_draft_and_fitTick_when_placement_returned', async () => {
    const placement: PlacementDto = { nodes: { '1': [50, 60] }, groups: [] };
    const { editor, port, stop } = setupEditor({ arrange: vi.fn(async () => placement) });

    await editor.arrange();
    expect(port.arrange).toHaveBeenCalledWith('wf-1');
    expect(editor.fitTick.value).toBe(1);
    expect(editor.dirty.value).toBe(true);

    // When arrange returns undefined, fitTick does not increment
    vi.mocked(port.arrange).mockResolvedValueOnce(undefined);
    await editor.arrange();
    expect(editor.fitTick.value).toBe(1);
    stop();
  });

  it('wf_003_save_handles_success_and_failure_and_defaults', async () => {
    const { editor, port, stop } = setupEditor({}, () => ({ '1.text': 'hello' }));
    editor.editing.value = true;
    expect(editor.dirty.value).toBe(true);
    expect(editor.pending()).toBe(true);

    await editor.save();
    expect(port.save).toHaveBeenCalledWith(
      'wf-1',
      expect.objectContaining({ modified: 100, values: { '1.text': 'hello' } }),
    );
    expect(editor.editing.value).toBe(false);
    expect(editor.failed.value).toBe(false);

    // Save failure sets failed=true and keeps editing=true
    editor.editing.value = true;
    vi.mocked(port.save).mockResolvedValueOnce(undefined);
    await editor.save();
    expect(editor.failed.value).toBe(true);
    expect(editor.editing.value).toBe(true);

    // Reopen clears failed and calls reload
    await editor.reopen();
    expect(editor.failed.value).toBe(false);
    expect(port.reload).toHaveBeenCalledWith('wf-1');
    stop();
  });

  it('wf_003_keyboard_nudge_undo_redo_and_escape', () => {
    const { editor, focus, stop } = setupEditor();

    // Ignored when not editing
    const ignored = makeKey({ key: 'ArrowRight' });
    editor.key(ignored.event);
    expect(ignored.prevented()).toBe(false);

    editor.editing.value = true;

    // ArrowRight nudges by 1, Shift+ArrowDown nudges by 10
    const right = makeKey({ key: 'ArrowRight' });
    editor.key(right.event);
    expect(right.prevented()).toBe(true);
    expect(editor.draft.view.value?.nodes[0]?.x).toBe(11);

    const shiftDown = makeKey({ key: 'ArrowDown', shiftKey: true, repeat: true });
    editor.key(shiftDown.event);
    expect(shiftDown.prevented()).toBe(true);
    expect(editor.draft.view.value?.nodes[0]?.y).toBe(30);

    // Ctrl+Z undoes, Meta+Shift+Z and Ctrl+Y redo
    const undo = makeKey({ key: 'z', ctrlKey: true });
    editor.key(undo.event);
    expect(undo.prevented()).toBe(true);

    const redoShift = makeKey({ key: 'z', metaKey: true, shiftKey: true });
    editor.key(redoShift.event);
    expect(redoShift.prevented()).toBe(true);

    const redoY = makeKey({ key: 'y', ctrlKey: true });
    editor.key(redoY.event);
    expect(redoY.prevented()).toBe(true);

    // Unfocused node does not preventDefault on arrow key
    focus.value = 'missing';
    const noNode = makeKey({ key: 'ArrowLeft' });
    editor.key(noNode.event);
    expect(noNode.prevented()).toBe(false);

    // Escape cancels editing and discards draft
    const esc = makeKey({ key: 'Escape' });
    editor.key(esc.event);
    expect(esc.prevented()).toBe(true);
    expect(editor.editing.value).toBe(false);
    expect(editor.dirty.value).toBe(false);

    stop();
  });
});
