import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DOMWrapper,
  flushPromises,
  mount,
  type VueWrapper,
} from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import DamEditForm from '@/components/DamEditForm.vue';
import { submitDamEdit, type DamTarget } from '@/corrections/damEdits';
import useDamEditsStore from '@/store/DamEditsStore';

vi.mock('@/corrections/damEdits', async importOriginal => ({
  ...(await importOriginal<typeof import('@/corrections/damEdits')>()),
  submitDamEdit: vi.fn(),
  loadApprovedDamEdits: vi.fn(async () => []),
}));

const dam: DamTarget = {
  damId: 'gdw:7',
  name: 'Gariep Dam',
  since: 1971,
  barrier: 'full',
  lon: 25.5,
  lat: -30.6,
};
const LINK = 'https://example.org/gariep';
const body = () => new DOMWrapper(document.body);
const button = (text: string) =>
  body()
    .findAll('button')
    .find(item => item.text() === text)!;
const off = (text: string) =>
  (button(text).element as HTMLButtonElement).disabled;
let wrapper: VueWrapper | null = null;

/** Open the form on a dam. */
async function openForm(target = dam) {
  wrapper = mount(DamEditForm, { attachTo: document.body });
  useDamEditsStore().editing = target;
  await flushPromises();
}

/** Fill a field by its name. */
async function fill(name: string, value: string) {
  await body().get(`[name="${name}"]`).setValue(value);
  await flushPromises();
}

describe('DamEditForm', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.mocked(submitDamEdit).mockReset().mockResolvedValue(null);
  });
  afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
  });

  it('asks for a change, and a source for a year', async () => {
    await openForm();
    expect(off('Save and approve')).toBe(true);
    await fill('since', '1970');
    expect(body().text()).toContain('A year needs a source link.');
    await fill('source-url', 'example.org');
    expect(off('Submit for review')).toBe(true);
    await fill('source-url', LINK);
    expect(off('Submit for review')).toBe(false);
    await fill('since', '3000');
    expect(off('Submit for review')).toBe(true);
    await fill('since', '');
    expect(body().text()).toContain('A year cannot be removed.');
  });

  it('takes a note as the reason for a barrier', async () => {
    await openForm();
    await fill('barrier', 'partial');
    expect(off('Save and approve')).toBe(true);
    await fill('note', 'Seen on imagery');
    expect(off('Save and approve')).toBe(false);
  });

  it('submits only what changed, for review', async () => {
    await openForm();
    await fill('since', '1970');
    await fill('source-url', LINK);
    await button('Submit for review').trigger('click');
    await flushPromises();
    expect(vi.mocked(submitDamEdit).mock.calls).toEqual([
      [
        {
          dam,
          field: 'since',
          value: '1970',
          sourceUrl: LINK,
          note: null,
          approve: false,
        },
      ],
    ]);
    expect(useDamEditsStore().editing).toBeNull();
    expect(useDamEditsStore().version).toBe(1);
  });

  it('approves at once, and after a failure sends only the rest', async () => {
    vi.mocked(submitDamEdit)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce('down');
    await openForm();
    await fill('since', '1970');
    await fill('barrier', 'partial');
    await fill('source-url', LINK);
    await body().get('form').trigger('submit');
    await flushPromises();
    expect(body().get('[role="alert"]').text()).toBe('River barrier: down');
    expect(useDamEditsStore().editing).not.toBeNull();
    await body().get('form').trigger('submit');
    await flushPromises();
    const sent = vi.mocked(submitDamEdit).mock.calls.map(([input]) => input);
    expect(sent.map(input => input.field)).toEqual([
      'since',
      'barrier',
      'barrier',
    ]);
    expect(sent.every(input => input.approve)).toBe(true);
    expect(useDamEditsStore().editing).toBeNull();
  });
});
