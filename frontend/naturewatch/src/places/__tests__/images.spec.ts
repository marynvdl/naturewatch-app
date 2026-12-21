import { describe, expect, it } from 'vitest';
import {
  offeredElsewhere,
  toPlacePhoto,
  uploadSite,
  type PlaceImage,
} from '@/places/images';
import { isRestrictedLicence, licenceShortName } from '@/places/commons';

/** An approved upload. */
function upload(values: Partial<PlaceImage>): PlaceImage {
  return {
    placeId: 'p',
    imageId: 'i',
    status: 'approved',
    isPrimary: true,
    position: 1,
    caption: null,
    altText: 'A lion at the lodge',
    suggestedByPipeline: null,
    suggestedFrom: null,
    createdAt: '2026-12-21T09:00:00Z',
    src: 'https://example.test/lion.jpg',
    thumbnail: 'https://example.test/lion.jpg',
    creator: 'A. Lodge',
    sourceId: 'sooty-earth-contributors',
    sourceTitle: 'example.org',
    sourceUrl: 'https://www.example.org/lion',
    licenceId: 'used-with-permission',
    licenceTitle: 'Used with permission',
    licenceUrl: null,
    ...values,
  };
}

describe('restricted photo licences', () => {
  it('names the restricted licences by their titles', () => {
    expect(licenceShortName('used-with-permission')).toBe(
      'Used with permission'
    );
    expect(licenceShortName('all-rights-reserved')).toBe('All rights reserved');
    expect(licenceShortName('cc-by-sa-4.0')).toBe('CC BY-SA 4.0');
    expect(isRestrictedLicence('all-rights-reserved')).toBe(true);
    expect(isRestrictedLicence('cc0-1.0')).toBe(false);
  });

  it('names an upload by the website it came from', () => {
    expect(
      uploadSite({
        source_id: 'sooty-earth-contributors',
        source_url: 'https://www.example.org/gallery/lion',
      })
    ).toBe('example.org');
    expect(
      uploadSite({ source_id: 'sooty-earth-contributors', source_url: null })
    ).toBeNull();
    expect(
      uploadSite({
        source_id: 'wikimedia-commons',
        source_url: 'https://commons.wikimedia.org/wiki/File:A.jpg',
      })
    ).toBeNull();
  });

  it('credits the website with a link, and the licence without one', () => {
    const photo = toPlacePhoto(upload({}));
    expect(photo.source).toEqual({
      name: 'example.org',
      url: 'https://www.example.org/lion',
    });
    expect(photo.licence).toEqual({
      name: 'Used with permission',
      url: undefined,
    });
  });

  it('offers no restricted photograph to another place', () => {
    expect(offeredElsewhere(upload({}))).toBe(false);
    expect(offeredElsewhere(upload({ licenceId: 'cc-by-4.0' }))).toBe(true);
  });
});
