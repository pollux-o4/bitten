import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { ApiGraph } from './graph.ts';
import { indexModelFiles, type ModelLinks, readinessOf, relinkGraph } from './model-link.ts';
import { incomingIndex, MODEL_FILE, negativeNodes, promptFeeders, requestedPrompt, roleOf } from './option-role.ts';
import { runTextsOnPrompt, usedPromptOf, withPromptProbes } from './prompt-probe.ts';
import { memberEditable, memberValues, withoutDiskOutputs } from './share.ts';
import { isApiGraph } from './workflow-file.ts';

// git log --grep='^fix' 파레토 상위 도메인 순수 함수 속성 테스트(15개).
const MODEL_EXT = fc.constantFrom('safetensors', 'sft', 'ckpt', 'pt', 'pt2', 'pth', 'bin', 'pkl', 'gguf');
const modelFile = fc.tuple(fc.stringMatching(/^[a-z0-9_-]{1,10}$/), MODEL_EXT).map(([stem, ext]) => `${stem}.${ext}`);

const nodeId = fc.stringMatching(/^[1-9][0-9]?$/);
const inputName = fc.constantFrom(
  'text',
  'prompt',
  'positive',
  'negative',
  'negative_prompt',
  'model',
  'seed',
  'steps',
);
const classType = fc.constantFrom(
  'CLIPTextEncode',
  'KSampler',
  'CheckpointLoaderSimple',
  'SaveImage',
  'PreviewImage',
  'PreviewAny',
  'SaveAudio',
  'SaveAudioMP3',
  'PreviewAudio',
);

const apiGraphArb: fc.Arbitrary<ApiGraph> = fc
  .array(
    fc.record({
      id: nodeId,
      class_type: classType,
      inputs: fc.dictionary(inputName, fc.oneof(fc.string({ maxLength: 24 }), fc.integer(), modelFile), { maxKeys: 4 }),
    }),
    { minLength: 1, maxLength: 6 },
  )
  .map((nodes) => {
    const ids = nodes.map((n) => n.id);
    const out: Record<string, ApiGraph[string]> = {};
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (!n) continue;
      const inputs: Record<string, unknown> = { ...n.inputs };
      if (i > 0) {
        const prev = ids[i - 1];
        if (prev) inputs.text = [prev, 0];
      }
      out[n.id] = { class_type: n.class_type, inputs };
    }
    return out;
  });

describe('wf_002_prop_option_role', () => {
  it('wf_002_prop_role_of_image_wins 이미지 입력은 항상 image 역할이다', () => {
    fc.assert(
      fc.property(
        fc.string(),
        inputName,
        fc.anything(),
        fc.boolean(),
        fc.boolean(),
        fc.boolean(),
        (type, input, value, combo, negative, feedsPrompt) => {
          expect(roleOf({ kind: 'image', type, input, value, combo, negative, feedsPrompt })).toBe('image');
        },
      ),
    );
  });

  it('wf_002_prop_role_of_model_file_not_negative 모델 파일명은 negative로 분류되지 않는다', () => {
    fc.assert(
      fc.property(modelFile, fc.string(), fc.boolean(), fc.boolean(), (file, type, combo, feedsPrompt) => {
        const role = roleOf({
          kind: 'text',
          type,
          input: 'ckpt_name',
          value: file,
          combo,
          negative: true,
          feedsPrompt,
        });
        expect(role).not.toBe('negative');
      }),
    );
  });

  it('wf_002_prop_prompt_feeders_only_roots 프롬프트 출처는 들어오는 연결이 없는 노드뿐이다', () => {
    fc.assert(
      fc.property(apiGraphArb, (graph) => {
        const index = incomingIndex(graph);
        for (const id of promptFeeders(graph)) {
          expect(index.has(id)).toBe(false);
        }
      }),
    );
  });

  it('wf_002_prop_negative_nodes_subset 부정 노드는 그래프 노드 ID의 부분집합이다', () => {
    fc.assert(
      fc.property(apiGraphArb, (graph) => {
        const ids = new Set(Object.keys(graph));
        for (const id of negativeNodes(graph)) {
          expect(ids.has(id)).toBe(true);
        }
        expect(negativeNodes({}).size).toBe(0);
      }),
    );
  });

  it('wf_002_prop_requested_prompt_never_model_file 요청 프롬프트는 모델 파일명을 반환하지 않는다', () => {
    fc.assert(
      fc.property(apiGraphArb, (graph) => {
        const prompt = requestedPrompt(graph);
        if (prompt !== '') expect(MODEL_FILE.test(prompt)).toBe(false);
      }),
    );
  });
});

