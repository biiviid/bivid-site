const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = __dirname;
const html = fs.readFileSync(path.join(root, '../builder/index.html'), 'utf8');
const script = html.match(/<script>([\s\S]+)<\/script>/)[1].replace(/\binit\(\);\s*$/, '');
const context = vm.createContext({
  source: fs.readFileSync(process.argv[2] || path.join(root, 'campus.scene.json'), 'utf8')
});
const data = vm.runInContext(`${script}
(() => {
  const scene = parseSceneText(source);
  const objects = [];
  const ids = new Map();
  const add = (kind, item, name, detail, anchor) => {
    ids.set(kind + '/' + item.id, objects.length);
    objects.push({ kind, id: item.id, name, detail, anchor });
  };
  for (const b of scene.buildings) {
    const center = buildingCenter(b);
    const name = buildingName(b);
    const detail = /^[A-Z]$/.test(name) ? 'Building ' + name : BUILDING_TYPE_LABELS[b.type];
    add('building', b, name, detail, [center.x, center.y, 0]);
  }
  for (const s of scene.structures) {
    const point = getDestinationPoint(s);
    add('structure', s, structureLabel(s), STRUCTURE_TYPE_LABELS[s.type], [point.x, point.y, point.z]);
  }
  for (const p of scene.props) {
    let detail = propSpecOf(p).label;
    if (p.type === 'bathroom') detail = 'Outdoor bathroom · ' + bathroomDetail(p);
    if (isOutdoorStall(p)) detail = (p.stallType || 'Food') + ' stall';
    add('prop', p, p.type === 'bathroom' ? 'Outdoor bathroom' : propLabel(p), detail, [p.x, p.y, propSpecOf(p).height]);
  }
  for (const a of scene.areas) add('area', a, a.name, 'Campus area', [a.x + a.width / 2, a.y + a.depth / 2, 0]);
  for (const r of scene.roads) add('road', r, 'Road ' + r.id.replace(/^road-/, ''), 'Campus road', [r.x + r.width / 2, r.y + r.depth / 2, 0]);
  for (const t of scene.trees) add('tree', t, 'Tree ' + t.id.replace(/^tree-/, ''), 'Campus grounds', [t.x, t.y, 20 * t.scale]);
  for (const g of scene.gates) {
    const size = gateDimensions(g);
    add('gate', g, scene.gates.length === 1 ? 'Campus gate' : 'Gate ' + g.id.replace(/^gate-/, ''), 'Entrance',
      [g.x + size.width / 2, g.y + size.depth / 2, GATE_BEAM_TOP * g.scale]);
  }
  const knownKinds = ['area', 'road', 'building', 'structure', 'gate', 'tree', 'prop'];
  const owner = (shape) => {
    for (const kind of knownKinds) if (shape[kind + 'Id'] !== undefined) return ids.get(kind + '/' + shape[kind + 'Id']);
    return -1;
  };
  const pair = (point) => point.map(round1);
  const geometry = (shape) => shape.kind === 'path' ? roundPathNumbers(shape.d) : shape.points.flatMap(pair);
  const buildings = scene.buildings.map((b) => ({
    owner: ids.get('building/' + b.id),
    floors: buildingFloorLevels(b, true),
    rooms: b.destinations.map((item) => ({
      id: item.id, name: item.name, level: item.level, kind: item.kind,
      detail: item.kind === 'bathroom' ? bathroomDetail(item, ' bathroom') :
        item.kind === 'stall' ? (item.stallType || 'General') + ' stall' : 'Room'
    }))
  }));
  const pivot = sceneViewPivot(scene);
  const frames = VIEW_DIRECTIONS.map(({value, label}) => {
    const cfg = pivot ? rotatedProjection(scene.projection, pivot.x, pivot.y, value) : scene.projection;
    const geometryShapes = buildSceneShapes(scene, { projection: cfg, viewRotation: value });
    const bounds = shapesScreenBBox(geometryShapes);
    const size = bounds ? [bounds.minX - 14, bounds.minY - 22, bounds.maxX - bounds.minX + 28, bounds.maxY - bounds.minY + 36].map(round1) : [-16, 47, 612, 388];
    const marks = objects.map(({anchor}) => pair(project(cfg, ...anchor)));
    const labels = [];
    const floor = {};
    const floorMarks = {};
    const stalls = {};
    for (const b of scene.buildings) {
      const id = ids.get('building/' + b.id);
      const anchor = labelAnchor(cfg, b);
      marks[id] = pair(anchor.roof);
      labels.push([id, buildingName(b)]);
      floor[id] = {};
      for (const level of buildingFloorLevels(b)) {
        floor[id][level] = floorHighlightShapes(cfg, b, level).map(geometry);
        if (level < 0) floorMarks[id + '/' + level] = pair(buildingFloorPoint(cfg, b, level));
      }
      for (const item of b.destinations) if (item.kind === 'stall' && item.level > 0) {
        stalls[id + '/' + item.id] = pair(buildingFloorPoint(cfg, b, item.level, item.frontage ?? 50));
      }
    }
    const hulls = {};
    const vertices = new Map();
    for (const shape of geometryShapes) {
      const index = owner(shape);
      if (index < 0 || shape.kind !== 'polygon') continue;
      if (!vertices.has(index)) vertices.set(index, []);
      vertices.get(index).push(...shape.points);
    }
    for (const [index, points] of vertices) hulls[index] = convexHull(points).flatMap(pair);
    for (const b of scene.buildings.filter((building) => isRoomlessBuildingType(building.type))) {
      const index = ids.get('building/' + b.id);
      if (hulls[index]) floor[index][1] = [hulls[index]];
    }
    return { name: label, bounds: size, marks, labels, floor, stalls, hulls,
      ...(Object.keys(floorMarks).length ? { floorMarks } : {}),
      shapes: geometryShapes.map((shape) => [owner(shape), shape.fill, geometry(shape), shape.opacity ?? 1,
        shape.stroke || null, shape.strokeWidth || 0].filter((val, i) => i < 3 || shape.stroke || i === 3 && val !== 1)) };
  });
  return { version: 1, objects: objects.map(({anchor, ...item}) => item), buildings, frames };
})()
`, context);
fs.writeFileSync(path.join(root, 'web/map.json'), JSON.stringify(data));
console.log(`${data.objects.length} places, ${data.buildings.length} buildings, ${data.frames.length} views`);
