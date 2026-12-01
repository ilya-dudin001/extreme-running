import type { DecorDef, KillDef, LevelData, MarkerDef, MissionDef, OneWayDef, PoleDef, SolidDef, TiledLayer, TiledMap, TiledObject, ZoneDef } from './types';

type Prop = NonNullable<TiledObject['properties']>[number];

function props(o: Record<string, string | number | boolean | undefined>): Prop[] {
  const out: Prop[] = [];
  for (const [name, value] of Object.entries(o)) {
    if (value === undefined) continue;
    const type = typeof value === 'boolean' ? 'bool' : typeof value === 'number' ? (Number.isInteger(value) ? 'int' : 'float') : 'string';
    out.push({ name, type, value });
  }
  return out;
}

function getProp<T extends string | number | boolean>(o: TiledObject, name: string, def: T): T {
  const p = o.properties?.find((q) => q.name === name);
  return (p ? p.value : def) as T;
}

/** LevelData → Tiled-compatible map JSON (object layers only). */
export function toTiled(l: LevelData): TiledMap {
  let id = 1;
  const obj = (name: string, type: string, x: number, y: number, w: number, h: number, p?: Prop[]): TiledObject => ({
    id: id++, name, type, x, y, width: w, height: h, rotation: 0, visible: true, ...(p && p.length ? { properties: p } : {}),
  });
  const layer = (lid: number, name: string, objects: TiledObject[]): TiledLayer => ({ type: 'objectgroup', name, id: lid, objects, opacity: 1, visible: true, x: 0, y: 0 });
  const layers: TiledLayer[] = [
    layer(1, 'solids', l.solids.map((s) => obj(s.id, s.kind, s.x, s.y, s.w, s.h, props({ style: s.style, roof: s.roof, vault: s.vault, ledges: s.ledges })))),
    layer(2, 'oneways', l.oneWays.map((o) => obj(o.id, o.kind, o.x, o.y, o.w, 0))),
    layer(3, 'poles', l.poles.map((p) => obj(p.id, 'pole', p.x, p.y, 0, p.h, props({ style: p.style })))),
    layer(4, 'kills', l.kills.map((k) => obj(k.id, k.kind, k.x, k.y, k.w, k.h))),
    layer(5, 'markers', [
      ...l.spawns.map((m) => obj(m.id, 'spawn', m.x, m.y, 0, 0)),
      ...l.flags.map((m) => obj(m.id, 'flag', m.x, m.y, 0, 0)),
      ...l.checkpoints.map((m) => obj(m.id, 'checkpoint', m.x, m.y, 0, 0)),
    ]),
    layer(6, 'zones', l.zones.map((z) => obj(z.id, 'zone', z.x, z.y, z.w, z.h))),
    layer(7, 'decor', l.decor.map((d, i) => obj(`d${i}`, d.key, d.x, d.y, 0, 0, props({ layer: d.layer, flip: d.flip })))),
  ];
  return {
    type: 'map', version: '1.10', orientation: 'orthogonal', renderorder: 'right-down',
    width: Math.ceil(l.width / 16), height: Math.ceil(l.height / 16), tilewidth: 16, tileheight: 16, infinite: false,
    layers,
    properties: [
      { name: 'id', type: 'string', value: l.id },
      { name: 'nameKey', type: 'string', value: l.nameKey },
      { name: 'theme', type: 'string', value: l.theme },
      { name: 'timeOfDay', type: 'string', value: l.timeOfDay },
      { name: 'music', type: 'string', value: l.music },
      { name: 'ambient', type: 'string', value: l.ambient },
      { name: 'unlockStars', type: 'string', value: String(l.unlockStars) },
      { name: 'missions', type: 'string', value: JSON.stringify(l.missions) },
    ],
    nextobjectid: id, nextlayerid: 8, tilesets: [],
  };
}

/** Tiled map JSON → LevelData. */
export function fromTiled(m: TiledMap): LevelData {
  const prop = (n: string) => m.properties.find((p) => p.name === n)?.value ?? '';
  const layer = (n: string) => m.layers.find((l) => l.name === n)?.objects ?? [];
  const solids: SolidDef[] = layer('solids').map((o) => ({
    id: o.name, kind: o.type as SolidDef['kind'], x: o.x, y: o.y, w: o.width, h: o.height,
    style: getProp(o, 'style', 'concrete'),
    roof: o.properties?.some((p) => p.name === 'roof') ? getProp(o, 'roof', '') : undefined,
    vault: getProp(o, 'vault', false) || undefined,
    ledges: o.properties?.some((p) => p.name === 'ledges') ? getProp(o, 'ledges', true) : undefined,
  }));
  const oneWays: OneWayDef[] = layer('oneways').map((o) => ({ id: o.name, kind: o.type as OneWayDef['kind'], x: o.x, y: o.y, w: o.width }));
  const poles: PoleDef[] = layer('poles').map((o) => ({ id: o.name, x: o.x, y: o.y, h: o.height, style: getProp(o, 'style', 'lamp') as PoleDef['style'] }));
  const kills: KillDef[] = layer('kills').map((o) => ({ id: o.name, kind: o.type as KillDef['kind'], x: o.x, y: o.y, w: o.width, h: o.height }));
  const markers = layer('markers');
  const mk = (t: string): MarkerDef[] => markers.filter((o) => o.type === t).map((o) => ({ id: o.name, x: o.x, y: o.y }));
  const zones: ZoneDef[] = layer('zones').map((o) => ({ id: o.name, x: o.x, y: o.y, w: o.width, h: o.height }));
  const decor: DecorDef[] = layer('decor').map((o) => ({
    key: o.type, x: o.x, y: o.y,
    layer: getProp(o, 'layer', 'back') as DecorDef['layer'],
    flip: getProp(o, 'flip', false) || undefined,
  }));
  return {
    id: String(prop('id')), nameKey: String(prop('nameKey')), theme: prop('theme') as LevelData['theme'],
    timeOfDay: prop('timeOfDay') as LevelData['timeOfDay'], music: String(prop('music')), ambient: String(prop('ambient')),
    unlockStars: Number(prop('unlockStars')) || 0,
    width: m.width * 16, height: m.height * 16,
    solids, oneWays, poles, kills, spawns: mk('spawn'), flags: mk('flag'), checkpoints: mk('checkpoint'), zones, decor,
    missions: JSON.parse(String(prop('missions')) || '[]') as MissionDef[],
  };
}