describe('wf_002_prop_model_link', () => {
  it('wf_002_prop_readiness_priority 원본 > 연결 > 하위 폴더 > 끊김 > 없음 우선순위를 지킨다', () => {
    fc.assert(
      fc.property(
        modelFile,
        fc.array(
          fc.oneof(
            modelFile,
            modelFile.map((f) => `sub/${f}`),
          ),
          { maxLength: 6 },
        ),
        fc.dictionary(modelFile, modelFile, { maxKeys: 4 }),
        (name, fileList, links) => {
          const files = indexModelFiles(fileList);
          const result = readinessOf(name, files, links);
          if (files.has(name)) {
            expect(result).toEqual({ state: 'present' });
          } else if (Object.hasOwn(links, name) && files.has(links[name] ?? '')) {
            expect(result).toEqual({ state: 'linked', file: links[name] });
          } else if (files.nested(name) !== undefined) {
            expect(result).toEqual({ state: 'found', file: files.nested(name) });
          } else if (Object.hasOwn(links, name)) {
            expect(result).toEqual({ state: 'broken', file: links[name] });
          } else {
            expect(result).toEqual({ state: 'missing' });
          }
        },
      ),
    );
  });

  it('wf_002_prop_readiness_prototype_safe 프로토타입 키는 연결로 오염되지 않는다', () => {
    fc.assert(
      fc.property(fc.constantFrom('constructor', 'toString', 'valueOf', '__proto__', 'hasOwnProperty'), (key) => {
        const result = readinessOf(key, indexModelFiles([]), {} as ModelLinks);
        expect(result).toEqual({ state: 'missing' });
      }),
    );
  });

  it('wf_002_prop_relink_graph_idempotent 비순환 모델 연결의 relinkGraph는 멱등이다', () => {
    fc.assert(
      fc.property(fc.array(modelFile, { minLength: 1, maxLength: 4 }), (names) => {
        const links: Record<string, string> = {};
        for (const n of names) links[n] = `linked/${n}`;
        const graph: ApiGraph = {
          '1': { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: names[0] } },
        };
        const once = relinkGraph(graph, links);
        const twice = relinkGraph(once, links);
        expect(twice).toEqual(once);
      }),
    );
  });
});

describe('wf_002_prop_workflow_file', () => {
  it('wf_002_prop_is_api_graph_rejects_primitives 원시값·배열·빈 객체는 API 그래프가 아니다', () => {
    fc.assert(
      fc.property(
        fc.oneof(
          fc.constant(null),
          fc.constant(undefined),
          fc.boolean(),
          fc.integer(),
          fc.string(),
          fc.array(fc.anything()),
          fc.constant({}),
        ),
        (v) => {
          expect(isApiGraph(v)).toBe(false);
        },
      ),
    );
  });
});

describe('gen_001_prop_prompt_probe', () => {
  it('gen_001_prop_with_prompt_probes_idempotent 탐침 부착은 멱등이다', () => {
    fc.assert(
      fc.property(apiGraphArb, (graph) => {
        const once = withPromptProbes(graph);
        const twice = withPromptProbes(once);
        expect(twice).toEqual(once);
      }),
    );
  });

  it('gen_001_prop_used_prompt_differs_from_requested 실제 프롬프트가 남으면 요청과 공백 제거 후 다르다', () => {
    fc.assert(
      fc.property(
        fc.array(fc.string({ maxLength: 20 }), { maxLength: 5 }),
        fc.string({ maxLength: 20 }),
        (texts, req) => {
          const used = usedPromptOf(texts, req);
          if (used !== undefined) {
            expect(used.length).toBeGreaterThan(0);
            expect(used).not.toBe(req.trim());
          }
        },
      ),
    );
  });

  it('gen_001_prop_run_texts_on_prompt_excludes_negative 부정 선만의 글은 탐침 없는 선 글에서 제외된다', () => {
    fc.assert(
      fc.property(fc.string({ minLength: 1, maxLength: 20 }), (text) => {
        const graph: ApiGraph = {
          '1': { class_type: 'PreviewAny', inputs: {} },
          '2': { class_type: 'KSampler', inputs: { negative: ['1', 0] } },
        };
        expect(runTextsOnPrompt(graph, { '1': [text] })).toEqual([]);
      }),
    );
  });
});

describe('share_001_prop_share', () => {
  const optionArb = fc.record({
    key: fc.stringMatching(/^[a-z0-9_]{1,8}$/),
    kind: fc.constantFrom<'text' | 'number' | 'boolean' | 'image'>('text', 'number', 'boolean', 'image'),
  });

  it('share_001_prop_member_editable_excludes_images 편집 가능 옵션은 이미지를 제외하고 공개 키만 포함한다', () => {
    fc.assert(
      fc.property(
        fc.array(optionArb, { maxLength: 8 }),
        fc.array(fc.stringMatching(/^[a-z0-9_]{1,8}$/), { maxLength: 8 }),
        (options, keys) => {
          const open = new Set(keys);
          const result = memberEditable(options, keys);
          for (const o of result) {
            expect(o.kind).not.toBe('image');
            expect(open.has(o.key)).toBe(true);
          }
        },
      ),
    );
  });

  it('share_001_prop_member_values_rejects_unexposed 공개되지 않은 키가 있으면 정확히 그 키 목록으로 거절한다', () => {
    fc.assert(
      fc.property(
        fc.array(fc.stringMatching(/^[a-z]{1,6}$/), { maxLength: 6 }),
        fc.dictionary(fc.stringMatching(/^[a-z]{1,6}$/), fc.string({ maxLength: 8 }), { maxKeys: 6 }),
        (exposed, sent) => {
          const open = new Set(exposed);
          const expectedRejected = Object.keys(sent).filter((k) => !open.has(k));
          const result = memberValues({ exposed, values: {} }, sent);
          if (expectedRejected.length > 0) {
            expect(result).toEqual({ rejected: expectedRejected });
          } else {
            expect(result).toEqual({ ok: sent });
          }
        },
      ),
    );
  });
});

describe('share_008_prop_without_disk_outputs', () => {
  it('share_008_prop_without_disk_outputs_idempotent 디스크 출력 제거는 멱등이다', () => {
    fc.assert(
      fc.property(apiGraphArb, (graph) => {
        const once = withoutDiskOutputs(graph);
        const twice = withoutDiskOutputs(once);
        expect(twice).toEqual(once);
      }),
    );
  });
});
