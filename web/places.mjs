let regions;

function deltaLat(x, y) {
  return -100 + 2 * x + 3 * y + .2 * y * y + .1 * x * y + .2 * Math.sqrt(Math.abs(x)) +
    (20 * Math.sin(6 * x * Math.PI) + 20 * Math.sin(2 * x * Math.PI) +
    20 * Math.sin(y * Math.PI) + 40 * Math.sin(y / 3 * Math.PI) +
    160 * Math.sin(y / 12 * Math.PI) + 320 * Math.sin(y * Math.PI / 30)) * 2 / 3;
}

function deltaLon(x, y) {
  return 300 + x + 2 * y + .1 * x * x + .1 * x * y + .1 * Math.sqrt(Math.abs(x)) +
    (20 * Math.sin(6 * x * Math.PI) + 20 * Math.sin(2 * x * Math.PI) +
    20 * Math.sin(x * Math.PI) + 40 * Math.sin(x / 3 * Math.PI) +
    150 * Math.sin(x / 12 * Math.PI) + 300 * Math.sin(x / 30 * Math.PI)) * 2 / 3;
}

function fromGps({ lat, lon }) {
  const angle = lat / 180 * Math.PI;
  const a = 6378245;
  const e = .006693421622965943;
  const magnitude = 1 - e * Math.sin(angle) ** 2;
  const root = Math.sqrt(magnitude);
  return [lon + deltaLon(lon - 105, lat - 35) * 180 / (a / root * Math.cos(angle) * Math.PI),
    lat + deltaLat(lon - 105, lat - 35) * 180 / (a * (1 - e) / (magnitude * root) * Math.PI)];
}

function includes(ring, lon, lat) {
  let inside = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const y = ring[i + 1];
    const oldY = ring[j + 1];
    if ((y > lat) !== (oldY > lat) &&
      lon < (ring[j] - ring[i]) * (lat - y) / (oldY - y) + ring[i]) inside = !inside;
  }
  return inside;
}

export async function placeName(coords) {
  if (!coords || coords.lat < 15 || coords.lat > 55 || coords.lon < 72 || coords.lon > 137) return '';
  regions ??= fetch(new URL('./assets/regions-cn.json', import.meta.url)).then(response => {
    if (!response.ok) throw new Error('区划数据不可用');
    return response.json();
  }).catch(() => { regions = undefined; return []; });
  const [lon, lat] = fromGps(coords);
  let result;
  for (const [level, names, box, rings] of await regions) {
    if (level <= (result?.level ?? -1) || lon < box[0] || lon > box[2] || lat < box[1] || lat > box[3]) continue;
    if (rings.some(ring => includes(ring, lon, lat))) {
      result = { level, names };
      if (level >= 2) break;
    }
  }
  return result?.names.join(' · ') || '';
}

export const isCoordinateLabel = value => /^-?\d+(?:\.\d+)?,\s*-?\d+(?:\.\d+)?$/.test(value || '');

