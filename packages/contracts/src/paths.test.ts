import { describe, expect, it } from 'vitest';
import { API, apiPath } from './paths.ts';

describe('API 경로', () => {
  it('host_api_path_encodes_each_param_as_one_segment', () => {
    expect(apiPath(API.workflowRun, { workflowId: 'e:a/b c.json' })).toBe('/api/workflows/e%3Aa%2Fb%20c.json/runs');
    expect(apiPath(API.officialThumb, { id: 'e1', file: 'a.webp' })).toBe('/api/engines/e1/official/thumb/a.webp');
  });
});
