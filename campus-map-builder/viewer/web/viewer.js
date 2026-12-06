'use strict';
const $ = (id) => document.getElementById(id);
const svg = $('map');
const drawing = $('drawing');
const overlays = $('overlays');
const input = $('query');
const results = $('results');
const storageKey = 'campus-map.viewer.rooms.v1:' + new URL('.', location.href).pathname;
let edits = { names: {}, added: {} };
try {
  const stored = JSON.parse(localStorage.getItem(storageKey) || 'null');
  if (stored?.names && stored?.added) edits = stored;
} catch (_) { /* The bundled directory remains available. */ }
let data, frame, lens, home, roomEdit;
let angle = 0, selected = -1, floor = null, currentRoom = null;
let first = new Map(), tail = new Map(), labels = [];
const floorLayer = vector('g');
const pointers = new Map();
let gesture;

function vector(tag, attributes = {}) {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  return element;
}

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function button(text, action, className) {
  const result = node('button', text, className);
  result.type = 'button';
  result.addEventListener('click', action);
  return result;
}

function polygon(points, attrs) {
  return vector('polygon', { points: points.join(' '), ...attrs });
}

function displayFrame() {
  frame = data.frames[angle];
  const fragment = document.createDocumentFragment();
  first = new Map();
  tail = new Map();
  for (const [owner, fill, geometry, opacity, stroke, width] of frame.shapes) {
    const shape = Array.isArray(geometry) ? polygon(geometry, { fill }) : vector('path', { d: geometry, fill });
    if (opacity !== undefined) shape.setAttribute('opacity', opacity);
    if (stroke) {
      shape.setAttribute('stroke', stroke);
      shape.setAttribute('stroke-width', width);
      shape.setAttribute('stroke-linejoin', 'round');
      shape.setAttribute('vector-effect', 'non-scaling-stroke');
    }
    if (owner >= 0) {
      shape.dataset.owner = owner;
      if (!first.has(owner)) first.set(owner, shape);
      tail.set(owner, shape);
    } else shape.style.pointerEvents = 'none';
    fragment.append(shape);
  }
  drawing.replaceChildren(fragment);
  labels = frame.labels.map(([owner, text]) => {
    const label = vector('text', { 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-weight': 750,
      fill: '#2c3030', stroke: '#f7f7f5', 'stroke-linejoin': 'round', 'paint-order': 'stroke', 'data-owner': owner });
    label.textContent = text;
    const leader = vector('line', { stroke: '#565b5d', 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke' });
    return { owner, label, leader };
  });
  $('rotate').textContent = frame.name + ' ↻';
  fit();
  highlight();
}

function fit() {
  if (!frame) return;
  const [x,y,w,h] = frame.bounds;
  const ratio = svg.clientWidth / Math.max(1, svg.clientHeight);
  if (!ratio) return;
  const width = Math.max(w, h * ratio);
  const height = width / ratio;
  home = { x: x + (w - width) / 2, y: y + (h - height) / 2, w: width, h: height };
  setLens({ ...home });
}

function setLens(next) {
  lens = next;
  svg.setAttribute('viewBox', [lens.x,lens.y,lens.w,lens.h].join(' '));
  const scale = lens.w / Math.max(1, svg.clientWidth);
  const labelBoxes = [];
  const lineHeight = 15 * scale;
  for (const { owner, label, leader } of labels) {
    const [x, anchorY] = frame.marks[owner];
    const halfWidth = (label.textContent.length * 3.6 + 2) * scale;
    const left = x - halfWidth;
    const right = x + halfWidth;
    const preferredY = anchorY - 8 * scale;
    let y = preferredY;
    for (let step = 1; labelBoxes.some((box) => left < box.right && right > box.left && Math.abs(y - box.y) < lineHeight); step++) {
      y = preferredY + (step % 2 ? -1 : 1) * Math.ceil(step / 2) * lineHeight;
    }
    labelBoxes.push({ left, right, y });
    leader.setAttribute('visibility', y === preferredY ? 'hidden' : 'visible');
    leader.setAttribute('x1', x);
    leader.setAttribute('x2', x);
    leader.setAttribute('y1', anchorY);
    leader.setAttribute('y2', y + Math.sign(anchorY - y) * 7 * scale);
    label.setAttribute('x', x);
    label.setAttribute('y', y);
    label.setAttribute('font-size', 12 * scale);
    label.setAttribute('stroke-width', 3 * scale);
  }
  $('stall-pin')?.setAttribute('r', 5 * scale);
}

function zoom(factor, x = svg.clientWidth / 2, y = svg.clientHeight / 2) {
  if (!lens) return;
  const w = Math.min(home.w * 2, Math.max(home.w / 9, lens.w / factor));
  const h = (w / lens.w) * lens.h;
  setLens({ x: lens.x + (lens.w - w) * x / svg.clientWidth,
    y: lens.y + (lens.h - h) * y / svg.clientHeight, w, h });
}

function highlight() {
  floorLayer.remove();
  floorLayer.replaceChildren();
  overlays.replaceChildren(...labels.map(({ leader }) => leader), ...labels.map(({ label }) => label));
  const shape = frame.floor[selected]?.[floor];
  const indoorStall = currentRoom?.kind === 'stall' && floor > 0;
  if (selected < 0) return;
  if (shape && !indoorStall) {
    floorLayer.style.pointerEvents = 'none';
    floorLayer.append(...shape.map((p) => polygon(p, { fill: '#8c1420', opacity: '.48' })));
    if (floor < 0) first.get(selected)?.before(floorLayer);
    else tail.get(selected)?.after(floorLayer);
  } else if (!indoorStall && frame.hulls[selected]?.length >= 6) {
    overlays.append(polygon(frame.hulls[selected], { fill: 'none', stroke: '#8c1420',
      'stroke-width': 2, 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke' }));
  }
  if (indoorStall) movePin();
}

function movePin() {
  const [x,y] = frame.stalls[selected + '/' + currentRoom.id] || frame.marks[selected];
  const scale = lens.w / svg.clientWidth;
  overlays.append(vector('circle', { id:'stall-pin', cx:x, cy:y, r:5*scale, fill:'#8c1420',
    stroke:'#fff', 'stroke-width':1.5, 'vector-effect':'non-scaling-stroke' }));
}

function ensureVisible() {
  const anchor = floor < 0 ? frame.floorMarks?.[selected + '/' + floor] :
    currentRoom?.kind === 'stall' ? frame.stalls[selected + '/' + currentRoom.id] : null;
  const [x,y] = anchor || frame.marks[selected];
  const panelRatio = $('place').offsetHeight / Math.max(1, svg.clientHeight);
  const panel = svg.clientWidth < 720 ? panelRatio : 0;
  if (x < lens.x + lens.w * .16 || x > lens.x + lens.w * .84 || y < lens.y + lens.h * .14 || y > lens.y + lens.h * (.9 - panel)) {
    setLens({ ...lens, x: x - lens.w * .5, y: y - lens.h * (.47 - panel / 2) });
  }
}

function directory(owner) {
  const entry = data.buildings.find((building) => building.owner === owner);
  if (!entry) return [];
  const building = data.objects[owner].id;
  return [...entry.rooms, ...(edits.added[building] || [])].map((room) => ({
    ...room, name: edits.names[building + '/' + room.id] ?? room.name
  }));
}

function roomLabel(room) {
  return room.kind === 'room' && /^\d+$/.test(room.name) ? 'Room ' + room.name : room.name;
}

function floorLabel(level) { return level < 0 ? 'Basement ' + -level : 'Floor ' + level; }

function placeKey(item) { return 'place/' + item.kind + '/' + item.id; }
function placeName(item) { return edits.names[placeKey(item)] ?? item.name; }

function select(owner, level = null, room = null) {
  selected = owner;
  floor = level;
  currentRoom = room;
  closeResults();
  input.blur();
  showPlace();
  ensureVisible();
  highlight();
}

function showPlace() {
  const item = data.objects[selected];
  $('place').hidden = !item;
  $('status').hidden = !!item;
  if (!item) return;
  $('place-name').textContent = placeName(item);
  $('place-detail').textContent = currentRoom ? roomLabel(currentRoom) + ' · ' + floorLabel(floor) :
    floor ? floorLabel(floor) : item.detail;
  const building = data.buildings.find((entry) => entry.owner === selected);
  $('floor-list').replaceChildren(...(building?.floors || []).map((level) => {
    const chip = button(floorLabel(level), () => select(selected, level));
    chip.setAttribute('aria-pressed', String(floor === level));
    return chip;
  }));
  const rooms = $('rooms');
  rooms.replaceChildren();
  if (!building) {
    rooms.append(button('Rename place', () => editName(null, true)));
    return;
  }
  if (!floor || !building) return;
  const toolbar = node('div',undefined,'room-toolbar');
  toolbar.append(node('strong',floorLabel(floor) + ' directory'), button('Add room', () => editName(null)));
  rooms.append(toolbar);
  for (const room of directory(selected).filter((entry) => entry.level === floor)) {
    const row = node('div',undefined,'room-item');
    row.append(button(roomLabel(room), () => select(selected, floor, room), 'row'));
    if (room.kind === 'room') row.append(button('Rename', () => editName(room), 'rename'));
    else row.append(node('small',room.detail));
    rooms.append(row);
  }
}

function editName(room, place = false) {
  roomEdit = { owner:selected, level:floor, room, place };
  $('room-dialog-title').textContent = place ? 'Rename place' : room ? 'Rename room' : 'Add room';
  document.querySelector('label[for="room-name"]').textContent = place ? 'Place name' : 'Name or room number';
  $('room-name').value = place ? placeName(data.objects[selected]) : room?.name || '';
  $('room-dialog').showModal();
  $('room-name').focus();
}

function saveRoom(event) {
  event.preventDefault();
  const { owner, level, room, place } = roomEdit;
  const name = $('room-name').value.trim();
  if (!name) return;
  const id = data.objects[owner].id;
  const updated = place ? null : room ? { ...room, name } : { id:'local-' + crypto.randomUUID(), name, level, kind:'room', detail:'Room' };
  if (place) edits.names[placeKey(data.objects[owner])] = name;
  else if (room) edits.names[id + '/' + room.id] = name;
  else (edits.added[id] ||= []).push(updated);
  try { localStorage.setItem(storageKey, JSON.stringify(edits)); }
  catch (_) { $('status').textContent = 'Room changes are available for this session.'; }
  $('room-dialog').close();
  select(owner, level, updated);
}

const normalized = (text) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\b([a-z])-(?=\d)/g,'$1');
function showResults() {
  if (!data) return;
  const query = normalized(input.value).trim();
  const terms = query.split(/\s+/).filter(Boolean);
  const entries = data.objects.map((item, owner) => ({ ...item, name:placeName(item), owner }));
  if (terms.length) for (const building of data.buildings) {
    for (const room of directory(building.owner)) {
      entries.push({ name:roomLabel(room), detail:data.objects[building.owner].name + ' · ' + floorLabel(room.level) + ' · ' + room.detail,
        owner:building.owner, room, id:data.objects[building.owner].id });
    }
  }
  const matches = entries.filter(({name, detail, id}) => {
    const text = normalized(name + ' ' + detail + ' ' + id);
    return terms.every((term) => /^(male|female|both)$/.test(term) && text.includes('bathroom')
      ? text.split(/\W+/).includes(term) : text.includes(term));
  });
  if (query) {
    const rank = ({name}) => normalized(name) === query ? 0 : normalized(name).startsWith(query) ? 1 : 2;
    matches.sort((a,b) => rank(a) - rank(b));
  }
  results.replaceChildren(...matches.slice(0, 60).map(({name, detail, owner, room}) => {
    const row = button('', () => select(owner, room?.level ?? null, room ?? null), 'result');
    row.append(node('strong',name), node('span',detail));
    return row;
  }));
  if (!matches.length) results.append(node('p','No places found.'));
  results.hidden = false;
  $('browse').setAttribute('aria-expanded','true');
}
function closeResults() {
  results.hidden = true;
  $('browse').setAttribute('aria-expanded','false');
}

$('browse').onclick = () => results.hidden ? showResults() : closeResults();
input.addEventListener('input', showResults);
input.addEventListener('focus', showResults);
input.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') results.querySelector('button')?.click();
  if (event.key === 'Escape') closeResults();
});
$('close-place').onclick = () => { selected = -1; floor = null; currentRoom = null; showPlace(); highlight(); };
$('cancel-room').onclick = () => $('room-dialog').close();
$('room-form').onsubmit = saveRoom;
$('rotate').onclick = () => { if (data) { angle = (angle + 1) % data.frames.length; displayFrame(); if (selected >= 0) ensureVisible(); } };
$('home').onclick = fit;
$('zoom-in').onclick = () => zoom(1.3);
$('zoom-out').onclick = () => zoom(1/1.3);
svg.addEventListener('wheel', (event) => {
  event.preventDefault();
  const rect = svg.getBoundingClientRect();
  zoom(Math.exp(-event.deltaY * .002), event.clientX - rect.left, event.clientY - rect.top);
}, {passive:false});
svg.addEventListener('pointerdown', (event) => {
  if (!lens || event.button > 0) return;
  closeResults();
  pointers.set(event.pointerId, [event.clientX,event.clientY]);
  if (pointers.size === 1) gesture = { owner:event.target.closest('[data-owner]')?.dataset.owner, moved:false, x:event.clientX, y:event.clientY };
  else if (gesture) gesture.moved = true;
  svg.setPointerCapture(event.pointerId);
});
svg.addEventListener('pointermove', (event) => {
  if (!pointers.has(event.pointerId)) return;
  const previous = pointers.get(event.pointerId);
  pointers.set(event.pointerId, [event.clientX,event.clientY]);
  if (pointers.size >= 2) {
    const other = [...pointers].find(([id]) => id !== event.pointerId)[1];
    const oldDistance = Math.hypot(previous[0]-other[0], previous[1]-other[1]);
    const distance = Math.hypot(event.clientX-other[0], event.clientY-other[1]);
    const rect = svg.getBoundingClientRect();
    if (oldDistance > 1) zoom(distance/oldDistance, (event.clientX+other[0])/2-rect.left, (event.clientY+other[1])/2-rect.top);
  } else if (gesture && (gesture.moved || Math.hypot(event.clientX-gesture.x, event.clientY-gesture.y)>4)) {
    gesture.moved = true;
    const scale = lens.w / svg.clientWidth;
    setLens({ ...lens, x:lens.x-(event.clientX-previous[0])*scale, y:lens.y-(event.clientY-previous[1])*scale });
  }
});
function endPointer(event) {
  pointers.delete(event.pointerId);
  if (pointers.size) return;
  if (event.type === 'pointerup' && gesture && !gesture.moved && gesture.owner !== undefined) select(Number(gesture.owner));
  gesture = null;
}
svg.addEventListener('pointerup',endPointer);
svg.addEventListener('pointercancel',endPointer);
new ResizeObserver(() => {
  fit();
  if (selected >= 0 && floor < 0) ensureVisible();
}).observe(svg);
const embeddedMap = $('campus-data');
const mapPromise = embeddedMap
  ? Promise.resolve().then(() => JSON.parse(embeddedMap.textContent))
  : fetch('map.json').then((response) => {
      if (!response.ok) throw Error('Map data could not load');
      return response.json();
    });
mapPromise.then((scene) => {
  data = scene;
  displayFrame();
  $('status').textContent = data.objects.length
    ? 'Tap a building or place to explore'
    : 'This viewer is empty. Export a scene from the builder and compile it to load your map.';
}).catch((error) => { $('status').textContent = error.message; });
