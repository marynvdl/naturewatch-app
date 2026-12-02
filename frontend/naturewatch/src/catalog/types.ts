import type { MapLayerButtonType, MapLayerType } from '@/types/MapLayerType';

/** Shape of src/catalog/layers.json. The JSON schema (layers.schema.json) is the strict check. */
export type CatalogLayerStatus = 'published' | 'coming-soon';
export type CatalogYearMeaning =
  | 'annual'
  | 'cumulative'
  | 'snapshot'
  | 'static';

export interface CatalogGroup {
  id: string;
  title: string;
}

export interface CatalogLayer {
  id: string;
  title: string;
  /** Id of a catalog group. Controls which drawer section shows the layer. */
  group: string;
  status: CatalogLayerStatus;
  display: {
    buttonType: MapLayerButtonType;
    icon?: string;
    color?: string;
    /** Text shown when hovering the button, such as a fixed observation year. */
    tooltip?: string;
    images?: { visible: string; hidden: string };
  };
  tiles: {
    type: MapLayerType;
    url: string;
    query?: string;
    /** Highest zoom level the tiles exist for. Beyond it the map enlarges the last level. */
    maxzoom?: number;
    /** Pixel size of each tile. Leave out for 256. */
    tileSize?: 256 | 512;
    /** How raster pixels are drawn when enlarged. Use nearest for data pixels that should stay sharp. */
    resampling?: 'linear' | 'nearest';
    /** Class values the client colours. Unlisted classes stay transparent. */
    colorClasses?: { value: number; color: string }[];
    /** Share tiles: red is a share 0–255, graded below solidZoom. From it, solid at half or by solidClasses. Without solidZoom, graded at every zoom. */
    sharePaint?: {
      color: string;
      colorSatellite?: string;
      steps: number;
      solidZoom?: number;
      minOpacity?: number;
      solidClasses?: { value: number; opacity: number }[];
    };
    sourceLayer?: string;
    circle?: { radius: number; colorSatellite: string; colorStreets: string };
    /** A vector archive drawn above the raster while the layer is on. */
    features?: CatalogFeatures;
  };
  years: {
    available: number[];
    meaning?: CatalogYearMeaning;
    since?: number;
  };
  source?: { name: string; version?: string; url?: string };
  info?: { subtitle?: string; content?: string; image?: string };
  corrections?: CatalogCorrections;
}

/** One group of features, coloured alike. */
export interface CatalogFeatureGroup {
  id: string;
  label: string;
  color: string;
  /** Colour on the satellite basemap. Leave out to use color. */
  colorSatellite?: string;
  /** Plural label, used where groups that share a colour are named together. Leave out to use label. */
  pluralLabel?: string;
}

/** One row of the feature card. */
export interface CatalogFeatureRow {
  property: string;
  label: string;
  /** group shows the group's label, area shows square metres as hectares. Leave out to show the value as stored. */
  format?: 'group' | 'area';
}

/**
 * Vector features drawn with a raster layer. To pointMaxZoom each feature is a
 * dot; from the next zoom it is its shape, and a click opens its card.
 */
export interface CatalogFeatures {
  /** One vector PMTiles archive. */
  url: string;
  sourceLayer: string;
  minzoom: number;
  maxzoom: number;
  /** Last zoom drawn as dots. A merged dot carries w_<group> for each group it holds. */
  pointMaxZoom: number;
  /** Property that holds a feature's group id. */
  groupProperty: string;
  /** In order of precedence: a merged dot takes the first group it holds. */
  groups: CatalogFeatureGroup[];
  card: {
    /** Property used as the card title. Without a value the title is the group label. */
    title: string;
    rows: CatalogFeatureRow[];
    /** Property holding an OpenStreetMap id such as w123, linked from the card. */
    osmId?: string;
  };
}

export type CatalogCorrectionAction = 'remove' | 'add' | 'reclassify';

/** A value asked for on add and reclassify: a share from 0 to 1, or one of the options. */
export type CatalogCorrectionValue =
  | { id: string; label: string; kind: 'share'; options?: never }
  | {
      id: string;
      label: string;
      kind?: never;
      options: { value: number; label: string }[];
    };

/** What an admin can record where the layer is wrong. */
export interface CatalogCorrections {
  actions: CatalogCorrectionAction[];
  values?: CatalogCorrectionValue[];
}

export interface Catalog {
  schemaVersion: 1;
  timeline: { minYear: number };
  groups: CatalogGroup[];
  layers: CatalogLayer[];
}

/** One entry in the About dialog. */
export interface InfoCard {
  title: string;
  subtitle: string;
  icon?: string;
  content: string;
  image?: string;
}
