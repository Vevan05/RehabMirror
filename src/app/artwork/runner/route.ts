import { fetchArtwork } from "../../../lib/server/artwork";

export function GET() {
  return fetchArtwork("runner");
}
