(function (root) {
  'use strict';
  const center = group => ({
    x: group.reduce((n, item) => n + item.point.x, 0) / group.length,
    y: group.reduce((n, item) => n + item.point.y, 0) / group.length
  });
  function group(items, project, selectedId = null) {
    const bins = new Map();
    for (const place of items) {
      const point = project(place);
      const key = place.id === selectedId ? `selected-${place.id}` : `${Math.floor(point.x / 68)},${Math.floor(point.y / 68)}`;
      if (!bins.has(key)) bins.set(key, []);
      bins.get(key).push({ place, point });
    }
    const groups = [...bins.values()];
    let merged = true;
    while (merged) {
      merged = false;
      outer: for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) {
        if (groups[i].some(item => item.place.id === selectedId) || groups[j].some(item => item.place.id === selectedId)) continue;
        const a = center(groups[i]), b = center(groups[j]);
        if (Math.hypot(a.x - b.x, a.y - b.y) < 58) {
          groups[i].push(...groups[j]); groups.splice(j, 1); merged = true; break outer;
        }
      }
    }
    return groups;
  }
  function projector(items, width, height, campusCenter, scoped = false) {
    const positions = items.map(item => item.position).concat(scoped ? [] : [campusCenter]);
    const lats = positions.map(p => p[0]), lngs = positions.map(p => p[1]);
    const minLat = Math.min(...lats), maxLat = Math.max(...lats), minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
    const ratio = (value, min, max) => max === min ? .5 : (value - min) / (max - min);
    const top = scoped ? .15 : width < 600 ? .12 : .08;
    const span = scoped ? .65 : width < 600 ? .64 : .84;
    return place => ({ x: (.08 + .84 * ratio(place.position[1], minLng, maxLng)) * width,
      y: (top + span * (1 - ratio(place.position[0], minLat, maxLat))) * height });
  }
  // Spread coincident markers in the schematic view without changing source coordinates.
  function spread(group, point) {
    return group.map((item, index) => ({ place: item.place, point: {
      x: point.x + Math.cos(index * 2 * Math.PI / group.length) * 70,
      y: point.y + Math.sin(index * 2 * Math.PI / group.length) * 70
    } }));
  }
  const api = { group, center, projector, spread };
  root.FoodMapClusters = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
