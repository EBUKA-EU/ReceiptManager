import { describe, expect, it } from 'vitest';
import {
  buildIlikeSearchFilter,
  escapeLikePattern,
  quotePostgrestValue,
} from '@/lib/security/postgrest-filter';

describe('buildIlikeSearchFilter', () => {
  it('builds a contains search across columns', () => {
    expect(buildIlikeSearchFilter(['merchant_name', 'category'], 'coffee')).toBe(
      'merchant_name.ilike."%coffee%",category.ilike."%coffee%"'
    );
  });

  it('keeps commas and brackets inside one quoted value', () => {
    // Unquoted, "x,id.neq.null" would have added a second condition.
    expect(buildIlikeSearchFilter(['name'], 'Smith, John (x),id.neq.null')).toBe(
      'name.ilike."%Smith, John (x),id.neq.null%"'
    );
  });

  it('escapes quotes so the value cannot end early', () => {
    expect(buildIlikeSearchFilter(['name'], 'a"),id.eq.1')).toBe('name.ilike."%a\\"),id.eq.1%"');
  });
});

describe('escapeLikePattern', () => {
  it('makes LIKE wildcards match themselves', () => {
    expect(escapeLikePattern('50%_off\\')).toBe('50\\%\\_off\\\\');
  });
});

describe('quotePostgrestValue', () => {
  it('escapes backslashes and double quotes', () => {
    expect(quotePostgrestValue('a\\b"c')).toBe('"a\\\\b\\"c"');
  });
});
