import { ERROR_CODES } from '@bitten/contracts';
import { ko } from '@bitten/ui';
import { describe, expect, it } from 'vitest';
import { errorCopy, tError } from './errors';

describe('error copy', () => {
  it('gal_001_maps_every_error_code_to_copy', () => {
    for (const code of ERROR_CODES) expect(tError({ code })).toBe(ko[errorCopy[code]]);
  });
});
