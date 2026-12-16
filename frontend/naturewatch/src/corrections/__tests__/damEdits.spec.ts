import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { barrierOptions, damValueText } from '../damEdits';
import useDamEditsStore from '@/store/DamEditsStore';

let answer: { data: unknown; error: unknown };
let asked = 0;
vi.mock('@/plugins/supabase', () => ({
  supabaseClient: () => ({
    rpc: async () => {
      asked += 1;
      return answer;
    },
  }),
}));

const edits = [
  { dam_id: 'gdw:7', field: 'since', value: '2020' },
  { dam_id: 'osm:w1', field: 'barrier', value: 'partial' },
];

describe('the words of a dam edit', () => {
  it('uses the words of the dam card', () => {
    expect(barrierOptions().map(option => option.value)).toEqual([
      'full',
      'partial',
      'offstream',
      'unknown',
    ]);
    expect(damValueText('barrier', 'partial')).toBe(
      'Partial: the river flows past'
    );
    expect(damValueText('since', '1982')).toBe('1982');
    expect(damValueText('since', null)).toBe('Not dated');
  });
});

describe('the approved dam edits', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    asked = 0;
    answer = { data: edits, error: null };
  });

  it('reads them once, as years and ids', async () => {
    const store = useDamEditsStore();
    await store.ensure();
    await store.ensure();
    expect(asked).toBe(1);
    expect(store.years).toEqual({ 'gdw:7': 2020 });
    expect([...store.ids]).toEqual(['gdw:7', 'osm:w1']);
  });

  it('keeps what is known after a failure, and tries again', async () => {
    const store = useDamEditsStore();
    answer = { data: null, error: { message: 'down' } };
    await store.ensure();
    expect(store.years).toEqual({});
    answer = { data: edits, error: null };
    await store.ensure();
    answer = { data: null, error: { message: 'down' } };
    await store.changed();
    expect(store.years).toEqual({ 'gdw:7': 2020 });
    expect(store.version).toBe(1);
  });
});
