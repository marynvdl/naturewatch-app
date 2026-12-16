import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import AdminCorrections from '@/components/AdminCorrections.vue';
import FeatureCard from '@/components/FeatureCard.vue';
import { loadCorrections } from '@/corrections/api';
import {
  loadDamEdits,
  reviewDamEdit,
  type StoredDamEdit,
} from '@/corrections/damEdits';
import useAuthStore from '@/store/AuthStore';
import useDamEditsStore from '@/store/DamEditsStore';

vi.mock('@/corrections/api', async importOriginal => ({
  ...(await importOriginal<typeof import('@/corrections/api')>()),
  loadCorrections: vi.fn(),
}));
vi.mock('@/corrections/damEdits', async importOriginal => ({
  ...(await importOriginal<typeof import('@/corrections/damEdits')>()),
  loadDamEdits: vi.fn(),
  reviewDamEdit: vi.fn(),
  loadApprovedDamEdits: vi.fn(async () => []),
}));

const edit: StoredDamEdit = {
  id: 'a',
  damId: 'gdw:30308',
  name: 'Barrage Inga II',
  field: 'since',
  value: '1982',
  oldValue: '1977',
  sourceUrl: 'https://en.wikipedia.org/wiki/Inga_dams',
  note: null,
  lon: 13.6,
  lat: -5.5,
  status: 'submitted',
  reviewNote: null,
  createdAt: '2026-12-16T10:00:00Z',
  reviewedAt: null,
};

/** Mount the Corrections list and open Dams. */
async function openDams() {
  const wrapper = mount(AdminCorrections);
  await flushPromises();
  const press = async (text: string) => {
    await wrapper
      .findAll('button')
      .find(item => item.text() === text)!
      .trigger('click');
    await flushPromises();
  };
  await press('Dams');
  return { wrapper, press };
}

describe('the Dams list in Corrections', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.mocked(loadCorrections)
      .mockReset()
      .mockResolvedValue({ status: 'ok', corrections: [], total: 0 });
    vi.mocked(loadDamEdits)
      .mockReset()
      .mockResolvedValue({ status: 'ok', edits: [edit], total: 1 });
    vi.mocked(reviewDamEdit).mockReset().mockResolvedValue(null);
  });

  it('starts on Areas and switches to Dams', async () => {
    const wrapper = mount(AdminCorrections);
    await flushPromises();
    expect(wrapper.text()).toContain('No correction is submitted.');
    expect(loadDamEdits).not.toHaveBeenCalled();
    const { wrapper: dams } = await openDams();
    expect(dams.text()).toContain('1 submitted dam edit');
    expect(dams.text()).toContain('Barrage Inga II');
    expect(dams.text()).toContain('Year built: 1977 → 1982');
  });

  it('approves the chosen edit with a note, then reads again', async () => {
    const { wrapper, press } = await openDams();
    await wrapper.get('.correction-summary').trigger('click');
    expect(useDamEditsStore().chosen?.id).toBe('a');
    expect(wrapper.get('a').text()).toBe('en.wikipedia.org');
    await wrapper.get('textarea').setValue('Checked');
    await press('Approve');
    expect(reviewDamEdit).toHaveBeenCalledWith('a', 'approved', 'Checked');
    expect(useDamEditsStore().version).toBe(1);
    expect(loadDamEdits).toHaveBeenCalledTimes(2);
  });

  it('sets an approved edit back, and shows a failure', async () => {
    vi.mocked(loadDamEdits).mockResolvedValue({
      status: 'ok',
      edits: [{ ...edit, status: 'approved', reviewNote: 'Checked' }],
      total: 1,
    });
    const { wrapper, press } = await openDams();
    await press('Approved');
    await wrapper.get('.correction-summary').trigger('click');
    vi.mocked(reviewDamEdit).mockResolvedValueOnce('down');
    await press('Back to submitted');
    expect(reviewDamEdit).toHaveBeenCalledWith('a', 'submitted', null);
    expect(wrapper.get('[role="alert"]').text()).toBe('down');
  });
});

describe('the Edit button on a card', () => {
  it('shows only for an admin in Edit mode, on a dam', async () => {
    setActivePinia(createPinia());
    const dam = {
      damId: 'gdw:7',
      name: null,
      since: null,
      barrier: 'full',
      lon: 1,
      lat: 2,
    };
    const card = {
      base: 'Dams',
      group: 'dam',
      title: 'Unnamed dam',
      rows: [],
      osmUrl: null,
      x: 0,
      y: 0,
    };
    const wrapper = mount(FeatureCard, { props: { card: { ...card, dam } } });
    const shown = () => wrapper.find('.feature-card-edit').exists();
    const auth = useAuthStore();
    expect(shown()).toBe(false);
    auth.isAdmin = true;
    await flushPromises();
    expect(shown()).toBe(false);
    auth.editMode = true;
    await flushPromises();
    expect(shown()).toBe(true);
    await wrapper.get('.feature-card-edit').trigger('click');
    expect(wrapper.emitted('edit')).toEqual([[dam]]);
    await wrapper.setProps({ card });
    expect(shown()).toBe(false);
  });
});
