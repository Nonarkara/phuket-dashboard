// Bundled, not read from disk: the Workers runtime has no filesystem.
import dragon from "../../public/data/pksb-bus-dragon.geojson";
import patong from "../../public/data/pksb-bus-patong-terminal.geojson";
import rawaiAirport from "../../public/data/pksb-bus-rawai-airport.geojson";
import stops from "../../public/data/pksb-bus-stops.geojson";

export const PKSB_GEOJSON = { dragon, patong, rawaiAirport, stops };
