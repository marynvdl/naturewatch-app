import type { MapLayerButtonType, MapLayerType } from '@/types/MapLayerType';

/** Shape of src/catalog/layers.json. The JSON schema (layers.schema.json) is the strict check. */
export type CatalogLayerStatus = 'published' | 'coming-soon';
export type CatalogYearMeaning =
  'annual' | 'cumulative' | 'snapshot' | 'static';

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
    /** raster draws url as tiles; vector draws only the features. */
    type: MapLayerType;
    /** The raster tiles. A vector layer names its archive in each feature part. */
    url?: string;
    /** Label of a Kinds toggle that shows or hides the raster, for a layer that also has features. */
    rasterToggle?: string;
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
    /** Raster archives drawn above the layer's own raster while the layer is on. */
    overlays?: CatalogRasterOverlay[];
    /** Vector parts drawn above the raster, or alone on a vector layer, while the layer is on. The first part draws on top. */
    features?: CatalogFeatures[];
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

/** One status of a status raster: its colour and the opacity of its densest shade. */
export interface CatalogStatus {
  value: number;
  label: string;
  color: string;
  /** Colour on the satellite basemap. Leave out to use color. */
  colorSatellite?: string;
  opacity: number;
}

/** Status tiles: red = status × 16 + shade, shade 1 to steps. Opacity rises from minOpacity with √(shade / steps). */
export interface CatalogStatusPaint {
  steps: number;
  /** Opacity of the faintest shade, as a share of the status opacity. */
  minOpacity: number;
  statuses: CatalogStatus[];
}

/** A raster archive drawn above a layer's own raster, such as railways above roads. */
export interface CatalogRasterOverlay {
  url: string;
  maxzoom?: number;
  tileSize?: 256 | 512;
  resampling?: 'linear' | 'nearest';
  statusPaint: CatalogStatusPaint;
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
  /** Label of the one filter toggle shared by the groups of the same colour that set it. */
  toggleLabel?: string;
}

/** One row of the feature card. */
export interface CatalogFeatureRow {
  property: string;
  label: string;
  /** group shows the group's label, area shows square metres as hectares, bits the values labels of the bits set, each once. Leave out to show the value as stored. */
  format?: 'group' | 'area' | 'bits';
  /** Text shown when the feature has no value. Leave out to hide the row. */
  missing?: string;
  /** Unit after a number, such as m or MW. */
  unit?: string;
  /** Words for stored values, such as gdw → Global Dam Watch. */
  values?: Record<string, string>;
  /** Property holding the web address the value links to. Leave out to show plain text. */
  link?: string;
}

/**
 * One part of a layer's vector features: one source layer of a vector archive.
 * To pointMaxZoom each feature is a dot; after it, its shape. A click from
 * cardMinZoom opens its card.
 */
export interface CatalogFeatures {
  /** One vector PMTiles archive. Parts with the same url share a source. */
  url: string;
  sourceLayer: string;
  minzoom: number;
  maxzoom: number;
  /** Last zoom drawn as dots. A merged dot carries w_<group> for each group it holds. Leave out to draw shapes at every zoom. */
  pointMaxZoom?: number;
  /** First zoom a click opens a card. Leave out for the zoom after pointMaxZoom, or minzoom. */
  cardMinZoom?: number;
  /** Property that holds a feature's group id. Leave out when the part has one group. */
  groupProperty?: string;
  /** In order of precedence: a merged dot takes the first group it holds. */
  groups: CatalogFeatureGroup[];
  /** Line width by zoom, as [zoom, px] stops. Lines are drawn only when it is set. */
  lineWidth?: [number, number][];
  /** Radius of a point by zoom, as [zoom, px] stops. Leave out to grow from dotRadius to 4 px at cardMinZoom and 7 px at zoom 14. */
  pointRadius?: [number, number][];
  /** Radius of a dot in px, and of a point while zoomed out. Leave out for 2. */
  dotRadius?: number;
  /** Fill opacity at full layer opacity. Leave out for 0.45. */
  fillOpacity?: number;
  /** One filter toggle per group, even where groups share a colour, for groups told apart by shape. */
  toggleEach?: boolean;
  /** Property that holds a feature's first year. While set, the part shows the features whose year is at most the timeline year, and every feature without one. */
  yearProperty?: string;
  /** Property set on a proposed feature. Where it is set, a line is dashed and a point is a ring. */
  proposedProperty?: string;
  card: {
    /** Property used as the card title. Without a value the title is the group label. */
    title: string;
    rows: CatalogFeatureRow[];
    /** Property holding an OpenStreetMap id such as w123, linked from the card. */
    osmId?: string;
    /** The table a click reads the card's details from. Leave out when the tiles hold them. */
    record?: 'dams';
  };
}

export type CatalogCorrectionAction = 'remove' | 'add' | 'reclassify';

/** A value asked for on the actions listed, add and reclassify by default: a share from 0 to 1, or one of the options. */
export type CatalogCorrectionValue =
  | {
      id: string;
      label: string;
      kind: 'share';
      options?: never;
      actions?: CatalogCorrectionAction[];
    }
  | {
      id: string;
      label: string;
      kind?: never;
      options: { value: number | string; label: string }[];
      actions?: CatalogCorrectionAction[];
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
/** One row of the About dialog's sources table. */
export interface SourceRow {
  title: string;
  icon?: string;
  years: string;
  source: { name: string; url?: string };
}
