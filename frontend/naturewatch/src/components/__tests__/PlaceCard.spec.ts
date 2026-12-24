import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import PlaceCard from '@/components/PlaceCard.vue';

vi.mock('@/places/stats', async importOriginal => ({
  ...(await importOriginal<typeof import('@/places/stats')>()),
  loadIntactShare: vi.fn(),
}));

describe('Place card', () => {
  it('shows the Intact ring from the list row, without reading stats', async () => {
    const { loadIntactShare } = await import('@/places/stats');
    const card = mount(PlaceCard, {
      props: {
        name: 'Kruger',
        iso3: 'ZAF',
        areaKm2: 19485,
        intactPercent: 97.5,
      },
    });
    const ring = card.get('.intact-token');
    expect(ring.attributes('aria-label')).toBe('Intact: 98% of the place');
    expect(ring.classes()).toContain('is-small');
    expect(ring.text()).toBe('98%');
    expect(loadIntactShare).not.toHaveBeenCalled();
  });

  it('rounds a share just short of 100 down, not up to 100', () => {
    const card = mount(PlaceCard, {
      props: {
        name: 'Namib',
        iso3: 'NAM',
        areaKm2: 30758,
        intactPercent: 99.97,
      },
    });
    expect(card.get('.intact-token').text()).toBe('99.9%');
  });

  it('shows no ring for a place that was not counted', () => {
    const card = mount(PlaceCard, {
      props: {
        name: 'Kruger',
        iso3: 'ZAF',
        areaKm2: 19485,
        intactPercent: null,
      },
    });
    expect(card.find('.intact-token').exists()).toBe(false);
  });
});
