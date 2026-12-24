-- The sources of the contributed Central African boundary files (Central African Units
-- task 02, decision record 26). Their publishers allow Nature Watch to publish and
-- redistribute them, with attribution, under a licence that has no public text.

insert into public.licences (
  id, title, url, requires_attribution, share_alike, allows_commercial, allows_reuse
)
values (
  'published-with-permission', 'Published with permission', null, true, false, false, true
);

insert into public.sources (
  id, source_kind, title, publisher, published_year, citation, licence_id
)
values
  (
    'car-sdat-2026',
    'publication',
    'Land-use plan (SDAT) of Mbomou, Haut-Mbomou, Haute-Kotto and Vakaga',
    'Ministry of Water, Forests, Hunting and Fishing of the Central African Republic',
    2026,
    'Central African Republic, Ministry of Water, Forests, Hunting and Fishing: decree no. 5, '
      || 'ARRETE_05-MEFCP-DIRCAB-DGEFCP-DFAP-26_DFC-ZCV-SDC-ZTB_14-JAN-2026; draft law '
      || 'PORTANT-CREATION-DU-PARC-NATIONAL-CHINKO_2025-12-23_VF_2026; and the land-use plan '
      || 'proposed by AP-RCA, SDAT_Chinko_V2_2023-06-30.',
    'published-with-permission'
  ),
  (
    'ssd-nuf-nord-ubangi',
    'dataset',
    'Proposed management units of Nord-Ubangi',
    'SSD-NUF/ADD-FNU',
    null,
    'SSD-NUF/ADD-FNU: proposed national parks, faunal reserves and hunting domains of '
      || 'Nord-Ubangi, Democratic Republic of the Congo.',
    'published-with-permission'
  );
