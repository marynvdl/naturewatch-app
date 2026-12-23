import type {
  CatalogFeatures,
  CatalogRasterOverlay,
  CatalogYearMeaning,
} from '@/catalog/types';
import type { MapLayerType, MapLayerButtonType } from '../types/MapLayerType';

/** Map Layer Interface */
export default interface MapLayer {
  /** Layer Name */
  title: string | '-';
  /** Button type */
  button_type: MapLayerButtonType;
  /** Drawer group id. Basemap layers omit this. */
  group?: string;
  /** Text shown when hovering the layer button */
  tooltip?: string;
  /** Raster tiles url. Empty for a vector layer. */
  url: string;
  /** Years for which layer is available */
  years_available: number[];
  /** How a listed year relates to the timeline. static and snapshot stay visible for earlier years. */
  year_meaning?: CatalogYearMeaning;
  /** First year of data, when it is earlier than the timeline. */
  years_since?: number;
  /** Layer type: raster tiles, or vector features only */
  type: MapLayerType;
  /** Source layer from Mapbox */
  sourceLayer?: string;
  /** Layer visible on map */
  visible: boolean;
  /** Layer opacity on map */
  opacity: number;
  /** Button icon if small button */
  icon?: string;
  /** Button image if big button and layer visible*/
  image_visible?: string;
  /** Button image if big button and layer not visible*/
  image_notvisible?: string;
  /** Button color when selected */
  button_color?: string;
  /** Button is active */
  active?: boolean;
  /** Optional query string */
  query_string?: string;
  /** Highest zoom level the tiles exist for; the map enlarges that level beyond it */
  max_zoom?: number;
  /** Pixel size of each tile. Leave out for 256. */
  tile_size?: 256 | 512;
  /** How raster pixels are drawn when enlarged */
  resampling?: 'linear' | 'nearest';
  /** Class values the client colours. Unlisted classes stay transparent. */
  color_classes?: { value: number; color: string }[];
  /** Share tiles: red is a share 0–255, graded below solidZoom. From it, solid at half or by solidClasses. Without solidZoom, graded at every zoom. */
  share_paint?: {
    color: string;
    colorSatellite?: string;
    steps: number;
    solidZoom?: number;
    minOpacity?: number;
    solidClasses?: { value: number; opacity: number }[];
  };
  /** Raster archives drawn above the layer's own raster while the layer is on. */
  overlays?: CatalogRasterOverlay[];
  /** Vector parts drawn above the raster, or alone, while the layer is on. The first part draws on top. */
  features?: CatalogFeatures[];
  /** Feature group ids turned off in the settings card. Kept for the session. */
  feature_groups_off?: string[];
  /** Label of the Kinds toggle for the raster, when the layer also has features. */
  raster_toggle?: string;
  /** The raster is turned off in the settings card. Kept for the session. */
  raster_off?: boolean;
}
