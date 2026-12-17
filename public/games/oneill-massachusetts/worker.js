(() => {
  // src/tile_bounds.js
  function streetSphere(data, stride) {
    let x = 0, y = 0, z = 0;
    for (let i = 0; i < data.length; i += stride) {
      x += data[i];
      y += data[i + 1];
      z += data[i + 2];
    }
    const scale = stride / data.length;
    x *= scale;
    y *= scale;
    z *= scale;
    let r2 = 0;
    for (let i = 0; i < data.length; i += stride) {
      r2 = Math.max(r2, (data[i] - x) ** 2 + (data[i + 1] - y) ** 2 + (data[i + 2] - z) ** 2);
    }
    return [x, y, z, Math.sqrt(r2)];
  }
  function solidSphere(h) {
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (const a of [h.pos, h.c]) for (let i = 0; i < a.length; i += 3) {
      x0 = Math.min(x0, a[i]);
      y0 = Math.min(y0, a[i + 1]);
      z0 = Math.min(z0, a[i + 2]);
      x1 = Math.max(x1, a[i]);
      y1 = Math.max(y1, a[i + 1]);
      z1 = Math.max(z1, a[i + 2]);
    }
    const x = (x0 + x1) / 2, y = (y0 + y1) / 2, z = (z0 + z1) / 2;
    let r2 = 0;
    for (const a of [h.pos, h.c]) for (let i = 0; i < a.length; i += 3) {
      r2 = Math.max(r2, (a[i] - x) ** 2 + (a[i + 1] - y) ** 2 + (a[i + 2] - z) ** 2);
    }
    return [x, y, z, Math.sqrt(r2)];
  }
  function houseExtents({ idx, c: c2, pos }) {
    const rows = [];
    let p = -1;
    for (let i = 0; i < idx.length; i++) {
      const v = 3 * idx[i], x = c2[v], y = c2[v + 1], z = c2[v + 2];
      if (p < 0 || x !== rows[p] || y !== rows[p + 1] || z !== rows[p + 2]) {
        if (i % 3) return null;
        p = rows.length;
        rows.push(x, y, z, x, y, z, x, y, z, i, i);
      }
      rows[p + 3] = Math.min(rows[p + 3], pos[v]);
      rows[p + 6] = Math.max(rows[p + 6], pos[v]);
      rows[p + 4] = Math.min(rows[p + 4], pos[v + 1]);
      rows[p + 7] = Math.max(rows[p + 7], pos[v + 1]);
      rows[p + 5] = Math.min(rows[p + 5], pos[v + 2]);
      rows[p + 8] = Math.max(rows[p + 8], pos[v + 2]);
      rows[p + 10] = i + 1;
    }
    return new Float64Array(rows);
  }

  // src/facade_instances.js
  var FOUND = [0.5, 0.45, 0.35, 0.6, 0.1, 0.2, 0.4, 0.2, 0.15, 0.6, 0.5, 0.3, 0, 0.15, 0.7, 0.6];
  var STRIDE = 10;
  var LIMIT = 16384;
  var CASING = 0;
  var SHUTTER = 1;
  var LEDGE = 2;
  var PILASTER = 3;
  var FASCIA = 4;
  var CROWN = 5;
  var MULLION = 6;
  var HANDLE = 7;
  var JOIN = 8;
  function bayHash(x, y) {
    let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0;
    h = Math.imul(h ^ h >>> 13, 1274126177);
    return Math.fround(((h ^ h >>> 16) >>> 0) / 4294967296);
  }
  function facadeInstances(h) {
    const { idx, pos, uv, w, m, nor, t, l, dd } = h;
    const row = new Float32Array(24);
    const widths = new Float32Array(12);
    let data = new Float32Array(STRIDE * 256), used = 0;
    for (let p = 0; p + 5 < idx.length; p += 3) {
      let put2 = function(x, width, bottom, top, depth2, kind) {
        if (x - width * 0.5 < lo - 1e-3 || x + width * 0.5 > hi + 1e-3 || top > eave2 + 1e-3 || top - bottom < 0.016 || width < 0.016 || used === STRIDE * LIMIT) return;
        if (used === data.length) {
          const next = new Float32Array(used * 2);
          next.set(data);
          data = next;
        }
        data[used++] = pos[A * 3] + tx * (x - lo);
        data[used++] = y + (bottom + top) * 0.5;
        data[used++] = pos[A * 3 + 2] + tz * (x - lo);
        data[used++] = tx * sign;
        data[used++] = tz * sign;
        data[used++] = width;
        data[used++] = top - bottom;
        data[used++] = depth2;
        data[used++] = kind === SHUTTER ? accent : paint;
        data[used++] = kind;
      };
      const A = idx[p], a = A * 4;
      if (m[a] !== 0 || nor[a + 1] !== 0 || idx[p + 3] !== A || uv[2 * A + 1] > 0.2) continue;
      const B = uv[2 * idx[p + 1] + 1] === uv[2 * A + 1] ? idx[p + 1] : idx[p + 2];
      const C2 = idx[p + 1] === B ? idx[p + 2] : idx[p + 1];
      const D2 = idx[p + 4] === C2 ? idx[p + 5] : idx[p + 4];
      const lo = uv[A * 2], hi = uv[B * 2], span = hi - lo;
      const len = w[a], eave2 = w[a + 1], bits = w[a + 2], door = w[a + 3];
      if (span < 1.15 || len < 1.5 || len > 90 || eave2 < 2.65 || uv[B * 2 + 1] !== uv[A * 2 + 1] || uv[C2 * 2] !== hi || uv[D2 * 2] !== lo || Math.min(uv[C2 * 2 + 1], uv[D2 * 2 + 1]) < eave2 - 0.04) continue;
      p += 3;
      const clad = m[a + 1], cls = m[a + 2], seed = m[a + 3];
      const floors = bits & 63, flags = bits >> 6 & 127, measured2 = flags & 64;
      const home = cls <= 3 || cls === 14 || cls === 15;
      const shop = (cls === 7 || cls === 13) && flags & 8;
      if (!home && cls !== 6 && cls !== 7 && !shop || !shop && (clad === 3 || clad === 4) || clad === 7 || flags & 52 || !floors || floors > 8 || measured2 && !l) continue;
      const front = flags & 2, wood = home && (clad === 0 || clad === 5);
      const tx = (pos[B * 3] - pos[A * 3]) / span, tz = (pos[B * 3 + 2] - pos[A * 3 + 2]) / span;
      const sign = tx * nor[a + 2] - tz * nor[a] < 0 ? -1 : 1;
      const y = pos[A * 3 + 1] - uv[A * 2 + 1];
      const tb = t ? t[a + 3] : 0;
      const paint = tb & 1 ? t[a] : -1 - (clad * 4096 + cls * 256 + seed);
      const accent = tb & 4 ? t[a + 1] : -1 - seed;
      const found = FOUND[cls], knee = cls === 1 ? 0.7 : cls === 15 ? 0.6 : 0;
      const fh = Math.max(2.2, (eave2 - found - knee) / floors);
      const pitch = (tb >> 4 & 255) * 0.1;
      const grid = cls === 3 || cls >= 14 ? 2.5 : cls >= 6 ? 3.4 : 2.9;
      const nb = Math.max(1, pitch ? Math.round(len / pitch) : Math.floor((len - 0.6) / grid));
      const bw = len / nb;
      if (!measured2 && (nb > row.length || bw < 1.35)) continue;
      const shutter = home && (tb & 2 ? tb & 4 : (seed * 0.5698403 + 0.713) % 1 < 0.42);
      const doors = [], garages = [];
      if (door >= 0) doors.push(door);
      if (measured2 && dd) {
        if (dd[a] & 32768) doors.push((dd[a] & 16383) * 0.1);
        const extra = l[4 * h.n + a + 3] || 0;
        const door3 = extra >>> 8 & 255, garage3 = extra >>> 16;
        if (door3) doors.push((door3 - 1) * len / 250);
        if (garage3) garages.push([(garage3 - 1) * len / 250, dd[a] & 16384 ? 2.45 : 1.3]);
        for (let k = 1; k <= 2; k++) {
          const v = dd[a + k];
          if (v & 32768) garages.push([(v & 16383) * 0.1, v & 16384 ? 2.45 : 1.3]);
        }
      }
      const blocks = (x, half2) => doors.some((d) => Math.abs(x - d) < half2 + (home ? 0.59 : 0.97)) || garages.some(([g, r]) => Math.abs(x - g) < half2 + r + 0.12);
      if (shop && !measured2 && fh >= 2.97 && bw >= 2.55) {
        const sill2 = found + 0.55, head2 = found + Math.min(fh - 0.75, 2.9);
        const cap2 = head2 - 0.397;
        for (let i = 0; i < nb; i++) {
          const x = (i + 0.5) * bw, r = bw * 0.5 - 0.22;
          if (x - r - 0.115 < lo || x + r + 0.115 > hi) continue;
          const entry = door >= 0 && Math.abs(x - door) < 0.025;
          if (!entry && blocks(x, r + 0.09)) continue;
          const rail = entry ? found + 2.05 : cap2;
          for (const dir of [-1, 1]) {
            put2(x + dir * (r + 0.043), 0.085, sill2 - 0.092, head2, 0.064, CASING);
            if (entry) {
              put2(door + dir * 0.904, 0.105, found, rail, 0.117, PILASTER);
              put2(door + dir * 0.144, 0.032, found + 0.756, found + 1.3, 0.099, HANDLE);
            }
          }
          put2(x, 2 * r + 0.216, head2, head2 + 0.128, 0.122, LEDGE);
          if (entry) {
            put2(door, 0.052, found, rail, 0.076, MULLION);
            put2(door, 1.914, rail, rail + 0.108, 0.141, FASCIA);
            put2(door, 1.93, found - 0.045, found + 2e-3, 0.152, LEDGE);
          } else {
            put2(x, 2 * r + 0.2, sill2 - 0.121, sill2, 0.134, LEDGE);
            if (rail > sill2 + 1.19) put2(x, 2 * r, rail - 0.027, rail + 0.027, 0.047, MULLION);
          }
        }
      }
      if (shop && (cls === 13 || clad === 3 || clad === 4)) continue;
      if (measured2 && home && eave2 > 2.43) for (const [x, r] of garages) {
        if (x - r - 0.14 < lo || x + r + 0.14 > hi || doors.some((d) => Math.abs(x - d) < r + 0.69) || garages.some(([p2, w2]) => p2 !== x && Math.abs(p2 - x) < r + w2 + 0.25)) continue;
        for (const dir of [-1, 1]) put2(x + dir * (r + 0.057), 0.113, 8e-3, 2.15, 0.097, PILASTER);
        put2(x, 2 * r + 0.23, 2.15, 2.28, 0.12, FASCIA);
        put2(x, 2 * r + 0.28, 2.28, 2.32, 0.166, CROWN);
      }
      const broad = cls === 6 || cls === 7 || cls === 14;
      const low = cls === 1 || cls === 2;
      const sill = low ? 0.9 : broad ? 0.85 : 0.82, head = low ? 2.1 : broad ? 2.45 : 2.22;
      let leftClear = !blocks(0, 0.16), rightClear = !blocks(len, 0.16);
      for (let fl = 0; fl < Math.min(floors, 4); fl++) {
        if (fl === 0 && flags & 8) continue;
        const base = found + fl * fh, bottom = base + sill, top = base + head;
        if (top > Math.min(eave2 - 0.06, base + fh)) continue;
        let n = 0;
        if (measured2) {
          for (let i = 0; i < 12; i++) {
            const word = l[a + Math.min(fl, 2) + Math.floor(i / 3) * 4 * h.n];
            const code = word >>> i % 3 * 8 & 255;
            if (!code) break;
            row[n++] = (code - 1) * len / 250;
          }
        } else {
          for (let i = 0; i < nb; i++) row[n++] = (i + 0.5) * bw;
        }
        if (measured2) for (let i = 0; i < n; i++) {
          const x = row[i];
          const gap = Math.min(i ? x - row[i - 1] : 1e3, i + 1 < n ? row[i + 1] - x : 1e3);
          const half2 = Math.min(broad ? 0.56 : 0.46, gap * 0.5 - 0.045);
          const r = half2 + Math.min(0.084, gap * 0.5 - half2 - 2e-3);
          widths[i] = gap >= 0.37 && x - r >= lo && x + r <= hi && (fl || !blocks(x, r)) ? half2 : 0;
        }
        let joinedLeft = false;
        for (let i = 0; i < n; i++) {
          const x = row[i];
          if (x < 0.74) leftClear = false;
          if (len - x < 0.74) rightClear = false;
          if (!measured2 && home && !front && bayHash(i + seed * 7 + flags * 31, fl + Math.floor(Math.fround(len * 13))) > 0.86) continue;
          if (measured2 && !widths[i]) continue;
          const gap = measured2 ? Math.min(i ? x - row[i - 1] : 1e3, i + 1 < n ? row[i + 1] - x : 1e3) : bw;
          const half2 = measured2 ? widths[i] : Math.min(broad ? 0.56 : 0.46, gap * 0.5 - 0.045);
          const trim2 = Math.min(0.084, gap * 0.5 - half2 - 2e-3);
          if (!measured2 && (x - half2 - trim2 < lo || x + half2 + trim2 > hi || !fl && blocks(x, half2 + trim2))) continue;
          const between = measured2 && i + 1 < n && widths[i + 1] ? row[i + 1] - widths[i + 1] - x - half2 : 0;
          const joinedRight = between > 0.078 && between <= 0.172;
          const panels = shutter && gap > 2 * half2 + (measured2 ? 0.9 : 1) && x - half2 - 0.44 > lo && x + half2 + 0.44 < hi && (fl || !blocks(x, half2 + 0.44));
          for (let side = -1; side <= 1; side += 2) {
            if (side < 0 && joinedLeft) continue;
            if (side > 0 && joinedRight) {
              put2(x + half2 + between * 0.5, between, bottom - 0.019, top + 0.021, 0.065, JOIN);
              continue;
            }
            put2(x + side * (half2 + trim2 * 0.5), trim2, bottom - 0.023, top + 0.023, 0.048, CASING);
            if (panels) put2(x + side * (half2 + 0.27), 0.34, bottom - 0.02, top + 0.02, 0.068, SHUTTER);
          }
          joinedLeft = joinedRight;
          if (!front && !measured2) {
            put2(x, 2 * half2 + 0.223, bottom - 0.097, bottom - 0.017, 0.106, LEDGE);
            put2(x, 2 * half2 + 0.184, top + 0.018, top + 0.098, 0.071, LEDGE);
          }
        }
      }
      if (wood) {
        if (leftClear) put2(0.065, 0.13, found, eave2 - 0.024, 0.037, PILASTER);
        if (rightClear) put2(len - 0.065, 0.13, found, eave2 - 0.024, 0.037, PILASTER);
        if (!(flags & 8)) for (const d of doors) {
          const top = found + (cls === 3 || cls >= 14 ? 2.51 : 2.05);
          if (top + 0.207 > eave2 || d - 0.727 < lo || d + 0.727 > hi || garages.some(([g, r]) => Math.abs(d - g) < r + 0.84) || doors.some((other) => other !== d && Math.abs(d - other) < 1.46)) continue;
          for (let side = -1; side <= 1; side += 2) {
            const x = d + side * 0.53;
            put2(x, 0.109, found, top, 0.087, PILASTER);
            put2(x, 0.14, found, found + 0.23, 0.119, LEDGE);
            put2(x, 0.149, top - 0.113, top, 0.125, LEDGE);
          }
          put2(d, 1.286, top, top + 0.123, 0.113, FASCIA);
          put2(d, 1.403, top + 0.123, top + 0.206, 0.176, CROWN);
        }
      }
      if (!(flags & 1) && (wood || cls === 14) && fh + knee - head > 0.26) {
        put2((lo + hi) * 0.5, span, eave2 - 0.183, eave2 - 0.092, 0.063, FASCIA);
        put2((lo + hi) * 0.5, span, eave2 - 0.092, eave2 - 0.019, 0.118, CROWN);
      }
      if (used === STRIDE * LIMIT) break;
    }
    return data.slice(0, used);
  }

  // src/tree_anchors.js
  var treeRegions = ["17_10", "18_10", "17_11", "18_11"];
  var anchorKey = "data/cambridge.bin";
  function checksum(bytes) {
    let h = 2166136261;
    for (const b of bytes) h = Math.imul(h ^ b, 16777619);
    return h >>> 0;
  }
  function readAnchors(bytes) {
    if (!(bytes instanceof Uint8Array) || bytes.length < 12 || bytes.length > 2e6) return null;
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const n = v.getUint32(4, true);
    if (v.getUint32(0, true) !== 826364995 || n < 1 || n > treeRegions.length || v.getUint32(8, true) !== checksum(bytes.subarray(12))) return null;
    const regions = /* @__PURE__ */ new Map();
    let p = 12;
    for (let i = 0; i < n; i++) {
      if (p + 12 > bytes.length) return null;
      const key2 = treeRegions[v.getUint32(p, true)], fingerprint = v.getUint32(p + 4, true), count = v.getUint32(p + 8, true);
      p += 12;
      if (!key2 || regions.has(key2) || count > 5e4 || p + count * 9 > bytes.length) return null;
      const roots = /* @__PURE__ */ new Map();
      let prev = -1;
      for (let j = 0; j < count; j++, p += 9) {
        const q = v.getUint32(p, true), dx = v.getInt16(p + 4, true) / 100, dy = v.getInt16(p + 6, true) / 100, species = v.getInt8(p + 8);
        if (q <= prev || Math.hypot(dx, dy) > 2.21 || species < -1 || species > 6) return null;
        roots.set(q, { dx, dy, species });
        prev = q;
      }
      regions.set(key2, { fingerprint, roots, last: prev });
    }
    return p === bytes.length ? regions : null;
  }
  function attachRoots(regions, key2, bytes, n) {
    const r = regions?.get(key2);
    return r && r.last < n && r.fingerprint === checksum(bytes) ? r.roots : null;
  }
  function stemAxes(axes, permutation) {
    if (!axes?.size) return null;
    const result = [];
    for (let i = 0; i < permutation.length; i++) {
      const v = axes.get(permutation[i]);
      if (v) result.push(i, v[0], v[1], v[2]);
    }
    return result;
  }
  function awayFromBuildings(near, x, y) {
    if (!near) return true;
    for (let i = 0; i < near.length; i += 16) {
      const dx = x - near[i], dy = y - near[i + 1], w = 0.5 * near[i + 2] + 0.55, d = 0.5 * near[i + 3] + 0.55;
      if (dx * dx + dy * dy > w * w + d * d) continue;
      const c2 = Math.cos(near[i + 4]), s2 = Math.sin(near[i + 4]);
      if (Math.abs(c2 * dx + s2 * dy) < w && Math.abs(c2 * dy - s2 * dx) < d) return false;
    }
    return true;
  }

  // src/green.js
  function squarePoint(x, y) {
    const dx = x - 272.6065, dy = y - 492.64076;
    return [148480 + 0.22204 * dx - 987e-6 * dy, 92275.5 - 991e-6 * dx - 0.22122 * dy];
  }
  var site = (k, x, y, h) => {
    const [e, n] = squarePoint(x, y);
    return { k, x: e, y: n, h, square: true };
  };
  var squareSites = [
    site("column", 469, 495, 12.192),
    site("honor", 533, 483, 3.65)
  ];
  function inMemorial(x, y) {
    if (x < 148517 || x > 148546 || y < 92268 || y > 92286) return false;
    const [m, c2] = squareSites;
    return (x - m.x) ** 2 + (y - m.y) ** 2 < 5.8 ** 2 || (x - c2.x) ** 2 + (y - c2.y) ** 2 < 6.55 ** 2;
  }

  // src/great_bridge.js
  var BRIDGE_XS = [2, 0, 0, 0, 0, 0, 0, 15, 29];
  function restoreGreatBridge(r) {
    if (r.rx !== 12 || r.ry !== 7 || r.nRoads !== 1759 || r.nPts !== 23810) return;
    const { px, py, pz, cum, rStart, rCount, rName, rFlags } = r;
    for (const [i, a, n, name, flag] of [
      [253, 6354, 13, 4092, 32],
      [1449, 19744, 2, 1428, 0],
      [1450, 19746, 5, 1428, 128],
      [1425, 19535, 3, 1428, 128]
    ])
      if (rStart[i] !== a || rCount[i] !== n || rName[i] !== name || rFlags[i] !== flag) return;
    for (const [i, x, y, z] of [
      [6366, 6545.78, 9745.89, 129.95],
      [19744, 6555.51, 9748.25, 127.65],
      [19745, 6565.11, 9749.89, 129.35],
      [19746, 6565.11, 9749.89, 129.35],
      [19747, 6575.22, 9751.02, 129.8],
      [19748, 6585.34, 9751.92, 130.05],
      [19749, 6595.5, 9752.38, 130.15],
      [19750, 6605.67, 9752.33, 130.2],
      [19535, 6605.67, 9752.33, 130.2]
    ])
      if (!(Math.hypot(px[i] - x, py[i] - y, pz[i] - z) < 3e-3)) return;
    const dx = 0.9857050285, dy = 0.1684802563, v = 0.887;
    for (const [i, u] of [[6366, -8.85], [19744, -8.85], [19745, 8.85], [19746, 8.85]]) {
      px[i] = 147926.141901 - r.x0 + dx * u - dy * v;
      py[i] = 92213.986056 - r.y0 + dy * u + dx * v;
      pz[i] = 129.868168434 - 4202132e-9 * u - 0.012481847 * v;
    }
    pz.set([129.849, 129.9, 129.978, 130.02], 19747);
    pz[19535] = pz[19750];
    for (const i of [253, 1449, 1450]) {
      const a = rStart[i];
      let s3 = cum[a];
      for (let j = a + 1; j < a + rCount[i]; j++) cum[j] = s3 += Math.hypot(px[j] - px[j - 1], py[j] - py[j - 1]);
    }
    r.rHw[1449] = 6.2;
    rFlags[1449] |= 2;
    r.greatBridge = 1449;
    const river = 1631, start = rStart[river];
    if (start !== 21647 || rCount[river] !== 25 || r.rCls[river] !== 18 || r.rHw[river] !== 6.25) return;
    for (const [i, x, y] of [[21651, 147926.6, 92221.8], [21652, 147928.4, 92200.65]])
      if (!(Math.hypot(r.x0 + px[i] - x, r.y0 + py[i] - y, pz[i] - 125.05) < 0.01)) return;
    for (const [i, cross] of [[21651, 10], [21652, -10]]) {
      px[i] = (px[19744] + px[19745]) / 2 - dy * cross;
      py[i] = (py[19744] + py[19745]) / 2 + dx * cross;
    }
    let s2 = cum[start];
    for (let j = start + 1; j < start + rCount[river]; j++) cum[j] = s2 += Math.hypot(px[j] - px[j - 1], py[j] - py[j - 1]);
    r.frenchRiver = river;
  }
  function inGreatOpening(mx, my) {
    if (Math.abs(my - 92214) > 16 || Math.abs(mx - 147926) > 12) return false;
    return Math.abs((mx - 147926.141901) * 0.9857050285 + (my - 92213.986056) * 0.1684802563) < 7.55;
  }
  function frenchRiverPaint(nr, streetEdge) {
    return nr.reg.frenchRiver === nr.road ? nr.u : streetEdge;
  }

  // src/market_walks.js
  var east = 216675.2;
  var north = 126775.46;
  var bearing = 0.1315;
  var c = Math.cos(bearing);
  var s = Math.sin(bearing);
  var westEnd = -90;
  var eastEnd = 91;
  var south = -39.5;
  var northSide = 28;
  var fixHi = [
    [4708, 2752, 128],
    [4708, 2753, 131, 130, 131],
    [4708, 2754, 128, 122, 126],
    [4708, 2755, 129, 128, 128]
  ];
  var fixLo = [[2354, 1376, 128, 127], [2354, 1377, 127, 127]];
  function restoreMarketGrade(data, w, h, range) {
    const rows = w === 7168 && h === 4096 ? fixHi : w === 3584 && h === 2048 ? fixLo : null;
    if (!rows || !data || data.length !== w * h || Math.abs(range - 552.23308364) > 1e-3) return 0;
    for (const row of rows) for (let i = 2; i < row.length; i++) {
      if (data[row[0] + row[1] * w + i - 2] !== row[i]) return 0;
    }
    const inland = Math.ceil(127.5 * (1 + 34 / range));
    let count = 0;
    for (const row of rows) for (let i = 2; i < row.length; i++) {
      data[row[0] + row[1] * w + i - 2] = inland;
      count++;
    }
    return count;
  }
  var MARKET_WALKS = (
    /* glsl */
    `
  // Fit the material to the survey rather than screen coordinates.
  vec2 mq=m-vec2(${east},${north});
  if(abs(mq.x)<100. && abs(mq.y)<55. && dist<2600.) {
    vec2 q=mat2(${c},-${s},${s},${c})*mq;
    float edgeM=min(min(q.x-(${westEnd.toFixed(1)}),${eastEnd.toFixed(1)}-q.x),
                    min(q.y-(${south.toFixed(1)}),${northSide.toFixed(1)}-q.y));
    float aaM=clamp(fp*.53,.025,1.1);
    float mall=smoothstep(-aaM,aaM,edgeM)*(1.-smoothstep(1500.,2600.,dist));
    if(mall>0.) {
      // Keep the walking surface continuous across tile boundaries. Retain
      // surveyed street paint at the perimeter, wet reflections and snow.
      water*=1.-mall;
      float pathK=mall*(1.-paved)*(1.-bed);
      float along=abs(q.y-(q.y<0.?-28.45:22.8));
      float halfPath=q.y<0.?3.92:2.15;
      float band=abs(along-halfPath);
      float brick=1.-smoothstep(halfPath-aaM,halfPath+aaM,along);
      float border=1.-smoothstep(.34-aaM,.34+aaM,band);
      vec3 red=roadSurface(2,q,vec2(48.),1.20,nC);
      vec3 blocks=roadSurface(3,q,vec2(48.),1.08,nC);
      float seam=abs(fract(q.x/1.24)-.5)*1.24;
      vec3 granite=vec3(.32,.303,.271)*(.86+.23*nC+.08*nB)
        *(1.-.32*sLine(seam,.009,aaM*2.));
      land=mix(land,mix(mix(blocks,red,brick),granite,border),pathK);
      forest*=1.-pathK;
      lcLawn*=1.-pathK;
      lcSoil*=1.-pathK;
      lcPave=mix(lcPave,1.,pathK);
    }
  }
`
  );

  // src/streets_data.js
  var RS = 2 * Math.PI * 3e4 / 16;
  var MARGIN = 64;
  var SPAN = RS + 2 * MARGIN;
  var clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  function parseStreets(e) {
    const dv = new DataView(e.buffer, e.byteOffset, e.byteLength);
    if (dv.getUint32(0, true) !== 861099091) throw new Error("bad streets file");
    const covW = dv.getUint32(4, true), covCell = dv.getUint32(8, true) / 100;
    const nPR = dv.getUint32(12, true), nPV = dv.getUint32(16, true), nWR = dv.getUint32(20, true), nWV = dv.getUint32(24, true), nT = dv.getUint32(28, true);
    const flags = dv.getUint32(36, true);
    let p = 64;
    const rowB = covW + 7 >> 3;
    const cov = e.slice(p, p + covW * rowB);
    p += covW * rowB;
    p = p + 3 & ~3;
    let paint = null;
    if (flags & 1) {
      paint = e.slice(p, p + covW * rowB);
      p += covW * rowB;
      p = p + 3 & ~3;
    }
    const ringSet = (nR, nV) => {
      const rings = new Uint32Array(e.buffer.slice(e.byteOffset + p, e.byteOffset + p + nR * 8));
      p += nR * 8;
      const q = new Uint16Array(e.buffer.slice(e.byteOffset + p, e.byteOffset + p + nV * 4));
      p += nV * 4;
      p = p + 3 & ~3;
      const pv = new Float32Array(nV * 2);
      for (let i = 0; i < nV * 2; i++) pv[i] = q[i] / 65535 * SPAN - MARGIN;
      return { nR, nV, rings, pv, grid: null };
    };
    const pave = ringSet(nPR, nPV), water = ringSet(nWR, nWV);
    const tab = /* @__PURE__ */ new Map(), t0 = p + nT * 12;
    for (let i = 0; i < nT; i++) tab.set(dv.getUint32(p + i * 12, true), [t0 + dv.getUint32(p + i * 12 + 4, true), dv.getUint32(p + i * 12 + 8, true)]);
    let kerbs = null;
    const kN = dv.getUint32(44, true);
    if (kN) {
      kerbs = /* @__PURE__ */ new Map();
      let q = dv.getUint32(40, true);
      for (let i = 0; i < kN; i++) {
        const ri = dv.getUint32(q, true), n = dv.getUint32(q + 4, true);
        q += 8;
        const P2 = new Array(n);
        for (let j = 0; j < n; j++, q += 8) P2[j] = [dv.getInt32(q, true) / 100, dv.getInt16(q + 4, true) / 100, dv.getInt16(q + 6, true) / 100];
        kerbs.set(ri, P2);
      }
    }
    let ramps = null;
    const rN = dv.getUint32(52, true);
    if (rN) {
      ramps = { list: [], byTile: /* @__PURE__ */ new Map() };
      const TSl = RS / 64;
      let q = dv.getUint32(48, true);
      for (let i = 0; i < rN; i++) {
        const fx = dv.getFloat32(q, true), fy = dv.getFloat32(q + 4, true);
        const W = dv.getUint16(q + 8, true) / 100, F = dv.getUint16(q + 10, true) / 100, D2 = dv.getUint16(q + 12, true) / 100;
        const mat = dv.getUint8(q + 14), fl = dv.getUint8(q + 15), n = dv.getUint16(q + 16, true), sB = dv.getUint16(q + 18, true) / 100;
        q += 20;
        const P2 = new Float64Array(n * 2), cum = new Float64Array(n);
        let bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
        for (let j = 0; j < n; j++, q += 4) {
          const x = fx + dv.getInt16(q, true) / 100, y = fy + dv.getInt16(q + 2, true) / 100;
          P2[j * 2] = x;
          P2[j * 2 + 1] = y;
          if (j) cum[j] = cum[j - 1] + Math.hypot(x - P2[j * 2 - 2], y - P2[j * 2 - 1]);
          bx0 = Math.min(bx0, x);
          by0 = Math.min(by0, y);
          bx1 = Math.max(bx1, x);
          by1 = Math.max(by1, y);
        }
        const m = D2 + 0.4;
        const r = { fx, fy, W, F, D: D2, mat, fl, P: P2, cum, sB, bx0: bx0 - m, by0: by0 - m, bx1: bx1 + m, by1: by1 + m };
        ramps.list.push(r);
        const i0 = clamp(Math.floor(r.bx0 / TSl), 0, 63), i1 = clamp(Math.floor(r.bx1 / TSl), 0, 63);
        const j0 = clamp(Math.floor(r.by0 / TSl), 0, 63), j1 = clamp(Math.floor(r.by1 / TSl), 0, 63);
        for (let tj = j0; tj <= j1; tj++) for (let ti = i0; ti <= i1; ti++) {
          const k = tj * 64 + ti;
          if (!ramps.byTile.has(k)) ramps.byTile.set(k, []);
          ramps.byTile.get(k).push(r);
        }
      }
    }
    let poles = null;
    const pN = dv.getUint32(60, true);
    if (pN) {
      poles = { list: [], byTile: /* @__PURE__ */ new Map() };
      const TSl = RS / 64;
      let q = dv.getUint32(56, true);
      for (let i = 0; i < pN; i++, q += 16) {
        const x = dv.getFloat32(q, true), y = dv.getFloat32(q + 4, true), a = dv.getUint16(q + 8, true) / 65536 * 2 * Math.PI;
        const p2 = { x, y, tx: Math.cos(a), ty: Math.sin(a), side: dv.getInt8(q + 10), carries: dv.getUint8(q + 11), next: dv.getInt32(q + 12, true) };
        poles.list.push(p2);
        const k = clamp(Math.floor(y / TSl), 0, 63) * 64 + clamp(Math.floor(x / TSl), 0, 63);
        if (!poles.byTile.has(k)) poles.byTile.set(k, []);
        poles.byTile.get(k).push(i);
      }
    }
    return { e, dv, covW, covCell, rowB, cov, paint, pave, water, tab, kerbs, ramps, poles };
  }
  function streetsPainted(st2, lx, ly) {
    const cx = Math.floor(lx / st2.covCell), cy = Math.floor(ly / st2.covCell);
    if (cx < 0 || cy < 0 || cx >= st2.covW || cy >= st2.covW) return false;
    const bm = st2.paint || st2.cov;
    return (bm[cy * st2.rowB + (cx >> 3)] >> (cx & 7) & 1) === 1;
  }
  function streetsCovered(st2, lx, ly) {
    const cx = Math.floor(lx / st2.covCell), cy = Math.floor(ly / st2.covCell);
    if (cx < 0 || cy < 0 || cx >= st2.covW || cy >= st2.covW) return false;
    return (st2.cov[cy * st2.rowB + (cx >> 3)] >> (cx & 7) & 1) === 1;
  }
  var PAVE = { GC: 8, GR: 6.5, R: 4.5 };
  var WATER = { GC: 32, GR: 50, R: 48 };
  var IC = 4;
  function buildGrid(rs, P2) {
    const { rings, pv, nR, nV } = rs, { GC: GC2, GR } = P2;
    const next = new Int32Array(nV), prev = new Int32Array(nV), kind = new Uint8Array(nV);
    for (let r = 0; r < nR; r++) {
      const f = rings[r * 2], n = rings[r * 2 + 1] & 16777215, k = rings[r * 2 + 1] >>> 24;
      for (let i = 0; i < n; i++) {
        next[f + i] = f + (i + 1) % n;
        prev[f + i] = f + (i + n - 1) % n;
        kind[f + i] = k;
      }
    }
    let bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
    for (let i = 0; i < nV; i++) {
      const x = pv[i * 2], y = pv[i * 2 + 1];
      if (x < bx0) bx0 = x;
      if (x > bx1) bx1 = x;
      if (y < by0) by0 = y;
      if (y > by1) by1 = y;
    }
    if (!nV) {
      bx0 = by0 = 0;
      bx1 = by1 = 1;
    }
    const ox = bx0 - GR, oy = by0 - GR;
    const NX2 = Math.max(1, Math.ceil((bx1 - bx0 + 2 * GR) / GC2)), NY2 = Math.max(1, Math.ceil((by1 - by0 + 2 * GR) / GC2));
    const cnt = new Uint32Array(NX2 * NY2 + 1);
    const each = (fn) => {
      for (let i = 0; i < nV; i++) {
        const j = next[i], ax2 = pv[i * 2], ay = pv[i * 2 + 1], bx = pv[j * 2], by = pv[j * 2 + 1];
        const x0 = Math.max(0, Math.floor((Math.min(ax2, bx) - GR - ox) / GC2)), x1 = Math.min(NX2 - 1, Math.floor((Math.max(ax2, bx) + GR - ox) / GC2));
        const y0 = Math.max(0, Math.floor((Math.min(ay, by) - GR - oy) / GC2)), y1 = Math.min(NY2 - 1, Math.floor((Math.max(ay, by) + GR - oy) / GC2));
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) fn(y * NX2 + x, i);
      }
    };
    each((c2) => cnt[c2 + 1]++);
    for (let c2 = 0; c2 < NX2 * NY2; c2++) cnt[c2 + 1] += cnt[c2];
    const items = new Uint32Array(cnt[NX2 * NY2]), fill = cnt.slice(0, NX2 * NY2);
    each((c2, i) => {
      items[fill[c2]++] = i;
    });
    const MX = Math.max(1, Math.ceil((bx1 - bx0) / IC) + 1), MY = Math.max(1, Math.ceil((by1 - by0) / IC) + 1), rowB = MX + 7 >> 3;
    const all = new Uint8Array(MY * rowB), sub = new Uint8Array(MY * rowB);
    const band = [];
    for (let r = 0; r < MY; r++) band.push([]);
    for (let i = 0; i < nV; i++) {
      const j = next[i], ay = pv[i * 2 + 1], by = pv[j * 2 + 1];
      const r0 = Math.max(0, Math.floor((Math.min(ay, by) - by0) / IC - 0.5)), r1 = Math.min(MY - 1, Math.ceil((Math.max(ay, by) - by0) / IC - 0.5));
      for (let r = r0; r <= r1; r++) band[r].push(i);
    }
    const xs = [], xu = [];
    for (let r = 0; r < MY; r++) {
      const y = by0 + (r + 0.5) * IC;
      xs.length = 0;
      xu.length = 0;
      for (const i of band[r]) {
        const j = next[i], ax2 = pv[i * 2], ay = pv[i * 2 + 1], bx = pv[j * 2], by = pv[j * 2 + 1];
        if (ay <= y === by <= y) continue;
        const x = ax2 + (y - ay) / (by - ay) * (bx - ax2);
        xs.push(x);
        if (kind[i] & 1) xu.push(x);
      }
      for (const [list, ras] of [[xs, all], [xu, sub]]) {
        if (list.length < 2) continue;
        list.sort((a, b) => a - b);
        for (let k = 0; k + 1 < list.length; k += 2) {
          const c0 = Math.max(0, Math.ceil((list[k] - bx0) / IC - 0.5)), c1 = Math.min(MX - 1, Math.floor((list[k + 1] - bx0) / IC - 0.5));
          for (let c2 = c0; c2 <= c1; c2++) ras[r * rowB + (c2 >> 3)] |= 1 << (c2 & 7);
        }
      }
    }
    rs.grid = { GC: GC2, ox, oy, NX: NX2, NY: NY2, start: cnt, items, next, prev, kind, bx0, by0, MX, MY, rowB, all, sub };
    return rs.grid;
  }
  var _d = { sub: false, far: false };
  function ringDist(rs, P2, lx, ly) {
    const g = rs.grid || buildGrid(rs, P2), pv = rs.pv, R3 = P2.R;
    const gx = Math.floor((lx - g.ox) / g.GC), gy = Math.floor((ly - g.oy) / g.GC);
    let best = 1e18, bi = -1, bt = 0;
    if (gx >= 0 && gy >= 0 && gx < g.NX && gy < g.NY) {
      const c2 = gy * g.NX + gx;
      for (let k = g.start[c2], e = g.start[c2 + 1]; k < e; k++) {
        const i = g.items[k], j = g.next[i];
        const ax2 = pv[i * 2], ay = pv[i * 2 + 1], dx = pv[j * 2] - ax2, dy = pv[j * 2 + 1] - ay, l2 = dx * dx + dy * dy;
        const t = l2 > 1e-9 ? clamp(((lx - ax2) * dx + (ly - ay) * dy) / l2, 0, 1) : 0;
        const ex = lx - ax2 - dx * t, ey = ly - ay - dy * t, d2 = ex * ex + ey * ey;
        if (d2 < best) {
          best = d2;
          bi = i;
          bt = t;
        }
      }
    }
    if (bi < 0 || best > R3 * R3) {
      _d.far = true;
      const r = Math.floor((ly - g.by0) / IC), c2 = Math.floor((lx - g.bx0) / IC);
      if (r < 0 || c2 < 0 || r >= g.MY || c2 >= g.MX) {
        _d.sub = false;
        return R3;
      }
      const on = g.all[r * g.rowB + (c2 >> 3)] >> (c2 & 7) & 1;
      _d.sub = on === 1 && (g.sub[r * g.rowB + (c2 >> 3)] >> (c2 & 7) & 1) === 1;
      return on ? -R3 : R3;
    }
    _d.far = false;
    const nrm = (i) => {
      const j = g.next[i], dx = pv[j * 2] - pv[i * 2], dy = pv[j * 2 + 1] - pv[i * 2 + 1], l = Math.hypot(dx, dy) || 1;
      return [-dy / l, dx / l];
    };
    let inside2;
    if (bt > 0 && bt < 1) {
      const [nx, ny] = nrm(bi);
      inside2 = (lx - pv[bi * 2]) * nx + (ly - pv[bi * 2 + 1]) * ny > 0;
    } else {
      const v = bt <= 0 ? bi : g.next[bi], n1 = nrm(g.prev[v]), n2 = nrm(v);
      inside2 = (lx - pv[v * 2]) * (n1[0] + n2[0]) + (ly - pv[v * 2 + 1]) * (n1[1] + n2[1]) > 0;
    }
    _d.sub = (g.kind[bi] & 1) === 1;
    const d = Math.sqrt(best);
    return inside2 ? -d : d;
  }
  var _pave = { unpaved: false };
  function streetsPaving(st2, lx, ly) {
    const d = ringDist(st2.pave, PAVE, lx, ly);
    _pave.unpaved = _d.sub;
    return clamp(d, -1.5, 4.5);
  }
  var SHORE_R = WATER.R;
  var _water = { far: false };
  function streetsWater(st2, lx, ly) {
    if (!st2.water.nR) {
      _water.far = true;
      return WATER.R;
    }
    const d = ringDist(st2.water, WATER, lx, ly);
    _water.far = _d.far;
    return d;
  }

  // src/common.js
  var R = 3e4;
  var C = 2 * Math.PI * R;
  var ROOT = C / 4;
  var NX = 7;
  var NY = 4;
  var L = NX * ROOT;
  var G0 = 9.81;
  var OMEGA = Math.sqrt(G0 / R);
  async function decodePNG(buf) {
    const u8 = new Uint8Array(buf), dv = new DataView(buf);
    let p = 8, w = 0, h = 0, bits = 0, ct = 0;
    const idat = [];
    while (p < u8.length) {
      const len = dv.getUint32(p);
      const type = String.fromCharCode(u8[p + 4], u8[p + 5], u8[p + 6], u8[p + 7]);
      if (type === "IHDR") {
        w = dv.getUint32(p + 8);
        h = dv.getUint32(p + 12);
        bits = u8[p + 16];
        ct = u8[p + 17];
        if (u8[p + 20]) throw new Error("interlaced PNG not supported");
      } else if (type === "IDAT") idat.push(u8.subarray(p + 8, p + 8 + len));
      else if (type === "IEND") break;
      p += 12 + len;
    }
    const ch = ct === 0 ? 1 : ct === 2 ? 3 : ct === 4 ? 2 : ct === 6 ? 4 : 0;
    if (!ch || bits !== 8 && bits !== 16) throw new Error("unsupported PNG layout");
    const bpp = ch * bits / 8, stride = w * bpp;
    const stream = new Blob(idat).stream().pipeThrough(new DecompressionStream("deflate"));
    const raw = new Uint8Array(await new Response(stream).arrayBuffer());
    if (raw.length < (stride + 1) * h) throw new Error("truncated PNG data");
    const out = new Uint8Array(stride * h);
    for (let y = 0; y < h; y++) {
      const f = raw[y * (stride + 1)], ri = y * (stride + 1) + 1, oi = y * stride, pi = oi - stride;
      if (f === 0) out.set(raw.subarray(ri, ri + stride), oi);
      else if (f === 1) {
        for (let x = 0; x < bpp; x++) out[oi + x] = raw[ri + x];
        for (let x = bpp; x < stride; x++) out[oi + x] = raw[ri + x] + out[oi + x - bpp] & 255;
      } else if (f === 2) {
        if (y === 0) out.set(raw.subarray(ri, ri + stride), oi);
        else for (let x = 0; x < stride; x++) out[oi + x] = raw[ri + x] + out[pi + x] & 255;
      } else if (f === 3) {
        for (let x = 0; x < stride; x++) {
          const a = x >= bpp ? out[oi + x - bpp] : 0, b = y > 0 ? out[pi + x] : 0;
          out[oi + x] = raw[ri + x] + (a + b >> 1) & 255;
        }
      } else if (f === 4) {
        for (let x = 0; x < stride; x++) {
          const a = x >= bpp ? out[oi + x - bpp] : 0, b = y > 0 ? out[pi + x] : 0, c2 = x >= bpp && y > 0 ? out[pi + x - bpp] : 0;
          const pp = a + b - c2, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c2);
          out[oi + x] = raw[ri + x] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c2) & 255;
        }
      } else throw new Error("bad PNG filter");
    }
    if (bits === 16) {
      const o16 = new Uint16Array(out.buffer);
      for (let i = 0, j = 0; i < o16.length; i++, j += 2) o16[i] = out[j] << 8 | out[j + 1];
      return { w, h, ch, bits, data: o16 };
    }
    return { w, h, ch, bits, data: out };
  }
  var clamp2 = (x, a, b) => x < a ? a : x > b ? b : x;
  var smoothstep = (a, b, x) => {
    const t = clamp2((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  var mix = (a, b, t) => a + (b - a) * t;
  var wrapY = (my) => {
    my %= C;
    return my < 0 ? my + C : my;
  };
  function hash2(i, j) {
    let h = Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263) | 0;
    h = Math.imul(h ^ h >>> 13, 1274126177);
    return ((h ^ h >>> 16) >>> 0) / 4294967296;
  }
  function vnoise(x, y) {
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const a = hash2(i, j), b = hash2(i + 1, j), c2 = hash2(i, j + 1), d = hash2(i + 1, j + 1);
    return a + (b - a) * u + (c2 - a) * v + (a - b - c2 + d) * u * v;
  }
  function cyl(mx, my, h, out) {
    const th = my / R, r = R - h;
    out[0] = mx - L / 2;
    out[1] = -r * Math.cos(th);
    out[2] = -r * Math.sin(th);
    return out;
  }
  function uncyl(p, out) {
    const r = Math.hypot(p[1], p[2]);
    let th = Math.atan2(-p[2], -p[1]);
    if (th < 0) th += 2 * Math.PI;
    out[0] = p[0] + L / 2;
    out[1] = th * R;
    out[2] = R - r;
    return out;
  }
  var RS2 = ROOT / 4;
  var RNX = NX * 4;
  var RNY = NY * 4;
  var RM = 160;
  var RCELL = 128;
  var RREG = 72;
  var N_ADS = 20;
  var WCELL = 32;
  var WPAD = 14;
  var DCELL = 256;
  var DLAB = 8;
  var DREACH = 240;
  var SEA_PAD = 40;
  var DECK_T = 0.95;
  var DECK_JOINT = 2;
  var ROAD_RANK = [0, 5, 1, 6, 2, 7, 3, 8, 4, 9, 10, 11, 12, 13, 22, 23, 20, 21, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37];
  var VERSIONS = null;
  function setVersions(v) {
    VERSIONS = v || null;
  }
  var websterBase = "data/b3/12_7.png";
  var websterUpdate = "data/Webster.b3.png";
  function assetPath(path) {
    if (path === websterBase && VERSIONS?.[websterBase] === "56145003dc" && VERSIONS["data/r2/12_7.png"] === "ac0149bc65" && VERSIONS[websterUpdate] === "c0eb7eafec") return websterUpdate;
    return path;
  }
  function vurl(path) {
    path = assetPath(path);
    const h = VERSIONS && VERSIONS[path];
    return h ? path + "?h=" + h : path;
  }
  async function fetchRetry(url, opts) {
    for (let i = 0; ; i++) {
      try {
        const r = await fetch(url, opts);
        if (r.ok || i >= 4 || r.status < 500 && r.status !== 408 && r.status !== 429) return r;
      } catch (e) {
        if (i >= 4) throw e;
      }
      await new Promise((res) => setTimeout(res, 500 * 2 ** i));
    }
  }
  var WALL_GAP = 0.9;
  var TUN_H = 5.6;
  var DECKS = false;
  function setDecks(on) {
    DECKS = !!on;
  }
  var regionKey = (rx, ry) => ry * RNX + rx;
  var EMPTY_REGION = { nRoads: 0, nBld: 0, empty: true };
  function parseRegion(buf, rx, ry) {
    const dv = new DataView(buf);
    if (dv.getUint32(0, true) !== 844254799) throw new Error("bad region file");
    const nR = dv.getUint32(4, true), nP = dv.getUint32(8, true), nB2 = dv.getUint32(12, true), cells = dv.getUint32(16, true);
    const reg = { rx, ry, x0: rx * RS2, y0: ry * RS2, nRoads: nR, nPts: nP, nBld: nB2, cells, used: 0 };
    const rStart = reg.rStart = new Int32Array(nR), rCount = reg.rCount = new Int32Array(nR);
    reg.rCls = new Uint8Array(nR);
    reg.rLanes = new Uint8Array(nR);
    reg.rFlags = new Uint8Array(nR);
    reg.rMph = new Uint8Array(nR);
    reg.rHw = new Float32Array(nR);
    reg.rName = new Int32Array(nR);
    const rS0 = new Float32Array(nR);
    let p = 32;
    for (let i = 0; i < nR; i++, p += 20) {
      rStart[i] = dv.getUint32(p, true);
      rCount[i] = dv.getUint16(p + 4, true);
      reg.rCls[i] = dv.getUint8(p + 6);
      reg.rLanes[i] = dv.getUint8(p + 7);
      reg.rFlags[i] = dv.getUint8(p + 8);
      reg.rMph[i] = dv.getUint8(p + 9);
      reg.rHw[i] = dv.getUint16(p + 10, true) / 200;
      reg.rName[i] = dv.getUint32(p + 12, true);
      rS0[i] = dv.getFloat32(p + 16, true);
    }
    const lm = LANES ? LANES.get(ry * RNX + rx) : null;
    if (lm) {
      for (const [ri, rec] of lm) if (rec[3] > 0 && ri < nR) reg.rHw[ri] = rec[3] / 100;
    }
    const xs = new Int32Array(buf.slice(p, p + nP * 4));
    p += nP * 4;
    const ys = new Int32Array(buf.slice(p, p + nP * 4));
    p += nP * 4;
    const zs = new Int16Array(buf.slice(p, p + nP * 2));
    p += nP * 2;
    p = p + 3 & ~3;
    const px = reg.px = new Float32Array(nP), py = reg.py = new Float32Array(nP), pz = reg.pz = new Float32Array(nP);
    const cum = reg.cum = new Float32Array(nP), segR = reg.segR = new Int32Array(nP);
    let nSeg = 0;
    for (let i = 0; i < nR; i++) {
      let x = 0, y = 0, z = 0, acc = rS0[i];
      const s0 = rStart[i], n = rCount[i];
      for (let k = 0; k < n; k++) {
        const q = s0 + k;
        x += xs[q];
        y += ys[q];
        z += zs[q];
        px[q] = x * 0.01;
        py[q] = y * 0.01;
        pz[q] = z * 0.05;
        segR[q] = i;
        if (k > 0) acc += Math.hypot(px[q] - px[q - 1], py[q] - py[q - 1]);
        cum[q] = acc;
      }
      nSeg += Math.max(0, n - 1);
    }
    if (DECKS && rx === 12 && ry === 7) restoreGreatBridge(reg);
    const rEnd = reg.rEnd = new Uint8Array(nR);
    let nDeck = 0;
    for (let i = 0; i < nR; i++) {
      if (!DECKS || !(reg.rFlags[i] & 2) || reg.rCls[i] > 15 || rCount[i] < 2) continue;
      rEnd[i] = 4;
      nDeck++;
    }
    reg.nDeck = nDeck;
    const rTun = reg.rTun = new Uint8Array(nR);
    let nTun = 0;
    for (let i = 0; i < nR; i++) if (reg.rFlags[i] & 4 && !rEnd[i] && reg.rCls[i] < 14 && rCount[i] >= 2) {
      rTun[i] = 1;
      nTun++;
    }
    reg.nTun = nTun;
    const nc = cells * cells + 1;
    reg.bCell = new Uint32Array(buf.slice(p, p + nc * 4));
    p += nc * 4;
    reg.b = new Uint8Array(buf.slice(p, p + nB2 * 12));
    const bflags = dv.getUint32(20, true);
    reg.roof = bflags & 1 ? new Uint16Array(buf.slice(p + nB2 * 12, p + nB2 * 14)) : null;
    const wo = p + nB2 * 12 + (bflags & 1 ? nB2 * 2 : 0);
    reg.wall = bflags & 2 ? new Uint16Array(buf.slice(wo, wo + nB2 * 2)) : null;
    const fo = wo + (bflags & 2 ? nB2 * 2 : 0);
    reg.fac = bflags & 4 ? new Uint16Array(buf.slice(fo, fo + nB2 * 8)) : null;
    reg.hf = null;
    if (bflags & 8) {
      const xo = fo + (bflags & 4 ? nB2 * 8 : 0), nF = dv.getUint32(xo, true);
      const fb = new Uint32Array(nF), fp = new Uint32Array(nF), fk = new Uint8Array(nF), fl = new Uint8Array(nF);
      let q = xo + 4;
      for (let i = 0; i < nF; i++) {
        fb[i] = dv.getUint32(q, true);
        fk[i] = dv.getUint8(q + 4);
        fl[i] = dv.getUint8(q + 5);
        fp[i] = q + 6;
        q += 6 + fl[i] + 3 & ~3;
      }
      reg.hf = { n: nF, b: fb, p: fp, k: fk, len: fl, dv };
    }
    if (DECKS) {
      separateCrossings(reg);
      nDeck = reg.nDeck;
    }
    clearLawrenceRamp(reg);
    joinHighwayGrades(reg);
    const gw = reg.gw = Math.ceil((RS2 + 2 * RM) / RCELL);
    const counts = new Int32Array(gw * gw + 1);
    const visit = (fill) => {
      for (let i = 0; i < nR; i++) {
        const s0 = rStart[i], n = rCount[i];
        for (let k = 0; k < n - 1; k++) {
          const q = s0 + k, ax2 = px[q], ay = py[q], bx = px[q + 1], by = py[q + 1];
          const x0 = clamp2(Math.floor((Math.min(ax2, bx) - RREG + RM) / RCELL), 0, gw - 1), x1 = clamp2(Math.floor((Math.max(ax2, bx) + RREG + RM) / RCELL), 0, gw - 1);
          const y0 = clamp2(Math.floor((Math.min(ay, by) - RREG + RM) / RCELL), 0, gw - 1), y1 = clamp2(Math.floor((Math.max(ay, by) + RREG + RM) / RCELL), 0, gw - 1);
          for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) fill(y * gw + x, q);
        }
      }
    };
    visit((c2) => {
      counts[c2 + 1]++;
    });
    for (let i = 0; i < gw * gw; i++) counts[i + 1] += counts[i];
    const items = new Int32Array(counts[gw * gw]);
    const cursor = counts.slice(0, gw * gw);
    visit((c2, q) => {
      items[cursor[c2]++] = q;
    });
    reg.gstart = counts;
    reg.gitems = items;
    for (let i = 0; i < nR; i++) {
      if (!rEnd[i]) continue;
      const a = rStart[i], b = a + rCount[i] - 1;
      if (!deckRunsOn(reg, i, a, a + 1)) rEnd[i] |= 1;
      if (!deckRunsOn(reg, i, b, b - 1)) rEnd[i] |= 2;
    }
    const rTunJ = reg.rTunJ = new Uint8Array(nR);
    for (let i = 0; i < nR; i++) {
      if (!rTun[i]) continue;
      const a = rStart[i], b = a + rCount[i] - 1;
      for (const [q, bit] of [[a, 1], [b, 2]]) {
        const x = px[q], y = py[q], cx = Math.floor((x + RM) / RCELL), cy = Math.floor((y + RM) / RCELL);
        if (cx < 0 || cy < 0 || cx >= reg.gw || cy >= reg.gw) continue;
        const c2 = cy * reg.gw + cx;
        for (let k = reg.gstart[c2]; k < reg.gstart[c2 + 1] && !(rTunJ[i] & bit); k++) {
          const pi = reg.gitems[k], rj = reg.segR[pi];
          if (rj === i || !rTun[rj]) continue;
          const a2 = rStart[rj], b2 = a2 + rCount[rj] - 1;
          for (const e of [pi, pi + 1]) if ((e === a2 || e === b2) && Math.hypot(px[e] - x, py[e] - y) < 0.5 && Math.abs(pz[e] - pz[q]) < 1.2) {
            rTunJ[i] |= bit;
            break;
          }
        }
      }
    }
    if (nTun) {
      snapTunnelJoints(reg);
      easePortals(reg);
      snapTunnelMerges(reg);
      joinTunnelForks(reg);
    }
    if (nDeck) {
      easeRims(reg);
      snapMerges(reg);
    }
    return reg;
  }
  var PORTAL_TOL = 0.5;
  var PORTAL_G = 0.016;
  var PORTAL_REF = 40;
  var PORTAL_OUT = 64;
  var PORTAL_IN = 80;
  function easePortals(reg) {
    const { px, py, pz, rStart, rCount, rTun, rCls, rHw, cum, segR, gw } = reg;
    const endsAt = (x, y, z) => {
      const out = [], cx = Math.floor((x + RM) / RCELL), cy = Math.floor((y + RM) / RCELL);
      if (cx < 0 || cy < 0 || cx >= gw || cy >= gw) return out;
      const c2 = cy * gw + cx;
      for (let g = reg.gstart[c2]; g < reg.gstart[c2 + 1]; g++) {
        const pi = reg.gitems[g], rj = segR[pi];
        if (rCls[rj] >= 14) continue;
        const a = rStart[rj], b = a + rCount[rj] - 1;
        for (const [q, e] of [[a, 0], [b, 1]]) {
          if (q !== pi && q !== pi + 1 || Math.hypot(px[q] - x, py[q] - y) >= 0.6 || Math.abs(pz[q] - z) >= 1) continue;
          if (!out.some((o) => o[0] === rj && o[1] === e)) out.push([rj, e]);
        }
      }
      return out;
    };
    const walk = (ri, e, maxD) => {
      const a = rStart[ri], b = a + rCount[ri] - 1, q0 = e ? b : a, out = [];
      for (let k = 0; k < rCount[ri]; k++) {
        const q = e ? b - k : a + k, d = Math.abs(cum[q] - cum[q0]);
        out.push(q, d);
        if (d > maxD) break;
      }
      return out;
    };
    const zAt = (w, d) => {
      for (let k = 2; k < w.length; k += 2) if (w[k + 1] >= d) {
        const t = (d - w[k - 1]) / Math.max(1e-6, w[k + 1] - w[k - 1]);
        return pz[w[k - 2]] + (pz[w[k]] - pz[w[k - 2]]) * t;
      }
      return pz[w[w.length - 2]];
    };
    const reach = (w, sg, ri, maxD, open) => {
      const n2 = w.length / 2, last = rCount[ri] - 1;
      for (let k = 1; k < n2; k++) {
        const q = w[2 * k], d = w[2 * k + 1];
        if (d > maxD) return open ? [maxD, zAt(w, maxD), k - 1] : null;
        if (k === last || endsAt(px[q], py[q], pz[q]).some((o) => o[0] !== ri)) return [d, pz[q], k - 1];
        if (d < PORTAL_REF) continue;
        if (sg * (pz[q] - pz[w[2 * k + 2]]) < PORTAL_G * (w[2 * k + 3] - d)) return [d, pz[q], k - 1];
      }
      return null;
    };
    let n = 0;
    for (let i = 0; i < reg.nRoads; i++) {
      if (!rTun[i] || rCls[i] >= 14 || rCount[i] < 2) continue;
      for (const e of [0, 1]) {
        const q = e ? rStart[i] + rCount[i] - 1 : rStart[i], x = px[q], y = py[q];
        if (x < -RM / 2 || y < -RM / 2 || x > RS2 + RM / 2 || y > RS2 + RM / 2) continue;
        const ends = endsAt(x, y, pz[q]), outs = ends.filter((o) => !rTun[o[0]]), ins = ends.filter((o) => rTun[o[0]]);
        if (outs.length !== 1 || outs[0][0] === i) continue;
        const main = ins.reduce((m, o) => (rCls[o[0]] - rCls[m[0]] || rHw[m[0]] - rHw[o[0]] || o[0] - m[0]) < 0 ? o : m, ins[0]);
        if (main[0] !== i || main[1] !== e) continue;
        const [g, ge] = outs[0], wT = walk(i, e, PORTAL_IN), wG = walk(g, ge, PORTAL_OUT);
        if (wT.length < 4 || wG.length < 4) continue;
        const z0 = pz[q], zt = zAt(wT, PORTAL_REF), zg = zAt(wG, PORTAL_REF);
        const sg = z0 - zt > PORTAL_TOL && z0 - zg > PORTAL_TOL ? 1 : zt - z0 > PORTAL_TOL && zg - z0 > PORTAL_TOL ? -1 : 0;
        if (!sg) continue;
        const rT = reach(wT, sg, i, PORTAL_IN, true), rG = reach(wG, sg, g, PORTAL_OUT, false);
        if (!rT || !rG) continue;
        const [eT, zT, nT] = rT, [eG, zG, nG] = rG;
        const line = (u) => zG + (zT - zG) * (u + eG) / (eT + eG), dz0 = line(0) - z0;
        for (let k = 1; k <= nT; k++) pz[wT[2 * k]] = line(wT[2 * k + 1]);
        for (let k = 1; k <= nG; k++) pz[wG[2 * k]] = line(-wG[2 * k + 1]);
        for (const [r, re] of ends) {
          if (r === i || r === g) {
            pz[re ? rStart[r] + rCount[r] - 1 : rStart[r]] = line(0);
            continue;
          }
          const L2 = cum[rStart[r] + rCount[r] - 1] - cum[rStart[r]], E = Math.min(PORTAL_REF, L2), w = walk(r, re, E);
          for (let k = 0; k < w.length; k += 2) {
            const f = 1 - w[k + 1] / E;
            if (f > 0) pz[w[k]] += dz0 * f * f * (3 - 2 * f);
          }
        }
        n++;
        (reg.portalsEased || (reg.portalsEased = [])).push(Math.round(reg.x0 + x), Math.round(reg.y0 + y), dz0);
      }
    }
    reg.nPortals = n;
  }
  var TUN_MERGE_DZ = 2.5;
  var TUN_MERGE_EASE = 80;
  function snapTunnelMerges(reg) {
    const { px, py, pz, rStart, rCount, rTun, rTunJ, rCls, rHw, cum, segR } = reg;
    const order = [];
    for (let i = 0; i < reg.nRoads; i++) if (rTun[i]) order.push(i);
    if (order.length < 2) return;
    order.sort((a, b) => rCls[a] - rCls[b] || rHw[b] - rHw[a] || a - b);
    let moved = 0;
    for (const i of order) {
      const a = rStart[i], n = rCount[i];
      const dz = new Float32Array(n), snap = new Uint8Array(n);
      let any = false;
      for (let k = 0; k < n; k++) {
        const q = a + k, x = px[q], y = py[q], cx = Math.floor((x + RM) / RCELL), cy = Math.floor((y + RM) / RCELL);
        if (cx < 0 || cy < 0 || cx >= reg.gw || cy >= reg.gw) continue;
        const c2 = cy * reg.gw + cx;
        let best = 1e9, bz = 0;
        for (let g = reg.gstart[c2]; g < reg.gstart[c2 + 1]; g++) {
          const pi = reg.gitems[g], rj = segR[pi];
          if (rj === i || !rTun[rj] || rCls[rj] >= rCls[i]) continue;
          const ax2 = px[pi], ay = py[pi], ddx = px[pi + 1] - ax2, ddy = py[pi + 1] - ay, l2 = ddx * ddx + ddy * ddy;
          if (l2 < 1e-6) continue;
          const t = clamp2(((x - ax2) * ddx + (y - ay) * ddy) / l2, 0, 1), d = Math.hypot(x - ax2 - ddx * t, y - ay - ddy * t);
          const z = pz[pi] + (pz[pi + 1] - pz[pi]) * t;
          if (d > rHw[i] + rHw[rj] - 0.3 || Math.abs(z - pz[q]) >= TUN_MERGE_DZ || d >= best) continue;
          const qa = k + 1 < n ? q : q - 1, ux = px[qa + 1] - px[qa], uy = py[qa + 1] - py[qa];
          if (Math.abs(ux * ddx + uy * ddy) < 0.9 * Math.sqrt((ux * ux + uy * uy) * l2)) continue;
          best = d;
          bz = z;
        }
        if (best < 1e9) {
          dz[k] = bz - pz[q];
          snap[k] = 1;
          any = true;
        }
      }
      if (!any) continue;
      const b = a + n - 1, portalA = !(rTunJ[i] & 1), portalB = !(rTunJ[i] & 2);
      for (let k = 0; k < n; k++) {
        if (!snap[k]) {
          let bd = TUN_MERGE_EASE, bk = -1;
          for (let j = 0; j < n; j++) if (snap[j]) {
            const d = Math.abs(cum[a + j] - cum[a + k]);
            if (d < bd) {
              bd = d;
              bk = j;
            }
          }
          if (bk >= 0) {
            const f = 1 - bd / TUN_MERGE_EASE;
            dz[k] = dz[bk] * f * f * (3 - 2 * f);
          }
        }
        const toPortal = Math.min(portalA ? cum[a + k] - cum[a] : 1e9, portalB ? cum[b] - cum[a + k] : 1e9);
        if (toPortal < 20) dz[k] *= toPortal / 20;
      }
      for (let k = 0; k < n; k++) if (Math.abs(dz[k]) > 5e-3) {
        pz[a + k] += dz[k];
        moved++;
      }
      (reg.tunMerged || (reg.tunMerged = [])).push(Math.round(reg.x0 + px[a]), Math.round(reg.y0 + py[a]), Math.max(...dz.map(Math.abs)));
    }
    reg.nTunMerged = moved;
  }
  var TUN_EASE = 15;
  function snapTunnelJoints(reg) {
    const { px, py, pz, rStart, rCount, rTun, rTunJ, cum, segR } = reg;
    const done = /* @__PURE__ */ new Set();
    for (let i = 0; i < reg.nRoads; i++) {
      if (!rTun[i] || !rTunJ[i]) continue;
      const a = rStart[i], b = a + rCount[i] - 1;
      for (const [q, bit] of [[a, 1], [b, 2]]) {
        if (!(rTunJ[i] & bit) || done.has(q)) continue;
        const x = px[q], y = py[q], cx = Math.floor((x + RM) / RCELL), cy = Math.floor((y + RM) / RCELL);
        if (cx < 0 || cy < 0 || cx >= reg.gw || cy >= reg.gw) continue;
        const c2 = cy * reg.gw + cx, ends = [q];
        for (let k = reg.gstart[c2]; k < reg.gstart[c2 + 1]; k++) {
          const pi = reg.gitems[k], rj = segR[pi];
          if (rj === i || !rTun[rj]) continue;
          const a2 = rStart[rj], b2 = a2 + rCount[rj] - 1;
          for (const e of [pi, pi + 1]) if ((e === a2 || e === b2) && !ends.includes(e) && Math.hypot(px[e] - x, py[e] - y) < 0.5 && Math.abs(pz[e] - pz[q]) < 1.2) ends.push(e);
        }
        if (ends.length < 2) continue;
        let zt = 0;
        for (const e of ends) zt += pz[e];
        zt /= ends.length;
        for (const e of ends) {
          done.add(e);
          const dz = zt - pz[e];
          if (Math.abs(dz) < 5e-3) continue;
          const r = segR[e], a2 = rStart[r], b2 = a2 + rCount[r] - 1;
          for (let k = a2; k <= b2; k++) {
            const d = Math.abs(cum[k] - cum[e]);
            if (d >= TUN_EASE) continue;
            const f = 1 - d / TUN_EASE;
            pz[k] += dz * f * f * (3 - 2 * f);
          }
        }
      }
    }
  }
  var DECK_ON = 3;
  function deckRunsOn(reg, i, q, q2) {
    const { px, py, pz, rStart, rCount, rEnd, rTun, segR } = reg;
    const x = px[q], y = py[q], z = pz[q];
    const gw = reg.gw, cx = Math.floor((x + RM) / RCELL), cy = Math.floor((y + RM) / RCELL);
    if (cx >= 0 && cy >= 0 && cx < gw && cy < gw) {
      const c2 = cy * gw + cx;
      for (let k = reg.gstart[c2]; k < reg.gstart[c2 + 1]; k++) {
        const pi = reg.gitems[k], rj = segR[pi];
        if (rj === i || !(rEnd[rj] || rTun[rj]) || reg.rCls[rj] > 15) continue;
        const a = rStart[rj], b = a + rCount[rj] - 1;
        for (const e of [pi, pi + 1]) if ((e === a || e === b) && Math.hypot(px[e] - x, py[e] - y) < 0.5 && Math.abs(pz[e] - z) < 1) return true;
      }
    }
    if (!onOtherWay(reg, x, y, z, i, true)) return false;
    const ox = x - px[q2], oy = y - py[q2], ol = Math.hypot(ox, oy) || 1;
    return onOtherWay(reg, x + ox / ol * DECK_ON, y + oy / ol * DECK_ON, z + (z - pz[q2]) / ol * DECK_ON, i, true);
  }
  var RIM_EASE = 15;
  function easeRims(reg) {
    const { px, py, pz, rStart, rCount, rEnd, rCls, rTun, cum, segR } = reg;
    const gw = reg.gw;
    let eased = 0;
    for (let i = 0; i < reg.nRoads; i++) {
      const en = rEnd[i];
      if (!(en & 3)) continue;
      const a = rStart[i], n = rCount[i], b = a + n - 1;
      for (const [bit, q, q2] of [[1, a, a + 1], [2, b, b - 1]]) {
        if (!(en & bit)) continue;
        const x = px[q], y = py[q], ox = px[q] - px[q2], oy = py[q] - py[q2], ol = Math.hypot(ox, oy) || 1;
        const cx = Math.floor((x + RM) / RCELL), cy = Math.floor((y + RM) / RCELL);
        if (cx < 0 || cy < 0 || cx >= gw || cy >= gw) continue;
        const c2 = cy * gw + cx;
        let bd = 0.5, dz = 0;
        for (let k = reg.gstart[c2]; k < reg.gstart[c2 + 1]; k++) {
          const pi = reg.gitems[k], rj = segR[pi];
          if (rj === i || rEnd[rj] || rTun[rj] || rCls[rj] > 15 || rCls[rj] >= 14 !== rCls[i] >= 14) continue;
          const sx = px[pi + 1] - px[pi], sy = py[pi + 1] - py[pi], l2 = sx * sx + sy * sy;
          if (l2 < 1e-6) continue;
          const l = Math.sqrt(l2);
          if (Math.abs(sx * ox + sy * oy) / (l * ol) < 0.8) continue;
          const t = Math.max(0, Math.min(1, ((x - px[pi]) * sx + (y - py[pi]) * sy) / l2));
          const d = Math.hypot(x - px[pi] - sx * t, y - py[pi] - sy * t);
          if (d >= bd) continue;
          const step = pz[pi] + (pz[pi + 1] - pz[pi]) * t - pz[q];
          if (Math.abs(step) < 0.1 || Math.abs(step) >= 2) continue;
          bd = d;
          dz = step;
        }
        if (!dz) continue;
        for (let k = a; k <= b; k++) {
          const d = Math.abs(cum[k] - cum[q]);
          if (d >= RIM_EASE) continue;
          const f = 1 - d / RIM_EASE;
          pz[k] += dz * f * f * (3 - 2 * f);
        }
        eased++;
        (reg.easedRims || (reg.easedRims = [])).push(q);
      }
    }
    reg.nRimsEased = eased;
  }
  var deckSegDir = (dx, dy) => {
    let t = Math.atan2(dy, dx);
    if (t < 0) t += Math.PI;
    return t >= Math.PI ? 0 : t;
  };
  function deckOutranks(reg, rj, ri, thj, oj, thi, oi) {
    const cj = reg.rCls[rj], ci = reg.rCls[ri];
    if (cj !== ci) return cj < ci;
    const hj = reg.rHw[rj], hi = reg.rHw[ri];
    if (Math.abs(hj - hi) > 0.01) return hj > hi;
    if (Math.abs(thj - thi) > 1e-3) return thj < thi;
    if (Math.abs(oj - oi) > 0.05) return oj < oi;
    return false;
  }
  var _own = { z: 0 };
  var XS = null;
  var XK = null;
  function setXS(m, k) {
    XS = m;
    XK = k || null;
    LANE_V++;
  }
  function xsOf(reg, ri) {
    if (ri === 1449 && reg?.greatBridge === ri) return BRIDGE_XS;
    const m = XS && reg ? XS.get(reg.ry * RNX + reg.rx) : null;
    return m ? m.get(ri) : void 0;
  }
  var LANES = null;
  var LANE_V = 1;
  var SIDES = null;
  function setSides(m) {
    SIDES = m;
  }
  function sidesOf(reg, ri) {
    const m = SIDES && reg ? SIDES.get(reg.ry * RNX + reg.rx) : null;
    return m ? m.get(ri) : void 0;
  }
  var SHOULDERS = null;
  function setShoulders(m) {
    SHOULDERS = m;
  }
  function shoulderOf(reg, ri, hw, o) {
    o.r = 0;
    o.l = 0;
    o.b = 0;
    const m = SHOULDERS && reg ? SHOULDERS.get(reg.ry * RNX + reg.rx) : null, S = m ? m.get(ri) : void 0;
    if (!S || reg.rFlags[ri] & 8) return o;
    const N = laneCounts(reg), st2 = N[ri * 4];
    const n = st2 === 1 ? N[ri * 4 + 1] + N[ri * 4 + 2] + N[ri * 4 + 3] : st2 === 2 ? N[ri * 4 + 1] : reg.rFlags[ri] & 1 ? 1 : 2;
    const tw = S[0] / 10;
    if (!(n > 0) || tw > 4.6 * n) return o;
    const sum = 2 * hw - Math.max(tw, st2 === 1 || st2 === 2 ? n * (reg.rCls[ri] <= 3 ? 3.35 : 2.75) : 0);
    if (!(sum > 0)) return o;
    const r = Math.min(15, Math.round(sum * S[3] / 25)), l = Math.min(15, Math.round(sum * (100 - S[3]) / 25));
    o.r = r * 0.25;
    o.l = l * 0.25;
    o.b = r | l << 4;
    return o;
  }
  function shoulderUnpaved(reg, ri, side) {
    const m = SHOULDERS && reg ? SHOULDERS.get(reg.ry * RNX + reg.rx) : null, S = m ? m.get(ri) : void 0;
    return S ? 38 >> S[side > 0 ? 1 : 2] & 1 : 0;
  }
  function setLanes(m) {
    LANES = m;
    LANE_V++;
  }
  function lanesOf(reg, ri) {
    const m = LANES && reg ? LANES.get(reg.ry * RNX + reg.rx) : null;
    return m ? m.get(ri) : void 0;
  }
  var PIERS = null;
  var PIER_E = null;
  function setPiers(m, e) {
    PIERS = m;
    PIER_E = e || null;
  }
  function piersOf(reg, ri) {
    const m = PIERS && reg ? PIERS.get(reg.ry * RNX + reg.rx) : null;
    return m ? m.get(ri) : void 0;
  }
  function wayAngle(reg, ri) {
    const m = PIER_E && reg ? PIER_E.get(reg.ry * RNX + reg.rx) : null;
    return m && m.get(ri) || 0;
  }
  function piersFromJSON(j) {
    const M2 = /* @__PURE__ */ new Map(), E = /* @__PURE__ */ new Map();
    for (const [k, v] of Object.entries(j && j.r || {})) M2.set(+k, new Map(Object.entries(v).map(([ri, l]) => [+ri, l])));
    for (const [k, v] of Object.entries(j && j.e || {})) E.set(+k, new Map(Object.entries(v).map(([ri, a]) => [+ri, a])));
    return [M2, E];
  }
  var pierHalf = (clear) => 0.55 + Math.max(0, clear - 8) * 0.04;
  function pierShape(kind, hw, pw, clear, angle, o) {
    const k = 1 / Math.cos(angle * Math.PI / 180), half2 = clamp2(hw * 0.62, 0.6, 5);
    const wide = clear < 12 ? half2 : Math.max(half2, hw * 0.8);
    o.th = pierHalf(clear);
    o.len = wide * k;
    o.nose = kind === 2 ? o.th * 1.4 : 0;
    o.cols = null;
    o.cr = 0;
    o.capT = o.th + 0.25;
    o.capL = (hw + pw * 0.5) * k;
    o.capD = 0.9 + Math.max(0, clear - 8) * 0.03;
    if (kind === 1) {
      const nc = clamp2(Math.round((2 * hw - 2) / 6.5) + 1, 2, 5), e = Math.max(0.6, hw - 1.3);
      o.cols = [];
      for (let i = 0; i < nc; i++) o.cols.push((-e + 2 * e * i / (nc - 1)) * k);
      o.cr = Math.min(o.th, 0.45 + Math.max(0, clear - 8) * 0.03);
      o.capT = 0.8;
      o.capL = (hw + pw * 0.5 - 0.2) * k;
      o.capD = 1.2;
    }
    return o;
  }
  function wayPoint(reg, ri, s2, out) {
    const a = reg.rStart[ri], n = reg.rCount[ri], cum = reg.cum, t = cum[a] + s2;
    let lo = a, hi = a + n - 1;
    if (t <= cum[lo]) hi = lo + 1;
    else if (t >= cum[hi]) lo = hi - 1;
    else while (hi - lo > 1) {
      const mid = lo + hi >> 1;
      if (cum[mid] <= t) lo = mid;
      else hi = mid;
    }
    const L2 = Math.max(cum[hi] - cum[lo], 1e-6), f = clamp2((t - cum[lo]) / L2, 0, 1);
    const dx = reg.px[hi] - reg.px[lo], dy = reg.py[hi] - reg.py[lo], dl = Math.hypot(dx, dy) || 1;
    out[0] = reg.x0 + reg.px[lo] + dx * f;
    out[1] = reg.y0 + reg.py[lo] + dy * f;
    out[2] = reg.pz[lo] + (reg.pz[hi] - reg.pz[lo]) * f;
    out[3] = dx / dl;
    out[4] = dy / dl;
    return out;
  }
  var _ab5 = [0, 0, 0, 0, 0];
  function deckReach(reg, ri, e, pw) {
    const hw = reg.rHw[ri], xs = reg.rCls[ri] >= 14 ? void 0 : xsOf(reg, ri);
    if (!xs) return hw + pw;
    const qi = e ? reg.rCount[ri] - 1 : 0;
    const prR = xs[9] && xs[9].length ? xs[9] : null, prL = xs[10] && xs[10].length ? xs[10] : null;
    const wR = prR ? prR[qi] / 10 : xs[7] >= 10 ? xs[7] / 10 : 0, wL = prL ? prL[qi] / 10 : xs[8] >= 10 ? xs[8] / 10 : 0;
    return hw + Math.max(wR, wL) + pw;
  }
  function abutmentAt(world2, reg, ri, e, hw, ew, dt, angle, o) {
    const a0 = reg.rStart[ri], len = reg.cum[a0 + reg.rCount[ri] - 1] - reg.cum[a0];
    if (len < 8) return false;
    const lim = Math.min(15, len / 2 - 1), sg = e ? -1 : 1, base = e ? len : 0;
    const gap = (d) => {
      const g2 = wayPoint(reg, ri, base + sg * d, _ab5), X2 = g2[0], Y2 = g2[1], nx2 = g2[4], ny2 = -g2[3], under2 = g2[2] - dt;
      let m = 1e9;
      for (const f of [-0.7, 0, 0.7]) {
        m = Math.min(m, world2.groundH(X2 + nx2 * hw * f, Y2 + ny2 * hw * f, true));
        if (world2.g.road >= 0 && world2.g.edge < 1.2 && world2._nr.z < g2[2] - 2) return -1e9;
      }
      return under2 - m;
    };
    let st2 = -1, low = 1e9;
    for (let d = 0.6; d <= lim; d += 0.5) if (gap(d) >= 0.5) {
      st2 = d;
      break;
    }
    if (st2 < 0) return false;
    const prof = [];
    for (let d = st2; d <= lim + 6; d += 0.5) {
      const gd = gap(d);
      if (gd < -1e8) break;
      prof.push([d, gd]);
    }
    let sb = st2, gb2 = prof.length ? prof[0][1] : 0;
    const gmax = prof.reduce((m, p) => Math.max(m, p[1]), -1e9);
    for (const [d, gd] of prof) if (gd >= gmax - 0.3) {
      sb = d;
      gb2 = gd;
      break;
    }
    const steep = sb > st2 && gb2 - gap(st2) >= 1 * (sb - st2);
    const st0 = st2;
    if (steep) st2 = sb;
    const g = wayPoint(reg, ri, base + sg * st2, _ab5), X = g[0], Y = g[1], Z = g[2], tx = g[3] * sg, ty = g[4] * sg;
    const a = angle * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), nx = ty, ny = -tx;
    o.ux = tx * ca - nx * sa;
    o.uy = ty * ca - ny * sa;
    o.vx = nx * ca + tx * sa;
    o.vy = ny * ca + ty * sa;
    o.X = X;
    o.Y = Y;
    o.top = Z - dt;
    o.th = Math.min(1.2 + (st2 - st0), st2 - 0.2);
    o.len = (ew + 0.3) / ca;
    for (let i = 0; i <= 6; i++) {
      const d = -o.len + 2 * o.len * i / 6, px = X + o.vx * d, py = Y + o.vy * d, gh = world2.groundH(px, py, true), G = world2.g;
      if (G.road >= 0 && G.edge < 0.6 && world2._nr.z < Z - 2) return false;
      if (gh < low) low = gh;
    }
    for (const sd of [-1, 1]) {
      world2.groundH(X - o.ux * o.th + o.vx * o.len * sd, Y - o.uy * o.th + o.vy * o.len * sd, true);
      if (world2.g.road >= 0 && world2.g.edge < 0.6 && world2._nr.z < Z - 2) return false;
    }
    o.low = low - 0.8;
    const wl = clamp2(o.top - low, 2, 8), back = st2 + wl;
    o.wings = [];
    for (const side of [-1, 1]) {
      const sx = X + o.vx * o.len * side, sy = Y + o.vy * o.len * side;
      const ex = sx - tx * back, ey = sy - ty * back;
      const n = Math.max(2, Math.ceil(back / 1.5)), ps = [];
      let foot = 1e9, shows = 0, road = false;
      for (let k = 0; k <= n; k++) {
        const f = k / n, x = sx + (ex - sx) * f, y = sy + (ey - sy) * f;
        const tp = wayPoint(reg, ri, base + sg * Math.max(0, st2 - back * f), _ab5)[2] + 0.3;
        world2.groundH(x, y, true);
        if (world2.g.road >= 0 && world2.g.edge < 0.2) road = true;
        const gh = world2.groundH(x + side * o.vx * 0.6, y + side * o.vy * 0.6, true);
        if (world2.g.road >= 0 && world2.g.edge < 0.3 && world2._nr.z < tp - 2.3) road = true;
        foot = Math.min(foot, gh);
        shows = Math.max(shows, tp - gh);
        ps.push([x, y, tp]);
      }
      if (road || shows < 0.6) continue;
      for (let k = 0; k < n; k++) o.wings.push([ps[k][0], ps[k][1], ps[k + 1][0], ps[k + 1][1], ps[k][2], ps[k + 1][2], foot - 0.5, foot - 0.5, side]);
    }
    return true;
  }
  function pierAt(world2, X, Y, Z, tx, ty, hw, pw, dt, angle, kind, o) {
    const a = angle * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), nx = ty, ny = -tx;
    o.ux = tx * ca - nx * sa;
    o.uy = ty * ca - ny * sa;
    o.vx = nx * ca + tx * sa;
    o.vy = ny * ca + ty * sa;
    const L2 = Math.max(clamp2(hw * 0.62, 0.6, 5), hw * 0.8, kind === 1 ? hw - 0.6 : 0) / ca;
    const m = Math.max(2, Math.ceil(2 * L2 / 1.5));
    let low = 1e9;
    for (let i = 0; i <= m; i++) {
      const d = -L2 + 2 * L2 * i / m, g = world2.groundH(X + o.vx * d, Y + o.vy * d, true);
      if (g < low) low = g;
    }
    const top = Z - dt, clear = top - low;
    if (!(clear >= 1)) return false;
    pierShape(kind, hw, pw, clear, angle, o);
    o.low = low;
    o.top = top;
    o.clear = clear;
    return true;
  }
  var SURF = null;
  function setSurf(m) {
    SURF = m;
  }
  function surfOf(reg, ri) {
    const m = SURF && reg ? SURF.get(reg.ry * RNX + reg.rx) : null;
    return m && m.get(ri) || 0;
  }
  function walkW(reg, ri, s2, side) {
    const xs = xsOf(reg, ri);
    if (!xs) return 0;
    const pr = side > 0 ? xs[9] : xs[10], base = side > 0 ? xs[7] : xs[8];
    if (!pr || !pr.length) return base >= 10 ? base / 10 : 0;
    const a = reg.rStart[ri], n = reg.rCount[ri], cum = reg.cum;
    let k = 0;
    while (k < n - 2 && cum[a + k + 1] - cum[a] < s2) k++;
    const L2 = cum[a + k + 1] - cum[a + k], f = L2 > 0 ? clamp2((s2 - (cum[a + k] - cum[a])) / L2, 0, 1) : 0;
    return (pr[k] + (pr[k + 1] - pr[k]) * f) / 10;
  }
  var _kerbs = { left: 0, right: 0, mid: 0, hw: 0 };
  function kerbsAt(reg, ri, s2) {
    const st2 = reg && reg.streets, m = !st2 && XK && reg ? XK.get(reg.ry * RNX + reg.rx) : null;
    const P2 = st2 ? st2.kerbs ? st2.kerbs.get(ri) : null : m ? m.get(ri) : null;
    if (!P2 || !P2.length || s2 < P2[0][0] - 6 || s2 > P2[P2.length - 1][0] + 6) return null;
    if (P2.hwMed === void 0) {
      const w = [];
      for (let i2 = 0; i2 + 1 < P2.length; i2++) w.push([(P2[i2][2] - P2[i2][1] + P2[i2 + 1][2] - P2[i2 + 1][1]) / 4, P2[i2 + 1][0] - P2[i2][0]]);
      if (!w.length) w.push([(P2[0][2] - P2[0][1]) / 2, 1]);
      w.sort((x, y) => x[0] - y[0]);
      let tot = 0, run = 0;
      for (const q of w) tot += q[1];
      P2.hwMed = w[w.length - 1][0];
      for (const q of w) {
        run += q[1];
        if (run >= tot / 2) {
          P2.hwMed = q[0];
          break;
        }
      }
    }
    let i = 0;
    while (i < P2.length - 2 && P2[i + 1][0] < s2) i++;
    const a = P2[i], b = P2[Math.min(i + 1, P2.length - 1)], t = b[0] > a[0] ? clamp2((s2 - a[0]) / (b[0] - a[0]), 0, 1) : 0;
    _kerbs.left = a[1] + (b[1] - a[1]) * t;
    _kerbs.right = a[2] + (b[2] - a[2]) * t;
    _kerbs.mid = (_kerbs.left + _kerbs.right) / 2;
    _kerbs.hw = P2.hwMed;
    return _kerbs;
  }
  function bikeByte(type, bikeDm, bufDm) {
    if (!type) return 0;
    return type & 3 | clamp2(Math.round(bikeDm - 10), 0, 15) << 2 | clamp2(Math.round(bufDm / 3), 0, 3) << 6;
  }
  function redone(xs) {
    return !!xs && Math.max(xs[1], xs[4]) >= 2;
  }
  function roadKindXS(reg, ri, xs) {
    let k = roadKind(reg, ri);
    if (xs && xs[0] > 0 && k & 3 && (k & 3) !== 3) k = k & ~28 | Math.min((k & 3) === 1 ? Math.max(1, xs[0] >> 1) : xs[0], 7) << 2;
    const L2 = (k & 3) === 1 || (k & 3) === 2 ? lanesOf(reg, ri) : void 0;
    if (L2 && L2[0] > 0) k = k & ~28 | Math.min(L2[0], 7) << 2;
    return k;
  }
  function laneCounts(reg) {
    if (reg.laneN && reg.laneV === LANE_V) return reg.laneN;
    const n = reg.nRoads, o = reg.laneN = new Float32Array(n * 4);
    reg.laneV = LANE_V;
    for (let ri = 0; ri < n; ri++) {
      const k = roadKindXS(reg, ri, xsOf(reg, ri)), st2 = k & 3, nl = k >> 2 & 7, L2 = lanesOf(reg, ri);
      if (st2 !== 1 && st2 !== 2) continue;
      o[ri * 4] = st2;
      o[ri * 4 + 1] = nl;
      if (st2 === 1) {
        o[ri * 4 + 2] = L2 ? L2[1] : nl;
        o[ri * 4 + 3] = L2 ? L2[2] : 0;
      }
    }
    return o;
  }
  function joinEnd(reg, ri, e, rj) {
    const st2 = reg.rStart, cnt = reg.rCount, px = reg.px, py = reg.py, q = e ? st2[ri] + cnt[ri] - 1 : st2[ri], a = st2[rj], b = a + cnt[rj] - 1;
    return Math.hypot(px[b] - px[q], py[b] - py[q]) < Math.hypot(px[a] - px[q], py[a] - py[q]) ? 1 : 0;
  }
  function paintLanesDir(reg, ri, s2, o) {
    const N = laneCounts(reg), st2 = N[ri * 4];
    o[0] = N[ri * 4 + 1];
    o[1] = N[ri * 4 + 2];
    o[2] = N[ri * 4 + 3];
    if (st2 !== 1 && st2 !== 2) return o;
    if (!reg.endWay) endHw(reg);
    const W = reg.endWay, a = reg.rStart[ri], L2 = reg.cum[a + reg.rCount[ri] - 1] - reg.cum[a], T = Math.min(40, 0.45 * L2);
    const f0 = o[0], b0 = o[1], c0 = o[2];
    for (let e = 0; e < 2; e++) {
      const rj = W[ri * 2 + e], d = e ? L2 - s2 : s2;
      if (rj < 0 || d >= T || N[rj * 4] !== st2) continue;
      const same = e !== joinEnd(reg, ri, e, rj);
      const fj = N[rj * 4 + (same ? 1 : 2)], bj = N[rj * 4 + (same ? 2 : 1)], cj = N[rj * 4 + 3];
      if (st2 === 2 && !same) continue;
      if (fj === f0 && bj === b0 && cj === c0) continue;
      const w = (1 - smoothstep(0, T, d)) / 2;
      o[0] += (fj - f0) * w;
      o[1] += (bj - b0) * w;
      o[2] += (cj - c0) * w;
    }
    return o;
  }
  function laneGeom(style, nF, nB2, c2, hw, rZ, lZ, o, rS = 0, lS = 0) {
    const known = rS > 0 || lS > 0, cap2 = known ? 3.7 : 3.5;
    if (style === 1) {
      const eR = hw - (rZ > 0 ? rZ : Math.max(rS, 0.25)), eL = -(hw - (lZ > 0 ? lZ : Math.max(lS, 0.25)));
      const n = nF + nB2 + c2, w = Math.min(cap2, (eR - eL) / Math.max(n, 1e-3));
      const y = clamp2(0, eL + nB2 * w + c2 * w * 0.5, eR - nF * w - c2 * w * 0.5);
      o.w = w;
      o.y = y;
      o.cR = y + c2 * w * 0.5;
      o.cL = y - c2 * w * 0.5;
      o.le = o.cR;
    } else {
      let re, le;
      if (known) {
        re = hw - (rZ > 0 ? rZ : Math.max(rS, 0.25));
        le = -(hw - (lZ > 0 ? lZ : Math.max(lS, 0.25)));
      } else {
        const sh = clamp2(hw - nF * 1.75, 0.25, 3);
        re = rZ > 0 ? hw - rZ : hw - sh;
        le = lZ > 0 ? -(hw - lZ) : rZ > 0 ? -(hw - clamp2(2 * hw - rZ - nF * 3.5, 0.25, 3)) : -(hw - sh);
      }
      o.w = Math.min(cap2, (re - le) / Math.max(nF, 1e-3));
      o.y = le;
      o.cR = le;
      o.cL = le;
      o.le = le;
    }
    return o;
  }
  function bikeZone(b) {
    return b & 3 ? 1 + (b >> 2 & 15) * 0.1 + (b >> 6 & 3) * 0.3 : 0;
  }
  var _lc = [0, 0, 0];
  var _shA = { r: 0, l: 0, b: 0 };
  function lanesAt(reg, ri, s2, o) {
    const N = laneCounts(reg), st2 = N[ri * 4], xs = xsOf(reg, ri);
    paintLanesDir(reg, ri, s2, _lc);
    const hw = paintHw(reg, ri, s2);
    const rZ = xs ? bikeZone(bikeByte(xs[1], xs[2], xs[3])) : 0, lZ = xs ? bikeZone(bikeByte(xs[4], xs[5], xs[6])) : 0;
    shoulderOf(reg, ri, hw, _shA);
    laneGeom(st2, _lc[0], _lc[1], _lc[2], hw, rZ, lZ, o, _shA.r, _shA.l);
    o.style = st2;
    o.nF = _lc[0];
    o.nB = _lc[1];
    o.c = _lc[2];
    o.hw = hw;
    return o;
  }
  function deckOwnerAt(reg, lx, ly, z, ri, thi, oi, dz, inset2) {
    const gw = reg.gw, cx = Math.floor((lx + RM) / RCELL), cy = Math.floor((ly + RM) / RCELL);
    if (cx < 0 || cy < 0 || cx >= gw || cy >= gw) return -1;
    const c2 = cy * gw + cx, e = reg.gstart[c2 + 1], px = reg.px, py = reg.py, pz = reg.pz, items = reg.gitems, segR = reg.segR, rHw = reg.rHw, rEnd = reg.rEnd, rCls = reg.rCls;
    const rail = rCls[ri] >= 14;
    let best = -1, bth = 0, bo = 0, bz = 0;
    for (let q = reg.gstart[c2]; q < e; q++) {
      const pi = items[q], rj = segR[pi];
      if (rj === ri || !rEnd[rj] || rCls[rj] > 15 || rCls[rj] >= 14 !== rail) continue;
      const ax2 = px[pi], ay = py[pi], dx = px[pi + 1] - ax2, dy = py[pi + 1] - ay, l2 = dx * dx + dy * dy;
      if (l2 < 1e-6) continue;
      const t = ((lx - ax2) * dx + (ly - ay) * dy) / l2;
      if (t < 0 || t > 1) continue;
      const ex = lx - ax2 - dx * t, ey = ly - ay - dy * t, w = rHw[rj] - inset2;
      if (w <= 0 || ex * ex + ey * ey >= w * w) continue;
      const zj = pz[pi] + (pz[pi + 1] - pz[pi]) * t;
      if (Math.abs(zj - z) >= dz) continue;
      const thj = deckSegDir(dx, dy), oj = -(reg.x0 + ax2) * Math.sin(thj) + (reg.y0 + ay) * Math.cos(thj);
      if (best >= 0 && (best === rj || !deckOutranks(reg, rj, best, thj, oj, bth, bo))) continue;
      best = rj;
      bth = thj;
      bo = oj;
      bz = zj;
    }
    if (best < 0 || !deckOutranks(reg, best, ri, bth, bo, thi, oi)) return -1;
    _own.z = bz;
    return best;
  }
  var MERGE_DZ = 0.8;
  var MERGE_EASE = 20;
  function snapMerges(reg) {
    const { px, py, pz, rStart, rCount, rEnd, rCls, rHw, cum } = reg;
    const order = [];
    for (let i = 0; i < reg.nRoads; i++) if (rEnd[i]) order.push(i);
    order.sort((a, b) => rCls[a] - rCls[b] || rHw[b] - rHw[a]);
    let moved = 0;
    for (const i of order) {
      const a = rStart[i], n = rCount[i];
      let any = false;
      const dz = new Float32Array(n), snap = new Uint8Array(n);
      for (let k = 0; k < n; k++) {
        const q = a + k, q0 = k < n - 1 ? q : q - 1;
        const th = deckSegDir(px[q0 + 1] - px[q0], py[q0 + 1] - py[q0]), o = -(reg.x0 + px[q0]) * Math.sin(th) + (reg.y0 + py[q0]) * Math.cos(th);
        if (deckOwnerAt(reg, px[q], py[q], pz[q], i, th, o, MERGE_DZ, 0.05) >= 0) {
          dz[k] = _own.z - pz[q];
          snap[k] = 1;
          any = true;
        }
      }
      if (!any) continue;
      for (let k = 0; k < n; k++) {
        if (snap[k]) continue;
        let bd = MERGE_EASE, bk = -1;
        for (let j = 0; j < n; j++) if (snap[j]) {
          const d = Math.abs(cum[a + j] - cum[a + k]);
          if (d < bd) {
            bd = d;
            bk = j;
          }
        }
        if (bk >= 0) {
          const f = 1 - bd / MERGE_EASE;
          dz[k] = dz[bk] * f * f * (3 - 2 * f);
        }
      }
      let ch = false;
      for (let k = 0; k < n; k++) if (dz[k]) {
        pz[a + k] += dz[k];
        moved++;
        if (Math.abs(dz[k]) > 0.01) ch = true;
      }
      if (ch) (reg.mergedWays || (reg.mergedWays = [])).push(i);
    }
    reg.nMerged = moved;
  }
  function endHw(reg) {
    if (reg.endHw) return reg.endHw;
    const n = reg.nRoads, E = new Float32Array(n * 2).fill(NaN), px = reg.px, py = reg.py, rStart = reg.rStart, rCount = reg.rCount;
    const W = reg.endWay = new Int32Array(n * 2).fill(-1);
    const G = /* @__PURE__ */ new Map(), key2 = (x, y) => Math.floor(x) * 1e5 + Math.floor(y);
    const ok = (ri) => reg.rCls[ri] <= 13 && rCount[ri] >= 2 && !reg.rTun[ri];
    for (let ri = 0; ri < n; ri++) {
      if (!ok(ri)) continue;
      for (let e = 0; e < 2; e++) {
        const q = e ? rStart[ri] + rCount[ri] - 1 : rStart[ri], k = key2(px[q], py[q]);
        let l = G.get(k);
        if (!l) G.set(k, l = []);
        l.push(ri * 2 + e);
      }
    }
    const dir = (ri, e, out) => {
      const a = rStart[ri], b = a + rCount[ri] - 1, q = e ? b : a, r = e ? b - 1 : a + 1;
      let dx = px[q] - px[r], dy = py[q] - py[r];
      const l = Math.hypot(dx, dy) || 1;
      return out ? [dx / l, dy / l] : [-dx / l, -dy / l];
    };
    for (let ri = 0; ri < n; ri++) {
      if (!ok(ri)) continue;
      for (let e = 0; e < 2; e++) {
        const q = e ? rStart[ri] + rCount[ri] - 1 : rStart[ri], x = px[q], y = py[q];
        let other = -1, many = false;
        for (let j = -1; j <= 1 && !many; j++) for (let i = -1; i <= 1; i++) {
          for (const v of G.get(key2(x + i, y + j)) || []) {
            const rj2 = v >> 1, ej = v & 1;
            if (rj2 === ri) continue;
            const qj = ej ? rStart[rj2] + rCount[rj2] - 1 : rStart[rj2];
            if (Math.hypot(px[qj] - x, py[qj] - y) > 0.6) continue;
            if (other >= 0) {
              many = true;
              break;
            }
            other = v;
          }
        }
        if (other < 0 || many) continue;
        const rj = other >> 1, a = dir(ri, e, true), b = dir(rj, other & 1, false);
        if (a[0] * b[0] + a[1] * b[1] >= 0.82) {
          E[ri * 2 + e] = reg.rHw[rj];
          W[ri * 2 + e] = rj;
        }
      }
    }
    return reg.endHw = E;
  }
  function dashOff(reg) {
    if (reg.dashOff) return reg.dashOff;
    endHw(reg);
    const n = reg.nRoads, O = new Float32Array(n), done = new Uint8Array(n), W = reg.endWay, D2 = 12.192;
    const st2 = reg.rStart, cnt = reg.rCount, px = reg.px, py = reg.py, cum = reg.cum;
    const endOf = (ri, e, rj) => {
      const q = e ? st2[ri] + cnt[ri] - 1 : st2[ri], a = st2[rj], b = a + cnt[rj] - 1;
      return Math.hypot(px[b] - px[q], py[b] - py[q]) < Math.hypot(px[a] - px[q], py[a] - py[q]) ? 1 : 0;
    };
    const order = [];
    for (let ri = 0; ri < n; ri++) if (reg.rCls[ri] <= 13 && cnt[ri] >= 2 && !reg.rTun[ri]) order.push(ri);
    order.sort((a, b) => px[st2[a]] - px[st2[b]] || py[st2[a]] - py[st2[b]] || a - b);
    const stack = [];
    for (const root of order) {
      if (done[root]) continue;
      done[root] = 1;
      stack.push(root);
      while (stack.length) {
        const ri = stack.pop();
        for (let e = 0; e < 2; e++) {
          const rj = W[ri * 2 + e];
          if (rj < 0 || done[rj]) continue;
          const ej = endOf(ri, e, rj);
          if (W[rj * 2 + ej] !== ri) continue;
          const ci = cum[e ? st2[ri] + cnt[ri] - 1 : st2[ri]], cj = cum[ej ? st2[rj] + cnt[rj] - 1 : st2[rj]];
          const o = e !== ej ? ci + O[ri] - cj : 0.25 * D2 - O[ri] - ci - cj;
          O[rj] = (o % D2 + D2) % D2;
          done[rj] = 1;
          stack.push(rj);
        }
      }
    }
    return reg.dashOff = O;
  }
  function paintHw(reg, ri, s2) {
    const E = reg.endHw || endHw(reg), hw = reg.rHw[ri], h0 = E[ri * 2], h12 = E[ri * 2 + 1];
    if (!(Math.abs(h0 - hw) > 0.15) && !(Math.abs(h12 - hw) > 0.15)) return hw;
    const a = reg.rStart[ri], L2 = reg.cum[a + reg.rCount[ri] - 1] - reg.cum[a], T = Math.min(40, 0.45 * L2);
    let out = hw;
    if (Math.abs(h0 - hw) > 0.15 && s2 < T) out += (h0 - hw) / 2 * (1 - smoothstep(0, T, s2));
    if (Math.abs(h12 - hw) > 0.15 && L2 - s2 < T) out += (h12 - hw) / 2 * (1 - smoothstep(0, T, L2 - s2));
    return out;
  }
  function deckHalfWidth(reg, ri, s2) {
    const hw = reg.rHw[ri], en = reg.rEnd[ri];
    if (!en || en === 7 || reg.rCls[ri] > 13) return hw;
    const a = reg.rStart[ri], len = reg.cum[a + reg.rCount[ri] - 1] - reg.cum[a];
    const d = s2 - reg.cum[a], e = d < len * 0.5 ? 0 : 1;
    if (en & 1 << e || Math.min(d, len - d) >= Math.min(40, 0.45 * len)) return hw;
    if (!reg.endHw) endHw(reg);
    const next = reg.endWay[ri * 2 + e];
    return next >= 0 && reg.rEnd[next] ? paintHw(reg, ri, d) : hw;
  }
  function parseTone(e, nRoads) {
    if (e.length < 8) return null;
    const dv = new DataView(e.buffer, e.byteOffset, e.byteLength), n = dv.getUint32(4, true);
    if (dv.getUint32(0, true) !== 827215700 || n !== nRoads) return null;
    const start = new Uint32Array(e.buffer.slice(e.byteOffset + 8, e.byteOffset + 8 + (n + 1) * 4));
    return { start, b: e.subarray(8 + (n + 1) * 4, 8 + (n + 1) * 4 + start[n]) };
  }
  function toneAt(reg, ri, s2) {
    const T = reg.tone;
    if (!T) return 0;
    const a = T.start[ri], k = T.start[ri + 1] - a;
    if (!(k > 0)) return 0;
    const r0 = reg.rStart[ri], L2 = reg.cum[r0 + reg.rCount[ri] - 1] - reg.cum[r0];
    const x = k * s2 / (L2 || 1) - 0.5, i = Math.floor(x), f = x - i;
    const b0 = T.b[a + Math.max(0, Math.min(k - 1, i))], b1 = T.b[a + Math.max(0, Math.min(k - 1, i + 1))];
    if (!b0 || !b1) return b0 || b1;
    return b0 + (b1 - b0) * f;
  }
  function onOtherWay(reg, lx, ly, z, ri, deckOnly) {
    const gw = reg.gw, cx = Math.floor((lx + RM) / RCELL), cy = Math.floor((ly + RM) / RCELL);
    if (cx < 0 || cy < 0 || cx >= gw || cy >= gw) return false;
    const c2 = cy * gw + cx, e = reg.gstart[c2 + 1], px = reg.px, py = reg.py, pz = reg.pz, items = reg.gitems, segR = reg.segR, rHw = reg.rHw, rEnd = reg.rEnd, rCls = reg.rCls;
    for (let q = reg.gstart[c2]; q < e; q++) {
      const pi = items[q], rj = segR[pi];
      if (rj === ri || rCls[rj] > 15 || deckOnly && !rEnd[rj]) continue;
      const ax2 = px[pi], ay = py[pi], dx = px[pi + 1] - ax2, dy = py[pi + 1] - ay, l2 = dx * dx + dy * dy;
      if (l2 < 1e-6) continue;
      const ux = lx - ax2, uy = ly - ay, t = (ux * dx + uy * dy) / l2, tol = 0.3 / Math.sqrt(l2);
      if (t < -tol || t > 1 + tol) continue;
      const tc = t < 0 ? 0 : t > 1 ? 1 : t, ex = ux - dx * tc, ey = uy - dy * tc, w = rHw[rj] - 0.05;
      if (ex * ex + ey * ey >= w * w) continue;
      if (Math.abs(pz[pi] + (pz[pi + 1] - pz[pi]) * tc - z) < 1) return true;
    }
    return false;
  }
  function pastDeckEnd(reg, ri, lx, ly, joint = DECK_JOINT, strict = reg.rEnd[ri]) {
    const a = reg.rStart[ri], b = a + reg.rCount[ri] - 1, px = reg.px, py = reg.py, en = strict, r = reg.rHw[ri] + 3;
    let ux = lx - px[a], uy = ly - py[a];
    if (ux * ux + uy * uy < r * r) {
      const dx = px[a + 1] - px[a], dy = py[a + 1] - py[a], l = Math.hypot(dx, dy);
      if (l > 1e-6 && (ux * dx + uy * dy) / l < (en & 1 ? 0 : -joint)) return true;
    }
    ux = lx - px[b];
    uy = ly - py[b];
    if (ux * ux + uy * uy < r * r) {
      const dx = px[b] - px[b - 1], dy = py[b] - py[b - 1], l = Math.hypot(dx, dy);
      if (l > 1e-6 && (ux * dx + uy * dy) / l > (en & 2 ? 0 : joint)) return true;
    }
    return false;
  }
  function streetsAtEnd(reg, ri, e) {
    const q = e ? reg.rStart[ri] + reg.rCount[ri] - 1 : reg.rStart[ri], lx = reg.px[q], ly = reg.py[q], gw = reg.gw;
    const cx = Math.floor((lx + RM) / RCELL), cy = Math.floor((ly + RM) / RCELL);
    if (cx < 0 || cy < 0 || cx >= gw || cy >= gw) return 0;
    const c2 = cy * gw + cx, end = reg.gstart[c2 + 1], px = reg.px, py = reg.py, items = reg.gitems, segR = reg.segR;
    const seen = /* @__PURE__ */ new Set();
    for (let k = reg.gstart[c2]; k < end; k++) {
      const pi = items[k], rj = segR[pi];
      if (rj === ri || seen.has(rj) || reg.rCls[rj] > 12 || reg.rTun[rj]) continue;
      const ax2 = px[pi], ay = py[pi], dx = px[pi + 1] - ax2, dy = py[pi + 1] - ay, l2 = dx * dx + dy * dy;
      let t = l2 > 0 ? ((lx - ax2) * dx + (ly - ay) * dy) / l2 : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      if (Math.hypot(lx - ax2 - dx * t, ly - ay - dy * t) <= 1) seen.add(rj);
    }
    return seen.size;
  }
  function roadKind(reg, ri) {
    let k = reg.rKind;
    if (!k) {
      k = reg.rKind = new Uint8Array(reg.nRoads);
      for (let i = 0; i < reg.nRoads; i++) {
        const cls = reg.rCls[i], fl = reg.rFlags[i], one = fl & 1, unp = fl & 8, lanes = reg.rLanes[i];
        if (cls >= 14) {
          k[i] = 3 | cls - 13 << 2;
          continue;
        }
        let style = 0, nl = 1;
        if (!unp && cls <= 9) {
          if (one) {
            style = 2;
            nl = lanes || (cls === 0 ? 3 : cls === 2 || cls === 4 ? 2 : 1);
          } else {
            style = 1;
            nl = Math.max(1, (lanes || 2) >> 1);
          }
        }
        if (style === 2 && cls >= 4 && !reg.rEnd[i] && !reg.rTun[i] && reg.rCount[i] >= 2) {
          const a = reg.rStart[i], L2 = reg.cum[a + reg.rCount[i] - 1] - reg.cum[a];
          if (L2 < 30 && streetsAtEnd(reg, i, 0) >= 2 && streetsAtEnd(reg, i, 1) >= 2) {
            style = 0;
            nl = 1;
            reg.nInside = (reg.nInside || 0) + 1;
          }
        }
        const walk = !unp && (fl & 128) !== 0;
        k[i] = style | Math.min(nl, 7) << 2 | (unp ? 32 : 0) | (walk ? 64 : 0);
      }
    }
    return k[ri];
  }
  var PASS_STEP = 10;
  var DWELL = [1, 1, 1, 1, 0, 0, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1];
  function endJoin(reg, ri, e) {
    const a = reg.rStart[ri], q = e ? a + reg.rCount[ri] - 1 : a, q1 = e ? q - 1 : q + 1;
    const px = reg.px, py = reg.py, lx = px[q], ly = py[q], gw = reg.gw;
    const cx = Math.floor((lx + RM) / RCELL), cy = Math.floor((ly + RM) / RCELL);
    if (cx < 0 || cy < 0 || cx >= gw || cy >= gw) return 0;
    let ux = lx - px[q1], uy = ly - py[q1];
    const ul = Math.hypot(ux, uy) || 1;
    ux /= ul;
    uy /= ul;
    const c2 = cy * gw + cx, end = reg.gstart[c2 + 1], items = reg.gitems, segR = reg.segR, seen = /* @__PURE__ */ new Set();
    let runsOn = true;
    for (let k = reg.gstart[c2]; k < end; k++) {
      const pi = items[k], rj = segR[pi];
      if (rj === ri || seen.has(rj) || reg.rCls[rj] > 12 || reg.rTun[rj]) continue;
      const ax2 = px[pi], ay = py[pi], dx = px[pi + 1] - ax2, dy = py[pi + 1] - ay, l2 = dx * dx + dy * dy;
      const t = clamp2(l2 > 0 ? ((lx - ax2) * dx + (ly - ay) * dy) / l2 : 0, 0, 1);
      if (Math.hypot(lx - ax2 - dx * t, ly - ay - dy * t) > 1) continue;
      seen.add(rj);
      const b0 = reg.rStart[rj], b1 = b0 + reg.rCount[rj] - 1;
      let vx = 0, vy = 0;
      if (Math.hypot(px[b0] - lx, py[b0] - ly) < 1) {
        vx = px[b0 + 1] - px[b0];
        vy = py[b0 + 1] - py[b0];
      } else if (Math.hypot(px[b1] - lx, py[b1] - ly) < 1) {
        vx = px[b1 - 1] - px[b1];
        vy = py[b1 - 1] - py[b1];
      }
      if ((vx * ux + vy * uy) / (Math.hypot(vx, vy) || 1) < 0.866) runsOn = false;
    }
    return seen.size === 0 ? 0 : seen.size === 1 && runsOn ? 1 : 2;
  }
  function passingOf(reg, ri, world2) {
    let P2 = reg.pass;
    if (!P2) P2 = reg.pass = /* @__PURE__ */ new Map();
    if (P2.has(ri)) return P2.get(ri);
    let out = null;
    const cls = reg.rCls[ri], fl = reg.rFlags[ri], mph = reg.rMph ? reg.rMph[ri] : 0, n = reg.rCount[ri], a = reg.rStart[ri];
    const kd = roadKindXS(reg, ri, xsOf(reg, ri));
    const L2 = n >= 2 ? reg.cum[a + n - 1] - reg.cum[a] : 0;
    if ((kd & 3) === 1 && (kd >> 2 & 7) === 1 && (cls === 2 || cls === 4 || cls === 6 || cls === 8) && !(fl & 14) && !reg.rEnd[ri] && !reg.rTun[ri] && L2 >= 160 && !(mph > 0 && mph < 40)) {
      const px = reg.px, py = reg.py, pz = reg.pz, S = (k) => reg.cum[a + k] - reg.cum[a];
      const ns = Math.floor(L2 / PASS_STEP) + 1, f = new Uint8Array(ns);
      const settled = new Uint8Array(ns);
      if (mph < 45 && reg.b) {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (let k = 0; k < n; k++) {
          x0 = Math.min(x0, px[a + k]);
          x1 = Math.max(x1, px[a + k]);
          y0 = Math.min(y0, py[a + k]);
          y1 = Math.max(y1, py[a + k]);
        }
        const along2 = [], NB = 80;
        const look = (rg) => {
          if (!rg || !rg.b || !rg.nBld) return;
          const cs = RS2 / rg.cells, ox = rg.x0 - reg.x0, oy = rg.y0 - reg.y0;
          const i0 = clamp2(Math.floor((x0 - NB - ox) / cs), 0, rg.cells - 1), i1 = clamp2(Math.floor((x1 + NB - ox) / cs), 0, rg.cells - 1);
          const j02 = clamp2(Math.floor((y0 - NB - oy) / cs), 0, rg.cells - 1), j12 = clamp2(Math.floor((y1 + NB - oy) / cs), 0, rg.cells - 1);
          if (x1 + NB - ox < 0 || x0 - NB - ox > RS2 || y1 + NB - oy < 0 || y0 - NB - oy > RS2) return;
          for (let j = j02; j <= j12; j++) for (let i = i0; i <= i1; i++) {
            const c2 = j * rg.cells + i, e = rg.bCell[c2 + 1];
            for (let q = rg.bCell[c2]; q < e; q++) {
              const o = q * 12, b = rg.b;
              if (!DWELL[b[o + 8] & 15]) continue;
              const bx = ox + (b[o] | b[o + 1] << 8) * 0.2, by = oy + (b[o + 2] | b[o + 3] << 8) * 0.2;
              if (bx < x0 - NB || bx > x1 + NB || by < y0 - NB || by > y1 + NB) continue;
              let best = NB, bs = -1;
              for (let k = 0; k < n - 1; k++) {
                const ax2 = px[a + k], ay = py[a + k], dx = px[a + k + 1] - ax2, dy = py[a + k + 1] - ay, l2 = dx * dx + dy * dy;
                const t = clamp2(l2 > 0 ? ((bx - ax2) * dx + (by - ay) * dy) / l2 : 0, 0, 1);
                const dd = Math.hypot(bx - ax2 - dx * t, by - ay - dy * t);
                if (dd < best) {
                  best = dd;
                  bs = S(k) + t * Math.sqrt(l2);
                }
              }
              if (bs >= 0) along2.push(bs);
            }
          }
        };
        look(reg);
        if (world2 && world2.regions) {
          for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) if (di || dj) look(world2.regions.get((reg.ry + dj) * RNX + reg.rx + di));
        }
        along2.sort((u, v) => u - v);
        let lo = 0, hi = 0;
        for (let i = 0; i < ns; i++) {
          const d = i * PASS_STEP;
          while (lo < along2.length && along2[lo] < d - 201) lo++;
          while (hi < along2.length && along2[hi] <= d + 201) hi++;
          if (hi - lo >= 7) settled[i] = 1;
        }
      }
      const D2 = (mph <= 0 ? 700 : mph < 45 ? 600 : mph < 50 ? 700 : mph < 55 ? 800 : 900) * 0.3048, END = 60;
      const j0 = endJoin(reg, ri, 0), j1 = endJoin(reg, ri, 1), E0 = j0 === 2 ? END : 0, E1 = j1 === 2 ? END : 0;
      const at = (d, o) => {
        let lo = 0, hi = n - 1;
        while (hi - lo > 1) {
          const mid = lo + hi >> 1;
          if (S(mid) <= d) lo = mid;
          else hi = mid;
        }
        const s0 = S(lo), s1 = S(hi), t = s1 > s0 ? clamp2((d - s0) / (s1 - s0), 0, 1) : 0;
        o[0] = px[a + lo] + (px[a + hi] - px[a + lo]) * t;
        o[1] = py[a + lo] + (py[a + hi] - py[a + lo]) * t;
        o[2] = pz[a + lo] + (pz[a + hi] - pz[a + lo]) * t;
        o[3] = lo;
        return o;
      };
      const A = [0, 0, 0, 0], B = [0, 0, 0, 0];
      const clear = (d0, d1) => {
        at(d0, A);
        at(d1, B);
        const dx = B[0] - A[0], dy = B[1] - A[1], len = Math.hypot(dx, dy);
        if (len < 1) return true;
        const k0 = Math.min(A[3], B[3]) + 1, k1 = Math.max(A[3], B[3]);
        for (let k = k0; k <= k1; k++) {
          const qx = px[a + k] - A[0], qy = py[a + k] - A[1];
          if (Math.abs(qx * dy - qy * dx) / len > 5) return false;
          const tt = clamp2((qx * dx + qy * dy) / (len * len), 0, 1);
          if (pz[a + k] > A[2] + (B[2] - A[2]) * tt + 1.07 - 0.05) return false;
        }
        return true;
      };
      for (let i = 0; i < ns; i++) {
        const d = i * PASS_STEP;
        if (d < E0 || d > L2 - E1 || settled[i]) continue;
        let b = 0;
        if (d + D2 <= L2 - E1 ? clear(d, d + D2) : j1 !== 2 && clear(d, L2)) b |= 1;
        if (d - D2 >= E0 ? clear(d, d - D2) : j0 !== 2 && clear(d, 0)) b |= 2;
        f[i] = b;
      }
      const runs = (bit, fn) => {
        let i = 0;
        while (i < ns) {
          const v = f[i] & bit;
          let j = i;
          while (j < ns && (f[j] & bit) === v) j++;
          fn(i, j, v !== 0);
          i = j;
        }
      };
      const MINP = Math.ceil(400 * 0.3048 / PASS_STEP), MINN = Math.ceil(500 * 0.3048 / PASS_STEP);
      for (const bit of [1, 2]) {
        runs(bit, (i, j, on) => {
          if (on && j - i < MINP) for (let k = i; k < j; k++) f[k] &= ~bit;
        });
        const grow = [];
        runs(bit, (i, j, on) => {
          if (!on && i > 0 && j < ns && j - i < MINN) grow.push([i, j]);
        });
        for (const [i, j] of grow) {
          const pad = Math.ceil((MINN - (j - i)) / 2);
          for (let k = Math.max(0, i - pad); k < Math.min(ns, j + pad); k++) f[k] &= ~bit;
        }
        runs(bit, (i, j, on) => {
          if (on && j - i < MINP) for (let k = i; k < j; k++) f[k] &= ~bit;
        });
      }
      for (let i = 0; i < ns; i++) if (f[i]) {
        out = f;
        break;
      }
    }
    P2.set(ri, out);
    return out;
  }
  var GSEG = 1472;
  var GS = RS2 / GSEG;
  function parseGround(u8) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    if (dv.getUint32(0, true) !== 860114503) throw new Error("bad ground file");
    const n = dv.getUint32(4, true), m = dv.getUint32(8, true), seg = dv.getUint32(12, true), steps = dv.getUint32(16, true), off2 = dv.getUint32(20, true);
    if (seg !== GSEG || u8.length < 32 + 2 * n * n) throw new Error("bad ground file");
    const d = new Uint16Array(n * n), hi = n * n;
    const b = u8.subarray(32);
    for (let j = 0, o = 0; j < n; j++) {
      let acc = 0;
      for (let i = 0; i < n; i++, o++) {
        const zz = b[o] | b[hi + o] << 8;
        acc = acc + (zz >>> 1 ^ -(zz & 1)) & 65535;
        d[o] = j ? acc + d[o - n] & 65535 : acc;
      }
    }
    return { n, m, d, inv: 1 / steps, off: off2 };
  }
  function clearLawrenceRamp(reg) {
    const { px, py, pz, rStart, rCount, rCls, rEnd, rTun, cum } = reg;
    const x = 209646.8 - reg.x0, y = 165371.4 - reg.y0;
    if (x < -RM || y < -RM || x > RS2 + RM || y > RS2 + RM) return false;
    let deck = -1, approach = -1;
    for (let i = 0; i < reg.nRoads; i++) {
      if (rCls[i] !== 0 || rCount[i] < 2 || rTun[i]) continue;
      const a2 = rStart[i], b2 = a2 + rCount[i] - 1, q = rEnd[i] ? b2 : a2;
      if (Math.hypot(px[q] - x, py[q] - y) > 0.25 || Math.abs(pz[q] - 24.4) > 0.3) continue;
      if (rEnd[i]) deck = b2;
      else approach = a2;
    }
    if (deck < 0 || approach < 0) return false;
    const a = approach, b = a + 1, dx = px[b] - px[a], dy = py[b] - py[a], d = Math.hypot(dx, dy);
    const u = px[deck] - px[deck - 1], v = py[deck] - py[deck - 1];
    if (d < 30 || dy < 28 || Math.abs(dx / d - 0.244) > 0.03 || u * dx + v * dy < 0.998 * Math.hypot(u, v) * d || Math.abs(pz[b] - pz[a]) > 0.8) return false;
    const t = 26 / d;
    const X = px[a] + t * dx, Y = py[a] + t * dy, Z = pz[a] + t * (pz[b] - pz[a]);
    px[deck] = px[a] = X;
    py[deck] = py[a] = Y;
    pz[deck] = pz[a] = Z;
    cum[deck] = cum[deck - 1] + Math.hypot(X - px[deck - 1], Y - py[deck - 1]);
    cum[a] = cum[b] - Math.hypot(X - px[b], Y - py[b]);
    return true;
  }
  function pairedGrade(reg, road, mx, my, z) {
    const pair = reg.rimPair;
    if (!pair || !pair.roads.includes(road)) return z;
    const dx = mx - pair.x, dy = my - pair.y, s2 = -pair.ny * dx + pair.nx * dy;
    if (Math.abs(s2) >= 16) return z;
    const [a, b] = s2 < 0 ? pair.approach : pair.deck;
    const offset = dx * pair.nx + dy * pair.ny;
    const u = (offset - a.cross * s2) / (pair.width + (b.cross - a.cross) * s2);
    const target = mix(a.z + a.grade * s2, b.z + b.grade * s2, u);
    return mix(z, target, 1 - smoothstep(4, 16, Math.abs(s2)));
  }
  function joinHighwayGrades(reg) {
    const { px, py, pz, rStart, rCount, rCls, rEnd, rTun, cum } = reg;
    const matches = (q, x, y, z) => Math.hypot(px[q] + reg.x0 - x, py[q] + reg.y0 - y, pz[q] - z) < 0.075;
    function find(cls, n, x, y, z, u, v, h, deck = false, tunnel = false) {
      if (x - reg.x0 < -RM || y - reg.y0 < -RM || x - reg.x0 > RS2 + RM || y - reg.y0 > RS2 + RM) return -1;
      for (let i = 0; i < reg.nRoads; i++) {
        if (rCls[i] !== cls || rCount[i] !== n || !!rEnd[i] !== deck || !!rTun[i] !== tunnel) continue;
        const a = rStart[i];
        if (matches(a, x, y, z) && matches(a + n - 1, u, v, h)) return a;
      }
      return -1;
    }
    function project(q, a) {
      const dx = px[a + 1] - px[a], dy = py[a + 1] - py[a];
      const t = clamp2(((px[q] - px[a]) * dx + (py[q] - py[a]) * dy) / (dx * dx + dy * dy), 0, 1);
      return mix(pz[a], pz[a + 1], t);
    }
    const d0 = find(0, 13, 199830.4, 124650.35, 27.6, 199577.5, 124458.2, 27.1, true);
    if (d0 >= 0) {
      const d1 = find(1, 13, 199827.15, 124655.305, 27.75, 199575.1, 124463.2, 27.25, true);
      const a0 = find(0, 7, 199996.49, 124724.575, 26.45, 199830.4, 124650.35, 27.6);
      const a1 = find(1, 8, 199994.85, 124730.655, 26.45, 199827.15, 124655.305, 27.75);
      if (d1 >= 0 && a0 >= 0 && a1 >= 0 && matches(d0 + 1, 199815.2, 124641.85, 28.05) && matches(d1 + 1, 199808.12, 124644.12, 28.25) && matches(a0 + 5, 199851.5, 124661.6, 27) && matches(a1 + 6, 199854.25, 124669.5, 27.1)) {
        let side = function(q, i) {
          const X = px[i] - px[q], Y = py[i] - py[q], s2 = -ny * X + nx * Y;
          return { z: pz[q], grade: (pz[i] - pz[q]) / s2, cross: (nx * X + ny * Y) / s2 };
        };
        const x = px[d0], y = py[d0], dx = px[d1] - x, dy = py[d1] - y, width = Math.hypot(dx, dy), nx = dx / width, ny = dy / width;
        reg.rimPair = {
          roads: [d0, d1, a0, a1].map((q) => reg.segR[q]),
          x: x + reg.x0,
          y: y + reg.y0,
          width,
          nx,
          ny,
          approach: [side(a0 + 6, a0 + 5), side(a1 + 7, a1 + 6)],
          deck: [side(d0, d0 + 1), side(d1, d1 + 1)]
        };
      }
    }
    function fan(joint, ...starts) {
      const roads = starts.map((a) => reg.segR[a]);
      const group = { roads, x: px[joint] + reg.x0, y: py[joint] + reg.y0 };
      reg.junctionFans ?? (reg.junctionFans = /* @__PURE__ */ new Map());
      for (const road of roads) reg.junctionFans.set(road, group);
    }
    const approach = find(1, 17, 216690.1, 126914.45, -3.3, 216765.15, 126843.1, 2.85);
    if (approach >= 0 && matches(approach + 15, 216768.55, 126848.7, 2.5)) {
      const east2 = find(4, 3, 216765.15, 126843.1, 2.85, 216806.65, 126812.6, 2.85);
      const west = find(4, 2, 216736.85, 126861.7, 2.95, 216765.15, 126843.1, 2.85);
      if (east2 >= 0 && west >= 0 && matches(east2 + 1, 216790.6, 126825.25, 2.85)) fan(approach + 16, approach, east2, west);
    }
    const through = find(4, 3, 214583.94, 126940.81, 2.75, 214620.47, 126937.78, 3.8);
    if (through >= 0 && matches(through + 1, 214602.13, 126938.9, 3.3)) {
      const turn = find(4, 9, 214583.94, 126940.81, 2.75, 214583.45, 126903.7, 2.7);
      if (turn >= 0 && matches(turn + 1, 214590.68, 126937.55, 2.85) && matches(turn + 2, 214593.55, 126935.27, 2.9)) fan(through, through, turn);
    }
    const lower = find(1, 9, 209571.9, 165092.55, 16.7, 209638.2, 165336.25, 17.05, true);
    if (lower >= 0 && matches(lower + 7, 209629.91, 165305.79, 17.3)) reg.apronDecks = [lower];
    const tube = find(0, 13, 87757.75, 99162.5, 22.05, 87659.35, 99307, 19.15, false, true);
    if (tube >= 0) {
      const road = find(0, 16, 87659.35, 99307, 19.15, 87512.7, 99557.1, 18.3);
      const over = find(1, 19, 87684.9, 99248.5, 22.4, 87512.7, 99557.1, 18.3);
      if (road >= 0 && over >= 0 && matches(tube + 11, 87668.1, 99294.16, 20.9) && matches(road + 1, 87653.92, 99316.26, 18.1) && matches(road + 2, 87650.3, 99322.44, 17.55) && matches(over + 6, 87664.3, 99302.65, 22.4) && matches(over + 7, 87660.3, 99317.5, 22.05)) {
        const b = tube + 12;
        for (const plane of [px, py, pz]) {
          const left = plane[road + 1], right = plane[road + 2];
          plane[b] = plane[road] = mix(left, right, 0.5);
          plane[road + 1] = mix(left, right, 0.75);
        }
        cum[b] = cum[b - 1] + Math.hypot(px[b] - px[b - 1], py[b] - py[b - 1]);
        cum[road] = mix(cum[road + 1], cum[road + 2], 0.5);
        cum[road + 1] = mix(cum[road], cum[road + 2], 0.5);
      }
    }
    const exit = find(1, 15, 154746.75, 120205.5, 167.9, 154845.6, 119943.8, 169.1);
    if (exit >= 0) {
      const main = find(0, 21, 154617.45, 120517.6, 171.45, 154857.4, 119949.85, 169.15);
      if (main >= 0 && matches(main + 11, 154746.75, 120205.5, 167.9) && matches(main + 12, 154760.27, 120175.42, 167.4) && matches(main + 13, 154773.79, 120145.34, 166.95) && matches(main + 14, 154787.31, 120115.26, 166.65) && matches(exit + 1, 154756.17, 120173.98, 165.7) && matches(exit + 2, 154765.6, 120142.45, 163.85) && matches(exit + 3, 154774.99, 120116.6, 162.7) && matches(exit + 5, 154784.38, 120090.75, 162) && matches(exit + 7, 154793.76, 120064.9, 161.95)) {
        for (let k = 1; k <= 3; k++) pz[exit + k] = project(exit + k, main + 10 + k);
        const a = exit + 3, b = exit + 7;
        for (let q = a + 1; q < b; q++) pz[q] = mix(pz[a], pz[b], (cum[q] - cum[a]) / (cum[b] - cum[a]));
      }
    }
    const entry = find(1, 21, 154886.8, 119963.75, 167.5, 154759.15, 120215.45, 168);
    if (entry >= 0) {
      const main = find(0, 22, 154873.35, 119956.2, 169.2, 154632.9, 120517.9, 171.1);
      if (main >= 0 && matches(main + 4, 154827.15, 120063.43, 166.95) && matches(main + 5, 154814.04, 120092.76, 166.65) && matches(main + 6, 154800.94, 120122.1, 166.65) && matches(main + 7, 154787.83, 120151.43, 166.95) && matches(main + 8, 154774.73, 120180.76, 167.35) && matches(main + 9, 154761.62, 120210.09, 167.85) && matches(main + 10, 154748.52, 120239.42, 168.35) && matches(entry + 10, 154853.21, 120035.49, 160.7) && matches(entry + 12, 154837.92, 120065.72, 162) && matches(entry + 13, 154822.64, 120095.96, 162.9) && matches(entry + 15, 154807.35, 120126.2, 164.45) && matches(entry + 17, 154789.3, 120160.8, 165.6) && matches(entry + 19, 154766.68, 120201.78, 167.5)) {
        reg.joinedBeds = [entry];
        const segments = [4, 5, 6, 6, 7, 8, 8, 9];
        for (let k = 0; k < segments.length; k++) {
          const q = entry + 13 + k;
          pz[q] = project(q, main + segments[k]);
        }
        const a = entry + 10, b = entry + 13, L2 = cum[b] - cum[a], grade = 0.0995;
        const crest = cum[a] + (pz[b] - pz[a]) / grade;
        const straight = (j) => Math.abs((px[j] - px[a]) * (py[b] - py[a]) - (py[j] - py[a]) * (px[b] - px[a])) < 0.02 * L2;
        if (crest - 1 > cum[b - 1] && crest + 1 < cum[b] && matches(a + 1, 154843.01, 120055.64, 161.6) && straight(a + 1) && straight(a + 2)) {
          for (let q = a + 1; q < b; q++) {
            cum[q] = crest + (q === a + 1 ? -1 : 1);
            const t = (cum[q] - cum[a]) / L2;
            px[q] = mix(px[a], px[b], t);
            py[q] = mix(py[a], py[b], t);
          }
          pz[a + 1] = pz[a] + grade * (cum[a + 1] - cum[a]);
          pz[a + 2] = pz[b];
        } else {
          for (let j = a + 1; j < b; j++) pz[j] = mix(pz[a], pz[b], (cum[j] - cum[a]) / (cum[b] - cum[a]));
        }
      }
    }
    const ramp = find(1, 8, 216696.75, 126944.05, 1.35, 216664.2, 126980.1, 4.25);
    if (ramp >= 0 && matches(ramp + 1, 216678.9, 126949, 2.25)) {
      const branch = find(1, 7, 216687.3, 126946.6, 4.9, 216643.6, 126925.15, 3.95);
      const paired = branch >= 0 && matches(branch + 1, 216676.65, 126944.62, 4.8) && matches(branch + 2, 216666, 126942.65, 4.55);
      if (branch >= 0) {
        const z = project(branch, ramp), end = branch + 6;
        for (let q = branch; q < end; q++) pz[q] = mix(z, pz[end], (cum[q] - cum[branch]) / (cum[end] - cum[branch]));
      }
      const north2 = find(6, 12, 216664.2, 126980.1, 4.25, 216733.1, 127095.5, 4.45);
      const cross = find(4, 13, 216838.7, 126855.85, 2.7, 216590.15, 127033.55, 5.85);
      if (north2 >= 0 && cross >= 0 && matches(ramp + 2, 216674.45, 126951.05, 2.5) && matches(ramp + 6, 216661.55, 126972.95, 3.85) && matches(cross + 8, 216672.7, 126973.95, 5.65) && matches(cross + 9, 216645.18, 126993.82, 6.4) && matches(north2 + 1, 216674, 126998.65, 5.3)) {
        const a = ramp + 1, b = ramp + 7, z = project(b, cross + 8);
        const run = cum[b] - cum[b - 1];
        const grade = (pz[cross + 9] - pz[cross + 8]) / (cum[cross + 9] - cum[cross + 8]);
        const crest = z - 0.5 * (pz[b] - pz[b - 1] + grade * run);
        for (let q = a + 1; q < b; q++) pz[q] = mix(pz[a], crest, (cum[q] - cum[a]) / (cum[b - 1] - cum[a]));
        pz[b] = z;
        if (paired) {
          const start = branch + 1, end = branch + 6;
          const rise = 0.5 * (pz[ramp + 2] - project(ramp + 2, start));
          for (let q = start; q < end; q++) pz[q] += rise * (cum[end] - cum[q]) / (cum[end] - cum[start]);
        }
        const turn = [0];
        for (let q = a; q < b; q++) {
          const ux = px[q] - px[q - 1], uy = py[q] - py[q - 1], vx = px[q + 1] - px[q], vy = py[q + 1] - py[q];
          const d = Math.hypot(ux, uy) * Math.hypot(vx, vy) + ux * vx + uy * vy;
          turn.push(d > 0.01 ? (ux * vy - uy * vx) / d : 0);
        }
        turn.push(0);
        reg.rampBend = { start: ramp, turn };
        reg.joinedBeds = [ramp, north2];
        pz[north2] = pz[b];
        reg.rampContinuation = north2;
      }
    }
    const pike = find(0, 4, 218853.95, 128635.8, 4.25, 218798.8, 128562.6, 8.4);
    if (pike < 0 || !matches(pike + 1, 218835.57, 128611.4, 5.5) || !matches(pike + 2, 218817.18, 128587, 6.9)) return;
    const fork = find(0, 10, 218853.95, 128635.8, 4.25, 218792.85, 128567.55, 6.15);
    const bridge = find(0, 20, 218792.85, 128567.55, 6.15, 218527.5, 128254.4, 12.85, true);
    const other = find(0, 9, 218798.8, 128562.6, 8.4, 218736.35, 128406.15, 14, true);
    if (fork < 0 || bridge < 0 || other < 0 || !matches(bridge + 1, 218780.43, 128553.31, 8.8) || !matches(fork + 5, 218813.22, 128590.3, 3.6)) return;
    for (let q = fork + 1; q < fork + 9; q++) {
      const s2 = (cum[q] - cum[fork]) / (cum[fork + 9] - cum[fork]) * (cum[pike + 3] - cum[pike]) + cum[pike];
      let a = pike;
      while (a < pike + 2 && cum[a + 1] < s2) a++;
      pz[q] = mix(pz[a], pz[a + 1], (s2 - cum[a]) / (cum[a + 1] - cum[a]));
    }
    pz[fork + 9] = pz[bridge] = pz[other];
    reg.apronDecks = [bridge, other];
    (reg.joinedBeds ?? (reg.joinedBeds = [])).push(fork, pike);
  }
  function rampStation(bend, q, t, side, d, len) {
    const k = q - bend.start;
    if (k < 0 || k >= bend.turn.length - 1) return t;
    const a = Math.max(0, -side * d * bend.turn[k]), b = Math.max(0, -side * d * bend.turn[k + 1]);
    return len > a + b + 0.01 ? clamp2((len * t - a) / (len - a - b), 0, 1) : t;
  }
  function apronEdge(reg, nr, edge) {
    const i = nr.road, a = reg.rStart[i], b = a + reg.rCount[i] - 1;
    const s2 = nr.s - reg.cum[a], L2 = reg.cum[b] - reg.cum[a], e = s2 < L2 / 2 ? 0 : 1;
    if (Math.min(s2, L2 - s2) >= Math.min(40, 0.45 * L2)) return edge;
    if (!reg.endWay) endHw(reg);
    const deck = reg.endWay[i * 2 + e];
    if (deck < 0 || !reg.apronDecks.includes(reg.rStart[deck])) return edge;
    const end = reg.endWay[deck * 2] === i ? 0 : 1;
    const q = reg.rStart[deck] + end * (reg.rCount[deck] - 1);
    if (!(reg.rEnd[deck] & 1 << end) || reg.endWay[deck * 2 + end] !== i || Math.abs(reg.pz[e ? b : a] - reg.pz[q]) > 0.05) return edge;
    return nr.d - Math.max(nr.hw, paintHw(reg, i, s2));
  }
  var crossings = [
    // class, vertices, first xyz, last xyz, upper span (2) or underpass (4)
    [3, 8, 220774.15, 143870.1, 41.65, 220748.95, 143892.7, 41.65, 2],
    // Route 129 over US 1
    [6, 3, 220817.4, 143909.1, 41.5, 220768.1, 143910.7, 41.55, 2],
    // Salem Street above both carriageways
    [7, 8, 220813.35, 143956.55, 41.25, 220846.9, 143940.7, 41.15, 2],
    // north return ramp over the same cut
    [6, 2, 209540.8, 130814.95, 2.2, 209566.55, 130822.55, 2, 4],
    // Alewife station access
    [1, 5, 215126, 126282.8, -1.35, 215157.6, 126309.6, -1.4, 4],
    // Storrow Drive ramp
    [1, 5, 216440.75, 125314.1, -2.5, 216455.95, 125358.95, 2.05, 2],
    // South Bay rising link
    [1, 15, 216455.95, 125358.95, 2.05, 216492.2, 125589.5, 2.75, 2],
    [1, 7, 199286.6, 124600.05, 25.8, 199259.65, 124551.5, 28.4, 2],
    // ramp over the Pike approach
    [0, 12, 215649.1, 127492.15, 1.9, 215552.7, 127455.3, 0.7, 4]
    // Route 3 beneath Route 28
  ];
  function separateCrossings(reg) {
    const { px, py, pz, rStart, rCount, rCls, rFlags, rEnd, rTun } = reg;
    for (const [cls, n, x, y, z, u, v, h, kind] of crossings) {
      const X = x - reg.x0, Y = y - reg.y0;
      if (X < -RM || Y < -RM || X > RS2 + RM || Y > RS2 + RM) continue;
      for (let i = 0; i < reg.nRoads; i++) {
        if (rEnd[i] || rTun[i] || rCount[i] !== n || rCls[i] !== cls) continue;
        const a = rStart[i], b = a + n - 1;
        if (Math.hypot(px[a] - X, py[a] - Y, pz[a] - z) > 0.09 || Math.hypot(px[b] + reg.x0 - u, py[b] + reg.y0 - v, pz[b] - h) > 0.09) continue;
        rFlags[i] |= kind;
        if (kind === 2) {
          rEnd[i] = 4;
          reg.nDeck++;
        } else {
          rTun[i] = 1;
          reg.nTun++;
        }
      }
    }
  }
  function joinTunnelForks(reg) {
    const { rTun, rCls, rStart, rCount, px, py, pz, cum } = reg;
    for (const [x, y, counts] of [[216583.85, 127009.1, [9, 12, 13]], [216484.8, 125939.1, [11, 14, 21]]]) {
      const X = x - reg.x0, Y = y - reg.y0;
      if (X < -RM || Y < -RM || X > RS2 + RM || Y > RS2 + RM) continue;
      const branches = [];
      for (let i = 0; i < reg.nRoads; i++) {
        if (!rTun[i] || rCls[i] !== 1 || !counts.includes(rCount[i])) continue;
        const a = rStart[i], b = a + rCount[i] - 1;
        for (const q of [a, b]) if (Math.hypot(px[q] - X, py[q] - Y) < 0.06)
          branches.push({ a, b, q, i, n: rCount[i], z: pz[q], len: Math.min(65, cum[b] - cum[a]) });
      }
      if (branches.length !== 3 || counts.some((n) => !branches.some((r) => r.n === n))) continue;
      const heights = branches.map((r) => r.z), gap = Math.max(...heights) - Math.min(...heights);
      if (gap < 1.2 || gap > 3 || branches.some((r) => r.len < 40 || r.z > -2.5 || r.z < -7)) continue;
      const joint = heights.reduce((a, b) => a + b) / 3;
      for (const r of branches) {
        reg.rTunJ[r.i] |= r.q === r.a ? 1 : 2;
        for (let k = r.a; k <= r.b; ++k) {
          const d = Math.abs(cum[k] - cum[r.q]);
          if (d < r.len) pz[k] += (joint - r.z) * (1 - smoothstep(0, r.len, d));
        }
      }
    }
  }
  function junctionGrade(world2, group, nr, x, y, z) {
    const range = Math.hypot(x - group.x, y - group.y);
    if (range >= 20) return z;
    const reg = nr.reg, p = world2._fanPoint ?? (world2._fanPoint = {});
    let H = 0, W = 0, count = 0;
    for (const i of group.roads) {
      const d = world2.wayAt(reg, i, x, y, p);
      if (d >= p.hw + 4) continue;
      if (d < 1e-5) return p.z;
      const w = (1 - smoothstep(-0.5, 4, d - p.hw)) * (p.hw / d) ** 2;
      H += p.z * w;
      W += w;
      count++;
    }
    if (count < 2 || W < 1e-9) return z;
    return mix(z, H / W, (1 - smoothstep(15, 20, range)) * (1 - smoothstep(0.6, 2, nr.d - nr.hw)));
  }
  function highwayBed(reg, lx, ly, main, scratch) {
    const { px, py, pz, rHw, rCls, rEnd, rTun, segR, gitems, gstart, gw } = reg;
    const cell2 = Math.floor((ly + RM) / RCELL) * gw + Math.floor((lx + RM) / RCELL);
    const end = gstart[cell2 + 1], ids = scratch.ids, ds = scratch.ds, zs = scratch.zs;
    const caps = scratch.caps;
    let count = 0, lo = Infinity, hi = -Infinity;
    for (let k = gstart[cell2]; k < end; k++) {
      const j = gitems[k], i = segR[j];
      if (rCls[i] > 9 || rEnd[i] || rTun[i]) continue;
      const hw = rHw[i], dx = px[j + 1] - px[j], dy = py[j + 1] - py[j];
      const x = lx - px[j], y = ly - py[j];
      if (x < Math.min(0, dx) - hw || x > Math.max(0, dx) + hw || y < Math.min(0, dy) - hw || y > Math.max(0, dy) + hw) continue;
      const dd = dx * dx + dy * dy;
      if (dd < 1e-4) continue;
      const u = (x * dx + y * dy) / dd, t = clamp2(u, 0, 1);
      const ex = x - t * dx, ey = y - t * dy;
      const d2 = ex * ex + ey * ey;
      if (d2 >= hw * hw) continue;
      const cap2 = t !== u && (t === 0 && j === reg.rStart[i] || t === 1 && j + 2 === reg.rStart[i] + reg.rCount[i]);
      const f = 1 - Math.sqrt(d2) / hw;
      let b = 0;
      while (b < count && ids[b] !== i) b++;
      if (b === count) {
        ids[b] = i;
        count++;
      } else if (f <= ds[b]) continue;
      const tt = reg.rampBend && reg.rStart[i] === reg.rampBend.start ? rampStation(reg.rampBend, j, t, x * dy - y * dx >= 0 ? 1 : -1, Math.sqrt(d2), Math.sqrt(dd)) : t;
      ds[b] = f;
      zs[b] = pz[j] + (pz[j + 1] - pz[j]) * tt;
      caps[b] = cap2 ? Math.abs(u - t) * Math.sqrt(dd) : 0;
    }
    if (count < 2) return main.z;
    let dominant = 0, through = 0;
    for (let j = 0; j < count; j++) {
      if (ids[j] === main.road) dominant = j;
      if (ds[j] - caps[j] * 2 > ds[through] - caps[through] * 2) through = j;
      lo = Math.min(lo, zs[j]);
      hi = Math.max(hi, zs[j]);
    }
    if (hi - lo < 0.08) {
      if (!reg.joinedBeds) return main.z;
      let blend = false;
      for (let j = 0; j < count; j++) if (reg.joinedBeds.includes(reg.rStart[ids[j]])) {
        blend = true;
        break;
      }
      if (!blend) return main.z;
    }
    if (hi - lo > 1.3) return caps[dominant] > 0.05 || ds[dominant] < 0.31 ? zs[through] : main.z;
    let weight = 0, height = 0;
    for (let j = 0; j < count; j++) {
      const f = ds[j], cl = rCls[ids[j]];
      const bias = cl === 0 || cl === 2 ? 6 : 1;
      const w = bias * f * f;
      height += w * zs[j];
      weight += w;
    }
    return weight > 1e-8 ? height / weight : main.z;
  }
  function medianGrade(reg, lx, ly, main, z) {
    const { px, py, pz, rHw, rCls, rEnd, rTun, rFlags, segR, gitems, gstart, gw } = reg;
    const i0 = main.road, edge = main.d - main.hw;
    if (main.side !== -1 || !(rFlags[i0] & 1) || main.hw < 3.4 || edge < -1.2 || edge > 1.6 || Math.abs(z - main.z) > 5e-3) return z;
    const cell2 = Math.floor((ly + RM) / RCELL) * gw + Math.floor((lx + RM) / RCELL);
    let near = Infinity, other = z;
    for (let k = gstart[cell2]; k < gstart[cell2 + 1]; k++) {
      const j = gitems[k], i = segR[j];
      if (i === i0 || rCls[i] !== rCls[i0] || rEnd[i] || rTun[i] || !(rFlags[i] & 1) || rHw[i] < 3.4) continue;
      const dx = px[j + 1] - px[j], dy = py[j + 1] - py[j];
      const x = lx - px[j], y = ly - py[j], l2 = dx * dx + dy * dy;
      const dot = dx * main.tx + dy * main.ty;
      if (l2 < 0.01 || dot >= 0 || dot * dot < 0.94 * l2 || x * dy >= y * dx) continue;
      const t = clamp2((x * dx + y * dy) / l2, 0, 1);
      const ex = x - t * dx, ey = y - t * dy, d = Math.sqrt(ex * ex + ey * ey) - rHw[i];
      if (d >= near) continue;
      near = d;
      other = pz[j] + (pz[j + 1] - pz[j]) * t;
    }
    if (near === Infinity || near - edge >= 2.1) return z;
    const width = 1 - smoothstep(1.6, 3.12, edge + near);
    const same = 1 - smoothstep(0.44, 0.78, Math.abs(other - z));
    const core = smoothstep(-1.2, -0.88, Math.min(edge, near));
    return z + (other - z) * 0.5 * width * same * core * (1 - smoothstep(0, 2.1, Math.abs(near - edge)));
  }
  function salemCut(list) {
    let south2 = null, north2 = false;
    for (const w of list) {
      const a = w.p[0], b = w.p[w.p.length - 1];
      if (w.src === "cut" && w.s === -1 && w.p.length === 46 && b[0] === 220775.04 && b[1] === 143879.68 && b[2] === 35.91) south2 = w;
      else if (w.src === "cut" && w.s === -1 && w.p.length === 32 && a[0] === 220858.93 && a[1] === 143969.72 && a[2] === 36.78) north2 = true;
      else if (w.p.some(([x, y]) => x > 220676 && x < 220865 && y > 143824 && y < 143988 && Math.abs((x - 220748) * 0.643 - (y - 143860) * 0.766 + 8) < 27)) return list;
    }
    if (!south2 || !north2) return list;
    const west = [
      [220684.02, 143830.44, 38.62, 41.29],
      [220687.1, 143833, 38.51, 41.32],
      [220693.25, 143838.12, 38.28, 41.39],
      [220699.39, 143843.24, 38.03, 41.46],
      [220705.54, 143848.36, 37.77, 41.51],
      [220711.7, 143853.47, 37.5, 41.57],
      [220717.84, 143858.59, 37.24, 41.62],
      [220723.99, 143863.71, 36.97, 41.66],
      [220730.14, 143868.83, 36.71, 41.69],
      [220736.29, 143873.95, 36.44, 41.72],
      [220742.44, 143879.07, 36.2, 41.75],
      [220748.45, 143884.35, 36, 41.71],
      [220751.45, 143887, 35.89, 41.69],
      [220754.44, 143889.66, 35.79, 41.14],
      [220757.43, 143892.32, 35.68, 41.12],
      [220760.43, 143894.97, 35.58, 41.1],
      [220763.4, 143897.65, 35.54, 41.08],
      [220766.38, 143900.33, 35.53, 41.28],
      [220769.35, 143903.01, 35.51, 41.57],
      [220772.76, 143905.17, 35.5, 41.02],
      [220775.59, 143908.02, 35.46, 40.99],
      [220778.6, 143910.65, 35.44, 40.97],
      [220781.43, 143913.51, 35.43, 40.94],
      [220784.26, 143916.36, 35.42, 41.13],
      [220787.09, 143919.21, 35.4, 41.41],
      [220789.92, 143922.06, 35.39, 41.39],
      [220792.75, 143924.91, 35.38, 41.37],
      [220795.58, 143927.76, 35.37, 41.35],
      [220798.41, 143930.61, 35.35, 41.34],
      [220801.19, 143933.52, 35.34, 41.32],
      [220803.96, 143936.44, 35.33, 41.3],
      [220806.64, 143939.47, 35.33, 41.29],
      [220809.32, 143942.5, 35.32, 40.75],
      [220812, 143945.54, 35.31, 40.74],
      [220814.82, 143948.39, 35.26, 40.73],
      [220817.5, 143951.43, 35.34, 40.72],
      [220820.29, 143954.36, 35.42, 41.2],
      [220825.68, 143960.35, 35.68, 41.15],
      [220830.64, 143966.91, 36.04, 41.14],
      [220837.88, 143976.61, 36.36, 41.15]
    ];
    const east2 = [
      [220776.6, 143877.97, 35.91, 41.14],
      [220778.86, 143879.2, 35.94, 41.12],
      [220781.47, 143882.35, 35.92, 41.12],
      [220784.49, 143884.98, 35.9, 41.65],
      [220787.5, 143887.6, 35.87, 41.64],
      [220790.52, 143890.23, 35.85, 41.62],
      [220793.47, 143892.94, 35.83, 41.6],
      [220796.41, 143895.66, 35.81, 41.58],
      [220799.35, 143898.39, 35.78, 41.56],
      [220802.19, 143901.22, 35.76, 41.54],
      [220804.97, 143904.13, 35.73, 41],
      [220807.76, 143907.03, 35.71, 40.99],
      [220810.54, 143909.94, 35.68, 40.98],
      [220813.32, 143912.84, 35.66, 40.97],
      [220815.84, 143916.07, 35.64, 41.17],
      [220818.54, 143919.08, 35.62, 41.46],
      [220821.24, 143922.08, 35.6, 41.44],
      [220823.93, 143925.09, 35.59, 41.42],
      [220826.63, 143928.1, 35.57, 40.87],
      [220829.33, 143931.11, 35.55, 40.85],
      [220831.96, 143934.2, 35.62, 40.83],
      [220834.65, 143937.21, 35.7, 40.81],
      [220837.34, 143940.23, 35.79, 40.79],
      [220842.56, 143946.46, 35.97, 41.29],
      [220847.6, 143952.89, 36.17, 41.26],
      [220852.65, 143959.33, 36.45, 41.23],
      [220855.53, 143963.69, 36.67, 41.21],
      [220858.93, 143969.72, 36.78, 41.2]
    ];
    const joined = list.map((w) => {
      if (w === south2) return { ...w, p: w.p.slice(0, 44).concat([[220774.03, 143876.21, 35.97, 41.48], east2[0]]) };
      return w;
    });
    return joined.concat([{ p: west, s: 1, m: 0, c: 0.28, src: "cut" }, { p: east2, s: -1, m: 0, c: 0.28, src: "cut" }]);
  }
  function huntsLevel(x, y, level, pool) {
    if (!(pool > 0) || level <= pool || x < 134900 || x > 135600 || y < 162e3 || y > 162700) return level;
    const u = x - 135245, v = y - 162350;
    const along2 = 0.75 * u + 0.66144 * v, cross = 0.75 * v - 0.66144 * u;
    const weight = (1 - smoothstep(215, 296, Math.abs(along2))) * (1 - smoothstep(121, 158, Math.abs(cross)));
    return level + (pool - level) * weight;
  }
  function huntsApproach(x, y, z, grade, lev) {
    if (x < 135035 || x > 135342 || y < 162218 || y > 162442 || Math.abs(lev - 291.91) > 0.05 || grade < 291.55 || grade > 293.4) return z;
    const dx = x - 135178, dy = y - 162343;
    const d = Math.abs(0.54 * dx + 0.842 * dy);
    const k = (1 - smoothstep(12, 24, d)) * (1 - smoothstep(99, 143, Math.abs(0.842 * dx - 0.54 * dy)));
    return z + (Math.max(lev + 0.1, grade) - z) * k;
  }
  var World = class {
    // parts: decoded arrays (see loader).  Regions arrive later through addRegion().
    constructor(meta, parts) {
      this._bed = { ids: [], ds: [], zs: [], caps: [] };
      this.meta = meta;
      this.hScale = 1 / meta.height.scale;
      this.hOff = meta.height.offset;
      this.bScale = 1 / (parts.bScale || meta.height.scale);
      this.base = parts.base;
      this.bw = parts.bw;
      this.bh = parts.bh;
      this.bg = L / (parts.bw - 1);
      this.level = parts.level;
      this.lw = parts.lw;
      this.lh = parts.lh;
      this.lg = L / (parts.lw - 1);
      this.sdf = parts.sdf;
      this.sw = parts.sdfW;
      this.sh = parts.sdfH;
      this.spx = L / parts.sdfW;
      this.sdfRange = meta.mask.sdfRange;
      restoreMarketGrade(this.sdf, this.sw, this.sh, this.sdfRange);
      this.cover = parts.cover || null;
      this.cw = meta.mask.cw;
      this.ch = meta.mask.ch;
      this.cpx = meta.mask.cpx;
      this.cover2 = parts.cover2 || null;
      this.aux = parts.aux || null;
      const wb = meta.webster;
      this.wn = wb.n;
      this.wg = wb.g;
      this.wx0 = wb.mx0;
      this.wy0 = wb.my0;
      this.webH = parts.webH;
      this.webW = parts.webW;
      this.webWater = parts.webWater;
      this.webFoot = parts.webFoot;
      this.townId = parts.townId || null;
      this.zone = parts.zone || null;
      this.zw = parts.zoneW || 0;
      this.zh = parts.zoneH || 0;
      this.zRange = parts.zoneRange || 0;
      this.zpx = this.zw ? L / this.zw : 1;
      this.regions = /* @__PURE__ */ new Map();
      this.have = new Set(meta.tiles ? meta.tiles.have : []);
      this.alleys = meta.alleys && meta.alleys.length ? new Set(meta.alleys) : null;
      this.onMissingRegion = null;
      this.pinned = null;
      this.tick = 0;
      this._nr = { d: 1e9, road: -1, reg: null, z: 0, s: 0, hw: 0, tx: 1, ty: 0, side: 1, u: 1e9 };
      this._nd = { d: 1e9, road: -1, reg: null, z: 0, s: 0, hw: 0, tx: 1, ty: 0, side: 1 };
      this._nt = { d: 1e9, road: -1, reg: null, z: 0, s: 0, hw: 0, tx: 1, ty: 0, side: 1 };
    }
    baseH(mx, my) {
      const g = this.bg, W = this.bw, H = this.bh, b = this.base;
      const fx = clamp2(mx / g, 0, W - 1.0001), fy = my / g;
      const i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j;
      const wx0 = ((-tx + 2) * tx - 1) * tx * 0.5, wx1 = ((3 * tx - 5) * tx * tx + 2) * 0.5, wx2 = ((-3 * tx + 4) * tx + 1) * tx * 0.5, wx3 = (tx - 1) * tx * tx * 0.5;
      const wy0 = ((-ty + 2) * ty - 1) * ty * 0.5, wy1 = ((3 * ty - 5) * ty * ty + 2) * 0.5, wy2 = ((-3 * ty + 4) * ty + 1) * ty * 0.5, wy3 = (ty - 1) * ty * ty * 0.5;
      const i0 = i > 0 ? i - 1 : 0, i2 = i + 1 < W ? i + 1 : W - 1, i3 = i + 2 < W ? i + 2 : W - 1;
      let acc = 0;
      for (let k = -1; k <= 2; k++) {
        let jj = (j + k) % H;
        if (jj < 0) jj += H;
        const o = jj * W;
        const row = b[o + i0] * wx0 + b[o + i] * wx1 + b[o + i2] * wx2 + b[o + i3] * wx3;
        acc += row * (k === -1 ? wy0 : k === 0 ? wy1 : k === 1 ? wy2 : wy3);
      }
      return acc * this.bScale - this.hOff;
    }
    levelAt(mx, my) {
      const g = this.lg, W = this.lw, H = this.lh, b = this.level;
      const fx = clamp2(mx / g, 0, W - 1.0001), fy = my / g;
      const i = Math.floor(fx), j0 = Math.floor(fy), tx = fx - i, ty = fy - j0;
      let j = j0 % H;
      if (j < 0) j += H;
      const j1 = (j + 1) % H;
      const a = b[j * W + i], c2 = b[j * W + i + 1], d = b[j1 * W + i], e = b[j1 * W + i + 1];
      let L0 = (a + (c2 - a) * tx + (d - a) * ty + (a - c2 - d + e) * tx * ty) * this.hScale - this.hOff;
      if (this.dams) {
        if (mx > 134900 && mx < 135600) L0 = huntsLevel(mx, my, L0, this.huntsPool);
        const l = this.dams.cells.get(Math.floor(wrapY(my) / DCELL) * 65536 + Math.floor(mx / DCELL));
        if (l) return this._damLevel(mx, wrapY(my), L0, l);
      }
      return L0;
    }
    // ---- dams and weirs (item 104; bake/c65b_dams.mjs -> data/dams.json): where one holds water back across the water the
    // game draws, the water on its upstream side stands at its upstream level and on its downstream side at its downstream
    // level, stepping at its upstream face (0.1 m inside it), out to DREACH from its line and easing into the water map's own
    // level (a 92 m grid, which runs from one level to the other over a hundred metres or more) from 160 m out.  Which side
    // a bit of water is on, or a bank within 64 m of it, is the bake's: an 8 m grid filled from each side through the water
    // with the dam as a wall (water the fills did not reach keeps the map's level); within 12 m of the dam's spillway, its
    // line.  Each: X, Y, S (the centre line and metres along it), w (crest width), sd (+1 where the downstream side is left
    // of the line's direction), up, dn, top, sp (the spillway's stretches along the line), the grid (x0, y0, nx, ny, lab).
    setDams(list) {
      this.huntsPool = 0;
      if (!list || !list.length) {
        this.dams = null;
        return;
      }
      const D2 = [], cells = /* @__PURE__ */ new Map();
      for (const e of list) {
        if (e.id === 247781197 && Math.abs(e.up - 291.91) < 0.02 && Math.abs(e.x[0] - 135019.76) < 0.1)
          this.huntsPool = e.up;
        const n = e.x.length, X = Float64Array.from(e.x), Y = Float64Array.from(e.y), S = new Float64Array(n);
        for (let k = 1; k < n; k++) S[k] = S[k - 1] + Math.hypot(X[k] - X[k - 1], Y[k] - Y[k - 1]);
        const [x0, y0, nx, ny] = e.b, lab = new Uint8Array(nx * ny);
        for (let q = 0, o = 0; q + 1 < e.lab.length; q += 2) {
          lab.fill(e.lab[q], o, o + e.lab[q + 1]);
          o += e.lab[q + 1];
        }
        const d = {
          X,
          Y,
          S,
          len: S[n - 1],
          w: Math.min(e.w, 6),
          sd: e.sd,
          up: e.up,
          dn: e.dn,
          top: e.top,
          sp: e.sp,
          k: e.k,
          m: e.m,
          id: e.id,
          f: e.f,
          x0,
          y0,
          nx,
          ny,
          lab,
          box: [x0, y0, x0 + nx * DLAB, y0 + ny * DLAB]
        };
        let a0 = 1e18, b0 = 1e18, a1 = -1e18, b1 = -1e18;
        for (let k = 0; k < n; k++) {
          a0 = Math.min(a0, X[k]);
          a1 = Math.max(a1, X[k]);
          b0 = Math.min(b0, Y[k]);
          b1 = Math.max(b1, Y[k]);
        }
        const m = d.w + 0.75 * (d.top - d.dn + 1.5) + 4;
        d.sbox = [a0 - m, b0 - m, a1 + m, b1 + m];
        const i = D2.length;
        D2.push(d);
        for (let cy = Math.floor(Math.min(y0, d.sbox[1]) / DCELL); cy <= Math.floor(Math.max(y0 + ny * DLAB, d.sbox[3]) / DCELL); cy++)
          for (let cx = Math.floor(Math.min(x0, d.sbox[0]) / DCELL); cx <= Math.floor(Math.max(x0 + nx * DLAB, d.sbox[2]) / DCELL); cx++) {
            const k = cy * 65536 + cx;
            if (!cells.has(k)) cells.set(k, []);
            cells.get(k).push(i);
          }
      }
      this.dams = { D: D2, cells };
    }
    // the nearest point of dam d's line to (mx, my), into this._dn: dist, side (+1 left of its direction), s along it,
    // the line's direction there
    _damNear(d, mx, my) {
      const o = this._dn || (this._dn = { dist: 0, side: 1, s: 0, tx: 1, ty: 0 }), X = d.X, Y = d.Y;
      let best = 1e18;
      for (let k = 0; k + 1 < X.length; k++) {
        const ax2 = X[k], ay = Y[k], dx = X[k + 1] - ax2, dy = Y[k + 1] - ay, l2 = dx * dx + dy * dy;
        let t = l2 > 0 ? ((mx - ax2) * dx + (my - ay) * dy) / l2 : 0;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = mx - ax2 - dx * t, ey = my - ay - dy * t, q = ex * ex + ey * ey;
        if (q < best) {
          best = q;
          const l = Math.sqrt(l2) || 1;
          o.side = dx * (my - ay) - dy * (mx - ax2) >= 0 ? 1 : -1;
          o.s = d.S[k] + l * t;
          o.tx = dx / l;
          o.ty = dy / l;
        }
      }
      o.dist = Math.sqrt(best);
      return o;
    }
    // is s (metres along dam d's line) within its spillway (and `pad` past its ends)?
    _damSpill(d, s2, pad) {
      for (const [a, b] of d.sp) if (s2 >= a - pad && s2 <= b + pad) return true;
      return false;
    }
    _damLevel(mx, my, L0, l) {
      let best = null, bd = 1e9, lv = 0;
      for (const i of l) {
        const d = this.dams.D[i];
        if (mx < d.box[0] || my < d.box[1] || mx >= d.box[2] || my >= d.box[3]) continue;
        const o = this._damNear(d, mx, my);
        if (o.dist > DREACH || o.dist >= bd) continue;
        let v;
        if (o.dist < 12 && this._damSpill(d, o.s, 3)) v = o.side * d.sd * o.dist > -d.w / 2 + 0.1 ? d.dn : d.up;
        else {
          const lb = d.lab[Math.floor((my - d.y0) / DLAB) * d.nx + Math.floor((mx - d.x0) / DLAB)];
          if (!lb) continue;
          v = lb === 1 ? d.up : d.dn;
        }
        best = d;
        bd = o.dist;
        lv = v;
      }
      if (!best) return L0;
      return L0 + (lv - L0) * (1 - smoothstep(160, DREACH, bd));
    }
    // The step a dam makes in the water near (mx, my) (within `reach` of the line where its levels change, over its
    // spillway), for the terrain's grid points to meet (worker.js genChunk, as it meets a retaining wall's face): into
    // this._ds the signed distance from that line (+ downstream) and the normal pointing downstream; null where none
    _damStep(mx, my, reach) {
      const l = this.dams && this.dams.cells.get(Math.floor(wrapY(my) / DCELL) * 65536 + Math.floor(mx / DCELL));
      if (!l) return null;
      const out = this._ds || (this._ds = { sd: 0, nx: 0, ny: 0 });
      let bd = 1e9;
      for (const i of l) {
        const d = this.dams.D[i], o = this._damNear(d, mx, wrapY(my));
        if (!this._damSpill(d, o.s, 3)) continue;
        const f = o.side * d.sd * o.dist - (-d.w / 2 + 0.1);
        if (Math.abs(f) > reach || Math.abs(f) >= bd) continue;
        bd = Math.abs(f);
        out.sd = f;
        out.nx = -o.ty * d.sd;
        out.ny = o.tx * d.sd;
      }
      return bd < 1e9 ? out : null;
    }
    // how far (mx, my) is from the nearest dam's spillway (1e9 where none is near): boats keep off a dam as off a shore
    damDist(mx, my) {
      const l = this.dams && this.dams.cells.get(Math.floor(wrapY(my) / DCELL) * 65536 + Math.floor(mx / DCELL));
      if (!l) return 1e9;
      let bd = 1e9;
      for (const i of l) {
        const d = this.dams.D[i], o = this._damNear(d, mx, wrapY(my));
        if (o.dist < bd && this._damSpill(d, o.s, 3)) bd = o.dist;
      }
      return bd;
    }
    // ---- solar arrays on the ground (item 69; bake/c66_solar.py -> data/solar.json, drawn by solar.js): each block's
    // outer ring and holes ([X, Y] metres), its rows' direction (a, radians from map +x toward +y) and box, indexed by
    // cells of DCELL
    setSolar(list) {
      if (!list || !list.length) {
        this.solar = null;
        return;
      }
      const B = [], cells = /* @__PURE__ */ new Map();
      for (const e of list) {
        const rings = [[e.x, e.y], ...e.h || []].map(([X, Y]) => [Float64Array.from(X), Float64Array.from(Y)]);
        let x0 = 1e18, y0 = 1e18, x1 = -1e18, y1 = -1e18;
        for (let k = 0; k < e.x.length; k++) {
          x0 = Math.min(x0, e.x[k]);
          x1 = Math.max(x1, e.x[k]);
          y0 = Math.min(y0, e.y[k]);
          y1 = Math.max(y1, e.y[k]);
        }
        const i = B.length;
        B.push({ rings, a: e.a || 0, k: e.k, box: [x0, y0, x1, y1] });
        for (let cy = Math.floor(y0 / DCELL); cy <= Math.floor(y1 / DCELL); cy++)
          for (let cx = Math.floor(x0 / DCELL); cx <= Math.floor(x1 / DCELL); cx++) {
            const k = cy * 65536 + cx;
            if (!cells.has(k)) cells.set(k, []);
            cells.get(k).push(i);
          }
      }
      this.solar = { B, cells };
    }
    // ---- church steeples and towers (item 70; bake/c67_steeples.py -> data/steeples.json, drawn by steeples.js): each
    // {x, y, g, t, s, a, m, o, id}, indexed by cells of DCELL
    setSteeples(list) {
      if (!list || !list.length) {
        this.steeples = null;
        return;
      }
      const cells = /* @__PURE__ */ new Map();
      list.forEach((e, i) => {
        const k = Math.floor(e.y / DCELL) * 65536 + Math.floor(e.x / DCELL);
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k).push(i);
      });
      this.steeples = { L: list, cells };
    }
    // does any dam's step or structure reach into the square (x0, y0, size)?
    damsNear(x0, y0, size) {
      if (!this.dams) return false;
      for (let cy = Math.floor(y0 / DCELL); cy <= Math.floor((y0 + size) / DCELL); cy++)
        for (let cx = Math.floor(x0 / DCELL); cx <= Math.floor((x0 + size) / DCELL); cx++) {
          const l = this.dams.cells.get(cy * 65536 + cx);
          if (!l) continue;
          for (const i of l) {
            const b = this.dams.D[i].sbox;
            if (b[2] >= x0 && b[0] <= x0 + size && b[3] >= y0 && b[1] <= y0 + size) return true;
          }
        }
      return false;
    }
    // metres into the hull's glass (+ inside the window, - outside), saturating at +-zRange
    zoneAt(mx, my) {
      const d = this.zone;
      if (!d) return -1e9;
      const W = this.zw, H = this.zh;
      const fx = clamp2(mx / this.zpx - 0.5, 0, W - 1.0001), fy = my / this.zpx - 0.5;
      const i = Math.floor(fx), j0 = Math.floor(fy), tx = fx - i, ty = fy - j0;
      let j = j0 % H;
      if (j < 0) j += H;
      const j1 = (j + 1) % H;
      const a = d[j * W + i], c2 = d[j * W + i + 1], e = d[j1 * W + i], f = d[j1 * W + i + 1];
      const t = (a + (c2 - a) * tx + (e - a) * ty + (a - c2 - e + f) * tx * ty - 127.5) / 127.5;
      return (t < 0 ? -1 : 1) * t * t * this.zRange;
    }
    // signed distance to the nearest shore, metres (+ on land), saturating at +-sdfRange.  Inside a city's survey
    // (streets.js) the shore is the survey's: its own distance within 32 m of it, easing by 48 m to the water map's (held
    // on the survey's side of the shore), so the drawn water, the ground and the car all keep to the surveyed edge
    // A seawall's land side is land however the water map has it: within SEA_PAD of the wall the distance is at least the
    // distance to the wall (this._swHit keeps the seawall found, for groundH).
    sdfAt(mx, my) {
      const s2 = this._sdfAt(mx, my);
      const sw = this._swHit = this.walls && this.walls.seaCells.size ? this._seaNear(mx, wrapY(my)) : null;
      return sw && sw.land > 0 && s2 < sw.sd ? s2 + (sw.sd - s2) * sw.land : s2;
    }
    _sdfAt(mx, my) {
      const c2 = this.sdfCoarseAt(mx, my);
      const wy = wrapY(my), rx = Math.floor(mx / RS2);
      if (rx < 0 || rx >= RNX) return c2;
      const rg = this.regions.get(Math.floor(wy / RS2) * RNX + rx);
      if (!rg || !rg.streets || !streetsCovered(rg.streets, mx - rg.x0, wy - rg.y0)) return c2;
      const f = streetsWater(rg.streets, mx - rg.x0, wy - rg.y0), a = Math.abs(f);
      if (a <= SHORE_R - 16) return f;
      const far = f > 0 === c2 > 0 ? f > 0 ? Math.max(a, c2) : -Math.max(a, -c2) : f;
      return f + (far - f) * smoothstep(SHORE_R - 16, SHORE_R, a);
    }
    // the water map's own distance (46 m cells)
    sdfCoarseAt(mx, my) {
      const W = this.sw, H = this.sh, d = this.sdf;
      const fx = clamp2(mx / this.spx - 0.5, 0, W - 1.0001), fy = my / this.spx - 0.5;
      const i = Math.floor(fx), j0 = Math.floor(fy), tx = fx - i, ty = fy - j0;
      let j = j0 % H;
      if (j < 0) j += H;
      const j1 = (j + 1) % H;
      const a = d[j * W + i], c2 = d[j * W + i + 1], e = d[j1 * W + i], f = d[j1 * W + i + 1];
      const v = a + (c2 - a) * tx + (e - a) * ty + (a - c2 - e + f) * tx * ty;
      return (v - 127.5) / 127.5 * this.sdfRange;
    }
    // land cover channel (0 developed, 1 tree canopy, 2 sand and bare ground, 3 marsh), 0..1, nearest texel
    coverAt(mx, my, chn) {
      if (!this.cover) return 0;
      const i = clamp2(Math.floor(mx / this.cpx), 0, this.cw - 1);
      let j = Math.floor(my / this.cpx) % this.ch;
      if (j < 0) j += this.ch;
      return this.cover[(j * this.cw + i) * 4 + chn] / 255;
    }
    coverBilinear(mx, my, chn, second) {
      const d = second ? this.cover2 : this.cover;
      if (!d) return 0;
      const W = this.cw, H = this.ch;
      const fx = clamp2(mx / this.cpx - 0.5, 0, W - 1.0001), fy = my / this.cpx - 0.5;
      const i = Math.floor(fx), j0 = Math.floor(fy), tx = fx - i, ty = fy - j0;
      let j = j0 % H;
      if (j < 0) j += H;
      const j1 = (j + 1) % H;
      const a = d[(j * W + i) * 4 + chn], c2 = d[(j * W + i + 1) * 4 + chn], e = d[(j1 * W + i) * 4 + chn], f = d[(j1 * W + i + 1) * 4 + chn];
      return (a + (c2 - a) * tx + (e - a) * ty + (a - c2 - e + f) * tx * ty) / 255;
    }
    // 'urban core' 0..1: built-up land averaged over about a kilometre
    coreAt(mx, my) {
      if (!this.aux) return 0;
      const i = clamp2(Math.floor(mx / this.cpx), 0, this.cw - 1);
      let j = Math.floor(my / this.cpx) % this.ch;
      if (j < 0) j += this.ch;
      return this.aux[(j * this.cw + i) * 3 + 2] / 255;
    }
    townAt(mx, my) {
      if (!this.townId) return 0;
      const i = clamp2(Math.floor(mx / this.cpx), 0, this.cw - 1);
      let j = Math.floor(my / this.cpx) % this.ch;
      if (j < 0) j += this.ch;
      return this.townId[j * this.cw + i];
    }
    // Webster inset: weight 0..1 (1 = the sim's own terrain), and its height
    webWeight(mx, my) {
      const fx = (mx - this.wx0) / this.wg, fy = (my - this.wy0) / this.wg, n = this.wn;
      if (fx < 0 || fy < 0 || fx > n - 1.001 || fy > n - 1.001) return 0;
      const i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j, d = this.webW;
      const a = d[j * n + i], c2 = d[j * n + i + 1], e = d[(j + 1) * n + i], f = d[(j + 1) * n + i + 1];
      return (a + (c2 - a) * tx + (e - a) * ty + (a - c2 - e + f) * tx * ty) / 255;
    }
    webHeight(mx, my) {
      const fx = (mx - this.wx0) / this.wg, fy = (my - this.wy0) / this.wg, n = this.wn;
      const i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j, d = this.webH;
      const a = d[j * n + i], c2 = d[j * n + i + 1], e = d[(j + 1) * n + i], f = d[(j + 1) * n + i + 1];
      return a + (c2 - a) * tx + (e - a) * ty + (a - c2 - e + f) * tx * ty;
    }
    webIsWater(mx, my) {
      const i = Math.round((mx - this.wx0) / this.wg), j = Math.round((my - this.wy0) / this.wg), n = this.wn;
      if (i < 0 || j < 0 || i >= n || j >= n) return false;
      return this.webWater[j * n + i] > 127;
    }
    webInFoot(mx, my) {
      const i = Math.round((mx - this.wx0) / this.wg), j = Math.round((my - this.wy0) / this.wg), n = this.wn;
      if (i < 0 || j < 0 || i >= n || j >= n) return false;
      return this.webFoot[j * n + i] > 127;
    }
    // The LiDAR's ground at (mx, my) from a region's tile; NaN where the tile has nothing to say.
    fineH(reg, mx, my) {
      const g = reg.ground;
      if (!g) return NaN;
      const n = g.n, fx = (mx - reg.x0) / GS + g.m, fy = (my - reg.y0) / GS + g.m;
      if (!(fx >= 0 && fy >= 0 && fx < n - 1 && fy < n - 1)) return NaN;
      const i = fx | 0, j = fy | 0, tx = fx - i, ty = fy - j, o = j * n + i, d = g.d;
      const a = d[o], b = d[o + 1], c2 = d[o + n], e = d[o + n + 1];
      if (!a || !b || !c2 || !e) return NaN;
      return (a + (b - a) * tx + (c2 - a) * ty + (a - b - c2 + e) * tx * ty) * g.inv - g.off;
    }
    // -------------------------------------------------------------- regions
    addRegion(rx, ry, reg) {
      reg.used = this.tick;
      this.regions.set(regionKey(rx, ry), reg);
    }
    hasRegionFile(rx, ry) {
      return this.have.has(regionKey(rx, ry));
    }
    // The region holding (mx, my): loaded data, EMPTY_REGION where there is nothing, or null while it is still on its way.
    regionAt(mx, my) {
      if (this.pinned) return this.pinned;
      const rx = Math.floor(mx / RS2), ry = Math.floor(my / RS2);
      if (rx < 0 || ry < 0 || rx >= RNX || ry >= RNY) return EMPTY_REGION;
      const k = ry * RNX + rx, r = this.regions.get(k);
      if (r !== void 0) {
        r.used = this.tick;
        return r;
      }
      if (!this.have.has(k)) return EMPTY_REGION;
      if (this.onMissingRegion) this.onMissingRegion(rx, ry);
      return null;
    }
    // drop the regions used longest ago
    trimRegions(keep) {
      if (this.regions.size <= keep) return;
      const all = [...this.regions.entries()].sort((a, b) => a[1].used - b[1].used);
      for (let i = 0; i < all.length - keep; i++) this.regions.delete(all[i][0]);
    }
    // Nearest road on the ground to (mx,my) within ~60 m (bridge decks are not counted: see nearestDeck).  Result in
    // this._nr; returns edge distance (centre distance - half width).
    nearestRoad(mx, my) {
      return this._near(mx, my, false, this._nr);
    }
    // The same, from the short list nearCands made for a spot near (mx, my) in region reg: the same answer wherever it
    // is under the limit that list was made for (worker.js's road texture, which asks for every texel of a tile)
    nearestRoadIn(mx, my, reg, li, ln) {
      return this._near(mx, my, false, this._nr, 1e9, false, 99, reg, li, ln);
    }
    // The grid cell of region reg that nearestRoad searches at (mx, my) (its index, or -1 off the region's grid)
    cellOf(reg, mx, my) {
      const gw = reg.gw, cx = Math.floor((mx - reg.x0 + RM) / RCELL), cy = Math.floor((my - reg.y0 + RM) / RCELL);
      return cx < 0 || cy < 0 || cx >= gw || cy >= gw ? -1 : cy * gw + cx;
    }
    // Of the segments nearestRoad weighs in cell c of region reg, the ones that can matter at any point within r of
    // (qx, qy), into out (an Int32Array as long as the cell's list) in the order nearestRoad weighs them; their count.
    // A segment's edge (distance less half width) changes by no more than the distance moved, so one whose edge at
    // (qx, qy) is m + r or more is at least m away everywhere within r.  Kept: every segment that can come nearer
    // than lim there, but no more than the nearest edge at (qx, qy) plus 2r (nothing farther can be the nearest road
    // within r, or on a roadway the nearest is on), and never less than near + r (crossingAt and outrankedBy, given the
    // list, count ways within 12 m).  So nearestRoadIn's answer at such a point is nearestRoad's wherever that is under
    // lim, and with it the edge of all the streets' paving (_nr.u) wherever that is under near
    nearCands(reg, c2, qx, qy, lim, near, r, out) {
      const lx = qx - reg.x0, ly = qy - reg.y0, e = reg.gstart[c2 + 1], px = reg.px, py = reg.py, items = reg.gitems, segR = reg.segR, rHw = reg.rHw, rEnd = reg.rEnd, rTun = reg.rTun;
      const L2 = lim + r + 1;
      if (!this._ncE || this._ncE.length < out.length) this._ncE = new Float32Array(out.length);
      const ed = this._ncE;
      let n = 0, emin = 1e9;
      for (let q = reg.gstart[c2]; q < e; q++) {
        const pi = items[q], ri = segR[pi];
        if (rTun[ri] || rEnd[ri] !== 0) continue;
        const ax2 = px[pi], ay = py[pi], dx = px[pi + 1] - ax2, dy = py[pi + 1] - ay, l2 = dx * dx + dy * dy;
        const ux = lx - ax2, uy = ly - ay;
        let t = l2 > 0 ? (ux * dx + uy * dy) / l2 : 0;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = ux - dx * t, ey = uy - dy * t, edge = Math.sqrt(ex * ex + ey * ey) - rHw[ri];
        if (edge < emin) emin = edge;
        if (edge < L2) {
          ed[n] = edge;
          out[n++] = pi;
        }
      }
      const M2 = Math.min(lim, Math.max(near, emin + r)) + r + 1;
      let k = 0;
      for (let i = 0; i < n; i++) if (ed[i] < M2) out[k++] = out[i];
      return k;
    }
    // Nearest bridge deck over (mx,my): the same, in this._nd.  Past a rim (where the deck meets the ground) there is
    // no deck, so the approach is not taken for part of the bridge.
    // zmax: only decks at or below this height here.  Of the decks the point is on, the highest is taken (the one a car
    // coming down to zmax would land on); if it is on none, the nearest.
    nearestDeck(mx, my, zmax = 1e9) {
      return this._near(mx, my, true, this._nd, zmax);
    }
    // Nearest tunnel floor under (mx, my), in this._nt, by the rule of nearestDeck (the highest at or below zmax that the
    // point is on, else the nearest).  A tunnel's floor runs the full width between its walls (half width + WALL_GAP).
    nearestTunnel(mx, my, zmax = 1e9) {
      return this._near(mx, my, true, this._nt, zmax, true);
    }
    // Nearest deck of a road (not a railway's), in this._nd.
    nearestRoadDeck(mx, my) {
      return this._near(mx, my, true, this._nd, 1e9, false, 13);
    }
    // (li, ln: in place of the point's grid cell's segments, the first ln of list li, of that cell's in its order:
    // nearCands)
    _near(mx, my, deck, o, zmax = 1e9, tun = false, maxCls = 99, rg = null, li = null, ln = 0) {
      o.road = -1;
      o.d = 1e9;
      o.reg = null;
      o.u = 1e9;
      const reg = rg || this.regionAt(mx, my);
      if (!reg || !reg.nRoads || deck && !(tun ? reg.nTun : reg.nDeck)) return 1e9;
      const lx = mx - reg.x0, ly = my - reg.y0, gw = reg.gw;
      const cx = Math.floor((lx + RM) / RCELL), cy = Math.floor((ly + RM) / RCELL);
      if (cx < 0 || cy < 0 || cx >= gw || cy >= gw) return 1e9;
      const c2 = cy * gw + cx, e = li ? ln : reg.gstart[c2 + 1], px = reg.px, py = reg.py, items = li || reg.gitems, segR = reg.segR, rHw = reg.rHw, rEnd = reg.rEnd, rTun = reg.rTun;
      let best = 1e9, bi = -1, bt = 0, bd = 0, bside = 1, bon = false, bz = -1e9, bpr = 99, umin = 1e9, bcls = 99, firstRoad = -1, shared = false, highway = false;
      const rCls = reg.rCls;
      for (let q = li ? 0 : reg.gstart[c2]; q < e; q++) {
        const pi = items[q], ri2 = segR[pi], en = rEnd[ri2];
        if (rTun[ri2] ? !tun : tun || en !== 0 !== deck) continue;
        if (rCls[ri2] > maxCls) continue;
        if (reg.frenchRiver && (ri2 === 253 || ri2 === 1450) && inGreatOpening(mx, my)) continue;
        const ax2 = px[pi], ay = py[pi], dx2 = px[pi + 1] - ax2, dy2 = py[pi + 1] - ay, l2 = dx2 * dx2 + dy2 * dy2;
        const ux = lx - ax2, uy = ly - ay;
        let t = l2 > 0 ? (ux * dx2 + uy * dy2) / l2 : 0;
        if (deck && !tun && (t < 0 && en & 1 && pi === reg.rStart[ri2] || t > 1 && en & 2 && pi + 2 === reg.rStart[ri2] + reg.rCount[ri2])) continue;
        if (deck && !tun && (t < 0 || t > 1) && pastDeckEnd(reg, ri2, lx, ly)) continue;
        if (tun && (t < 0 || t > 1) && pastDeckEnd(reg, ri2, lx, ly, DECK_JOINT, ~reg.rTunJ[ri2] & 3)) continue;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = ux - dx2 * t, ey = uy - dy2 * t;
        const width = en ? deckHalfWidth(reg, ri2, reg.cum[pi] + Math.sqrt(l2) * t) : rHw[ri2];
        const d = Math.sqrt(ex * ex + ey * ey), edge = d - width - (tun ? WALL_GAP : 0);
        if (!deck && edge < 0 && rCls[ri2] <= 9) {
          if (rCls[ri2] <= 3 || pi === reg.rampContinuation) highway = true;
          if (firstRoad < 0) firstRoad = ri2;
          else if (firstRoad !== ri2) shared = true;
        }
        if (!deck && edge < umin && rCls[ri2] < 14) umin = edge;
        if (deck) {
          const zz = reg.pz[pi] + (reg.pz[pi + 1] - reg.pz[pi]) * t;
          if (zz > zmax) continue;
          const on = edge < 0.35, cl = rCls[ri2];
          if (on ? bon && (zz < bz - 1 || zz <= bz + 1 && (cl > bcls || cl === bcls && edge >= best)) : bon || edge >= best) continue;
          bon = on;
          bz = zz;
          bcls = on ? cl : 99;
        } else {
          const pr = edge < 0 ? ROAD_RANK[rCls[ri2]] : 99;
          if (pr > bpr || pr === bpr && edge >= best) continue;
          bpr = pr;
        }
        best = edge;
        bi = pi;
        bt = t;
        bd = d;
        bside = ux * dy2 - uy * dx2 >= 0 ? 1 : -1;
      }
      o.hwOverlap = shared && highway;
      o.u = umin;
      if (bi < 0) return 1e9;
      const dx = px[bi + 1] - px[bi], dy = py[bi + 1] - py[bi], len = Math.hypot(dx, dy), il = len > 0 ? 1 / len : 0, ri = segR[bi];
      o.d = bd;
      o.road = ri;
      o.reg = reg;
      o.hw = rHw[ri];
      o.side = bside;
      const zt = reg.rampBend && reg.rStart[ri] === reg.rampBend.start ? rampStation(reg.rampBend, bi, bt, bside, bd, len) : bt;
      o.z = reg.pz[bi] + (reg.pz[bi + 1] - reg.pz[bi]) * zt;
      if (deck && reg.rimPair) o.z = pairedGrade(reg, ri, mx, my, o.z);
      o.s = reg.cum[bi] + len * bt;
      if (reg.rEnd[ri]) o.hw = deckHalfWidth(reg, ri, o.s);
      o.tx = dx * il;
      o.ty = dy * il;
      return best;
    }
    // ---- buildings open beneath (bake/c27_lifted.py -> data/lifted.json).  Each entry names its building by its region
    // (r: ry * RNX + rx) and its record's x and y in 0.2 m steps (b), and says where it is open: c, corridors [x0, y0, x1,
    // y1, half width] in metres from the region's corner where a street or a railway runs under it, or [..., 1] over a
    // tunnel's tube, up to the soffit s (a height, like the roads'); or, with no c, all of it: up to h over its ground,
    // or to t under its top.
    setLifted(doc) {
      const m = /* @__PURE__ */ new Map();
      for (const e of doc && doc.b || []) m.set(e.r * 4294967296 + e.b[1] * 65536 + e.b[0], e);
      this.lifted = m;
    }
    // building records drawn by something else instead (data/stations.json "hide": [region, x, y] as lifted.json names
    // them): the houses and far boxes leave them out; a car still meets their walls
    setHidden(list) {
      const m = this.hidden || /* @__PURE__ */ new Set();
      for (const e of list || []) m.add(e[0] * 4294967296 + e[2] * 65536 + e[1]);
      this.hidden = m;
    }
    // the landmarks drawn from their mapped parts or the LiDAR (data/landmarks.json, bake/c73_landmark_models.py;
    // landmarks.js), by cell; and the steeples (steeples.js) a landmark draws itself
    setLandmarks(list, steeples) {
      this.steepleHide = new Set(steeples || []);
      if (!list || !list.length) {
        this.landmarks = null;
        return;
      }
      const cells = /* @__PURE__ */ new Map();
      list.forEach((e, i) => {
        const k = Math.floor(e.y / DCELL) * 65536 + Math.floor(e.x / DCELL);
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k).push(i);
      });
      this.landmarks = { L: list, cells };
    }
    // what a landmark's own records are (bake/c73_landmark_models.py: data/landmarks.json "rec"): [region key, x, y (the
    // record's 0.2 m units), class, cladding, wall colour, roof colour (RGB565), plain], -1 where the record keeps its own;
    // applied to a region's records as it is read (applyOverrides), and plain walls (no storeys of windows) by isPlain
    setOverrides(list) {
      const m = /* @__PURE__ */ new Map(), P2 = this.plainRecs || /* @__PURE__ */ new Set();
      for (const e of list || []) {
        if (!m.has(e[0])) m.set(e[0], []);
        m.get(e[0]).push(e);
        if (e[7] > 0) P2.add(e[0] * 4294967296 + e[2] * 65536 + e[1]);
      }
      this.overrides = m;
      this.plainRecs = P2;
    }
    applyOverrides(reg) {
      const L2 = this.overrides && reg && reg.b ? this.overrides.get(regionKey(reg.rx, reg.ry)) : null;
      if (!L2 || !L2.length) return;
      const want = /* @__PURE__ */ new Map();
      for (const e of L2) want.set(e[2] * 65536 + e[1], e);
      const b = reg.b, n = reg.nBld || b.length / 12 | 0;
      for (let i = 0; i < n; i++) {
        const o = i * 12, e = want.get((b[o + 2] | b[o + 3] << 8) * 65536 + (b[o] | b[o + 1] << 8));
        if (!e) continue;
        const terrace = e[3] === 0 && (b[o + 8] & 15) === 14 && (e[4] === 1 || e[4] === 2);
        if (e[3] >= 0 && !terrace) b[o + 8] = b[o + 8] & 240 | e[3] & 15;
        if (e[4] >= 0) b[o + 10] = b[o + 10] & 248 | e[4] & 7;
        if (e[5] >= 0) {
          if (!reg.wall) reg.wall = new Uint16Array(n);
          reg.wall[i] = e[5];
        }
        if (e[6] >= 0) {
          if (!reg.roof) reg.roof = new Uint16Array(n);
          reg.roof[i] = e[6];
        }
      }
    }
    isPlain(reg, id) {
      const H = this.plainRecs;
      if (!H || !H.size || !reg || !reg.b) return false;
      const o = id * 12, b = reg.b;
      return H.has(regionKey(reg.rx, reg.ry) * 4294967296 + (b[o + 2] | b[o + 3] << 8) * 65536 + (b[o] | b[o + 1] << 8));
    }
    isHidden(reg, id) {
      const H = this.hidden;
      if (!H || !H.size || !reg || !reg.b) return false;
      const o = id * 12, b = reg.b;
      return H.has(regionKey(reg.rx, reg.ry) * 4294967296 + (b[o + 2] | b[o + 3] << 8) * 65536 + (b[o] | b[o + 1] << 8));
    }
    // the entry for building record id of region reg, or null
    liftOf(reg, id) {
      const L2 = this.lifted;
      if (!L2 || !L2.size || !reg || !reg.b) return null;
      const o = id * 12, b = reg.b;
      const e = L2.get(regionKey(reg.rx, reg.ry) * 4294967296 + (b[o + 2] | b[o + 3] << 8) * 65536 + (b[o] | b[o + 1] << 8)) || null;
      if (e && e.c && !e.mended) this._mendLift(e, reg);
      return e;
    }
    // An entry's corridors, mended the first time it is asked for (houses.js and player.js see the same ones).
    //   Where two meet end to end, each runs on past the joint by enough to close the wedge between their ends.  A covered
    // way is one corridor a segment, and each corridor's end was a wall from the road up to the soffit wherever no other
    // corridor was beyond it: at a bend the outer half of the road (a wall across the Pike's two left lanes under Parcel
    // 12 at the Fenway), and where two run straight on, all of it.
    //   An end that meets no other runs on while the road under it does (at most three half widths), as wide as that
    // road's paving: a way's middle line enters a footprint it crosses at a slant well after the paving does, and the
    // building stood in the lanes until it did.
    _mendLift(e, reg) {
      e.mended = true;
      const C2 = e.c, n = C2.length, add = [];
      const end = (i, s2) => s2 ? [C2[i][2], C2[i][3]] : [C2[i][0], C2[i][1]];
      const body = (i, s2) => {
        const c2 = C2[i], dx = c2[2] - c2[0], dy = c2[3] - c2[1], l = Math.hypot(dx, dy) || 1;
        return s2 ? [-dx / l, -dy / l] : [dx / l, dy / l];
      };
      const run = new Float64Array(n * 2), joined = new Uint8Array(n * 2);
      for (let i = 0; i < n; i++) for (let si = 0; si < 2; si++) {
        const [xi, yi] = end(i, si), bi = body(i, si);
        for (let j = 0; j < n; j++) for (let sj = 0; sj < 2; sj++) {
          if (j === i) continue;
          const [xj, yj] = end(j, sj);
          if (Math.hypot(xi - xj, yi - yj) > 0.6) continue;
          joined[i * 2 + si] = 1;
          const bj = body(j, sj), bend = Math.PI - Math.acos(clamp2(bi[0] * bj[0] + bi[1] * bj[1], -1, 1));
          if (bend > 1.3) continue;
          run[i * 2 + si] = Math.max(run[i * 2 + si], C2[i][4] * Math.tan(bend / 2) + 0.15);
        }
      }
      const nr = this._nl || (this._nl = { road: -1, d: 1e9, reg: null, u: 1e9 });
      const onRoad = (lx, ly, ox, oy, near) => {
        this._near(reg.x0 + lx, reg.y0 + ly, false, nr, 1e9, false, 15, reg);
        return nr.road >= 0 && nr.d <= near && Math.abs(nr.tx * ox + nr.ty * oy) >= 0.9 && !(nr.z > (e.s != null ? e.s : 1e9) - 2.5);
      };
      for (let i = 0; i < n; i++) for (let si = 0; si < 2; si++) {
        if (joined[i * 2 + si] || C2[i][5]) continue;
        const [x, y] = end(i, si), b = body(i, si), hw = C2[i][4];
        if (!onRoad(x, y, b[0], b[1], Math.max(2, 0.5 * hw))) continue;
        const sg = nr.tx * -b[0] + nr.ty * -b[1] >= 0 ? 1 : -1, ox = nr.tx * sg, oy = nr.ty * sg;
        const bx = x - nr.side * nr.d * nr.ty, by = y + nr.side * nr.d * nr.tx;
        let s2 = 0, w = nr.hw;
        for (let t = 1, max = Math.min(3 * hw, 24); t <= max; t++) {
          if (!onRoad(bx + ox * t, by + oy * t, ox, oy, Math.max(1.5, 0.25 * hw))) break;
          s2 = t;
          w = Math.max(w, nr.hw);
        }
        if (s2 > 0) add.push([bx - ox * 0.3, by - oy * 0.3, bx + ox * s2, by + oy * s2, Math.min(w + 0.3, hw)]);
      }
      for (let i = 0; i < n; i++) {
        const c2 = C2[i], dx = c2[2] - c2[0], dy = c2[3] - c2[1], l = Math.hypot(dx, dy);
        if (l < 1e-6) continue;
        const a = run[i * 2], z = run[i * 2 + 1];
        C2[i] = [c2[0] - dx / l * a, c2[1] - dy / l * a, c2[2] + dx / l * z, c2[3] + dy / l * z, ...c2.slice(4)];
      }
      for (const c2 of add) C2.push(c2);
    }
    // ---- retaining walls (bake/c21_walls.py -> data/walls.json): OpenStreetMap's walls, each a run of points [x, y, foot,
    // top] with s (1: the high side is left of the way's direction, -1: right of it, 0: a freestanding wall) and m (0
    // concrete, 1 stone, 2 brick).  ws holds five numbers a wall: first point, points, s, m, and the ends that run on into
    // another wall (1 its start, 2 its end).
    setWalls(list) {
      list = salemCut(list);
      let n = 0;
      for (const w of list) n += w.p.length;
      const X = new Float64Array(n), Y = new Float64Array(n), F = new Float32Array(n), T = new Float32Array(n), Wi = new Int32Array(n);
      const ws = [];
      let k = 0;
      for (const w of list) {
        const wi = ws.length / 5;
        ws.push(k, w.p.length, w.s, w.m, 0);
        for (const q of w.p) {
          X[k] = q[0];
          Y[k] = q[1];
          F[k] = q[2];
          T[k] = q[3];
          Wi[k] = wi;
          k++;
        }
      }
      const ends = /* @__PURE__ */ new Map(), ekey = (x, y) => Math.round(x * 2) * 1e7 + Math.round(y * 2);
      for (let wi = 0; wi < ws.length / 5; wi++) {
        const a = ws[wi * 5], b = a + ws[wi * 5 + 1] - 1;
        for (const p of [a, b]) {
          const key2 = ekey(X[p], Y[p]);
          ends.set(key2, (ends.get(key2) || 0) + 1);
        }
      }
      for (let wi = 0; wi < ws.length / 5; wi++) {
        const a = ws[wi * 5], b = a + ws[wi * 5 + 1] - 1;
        ws[wi * 5 + 4] = (ends.get(ekey(X[a], Y[a])) > 1 ? 1 : 0) + (ends.get(ekey(X[b], Y[b])) > 1 ? 2 : 0);
      }
      const cells = /* @__PURE__ */ new Map();
      for (let wi = 0; wi < ws.length / 5; wi++) {
        const a = ws[wi * 5], c2 = ws[wi * 5 + 1];
        for (let i = a; i < a + c2 - 1; i++) {
          const cx0 = Math.floor((Math.min(X[i], X[i + 1]) - WPAD) / WCELL), cx1 = Math.floor((Math.max(X[i], X[i + 1]) + WPAD) / WCELL);
          const cy0 = Math.floor((Math.min(Y[i], Y[i + 1]) - WPAD) / WCELL), cy1 = Math.floor((Math.max(Y[i], Y[i + 1]) + WPAD) / WCELL);
          for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
            const key2 = cy * 65536 + cx;
            let l = cells.get(key2);
            if (!l) cells.set(key2, l = []);
            l.push(i);
          }
        }
      }
      const cap2 = Float32Array.from(list, (w) => w.c > 0 ? w.c : 0.35);
      const cut = Uint8Array.from(list, (w) => w.src === "cut" ? 1 : 0);
      const mouth = Float32Array.from(list, (w) => w.o > 0 ? w.o : 0);
      const mouthB = Float32Array.from(list, (w) => w.ob > 0 ? w.ob : 0);
      const kind = Uint8Array.from(list, (w) => w.k > 0 ? w.k : 0);
      const seaCells = /* @__PURE__ */ new Map();
      for (let wi = 0; wi < ws.length / 5; wi++) {
        if (!kind[wi] || !ws[wi * 5 + 2]) continue;
        const a = ws[wi * 5], c2 = ws[wi * 5 + 1];
        for (let i = a; i < a + c2 - 1; i++) {
          const cx0 = Math.floor((Math.min(X[i], X[i + 1]) - SEA_PAD) / WCELL), cx1 = Math.floor((Math.max(X[i], X[i + 1]) + SEA_PAD) / WCELL);
          const cy0 = Math.floor((Math.min(Y[i], Y[i + 1]) - SEA_PAD) / WCELL), cy1 = Math.floor((Math.max(Y[i], Y[i + 1]) + SEA_PAD) / WCELL);
          for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
            const key2 = cy * 65536 + cx;
            let l = seaCells.get(key2);
            if (!l) seaCells.set(key2, l = []);
            l.push(i);
          }
        }
      }
      this.walls = { X, Y, F, T, Wi, ws, cells, cap: cap2, cut, mouth, mouthB, kind, seaCells, n: ws.length / 5 };
      this._wl = { d: 0, sd: 0, foot: 0, top: 0, t: 0, i: -1, w: -1, s: 0, m: 0, ux: 1, uy: 0, nx: 0, ny: 1, end: false };
      this._sw = { d: 0, sd: 0, past: 0, land: 0, i: -1, w: -1 };
    }
    // The seawall segment nearest (mx, my) within SEA_PAD, in this._sw: d its distance, sd the signed distance from its
    // line (+ on the land side), past how far beyond the wall's end the point lies (0 alongside it), land how strongly
    // the point is on the wall's land side (1 behind the wall, easing to 0 over 10 m past its ends and over the last 10 m
    // of SEA_PAD); null if there is none.
    _seaNear(mx, my) {
      const W = this.walls;
      if (!W || !W.seaCells.size) return null;
      const l = W.seaCells.get(Math.floor(my / WCELL) * 65536 + Math.floor(mx / WCELL));
      if (!l) return null;
      let best = 1e9, bi = -1, bt = 0;
      for (let q = 0; q < l.length; q++) {
        const i2 = l[q], ax2 = W.X[i2], ay = W.Y[i2], dx2 = W.X[i2 + 1] - ax2, dy2 = W.Y[i2 + 1] - ay, l2 = dx2 * dx2 + dy2 * dy2;
        let t = l2 > 0 ? ((mx - ax2) * dx2 + (my - ay) * dy2) / l2 : 0;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = mx - ax2 - dx2 * t, ey = my - ay - dy2 * t, d = ex * ex + ey * ey;
        if (d < best) {
          best = d;
          bi = i2;
          bt = t;
        }
      }
      best = Math.sqrt(best);
      if (bi < 0 || best > SEA_PAD) return null;
      const o = this._sw, i = bi, wi = W.Wi[i], a = W.ws[wi * 5], c2 = W.ws[wi * 5 + 1], jn = W.ws[wi * 5 + 4], sg = W.ws[wi * 5 + 2];
      const dx = W.X[i + 1] - W.X[i], dy = W.Y[i + 1] - W.Y[i], len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
      o.d = best;
      o.i = i;
      o.w = wi;
      o.sd = ((mx - W.X[i]) * -uy + (my - W.Y[i]) * ux) * sg;
      const along2 = (mx - W.X[i]) * ux + (my - W.Y[i]) * uy;
      o.past = bt <= 0 && i === a && !(jn & 1) ? Math.max(0, -along2) : bt >= 1 && i + 1 === a + c2 - 1 && !(jn & 2) ? Math.max(0, along2 - len) : 0;
      o.land = o.sd > 0 ? (1 - smoothstep(0, 10, o.past)) * (1 - smoothstep(SEA_PAD - 10, SEA_PAD, o.sd)) : 0;
      return o;
    }
    // The wall segment nearest (mx, my) within WPAD, in this._wl: d (the distance), sd (signed, from the segment's line:
    // + on the high side, or on the left of a freestanding wall), foot and top there, t along the segment, i its first
    // point, w its wall, s and m the wall's, ux, uy its direction, nx, ny toward the high side, and end (the point is
    // past an end of the wall); null if there is none.  stepped: only walls between two levels.
    _wallNear(mx, my, stepped) {
      const W = this.walls;
      if (!W) return null;
      const l = W.cells.get(Math.floor(my / WCELL) * 65536 + Math.floor(mx / WCELL));
      if (!l) return null;
      let best = 1e9, bi = -1, bt = 0;
      for (let q = 0; q < l.length; q++) {
        const i2 = l[q];
        if (stepped && !W.ws[W.Wi[i2] * 5 + 2]) continue;
        const ax2 = W.X[i2], ay = W.Y[i2], dx2 = W.X[i2 + 1] - ax2, dy2 = W.Y[i2 + 1] - ay, l2 = dx2 * dx2 + dy2 * dy2;
        let t = l2 > 0 ? ((mx - ax2) * dx2 + (my - ay) * dy2) / l2 : 0;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = mx - ax2 - dx2 * t, ey = my - ay - dy2 * t, d = Math.sqrt(ex * ex + ey * ey);
        if (d < best) {
          best = d;
          bi = i2;
          bt = t;
        }
      }
      if (bi < 0 || best > WPAD) return null;
      const o = this._wl, i = bi, wi = W.Wi[i], s2 = W.ws[wi * 5 + 2], a = W.ws[wi * 5], c2 = W.ws[wi * 5 + 1], jn = W.ws[wi * 5 + 4];
      const dx = W.X[i + 1] - W.X[i], dy = W.Y[i + 1] - W.Y[i], len = Math.hypot(dx, dy) || 1;
      o.ux = dx / len;
      o.uy = dy / len;
      const sg = s2 || 1;
      o.nx = -o.uy * sg;
      o.ny = o.ux * sg;
      o.sd = (mx - W.X[i]) * o.nx + (my - W.Y[i]) * o.ny;
      o.d = best;
      o.t = bt;
      o.i = i;
      o.w = wi;
      o.s = s2;
      o.m = W.ws[wi * 5 + 3];
      o.foot = W.F[i] + (W.F[i + 1] - W.F[i]) * bt;
      o.top = W.T[i] + (W.T[i + 1] - W.T[i]) * bt;
      o.end = bt <= 0 && i === a && !(jn & 1) || bt >= 1 && i + 1 === a + c2 - 1 && !(jn & 2);
      return o;
    }
    // After nearestRoad(mx, my): the edge distance from (mx, my) of the nearest roadway on the ground that outranks the one
    // found there (the highway a ramp joins, the main road at the end of a side street); 1e9 where there is none.
    // ---- junctions (items 26, 40): where a point on a street's paving also lies on the paving of a street crossing it
    // (classes 0-12 on the ground, at more than 30 degrees to it there, within 2 m of its height; a side street at a T as
    // far as its line runs, not the round end of its paving), how far inside that street's paving the point is (metres, the
    // most of any such street, down to 12 m outside it; -1e9 where there is none) in o.e, that street's half width in
    // o.hw, and in o.big whether one it is inside ranks with this street or above it.  Asked after nearestRoad, of its road.
    // (li, ln: the short list nearestRoadIn was given, which holds every way this can count, all within 12 m)
    crossingAt(mx, my, o, li = null, ln = 0) {
      const nr = this._nr, reg = nr.reg;
      o.e = -1e9;
      o.big = false;
      o.hw = 0;
      if (!reg || nr.road < 0) return o;
      const lx = mx - reg.x0, ly = my - reg.y0, gw = reg.gw;
      const cx = Math.floor((lx + RM) / RCELL), cy = Math.floor((ly + RM) / RCELL);
      if (cx < 0 || cy < 0 || cx >= gw || cy >= gw) return o;
      const c2 = cy * gw + cx, e = li ? ln : reg.gstart[c2 + 1], px = reg.px, py = reg.py, pz = reg.pz, items = li || reg.gitems, segR = reg.segR, rHw = reg.rHw, rCls = reg.rCls;
      const mine = ROAD_RANK[rCls[nr.road]];
      for (let q = li ? 0 : reg.gstart[c2]; q < e; q++) {
        const pi = items[q], rj = segR[pi];
        if (rj === nr.road || rCls[rj] > 12 || reg.rEnd[rj] || reg.rTun[rj]) continue;
        const ax2 = px[pi], ay = py[pi], dx = px[pi + 1] - ax2, dy = py[pi + 1] - ay, l2 = dx * dx + dy * dy;
        if (l2 < 1e-4) continue;
        const t = ((lx - ax2) * dx + (ly - ay) * dy) / l2;
        if (t < 0 || t > 1) continue;
        const ex = lx - ax2 - dx * t, ey = ly - ay - dy * t, ins = rHw[rj] - Math.sqrt(ex * ex + ey * ey);
        if (ins < -12) continue;
        if (Math.abs(dx * nr.tx + dy * nr.ty) > 0.866 * Math.sqrt(l2)) continue;
        if (Math.abs(pz[pi] + (pz[pi + 1] - pz[pi]) * t - nr.z) > 2) continue;
        if (ins > o.e) {
          o.e = ins;
          o.hw = rHw[rj];
        }
        if (ins > 0 && ROAD_RANK[rCls[rj]] <= mine) o.big = true;
      }
      return o;
    }
    // (li, ln: the short list nearestRoadIn was given; then the answer is the same wherever it is under that list's limit)
    outrankedBy(mx, my, li = null, ln = 0) {
      const nr = this._nr, reg = nr.reg;
      if (!reg || nr.road < 0) return 1e9;
      const lx = mx - reg.x0, ly = my - reg.y0, gw = reg.gw;
      const cx = Math.floor((lx + RM) / RCELL), cy = Math.floor((ly + RM) / RCELL);
      if (cx < 0 || cy < 0 || cx >= gw || cy >= gw) return 1e9;
      const c2 = cy * gw + cx, e = li ? ln : reg.gstart[c2 + 1], px = reg.px, py = reg.py, items = li || reg.gitems, segR = reg.segR, rHw = reg.rHw, rCls = reg.rCls;
      const mine = ROAD_RANK[rCls[nr.road]];
      let best = 1e9;
      for (let q = li ? 0 : reg.gstart[c2]; q < e; q++) {
        const pi = items[q], ri = segR[pi];
        if (ri === nr.road || reg.rEnd[ri] || reg.rTun[ri] || ROAD_RANK[rCls[ri]] >= mine) continue;
        const ax2 = px[pi], ay = py[pi], dx = px[pi + 1] - ax2, dy = py[pi + 1] - ay, l2 = dx * dx + dy * dy;
        let t = l2 > 0 ? ((lx - ax2) * dx + (ly - ay) * dy) / l2 : 0;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const edge = Math.hypot(lx - ax2 - dx * t, ly - ay - dy * t) - rHw[ri];
        if (edge < best) best = edge;
      }
      return best;
    }
    // Every road passing within rad of (mx,my), from that point's region: out gets [road, distance along it, tx, ty, d]
    // for the nearest point of each.  Returns the region, or null if it is not loaded.
    roadsNear(mx, my, rad, out) {
      out.length = 0;
      const reg = this.regionAt(mx, my);
      if (!reg || !reg.nRoads) return null;
      const lx = mx - reg.x0, ly = my - reg.y0, gw = reg.gw;
      const cx = Math.floor((lx + RM) / RCELL), cy = Math.floor((ly + RM) / RCELL);
      if (cx < 0 || cy < 0 || cx >= gw || cy >= gw) return reg;
      const c2 = cy * gw + cx, e = reg.gstart[c2 + 1], px = reg.px, py = reg.py, items = reg.gitems, segR = reg.segR;
      for (let q = reg.gstart[c2]; q < e; q++) {
        const pi = items[q], ax2 = px[pi], ay = py[pi], dx = px[pi + 1] - ax2, dy = py[pi + 1] - ay, l2 = dx * dx + dy * dy;
        let t = l2 > 0 ? ((lx - ax2) * dx + (ly - ay) * dy) / l2 : 0;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const d = Math.hypot(lx - ax2 - dx * t, ly - ay - dy * t);
        if (d > rad) continue;
        const ri = segR[pi], len = Math.sqrt(l2);
        let k = 0;
        for (; k < out.length; k++) if (out[k][0] === ri) break;
        if (k < out.length && out[k][4] <= d) continue;
        out[k] = [ri, reg.cum[pi] + len * t, len > 0 ? dx / len : 1, len > 0 ? dy / len : 0, d];
      }
      return reg;
    }
    // -------------------------------------------------------------- the height function
    // Returns ground (or water surface) height; details in this.g
    // sink: render-only, drops the surface under the Webster sim's own terrain mesh
    groundH(mx, my, carve = true, sink = false) {
      const gi = this.g || (this.g = { water: false, road: -1, reg: null, edge: 1e9, sdf: 0, web: 0, glass: false, fine: false, deck: -1e9, deckRoad: -1, deckReg: null, onDeck: false, onTunnel: false });
      mx = clamp2(mx, 0, L);
      my = wrapY(my);
      const s2 = this.sdfAt(mx, my), lev = this.levelAt(mx, my), swLand = this._swHit ? this._swHit.land : 0;
      gi.sdf = s2;
      gi.road = -1;
      gi.reg = null;
      gi.edge = 1e9;
      gi.web = 0;
      gi.fine = false;
      gi.deck = -1e9;
      gi.deckRoad = -1;
      gi.deckReg = null;
      gi.onDeck = false;
      let h, water = s2 <= 0;
      gi.glass = false;
      if (water) {
        h = lev;
        if (this.zone && s2 < -400 && this.zoneAt(mx, my) > -70) {
          water = false;
          gi.glass = true;
        }
      } else {
        let terr = NaN, rg = this.pinned;
        if (!rg) {
          const rx = Math.floor(mx / RS2);
          if (rx < RNX) rg = this.regions.get(Math.floor(my / RS2) * RNX + rx);
        }
        if (rg && rg.ground) {
          terr = this.fineH(rg, mx, my);
          rg.used = this.tick;
        }
        gi.fine = terr === terr;
        if (!gi.fine) {
          terr = this.baseH(mx, my);
          terr += ((vnoise(mx / 140, my / 140) - 0.5) * 2.4 + (vnoise(mx / 47 + 13.1, my / 47 + 7.7) - 0.5) * 0.9) * smoothstep(0, 60, s2);
        }
        const bank = clamp2(30 + 0.6 * (terr - lev), 30, 400), sb = s2 + 2 * bank * swLand;
        const A = lev + 0.3 + Math.max(terr - lev - 0.3, 0) * smoothstep(0, bank, sb);
        h = sb < bank ? A : A + (terr - A) * smoothstep(bank, 2 * bank, sb);
      }
      const ww = this.webWeight(mx, my);
      if (ww > 0) {
        const wh = this.webHeight(mx, my);
        h = h + (wh - h) * ww;
        gi.web = ww;
        if (ww > 0.5) water = this.webIsWater(mx, my);
        if (sink && ww > 0.98 && this.webInFoot(mx, my)) h -= 0.8;
      }
      if (carve) {
        const wl = this.walls ? this._wallNear(mx, my, true) : null;
        let edge = this.nearestRoad(mx, my);
        if (edge < 40) {
          const nr = this._nr, cls = nr.reg.rCls[nr.road], brook = cls === 19;
          if (edge > 0 && edge < 8 && cls <= 1 && nr.reg.apronDecks) edge = apronEdge(nr.reg, nr, edge);
          const shoulder = brook ? Math.max(1.5, Math.min(h - nr.z, 6)) : Math.max(nr.hw < 5 ? 3 : 4 + nr.hw * 0.5, Math.min(h - nr.z, 14));
          let wgt = 1 - smoothstep(brook ? 0.4 : 0.6, (brook ? 0.4 : 0.6) + shoulder, edge);
          if (wgt > 0 && wl && wl.sd > 0 && !wl.end && edge > 0.5) {
            const qx = mx - nr.side * nr.d * nr.ty, qy = my + nr.side * nr.d * nr.tx;
            if ((qx - this.walls.X[wl.i]) * wl.nx + (qy - this.walls.Y[wl.i]) * wl.ny < 0) wgt = 0;
          }
          if (wgt > 0 && brook) {
            if (!water) {
              const zb = nr.z - 0.45;
              if (zb < h) h += (zb - h) * wgt;
              if (edge < 0) water = true;
            }
          } else if (wgt > 0 && cls === 18) {
            if (nr.road === nr.reg.frenchRiver && Math.abs(my - 92214) < 65) {
              const cut = 0.7 * smoothstep(40, 65, Math.abs(my - 92214));
              h += (nr.z - cut - h) * wgt;
              if (edge < 0) water = true;
            } else if (!water) {
              h = h + (nr.z - 0.7 - h) * wgt;
              if (edge < 0) water = true;
            }
          } else if (wgt > 0) {
            let zr = nr.hwOverlap && edge < 0 ? highwayBed(nr.reg, mx - nr.reg.x0, my - nr.reg.y0, nr, this._bed) : nr.z;
            if (nr.reg.rimPair) zr = pairedGrade(nr.reg, nr.road, mx, my, zr);
            if (nr.reg.junctionFans && edge < 2) {
              const group = nr.reg.junctionFans.get(nr.road);
              if (group) zr = junctionGrade(this, group, nr, mx, my, zr);
            }
            if ((cls === 0 || cls === 2) && !water && !(wl && wl.d < 1.5) && edge >= -1.2 && edge < 1.6)
              zr = medianGrade(nr.reg, mx - nr.reg.x0, my - nr.reg.y0, nr, zr);
            if (water) {
              const z0 = Math.max(zr, lev + 0.3);
              const raised = z0 + Math.max(0, lev + 3.5 - z0) * smoothstep(4, 30, -s2);
              const grade = zr;
              zr += (raised - zr) * (cls <= 3 ? smoothstep(2, 22, -s2) : 1);
              if (cls === 2 && this.huntsPool) zr = huntsApproach(mx, my, zr, grade, lev);
            }
            h = h + (zr - h) * wgt;
            if (wgt > 0.5) water = false;
            gi.road = nr.road;
            gi.reg = nr.reg;
            gi.edge = edge;
          }
        }
        const seaHold = wl && wl.sd > 0 && this.walls.kind[wl.w] > 0;
        if (wl && wl.d < (seaHold ? 9 : 4) && !wl.end && !(edge < 0.5) && !water) {
          const k = 1 - (seaHold ? smoothstep(6, 9, wl.d) : smoothstep(2.5, 4, wl.d));
          h = wl.sd > 0 ? h + (Math.max(h, wl.top) - h) * k : h + (Math.min(h, wl.foot) - h) * k;
        }
        const dreg = this.regionAt(mx, my);
        if (dreg && dreg.nDeck) h = this._underDecks(dreg, mx, my, h, water, gi);
      }
      gi.water = water;
      return h;
    }
    // Every deck within 2.6 m of the point: the ground keeps under the lowest of them, and gi.deck is the highest one
    // the point lies under.  Just inside a rim the ground only has to keep under the road surface (it is the abutment,
    // inside the slab); the full depth comes over the next metres, so the terrain mesh never has to step down at the joint.
    _underDecks(reg, mx, my, h, water, gi) {
      const lx = mx - reg.x0, ly = my - reg.y0, gw = reg.gw;
      const cx = Math.floor((lx + RM) / RCELL), cy = Math.floor((ly + RM) / RCELL);
      if (cx < 0 || cy < 0 || cx >= gw || cy >= gw) return h;
      const c2 = cy * gw + cx, e = reg.gstart[c2 + 1], px = reg.px, py = reg.py, pz = reg.pz, items = reg.gitems, segR = reg.segR, rHw = reg.rHw, rEnd = reg.rEnd, cum = reg.cum;
      const nr = this._nr, nrz = nr && nr.road >= 0 ? nr.z : 1e9, nre = nr && nr.road >= 0 ? nr.d - nr.hw : 1e9;
      for (let q = reg.gstart[c2]; q < e; q++) {
        const pi = items[q], ri = segR[pi], en = rEnd[ri];
        if (!en) continue;
        const ax2 = px[pi], ay = py[pi], dx = px[pi + 1] - ax2, dy = py[pi + 1] - ay, l2 = dx * dx + dy * dy;
        const ux = lx - ax2, uy = ly - ay;
        let t = l2 > 0 ? (ux * dx + uy * dy) / l2 : 0;
        const a0 = reg.rStart[ri], b0 = a0 + reg.rCount[ri] - 1;
        if (t < 0 && en & 1 && pi === a0 || t > 1 && en & 2 && pi + 1 === b0) continue;
        if ((t < 0 || t > 1) && pastDeckEnd(reg, ri, lx, ly)) continue;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const sAt = cum[pi] + Math.sqrt(l2) * t;
        const ex = ux - dx * t, ey = uy - dy * t, ed = Math.sqrt(ex * ex + ey * ey) - deckHalfWidth(reg, ri, sAt);
        if (ed >= 2.6) continue;
        if (ed > 0 && gi.edge < 0) continue;
        let z = pz[pi] + (pz[pi + 1] - pz[pi]) * t;
        if (reg.rimPair) z = pairedGrade(reg, ri, mx, my, z);
        if (ed < 0.35 && z > gi.deck) {
          gi.deck = z;
          gi.deckRoad = ri;
          gi.deckReg = reg;
        }
        let along2 = 1e9;
        if (en & 1) along2 = sAt - cum[a0];
        if (en & 2) along2 = Math.min(along2, cum[b0] - sAt);
        let lim = z - 0.15 - (DECK_T - 0.03) * smoothstep(6, 14, along2) + smoothstep(0.9, 2.6, ed) * 3;
        if (nrz < z - 3) lim = Math.min(lim, Math.max(z - DECK_T - 0.15 - 0.5 * Math.max(0, along2 - 2), nrz + 0.5 * Math.max(0, nre - 1.5)) + smoothstep(0.9, 2.6, ed) * 3);
        if (!water && h > lim) h = lim;
      }
      return h;
    }
    // What a car that is at height href stands on at (mx, my): the ground, or a bridge deck when it is up at the deck's
    // level (it came onto it from the road at a rim) and not passing underneath: the highest deck here that is not out
    // of its reach above.  this.g.onDeck says which, and this._nd is then that deck.
    // A car down at a tunnel's floor (from 1.2 m above it to 1.7 m below) is in the tunnel, whatever the ground overhead:
    // g.onTunnel, and this._nt is the tunnel.
    // from: what the car is on now ('deck', 'tunnel' or 'ground').  A car on a deck follows it up its grade (a deck up
    // to 1.7 m over it); one on the ground or in a tunnel gets onto a deck only where the deck meets its own level (a rim,
    // within 0.45 m), so a road passing under a bridge never jumps up onto it.
    // keep ({ reg, road }): the deck the car is on.  While that deck is under it within reach, the car stays on it, so
    // where two decks overlap at a merge (one up to 1.7 m over the other) it is not lifted onto the one it is not on.
    driveH(mx, my, href, from, keep) {
      const h = this.groundH(mx, my), g = this.g;
      g.onTunnel = false;
      const reach = from === void 0 || from === "deck" ? 1.7 : 0.45;
      if (keep && from === "deck" && keep.reg && keep.road >= 0) {
        const z = this.onWayZ(keep.reg, keep.road, mx, my);
        if (z !== null && Math.abs(z - href) < reach && z > h) {
          g.onDeck = true;
          g.water = false;
          g.deck = z;
          g.deckRoad = keep.road;
          g.deckReg = keep.reg;
          return z;
        }
      }
      if (keep && from === "tunnel" && keep.reg && keep.road >= 0 && keep.reg.rTun && keep.reg.rTun[keep.road]) {
        const z = this.onTunZ(keep.reg, keep.road, mx, my);
        if (z !== null && Math.abs(z - href) < 1.2) {
          g.onTunnel = true;
          g.water = false;
          g.road = keep.road;
          g.reg = keep.reg;
          g.edge = this._tz.edge;
          return z;
        }
      }
      if (g.deck > -1e8 && this.nearestDeck(mx, my, href + reach) < 0.35) {
        const nd = this._nd;
        if (from === "ground" && nd.z > h && g.edge < 0 && g.reg === nd.reg && nd.reg.apronDecks?.length === 2 && nd.s - nd.reg.cum[nd.reg.rStart[nd.road]] < DECK_JOINT) {
          const reg = nd.reg;
          if (!reg.endWay) endHw(reg);
          const next = reg.endWay[2 * g.road + 1], a = reg.rStart[next];
          if (next >= 0 && next !== nd.road && reg.endWay[2 * next] === g.road && reg.apronDecks.includes(a) && reg.apronDecks.includes(reg.rStart[nd.road]) && Math.abs(nd.z - reg.pz[a]) < 0.05 && pastDeckEnd(reg, next, mx - reg.x0, my - reg.y0)) {
            g.water = false;
            return nd.z;
          }
        }
        if (nd.z > h) {
          g.onDeck = true;
          g.water = false;
          g.deck = nd.z;
          g.deckRoad = nd.road;
          g.deckReg = nd.reg;
          return nd.z;
        }
      }
      if (this.nearestTunnel(mx, my, href + 1.7) < 0) {
        const nt = this._nt;
        const beside = from === "ground" && g.edge < 0 && g.reg && g.reg.rCls[g.road] <= 3 && Math.abs(h - href) < 0.35 && Math.abs(nt.z - h) > 0.24;
        if (!beside && nt.z > href - 1.2) {
          g.onTunnel = true;
          g.water = false;
          g.road = nt.road;
          g.reg = nt.reg;
          g.edge = nt.d - nt.hw;
          return nt.z;
        }
      }
      return h;
    }
    // The nearest point of way ri of region reg to (mx, my), into o as _near gives it (d: the distance from the way's
    // middle line; hw, side, z, s, tx, ty), whether or not the point is on its roadway.  For the deck or tunnel a car
    // is held on: driveH finds the one a car keeps to without _near, so _nd and _nt may still hold another point's answer
    // (one with nothing near, d 1e9, threw the car to the end of the world: Andy's "my car randomly jumps out of it" in
    // the Big Dig, Nov 17).  Returns d, or 1e9 where there is no such way.
    wayAt(reg, ri, mx, my, o) {
      o.road = -1;
      o.d = 1e9;
      o.reg = null;
      if (!reg || !(ri >= 0) || ri >= reg.nRoads) return 1e9;
      const lx = mx - reg.x0, ly = my - reg.y0, a = reg.rStart[ri], n = reg.rCount[ri], px = reg.px, py = reg.py;
      let best = 1e18, bi = -1, bt = 0, bside = 1;
      for (let q = a; q < a + n - 1; q++) {
        const dx2 = px[q + 1] - px[q], dy2 = py[q + 1] - py[q], l2 = dx2 * dx2 + dy2 * dy2;
        if (l2 < 1e-6) continue;
        const ux = lx - px[q], uy = ly - py[q];
        let t = (ux * dx2 + uy * dy2) / l2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = ux - dx2 * t, ey = uy - dy2 * t, d2 = ex * ex + ey * ey;
        if (d2 < best) {
          best = d2;
          bi = q;
          bt = t;
          bside = ux * dy2 - uy * dx2 >= 0 ? 1 : -1;
        }
      }
      if (bi < 0) return 1e9;
      const dx = px[bi + 1] - px[bi], dy = py[bi + 1] - py[bi], len = Math.hypot(dx, dy), il = len > 0 ? 1 / len : 0;
      o.d = Math.sqrt(best);
      o.road = ri;
      o.reg = reg;
      o.hw = reg.rHw[ri];
      o.side = bside;
      const zt = reg.rampBend && reg.rStart[ri] === reg.rampBend.start ? rampStation(reg.rampBend, bi, bt, bside, o.d, len) : bt;
      o.z = reg.pz[bi] + (reg.pz[bi + 1] - reg.pz[bi]) * zt;
      o.s = reg.cum[bi] + len * bt;
      if (reg.rEnd[ri]) o.hw = deckHalfWidth(reg, ri, o.s);
      o.tx = dx * il;
      o.ty = dy * il;
      return o.d;
    }
    // The height of deck way ri of region reg under (mx, my), or null where the point is off its roadway (more than
    // 0.35 m past its edge) or past one of its rims.
    onWayZ(reg, ri, mx, my) {
      const lx = mx - reg.x0, ly = my - reg.y0, a = reg.rStart[ri], n = reg.rCount[ri], px = reg.px, py = reg.py, pz = reg.pz, en = reg.rEnd[ri];
      if (pastDeckEnd(reg, ri, lx, ly, 0.3)) return null;
      let best = 1e18, z = null, station = 0;
      for (let q = a; q < a + n - 1; q++) {
        const dx = px[q + 1] - px[q], dy = py[q + 1] - py[q], l2 = dx * dx + dy * dy;
        if (l2 < 1e-6) continue;
        let t = ((lx - px[q]) * dx + (ly - py[q]) * dy) / l2;
        const tol = en & 1 && q === a || en & 2 && q === a + n - 2 ? 0 : 0.3 / Math.sqrt(l2);
        if (t < -tol && q === a || t > 1 + tol && q === a + n - 2) continue;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = lx - px[q] - dx * t, ey = ly - py[q] - dy * t, d2 = ex * ex + ey * ey;
        if (d2 < best) {
          best = d2;
          station = reg.cum[q] + Math.sqrt(l2) * t;
          z = pz[q] + (pz[q + 1] - pz[q]) * t;
        }
      }
      if (z !== null && reg.rimPair) z = pairedGrade(reg, ri, mx, my, z);
      return z !== null && Math.sqrt(best) - deckHalfWidth(reg, ri, station) < 0.35 ? z : null;
    }
    // The floor of tunnel way ri of region reg under (mx, my), or null where the point is off its roadway (more than
    // 0.35 m past its edge) or past one of its ends (a portal, or a joint's width past where the next tunnel way runs
    // on).  this._tz.edge: the point's distance out from the roadway's edge.
    onTunZ(reg, ri, mx, my) {
      const lx = mx - reg.x0, ly = my - reg.y0, a = reg.rStart[ri], n = reg.rCount[ri], px = reg.px, py = reg.py, pz = reg.pz;
      if (pastDeckEnd(reg, ri, lx, ly, DECK_JOINT, ~reg.rTunJ[ri] & 3)) return null;
      let best = 1e18, z = null;
      for (let q = a; q < a + n - 1; q++) {
        const dx = px[q + 1] - px[q], dy = py[q + 1] - py[q], l2 = dx * dx + dy * dy;
        if (l2 < 1e-6) continue;
        let t = ((lx - px[q]) * dx + (ly - py[q]) * dy) / l2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = lx - px[q] - dx * t, ey = ly - py[q] - dy * t, d2 = ex * ex + ey * ey;
        if (d2 < best) {
          best = d2;
          z = pz[q] + (pz[q + 1] - pz[q]) * t;
        }
      }
      const edge = Math.sqrt(best) - reg.rHw[ri];
      (this._tz || (this._tz = { edge: 0 })).edge = edge;
      return z !== null && edge < 0.35 ? z : null;
    }
    // Every surface a car could stand on at (mx, my), highest first: the decks the point is on, the ground, and the
    // floors of the tunnels under it.  Each is { z, kind: 'deck' | 'ground' | 'tunnel' }.
    surfaces(mx, my) {
      const out = [];
      const h = this.groundH(mx, my), water = this.g.water;
      let zmax = 1e9;
      for (let t = 0; t < 6 && this.nearestDeck(mx, my, zmax) < 0.35; t++) {
        const z = this._nd.z;
        if (z > h + 0.2) out.push({ z, kind: "deck" });
        zmax = z - 0.8;
      }
      out.push({ z: h, kind: "ground", water });
      zmax = h - 1.5;
      for (let t = 0; t < 4 && this.nearestTunnel(mx, my, zmax) < 0; t++) {
        const z = this._nt.z;
        out.push({ z, kind: "tunnel" });
        zmax = z - 3;
      }
      return out;
    }
    // surface normal in local (east, north, up) from central differences
    groundNormal(mx, my, d, out) {
      const hx = this.groundH(mx + d, my) - this.groundH(mx - d, my), hy = this.groundH(mx, my + d) - this.groundH(mx, my - d);
      const nx = -hx / (2 * d), ny = -hy / (2 * d), il = 1 / Math.hypot(nx, ny, 1);
      out[0] = nx * il;
      out[1] = ny * il;
      out[2] = il;
      return out;
    }
  };
  var _f32 = new Float32Array(1);
  var _u32 = new Uint32Array(_f32.buffer);
  function toHalf(v) {
    _f32[0] = v;
    const x = _u32[0], sign = x >> 16 & 32768;
    let m = x >> 12 & 2047;
    const e = x >> 23 & 255;
    if (e < 103) return sign;
    if (e > 142) return sign | 31744;
    if (e < 113) {
      m |= 2048;
      return sign | (m >> 114 - e) + (m >> 113 - e & 1);
    }
    return (sign | e - 112 << 10 | m >> 1) + (m & 1);
  }

  // src/roof_profile.js
  function planeProfile(pl, c2, s2, u, v, w, d, turn, low, top) {
    const h = top - low;
    if (!(h >= 0.15 && h <= 60 && low >= 2) || !(pl.length === 3 || pl.length === 6)) return null;
    const axis = (i) => {
      const x2 = (pl[i] * c2 + pl[i + 1] * s2) * w, y = (pl[i + 1] * c2 - pl[i] * s2) * d;
      return [turn ? y : x2, turn ? x2 : -y, u * pl[i] + v * pl[i + 1] + pl[i + 2]];
    };
    const A = axis(0);
    if (pl.length === 3) {
      const [x2, z, mid] = A;
      if (Math.abs(mid - 0.5 * (top + low)) > 0.01 || Math.abs(Math.abs(x2) + Math.abs(z) - h) > 0.01) return null;
      return [x2 / h, z / h, -1];
    }
    const B = axis(3), L2 = A[0] > B[0] ? A : B, R3 = L2 === A ? B : A;
    if (L2[0] <= 0 || R3[0] >= 0 || Math.abs(L2[1]) > 0.015 || Math.abs(R3[1]) > 0.015) return null;
    const x = (R3[2] - L2[2]) / (L2[0] - R3[0]);
    const left = L2[2] - 0.5 * L2[0], right = R3[2] + 0.5 * R3[0], peak2 = L2[2] + x * L2[0];
    if (Math.abs(x) > 0.46 || Math.abs(peak2 - top) > 0.012 || Math.abs(Math.min(left, right) - low) > 0.012 || Math.max(left, right) > top - 0.04) return null;
    return [Math.max(0, (left - low) / h), Math.max(0, (right - low) / h), 0.5 + x];
  }
  function hipProfile(pl, c2, s2, u, v, w, d, turn, low, top) {
    const rise = top - low;
    if (pl.length !== 9 && pl.length !== 12 || !(rise >= 1 && rise <= 60 && low >= 2)) return null;
    const planes = [null, null, null, null], tolerance = Math.min(0.18, 0.1 * rise);
    for (let i = 0; i < pl.length; i += 3) {
      const a2 = pl[i], b2 = pl[i + 1], px = (a2 * c2 + b2 * s2) * w, py = (b2 * c2 - a2 * s2) * d;
      const x2 = turn ? py : px, z = turn ? px : -py, y = pl[i + 2] + a2 * u + b2 * v;
      const dir = Math.abs(x2) > Math.abs(z) ? x2 > 0 ? 0 : 1 : z > 0 ? 2 : 3;
      if (planes[dir] || Math.abs(y - 0.5 * (Math.abs(x2) + Math.abs(z)) - low) > tolerance) return null;
      planes[dir] = [x2, z, y];
    }
    const [left, right, near, far] = planes;
    if (!left || !right) return null;
    const x = (right[2] - left[2]) / (left[0] - right[0]);
    if (!(Math.abs(x) < 0.46)) return null;
    const start = near ? (top - near[2] - x * near[0]) / near[1] : -0.5;
    const end = far ? (top - far[2] - x * far[0]) / far[1] : 0.5;
    if (!(start <= end + 5e-3 && (!near || start > -0.48) && (!far || end < 0.48))) return null;
    const pack = (t) => Math.round(t * 32767) / 32767;
    const ridge2 = pack((0.5 + x) / 2), a = pack(0.5 + Math.min(start, (start + end) / 2));
    const b = Math.min(1 - a, pack(0.5 - end));
    if (!(a >= 0 && b >= 0 && a <= 1 && b <= 1)) return null;
    const pts = [
      [-0.5, -0.5, low],
      [0.5, -0.5, low],
      [0.5, 0.5, low],
      [-0.5, 0.5, low],
      [ridge2 * 2 - 0.5, a - 0.5, top],
      [ridge2 * 2 - 0.5, 0.5 - b, top]
    ];
    const faces = [1 | 8 | 16 | 32, 2 | 4 | 16 | 32, 1 | 2 | 16, 4 | 8 | 32];
    for (let i = 0; i < 4; i++) {
      const p = planes[i];
      if (!p) continue;
      for (let k = 0; k < 6; k++) {
        const q = pts[k], diff = p[0] * q[0] + p[1] * q[1] + p[2] - q[2];
        if (diff < -tolerance || faces[i] & 1 << k && diff > tolerance) return null;
      }
    }
    return [a, b, -ridge2];
  }

  // src/webster_library.js
  var STONE = [85, 85, 83, 2];
  var ASH = [103, 101, 98, 2];
  var JOINT = [52, 51, 48];
  var CAP = [161, 161, 155];
  var RIM = [86, 89, 87];
  var FRAME = [41, 48, 50];
  var TREAD = [181, 170, 148, 2];
  var RISER = [149, 140, 124, 2];
  var PLINTH = [112, 110, 102, 2];
  var SOFFIT = [152, 88, 50, 3];
  var PANEL = [145, 84, 48, 3];
  var OAK = [168, 106, 66, 3];
  var GLASS = [36, 57, 64, 5];
  var FRIT = [38, 65, 79, 6];
  var FROST = [153, 166, 164, 5];
  var BLADE = [65, 74, 74];
  var INOX = [151, 152, 147];
  var PALE = [237, 228, 210];
  var ROOF = [91, 92, 95, 4];
  var PI = Math.PI;
  function kellyLibrary(env, { frame: frame2, box: box2, quad: quad5, drum, curtain, label }) {
    frame2(0, 0, PI / 2);
    const terrain = (x, z) => env.groundAt(-z, -x);
    const stairBase = terrain(5.8, 17.2);
    const floor = stairBase + 0.94;
    const slit = floor + 3.97;
    box2(STONE, -11.18, 28, -3, 10.26, -15.05, 1.625);
    box2(STONE, -16.825, -11.18, -3, 10.26, 1.625, 1.84);
    box2(STONE, -16.18, 28, -3, 10.26, 1.625, 6.78);
    box2(STONE, 9.64, 28, -3, 10.26, 6.76, 9.49, 31);
    box2(STONE, -16.825, 28, 8.58, 10.26, 1.625, 9.57);
    box2(ROOF, -16.825, 28, 10.26, 10.32, 1.625, 9.7, 55);
    box2(ROOF, -11.18, 28, 10.25, 10.36, -8.05, 1.625, 55);
    box2(ROOF, -11.18, 28, 10.24, 10.48, -15.05, -8.05, 55);
    box2(RIM, -16.825, 28, 9.31, 10.32, 9.56, 9.68, 31);
    box2(CAP, -16.87, 28.05, 10.26, 10.38, 9.54, 9.74, 31);
    box2(RIM, -2.475, 22.025, 10.3, 14.33, -8.05, 2.625);
    box2(CAP, -2.51, 22.09, 10.51, 10.65, -8.06, 2.73);
    curtain(FROST, -2.47, 22.02, 10.65, 14.29, 2.67, 10, 0.08);
    box2(PALE, -2.62, 22.17, 14.35, 14.56, -8.19, 2.78);
    function reading(l, r, z, n) {
      curtain(FRIT, l, r, floor, 8.53, z, n, 0.147);
      box2(FRAME, l - 0.02, r + 0.02, slit - 0.22, slit + 0.31, z + 0.03, z + 0.148, 31);
      for (const h of [floor + 0.14, slit - 0.26, slit + 0.32, 8.38])
        box2(BLADE, l - 0.023, r + 0.023, h, h + 0.078, z + 0.075, z + 0.178, 31);
      for (let i = 0; i <= n; i++) {
        const u = l + (r - l) * i / n;
        box2(BLADE, u - 0.033, u + 0.033, floor, 8.58, z + 0.138, z + 0.303, 31);
      }
      box2(PLINTH, l - 0.06, r + 0.06, -3, floor - 0.11, z - 0.51, z + 0.03);
      box2(TREAD, l - 0.08, r + 0.08, floor - 0.12, floor, z - 0.55, z + 0.174, 31);
    }
    box2(FRAME, -16.19, -0.78, -2, 8.61, 1.84, 12.73);
    reading(-16.19, -0.78, 12.76, 12);
    frame2(0, 0, 0);
    reading(1.84, 12.76, 16.21, 8);
    curtain(FROST, -8, 2.6, 10.66, 14.29, 2.51, 5);
    curtain(GLASS, -12.77, -2.1, floor + 0.51, floor + 2.83, 11.23, 8, 0.11);
    box2(RIM, -12.94, -1.93, floor + 0.42, floor + 0.53, 11.16, 11.48, 31);
    for (const u of [-12.43, -10.17, -7.91, -5.65, -3.39]) {
      curtain(GLASS, u - 0.58, u + 0.58, slit + 0.56, 8.63, 11.23, 1, 0.1);
      for (const a of [u - 0.68, u + 0.68]) box2(ASH, a - 0.068, a + 0.068, slit + 0.41, 8.77, 11.19, 11.48, 31);
      box2(CAP, u - 0.74, u + 0.74, slit + 0.41, slit + 0.56, 11.19, 11.5, 31);
    }
    box2(RIM, -15.06, 1.64, 10.11, 10.39, 11.16, 11.27, 31);
    frame2(0, 0, PI);
    reading(-12.76, -6.85, -0.75, 4);
    curtain(GLASS, -9.48, -6.81, floor, floor + 3.24, 28.05, 2);
    for (const x of [-4, -1, 2, 5, 8, 11]) curtain(GLASS, x - 0.65, x + 0.65, slit + 0.32, 8.94, 28.06, 1);
    frame2(0, 0, -PI / 2);
    for (const x of [-22, -15, -8, -1, 6]) curtain(GLASS, x - 1.64, x + 1.64, slit + 0.2, 9.6, 15.1, 3);
    frame2(0, 0, PI / 2);
    box2(FRAME, -0.79, 9.64, -3, 8.65, 6.76, 8.85, 31);
    curtain(GLASS, -0.68, 9.6, floor, 8.54, 8.89, 8);
    box2(PANEL, 1.55, 9.63, floor + 2.72, floor + 5.02, 9.04, 9.47);
    for (const h of [floor + 2.68, floor + 5.01])
      box2(FRAME, 1.49, 9.68, h, h + 0.06, 9, 9.54, 31);
    label("GLADYS E KELLY", PALE, 5.61, floor + 4.49, 9.515, 0.382);
    label("PUBLIC LIBRARY", PALE, 5.61, floor + 3.77, 9.515, 0.382);
    for (const u of [3.48, 5.69, 7.9])
      box2(FRAME, u - 0.053, u + 0.053, floor, floor + 2.71, 8.97, 9.16, 31);
    for (const c2 of [4.585, 6.795]) {
      for (const x of [c2 - 0.98, c2, c2 + 0.98])
        box2(BLADE, x - 0.043, x + 0.043, floor, floor + 2.36, 9.02, 9.18, 31);
      for (const y of [floor + 0.03, floor + 2.29, floor + 2.59])
        box2(BLADE, c2 - 1.08, c2 + 1.08, y, y + 0.106, 9.03, 9.19, 31);
      for (const sign of [-1, 1]) {
        const u = c2 + sign * 0.12;
        for (const y of [floor + 0.78, floor + 1.26])
          box2(INOX, u - 0.021, u + 0.021, y, y + 0.043, 9.08, 9.29);
        box2(INOX, u - 0.021, u + 0.021, floor + 0.78, floor + 1.303, 9.25, 9.305);
      }
    }
    for (let i = 0; i < 25; i++) {
      const y = floor + 0.1 + i * 0.315;
      if (y + 0.025 < 8.56) box2(JOINT, 9.65, 27.97, y, y + 0.021, 9.485, 9.505, 16);
    }
    curtain(GLASS, 18.88, 26.39, floor + 0.04, floor + 3.09, 9.54, 6);
    curtain(GLASS, 15.07, 20.45, slit + 0.18, 8.45, 9.54, 4);
    box2(BLADE, 19.02, 26.21, floor + 2.34, floor + 2.41, 9.53, 9.703, 31);
    box2(SOFFIT, -16.825, 28, 8.59, 8.79, 8.78, 13.43);
    box2(CAP, -16.825, 28, 8.79, 9.21, 9.68, 13.43);
    box2(ROOF, -16.825, 28, 9.21, 9.26, 9.68, 13.43, 55);
    for (const y of [8.78, 8.99, 9.2]) box2(RIM, -16.84, 28.02, y, y + 0.035, 13.42, 13.48, 31);
    for (let i = 0; i < 14; i++) {
      const z = 9.74 + i * 0.266;
      box2(PANEL, -0.7, 27.98, 8.574, 8.594, z, z + 0.018, 8);
    }
    for (const x of [1.52, 5.91, 10.31, 15.14, 19.73, 24.14]) {
      box2(FRAME, x - 0.158, x + 0.158, 8.541, 8.591, 11.63, 11.95, 59);
      box2(PALE, x - 0.113, x + 0.113, 8.537, 8.564, 11.67, 11.91, 8);
    }
    for (const x of [23.49, 24.39]) {
      box2(INOX, x - 0.238, x + 0.238, floor, floor + 0.25, 11.83, 12.33);
      box2(OAK, x - 0.211, x + 0.211, floor + 0.25, 8.604, 11.85, 12.31, 51);
    }
    const edge = 14.83, left = 1.89, right = 9.74, run = 0.39, rise = (floor - stairBase) / 6;
    box2(RISER, -0.76, 28, -3, floor - 0.13, 8.85, edge);
    box2(TREAD, -0.76, 28, floor - 0.14, floor, 8.85, edge, 55);
    for (let j = 0; j < 6; j++) {
      const h = floor - j * rise, z = edge + j * run;
      box2(RISER, left, right, stairBase - 0.85, h - 0.046, z, z + run, 19);
      box2(TREAD, left, right, h - 0.046, h, z, z + run + 0.015, 23);
    }
    for (const side of [-1, 1]) {
      const l = side < 0 ? -0.76 : right, r = side < 0 ? left : 17.32;
      for (let j = 0; j <= 2; j++) {
        const h = floor - 2 * j * rise, z = edge + 2 * j * run;
        box2(RISER, l, r, stairBase - 1.35, h - 0.07, z, z + 2 * run, 19);
        box2(TREAD, l, r, h - 0.07, h, z, z + 2 * run + 0.013, 23);
      }
    }
    for (const u of [left + 0.21, 5.81, right - 0.21]) {
      const top = floor + 0.91, end = edge + run * 5;
      for (const j of [0, 2.5, 5]) drum(INOX, u, edge + run * j, floor - j * rise - 0.12, 1.03, 0.029, 0.029, 8);
      for (const [a, b, h, k] of [[edge - 0.34, edge, top, top], [edge, end, top, top - 5 * rise], [end, end + 0.37, top - 5 * rise, top - 5 * rise]]) {
        for (const s2 of [-1, 1]) {
          const x = u + s2 * 0.026;
          quad5(INOX, [x, h, a], [x, h + 0.054, a], [x, k + 0.054, b], [x, k, b], [s2, 0, 0]);
          const y = s2 > 0 ? 0.054 : 0;
          quad5(INOX, [u - 0.026, h + y, a], [u + 0.026, h + y, a], [u + 0.026, k + y, b], [u - 0.026, k + y, b], [0, s2, s2 * (h - k) / (b - a)]);
        }
      }
      for (const [z, y] of [[edge - 0.34, top], [end + 0.37, top - 5 * rise]])
        drum(INOX, u, z, y - 0.19, 0.22, 0.026, 0.026, 8);
    }
    box2(TREAD, 15.15, 22.66, floor - 0.05, floor + 0.33, 12.73, 13.54);
    for (let j = 0; j < 5; j++) {
      const z = 12.74 + j * 0.16;
      box2(OAK, 15.15, 22.66, floor + 0.33, floor + 0.402, z, z + 0.151, 55);
    }
    for (const [x, z] of [[-13.2, 16.3], [-6.1, 16.3], [0.7, 18.65], [12.4, 18.65], [24.37, 16.47]]) {
      const y = terrain(x, z);
      drum(FRAME, x, z, y - 0.08, 0.81, 0.081, 0.081, 8);
      drum(PALE, x, z, y + 0.73, 0.16, 0.078, 0.078, 8);
      drum(FRAME, x, z, y + 0.89, 0.046, 0.079, 0.011, 8);
    }
  }

  // src/webster_civic.js
  var BRICK = [123, 72, 62, 1];
  var CLAY = [143, 78, 56, 1];
  var GREY = [93, 96, 100, 1];
  var LIMESTONE = [209, 202, 181, 2];
  var GRANITE = [166, 159, 143, 2];
  var LIGHT = [222, 220, 210, 2];
  var DARK = [43, 46, 46];
  var FRAME2 = [35, 44, 48];
  var METAL = [152, 159, 160];
  var COPPER = [72, 99, 88];
  var ROOF2 = [91, 92, 95, 4];
  var GLASS2 = [36, 57, 64, 5];
  var SASH = [48, 57, 59, 7];
  var DIAL = [226, 222, 211, 8];
  var PI2 = Math.PI;
  var letters = {
    A: "082048 1434",
    B: "080030414334043445473808",
    C: "401001071848",
    D: "08002041472808",
    E: "40000848 0434",
    F: "080040 0434",
    G: "401001071838474424",
    H: "0008 4048 0444",
    I: "0040 2028 0848",
    K: "0008 400448",
    L: "000848",
    M: "0800244048",
    N: "08004840",
    O: "103041473818070110",
    P: "08003041433404",
    Q: "103041473818070110 2648",
    R: "08003041433404 2448",
    S: "40100103143445473808",
    T: "0040 2028",
    U: "000718384740",
    W: "0008244840",
    Y: "002440 2428"
  };
  function civicSite(e, n, yaw, vertices) {
    if (Math.abs(e - 148530) > 70 || Math.abs(n - 92286) > 66) return "";
    const at = (x, y, a, nv) => vertices === nv && Math.abs(e - x) < 0.3 && Math.abs(n - y) < 0.3 && Math.abs(yaw - a) < 3e-3;
    if (at(148569.84, 92282.19, 0.2426, 6)) return "library";
    if (at(148511.52, 92226.13, 0.3329, 26)) return "hall";
    if (at(148493.21, 92348.7, 0.6154, 19)) return "station";
    return "";
  }
  function hallDistrict(boxes) {
    const u = -3.33, v = 31.95;
    function stage(bottom, top, width, colour, x = u, y = v) {
      const b = [x, y, width, width, top, 0, 0, bottom, 0];
      b.solid565 = colour[0] >> 3 << 11 | colour[1] >> 2 << 5 | colour[2] >> 3;
      boxes.push(b);
    }
    stage(13.06, 19.84, 4.44, LIGHT);
    stage(19.84, 22.12, 3.92, LIGHT);
    for (let i = 0; i < 8; i++) {
      const a = (i + 0.5) * PI2 / 4;
      stage(22.12, 25.35, 0.4, LIMESTONE, u + 1.7 * Math.cos(a), v + 1.7 * Math.sin(a));
    }
    stage(25.35, 25.66, 4.08, LIGHT);
    stage(25.66, 26.19, 3.32, COPPER);
    stage(26.19, 28.78, 2.46, LIGHT);
    stage(28.78, 29.96, 1.58, COPPER);
    stage(29.96, 30.8, 0.64, COPPER);
    stage(30.8, 32.3, 0.08, DARK);
  }
  function civicKit(M2, seed) {
    const mm = M2.M, ww = M2.W, state = [M2.ox, M2.oz, M2.ux, M2.uz, M2.vx, M2.vz];
    M2.M = [39, 0, 10, seed];
    M2.W = [0, 0, 0, 0];
    let pane = 1;
    function frame2(x, z, a) {
      const [ox, oz, u, w, v, t] = state, c2 = Math.cos(a), s2 = Math.sin(a);
      M2.ox = ox + x * u + z * v;
      M2.oz = oz + x * w + z * t;
      M2.ux = -c2 * u - s2 * v;
      M2.uz = -c2 * w - s2 * t;
      M2.vx = c2 * v - s2 * u;
      M2.vz = c2 * t - s2 * w;
    }
    function paint(c2) {
      M2.M[0] = 39;
      M2.M[1] = c2[3] || 0;
      for (let i = 0; i < 3; i++) M2.W[i] = Math.pow(c2[i] / 255, 2.2);
      M2.W[3] = 0;
    }
    function box2(c2, x0, x1, y0, y1, z0, z1, f = 63) {
      paint(c2);
      M2.box(x0, x1, y0, y1, z0, z1, f);
    }
    function quad5(c2, a, b, d, e, n) {
      paint(c2);
      const u = Math.abs(n[0]) > 0.65 ? [0, 0, 1] : [1, 0, 0], v = Math.abs(n[1]) > 0.6 ? [0, 0, 1] : [0, 1, 0];
      if (e) M2.face(a, b, d, e, n, u, v);
      else {
        const pt = (p) => M2.v(...p, ...n, p[0] * u[0] + p[2] * u[2], p[1] * v[1] + p[2] * v[2]);
        M2.tri(pt(a), pt(b), pt(d));
      }
    }
    function panel(c2, x0, x1, y0, y1, z) {
      paint(c2);
      M2.W[3] = pane++;
      const v = (x, y, s2, t) => M2.v(x, y, z, 0, 0, 1, s2, t);
      M2.quad(v(x0, y0, 0, 0), v(x1, y0, 1, 0), v(x1, y1, 1, 1), v(x0, y1, 0, 1));
    }
    function stroke(c2, x, y, u, v, z, t) {
      const k = 0.5 * t / Math.max(1e-3, Math.hypot(u - x, v - y)), dx = (v - y) * k, dy = (x - u) * k;
      quad5(c2, [x - dx, y - dy, z], [x + dx, y + dy, z], [u + dx, v + dy, z], [u - dx, v - dy, z], [0, 0, 1]);
    }
    function label(word, c2, x, y, z, h) {
      const b = h / 8;
      x -= (word.length * 6.6 - 2.6) * b / 2;
      for (const ch of word) {
        for (const path of (letters[ch] || "").split(" ")) for (let i = 2; i < path.length; i += 2) {
          const x1 = x + path[i - 2] * b, y1 = y - path[i - 1] * b, x2 = x + path[i] * b, y2 = y - path[i + 1] * b;
          stroke(c2, x1, y1, x2, y2, z, b * 0.94);
        }
        x += b * 6.6;
      }
    }
    function drum(c2, x, z, y, h, r, t = r, n = 12) {
      const d = PI2 / n;
      for (let i = 0; i < n; i++) {
        const a = 2 * i * d, pt = (a2, r2, y2) => [x + Math.sin(a2) * r2, y2, z + Math.cos(a2) * r2];
        quad5(
          c2,
          pt(a - d, r, y),
          pt(a + d, r, y),
          pt(a + d, t, y + h),
          pt(a - d, t, y + h),
          [Math.sin(a), (r - t) / h, Math.cos(a)]
        );
      }
    }
    function arch(c2, x, y, z, r, w, full = false) {
      for (let j = 0; j < 12; j++) {
        const a = j * PI2 / 12, b = (j + 1) * PI2 / 12, p = (a2, r2) => [x + r2 * Math.cos(a2), y + r2 * Math.sin(a2), z];
        quad5(c2, p(a, r), p(b, r), full ? [x, y, z] : p(b, r + w), full ? null : p(a, r + w), [0, 0, 1]);
      }
    }
    function vault(c2, x, y, z, r, back, inside2) {
      const p = (a, f) => {
        const h = y + r * Math.sin(a);
        return [x + r * Math.cos(a), h, f ? z : back(h)];
      };
      for (let i = 0; i < 12; i++) {
        const a = i * PI2 / 12, b = (i + 1) * PI2 / 12, t = (a + b) * 0.5, d = inside2 ? -1 : 1;
        quad5(c2, p(a, true), p(b, true), p(b, false), p(a, false), [d * Math.cos(t), d * Math.sin(t), 0]);
      }
    }
    function curtain(c2, l, r, a, b, z, n, depth2 = 0.16) {
      const dx = (r - l) / n;
      for (let i = 0; i <= n; i++) {
        const x = l + dx * i;
        box2(FRAME2, x - 0.046, x + 0.046, a - 0.04, b + 0.04, z - 0.05, z + depth2, 31);
        if (i < n) panel(c2, x, x + dx, a, b, z + 0.018);
      }
      for (const y of [a, b]) box2(FRAME2, l, r, y - 0.054, y + 0.054, z - 0.04, z + 0.095, 31);
    }
    function finish() {
      [M2.ox, M2.oz, M2.ux, M2.uz, M2.vx, M2.vz] = state;
      M2.M = mm;
      M2.W = ww;
    }
    return { frame: frame2, paint, box: box2, quad: quad5, panel, stroke, label, drum, arch, vault, curtain, finish };
  }
  function civicMesh(M2, name, env, seed) {
    const { frame: frame2, box: box2, quad: quad5, panel, stroke, label, drum, arch, vault, curtain, finish } = civicKit(M2, seed);
    function sash(x, y, z, w, h, arched = false, panes = 0) {
      const l = x - w / 2, r = x + w / 2;
      box2(DARK, l - 0.07, r + 0.07, y - 0.065, y + h + 0.065, z - 0.04, z + 0.085, 31);
      panel(panes ? GLASS2 : SASH, l, r, y, y + h, z + 0.097);
      if (panes) {
        const cols = panes === 6 ? 3 : 5, rows = panes === 6 ? 4 : 6;
        for (let j = 1; j < cols; j++) {
          const u = l + w * j / cols;
          stroke(DARK, u, y, u, y + h, z + 0.11, 0.028);
        }
        for (let j = 1; j < rows; j++) {
          const a = y + h * j / rows;
          if (j === rows / 2) box2(DARK, l, r, a - 0.039, a + 0.039, z + 0.096, z + 0.14, 28);
          else stroke(DARK, l, a, r, a, z + 0.113, 0.027);
        }
      }
      box2(LIMESTONE, l - 0.14, r + 0.14, y - 0.18, y - 0.055, z - 0.03, z + 0.25, 31);
      if (arched) {
        arch(panes ? GREY : FRAME2, x, y + h, z + 0.1, w * 0.5, 0, true);
        arch(panes ? DARK : CLAY, x, y + h, z + 0.13, w * 0.5, panes ? 0.11 : 0.22);
        if (panes) {
          arch(DARK, x, y + h, z + 0.12, w * 0.24, 0.034);
          arch(DARK, x, y + h, z + 0.12, w * 0.1, 0.03);
          box2(DARK, l, r, y + h - 0.039, y + h + 0.039, z + 0.096, z + 0.14, 28);
        }
        for (let k = 1; k < 6; k++) stroke(panes ? DARK : METAL, x, y + h, x + w * 0.49 * Math.cos(PI2 * k / 6), y + h + w * 0.49 * Math.sin(PI2 * k / 6), z + 0.14, 0.025);
      } else box2(BRICK, l - 0.17, r + 0.17, y + h + 0.07, y + h + 0.32, z, z + 0.11, 31);
      const head = y + h + (arched ? w / 2 : 0);
      box2(LIMESTONE, x - 0.12, x + 0.12, head + 0.06, head + 0.48, z + 0.04, z + 0.16, 31);
    }
    function stairs(x, w, z, y, base, n, rails = [-w * 0.27, w * 0.27]) {
      const rise = Math.max(0.06, (y - base) / n);
      for (let i = 0; i < n; i++) box2(GRANITE, x - w / 2, x + w / 2, base - 1, y - i * rise, z + i * 0.39, z + i * 0.39 + 0.39, 23);
      for (const offset of rails) {
        const x0 = x + offset;
        for (const i of [0, Math.floor(n / 2), n - 1]) box2(DARK, x0 - 0.035, x0 + 0.035, y - i * rise - 0.16, y - i * rise + 0.91, z + i * 0.39, z + i * 0.39 + 0.07);
        const a = y + 0.89, b = a - (n - 1) * rise, d = z + (n - 1) * 0.39 + 0.07;
        for (const u of [x0 - 0.028, x0 + 0.028]) quad5(DARK, [u, a, z], [u, a + 0.07, z], [u, b + 0.07, d], [u, b, d], [u > x0 ? 1 : -1, 0, 0]);
        quad5(DARK, [x0 - 0.028, a + 0.07, z], [x0 + 0.028, a + 0.07, z], [x0 + 0.028, b + 0.07, d], [x0 - 0.028, b + 0.07, d], [0, 1, rise / 0.39]);
      }
    }
    if (name === "library") kellyLibrary(env, { frame: frame2, box: box2, quad: quad5, drum, curtain, label });
    if (name === "station") {
      frame2(0, 0, PI2);
      const y = env.groundAt(-0.5, -17) + 0.17;
      box2(CLAY, -16.04, 13.72, -3, 11.44, -7.69, 12.39);
      box2(CLAY, -8.4, 7.32, -3, 11.43, 12.38, 14.22, 31);
      box2(CLAY, -19.71, -16.02, -3, 10.4, -3.69, 3.4);
      box2(CLAY, 13.71, 16.52, -3, 11.68, 1.11, 7.73);
      box2(CLAY, 1.74, 13.6, -3, 8.32, -16.04, -7.68);
      for (const [x, z, w] of [[-0.54, 14.22, 15.72], [-12.22, 12.39, 7.64], [10.52, 12.39, 6.39]]) {
        const a = x - w / 2, b = x + w / 2;
        for (const h of [5.6, 8.39, 10.19]) box2(LIMESTONE, a, b, h, h + (h === 5.6 ? 0.29 : 0.13), z - 0.08, z + 0.115, 31);
        box2(DARK, a - 0.07, b + 0.07, 11.34, 11.56, z - 1.97, z + 0.13, 31);
        const m = w > 10 ? 7 : 2;
        for (let i = 0; i < m; i++) {
          const u = a + (i + 0.5) * w / m;
          panel(SASH, u - 0.65, u + 0.65, 5.89, 8.47, z + 0.16);
          arch(FRAME2, u, 8.47, z + 0.16, 0.65, 0, true);
          arch(LIMESTONE, u, 8.47, z + 0.18, 0.66, 0.43);
          if (Math.abs(u + 0.5) < 3.9) continue;
          panel(SASH, u - 0.68, u + 0.68, y + 1.01, y + 3.21, z + 0.09);
          for (const h of [y + 0.88, y + 3.21]) box2(LIMESTONE, u - 0.81, u + 0.81, h, h + 0.17, z, z + 0.18, 31);
        }
      }
      curtain(GLASS2, -4.78, 3.73, y, 5.5, 14.29, 6);
      for (const x of [-4.42, -3, 2.06, 3.39]) drum(LIMESTONE, x, 16.84, y - 1, 4.78, 0.25);
      box2(LIMESTONE, -4.85, 3.79, 4.98, 5.56, 14.28, 17.32);
      for (const x of [-4.85, 2.02]) box2(LIMESTONE, x, x + 1.77, 3.53, 4.98, 14.4, 17.32);
      for (let i = 0; i < 18; i++) {
        const x = -3.08 + 5.1 * i / 18, u = x + 5.1 / 18;
        const rise = (x2) => 3.45 + 1.39 * Math.sqrt(Math.max(0, 1 - ((x2 + 0.53) / 2.55) ** 2));
        quad5(LIMESTONE, [x, 5, 17.32], [u, 5, 17.32], [u, rise(u), 17.32], [x, rise(x), 17.32], [0, 0, 1]);
      }
      box2(DARK, -4.95, 3.89, 5.54, 5.78, 14.25, 17.44);
      label("WEBSTER POLICE", DARK, -0.53, 5.43, 17.36, 0.364);
      box2(ROOF2, -16.06, 13.73, 11.44, 11.5, -7.73, 12.48);
      box2(ROOF2, -8.43, 7.33, 11.43, 11.53, 12.45, 14.24);
      for (const side of [-1, 1]) {
        frame2(0, 0, side * PI2 / 2);
        for (const x of [-5, 0, 5]) for (const a of [1.5, 6.2]) sash(x, a, side > 0 ? 16.06 : 13.74, 1.26, 2.25);
      }
    }
    if (name === "hall") {
      let wing = function(x0, x1, z0, z1, h, levels) {
        box2(BRICK, x0, x1, -4, h, z0, z1, 11);
        M2.M[0] = 0;
        M2.M[1] = 1;
        for (const s2 of [-1, 1]) {
          const z2 = s2 < 0 ? z0 : z1;
          M2.W = [x1 - x0, h, levels, -1];
          const q = (x, y2) => M2.v(x, y2, z2, 0, 0, s2, x - x0, y2);
          M2.quad(q(x0, -4), q(x1, -4), q(x1, h), q(x0, h));
        }
        box2(LIMESTONE, x0 - 0.16, x1 + 0.16, h - 0.62, h - 0.19, z0 - 0.16, z1 + 0.16, 51);
        box2(ROOF2, x0 - 0.22, x1 + 0.22, h - 0.2, h, z0 - 0.22, z1 + 0.22, 55);
        box2(METAL, x0 - 0.2, x1 + 0.2, h, h + 0.12, z1 + 0.06, z1 + 0.2, 55);
      }, portal = function(x) {
        const h = y + 3.04;
        for (const side of [-1, 1]) {
          const a2 = x + side * 1.16;
          box2(LIMESTONE, a2 - 0.15, a2 + 0.15, y, h, z - 0.02, z + 0.32, 31);
          box2(LIGHT, a2 - 0.072, a2 + 0.072, y, h, z + 0.315, z + 0.38, 31);
          const u = x + side * 0.5;
          panel(GLASS2, u - 0.493, u + 0.493, y + 0.08, h - 0.06, z + 0.038);
          box2(METAL, u - 0.5, u + 0.5, y, y + 0.13, z + 0.035, z + 0.105, 31);
          for (const j of [-1, 1]) {
            const p2 = u + 0.462 * j;
            box2(METAL, p2 - 0.038, p2 + 0.038, y + 0.12, y + 2.25, z + 0.03, z + 0.103, 31);
          }
          const p = x + side * 0.145;
          for (const v of [y + 0.83, y + 1.3]) box2(METAL, p - 0.021, p + 0.021, v, v + 0.045, z + 0.035, z + 0.206, 31);
          box2(METAL, p - 0.024, p + 0.024, y + 0.83, y + 1.345, z + 0.19, z + 0.238);
        }
        for (const a2 of [y + 2.23, h - 0.08]) box2(METAL, x - 1.01, x + 1.01, a2, a2 + 0.086, z + 0.034, z + 0.103, 31);
        arch(GRANITE, x, h, z + 0.026, 1.012, 0, true);
        vault(LIMESTONE, x, h, z + 0.32, 1.01, () => z + 0.022, true);
        arch(LIMESTONE, x, h, z + 0.32, 1.01, 0.3);
        arch(LIGHT, x, h, z + 0.38, 1.088, 0.144);
        vault(LIMESTONE, x, h, z + 0.32, 1.31, () => z, false);
        quad5(
          LIGHT,
          [x - 0.14, h + 0.96, z + 0.41],
          [x + 0.14, h + 0.96, z + 0.41],
          [x + 0.21, h + 1.4, z + 0.41],
          [x - 0.21, h + 1.4, z + 0.41],
          [0, 0, 1]
        );
        drum(DARK, x, z + 0.184, h + 0.59, 0.45, 0.013, 0.013, 6);
        drum(DARK, x, z + 0.184, h + 0.45, 0.15, 0.142, 0.022, 6);
        drum(GREY, x, z + 0.184, h + 0.21, 0.24, 0.076, 0.119, 6);
        drum(DARK, x, z + 0.184, h + 0.14, 0.08, 0.025, 0.103, 6);
      };
      frame2(0, 0, 0);
      wing(-45.78, 55.58, -29.58, -10.28, 20.88, 4);
      wing(-37.13, -15, -10.31, -6.63, 20.88, 4);
      wing(-8.75, 14.4, -10.27, 12.92, 12.58, 2);
      const y = env.groundAt(-3.3, 39.35) + 0.85, mid = 3.33, z = 33.8;
      box2(BRICK, -16.675, 23.38, -4, 12.87, 12.88, z);
      box2(GRANITE, -16.73, 23.44, -4, y, 12.81, z + 0.08, 51);
      for (const side of [-1, 1]) {
        const x = mid + side * 19.67;
        for (const u of [x, mid + side * 9.6]) {
          box2(LIMESTONE, u - 0.38, u + 0.38, y, 12.12, z, z + 0.27, 31);
          for (let v = y + 0.6; v < 12; v += 0.6) box2(GRANITE, u - 0.38, u + 0.38, v, v + 0.028, z + 0.27, z + 0.28, 16);
        }
        frame2(0, 0, side * PI2 / 2);
        for (const a2 of [15, 19, 23, 27, 31]) for (const b2 of [y + 0.94, 6.73])
          sash(-side * a2, b2, side > 0 ? 23.39 : 16.69, 1.48, 3.16);
        for (const a2 of [-7, -3, 1, 5, 9]) for (const b2 of [1.75, 6.12])
          sash(-side * a2, b2, side > 0 ? 14.42 : 8.77, 1.32, 2.86, b2 > 4);
        frame2(0, 0, 0);
      }
      for (let i = -5; i <= 5; i++) {
        const x = mid + i * 3.67;
        if (Math.abs(i) <= 1) portal(x);
        else sash(x, y + 1.03, z, 1.35, 2.64, false, 6);
        sash(x, 6.74, z, 1.56, Math.abs(i) < 3 ? 3.42 : 3.18, Math.abs(i) < 3, Math.abs(i) < 3 ? 15 : 0);
        if (Math.abs(i) > 2) box2(LIMESTONE, x - 0.86, x + 0.86, 10.76, 11.35, z, z + 0.135, 31);
      }
      for (const [h, d2, t] of [[11.86, 0.19, 0.63], [12.45, 0.34, 0.17], [12.61, 0.53, 0.27], [12.88, 0.61, 0.16]])
        box2(LIGHT, -16.67 - d2, 23.38 + d2, h, h + t, 12.88 - d2, z + d2, 51);
      for (let x = -16.31; x < 23.36; x += 0.56) box2(LIGHT, x, x + 0.17, 12.22, 12.51, z + 0.18, z + 0.46, 23);
      const a = [-17.28, 13.02, 34.41], b = [23.99, 13.02, 34.41], d = [23.99, 13.02, 12.27], e = [-17.28, 13.02, 12.27];
      const l = [-6.21, 16.6, 23.34], r = [12.92, 16.6, 23.34];
      quad5(ROOF2, a, b, r, l, [0, 1, 0.324]);
      quad5(ROOF2, d, e, l, r, [0, 1, -0.324]);
      quad5(ROOF2, b, d, r, null, [0.324, 1, 0]);
      quad5(ROOF2, e, a, l, null, [-0.324, 1, 0]);
      const hipZ = (h) => 34.41 - (h - 13.02) * 11.07 / 3.58;
      for (const x of [mid - 12.1, mid + 12.1]) {
        const front = 33.34, foot = 13.02 + (34.41 - front) * 3.58 / 11.07, head = foot + 0.46;
        const c2 = [64, 71, 76];
        vault(FRAME2, x, head, front, 0.67, hipZ, false);
        for (const s2 of [-1, 1]) {
          const u = x + s2 * 0.67;
          quad5(FRAME2, [u, foot, front], [u, head, front], [u, head, hipZ(head)], null, [s2, 0, 0]);
        }
        box2(FRAME2, x - 0.67, x + 0.67, foot, head, front - 0.04, front, 16);
        arch(FRAME2, x, head, front, 0.67, 0, true);
        box2(c2, x - 0.42, x + 0.42, foot + 0.055, head, front, front + 0.02, 16);
        arch(c2, x, head, front + 0.02, 0.42, 0, true);
        for (const s2 of [-1, 1]) stroke(DARK, x + s2 * 0.14, foot, x + s2 * 0.14, head + 0.39, front + 0.035, 0.035);
        stroke(DARK, x - 0.42, head, x + 0.42, head, front + 0.035, 0.05);
      }
      box2(LIMESTONE, mid - 9.69, mid + 9.69, -3, y, z, 36.71);
      stairs(mid, 19.38, 36.71, y, env.groundAt(-mid, 39.35), 7, [-5.51, -1.84, 1.84, 5.51]);
      for (let i = -2.5; i <= 2.5; i++) {
        const x = mid + i * 3.67;
        box2(LIMESTONE, x - 0.81, x + 0.81, y, y + 0.23, 34.81, 36.43);
        drum(LIGHT, x, 35.62, y + 0.23, 0.22, 0.78, 0.68);
        drum(LIGHT, x, 35.62, y + 0.45, 10.59 - y, 0.64, 0.51, 20);
        drum(LIGHT, x, 35.62, 11.04, 0.19, 0.55, 0.72);
        box2(LIGHT, x - 0.81, x + 0.81, 11.22, 11.64, 34.86, 36.38);
        for (const s2 of [-1, 1]) arch(LIMESTONE, x + 0.51 * s2, 11.21, 36.4, 0.19, 0.096);
      }
      box2(LIMESTONE, mid - 9.92, mid + 9.92, 11.63, 12.55, z - 0.1, 36.59);
      box2(LIGHT, mid - 10.11, mid + 10.11, 12.55, 13.04, z - 0.12, 36.81);
      for (let x = mid - 9.87; x < mid + 10; x += 0.52) box2(LIGHT, x, x + 0.16, 12.31, 12.58, 36.55, 36.78, 23);
      quad5(LIGHT, [mid - 10, 13, 36.57], [mid + 10, 13, 36.57], [mid, 16.63, 36.57], null, [0, 0, 1]);
      for (const s2 of [-1, 1]) {
        const x = mid + s2 * 10.26;
        quad5(ROOF2, [x, 13.12, 36.84], [mid, 16.83, 36.84], [mid, 16.83, 23.33], [x, 13.12, 23.33], [s2 * 0.36, 1, 0]);
        stroke(LIMESTONE, mid, 16.66, x, 12.98, 36.86, 0.4);
      }
      label("TOWN OF WEBSTER", DARK, mid, 14.66, 36.64, 0.59);
      const cz = 31.95;
      box2(LIGHT, mid - 2.22, mid + 2.22, 13.06, 19.84, cz - 2.22, cz + 2.22);
      for (const h of [16.19, 19.52, 19.81, 20.89]) box2(LIMESTONE, mid - 2.44, mid + 2.44, h, h + 0.18, cz - 2.44, cz + 2.44);
      for (let i = 0; i < 4; i++) {
        frame2(-mid, cz, i * PI2 / 2);
        panel(DIAL, -1.42, 1.42, 16.56, 19.4, 2.24);
        for (const s2 of [-1, 1]) box2(LIGHT, s2 * 2 - 0.13, s2 * 2 + 0.13, 15.76, 19.64, 2.21, 2.32, 31);
        for (let j = -8; j <= 8; j++) box2(LIGHT, j * 0.27 - 0.055, j * 0.27 + 0.055, 19.95, 20.92, 2.2, 2.34, 51);
        box2(LIGHT, 2, 2.4, 19.95, 21.39, 2, 2.4);
        drum(LIGHT, 2.2, 2.2, 21.39, 0.39, 0.16, 0.025, 8);
      }
      frame2(0, 0, 0);
      const gilded = [188, 155, 84];
      for (const [v, h, b2, t, c2] of [
        [19.97, 2.07, 1.96, 1.91, LIGHT],
        [22.03, 0.09, 1.98, 1.98, LIMESTONE],
        [25.35, 0.31, 2.04, 2.04, LIGHT],
        [25.66, 0.53, 2.04, 1.28, COPPER],
        [26.17, 2.36, 1.23, 1.23, LIGHT],
        [28.52, 0.26, 1.42, 1.42, LIGHT],
        [28.77, 0.27, 1.45, 0.86, COPPER],
        [29.04, 0.28, 0.86, 0.76, COPPER],
        [29.32, 0.64, 0.76, 0.65, COPPER],
        [29.96, 0.3, 0.65, 0.48, COPPER],
        [30.26, 0.2, 0.48, 0.095, COPPER],
        [30.45, 0.14, 0.095, 0.21, gilded],
        [30.59, 0.12, 0.21, 0.2, gilded],
        [30.71, 0.09, 0.2, 0.04, gilded],
        [30.8, 1.5, 0.04, 0.025, DARK]
      ])
        drum(c2, mid, cz, v, h, b2, t, 8);
      const low = 22.12, top = 25.35, spring = 24.62, opening = 0.482, outer = 1.695, inner = 1.535;
      for (let i = 0; i < 8; i++) {
        frame2(-mid, cz, i * PI2 / 4);
        for (const [h, t, n] of [[low, 1.98, 1], [top, 2.04, -1]]) {
          const x = t * Math.sin(PI2 / 8), z2 = t * Math.cos(PI2 / 8);
          quad5(LIMESTONE, [-x, h, z2], [x, h, z2], [0, h, 0], null, [0, n, 0]);
        }
        for (const [z2, s2] of [[outer, 1], [inner, -1]]) {
          const edge = z2 * Math.tan(PI2 / 8);
          for (const a2 of [-1, 1])
            quad5(LIGHT, [a2 * opening, low, z2], [a2 * edge, low, z2], [a2 * edge, top, z2], [a2 * opening, top, z2], [0, 0, s2]);
          const arc = (a2) => [opening * Math.cos(a2), spring + opening * Math.sin(a2), z2];
          for (let j = 0; j < 12; j++) {
            const a2 = arc(j * PI2 / 12), b2 = arc((j + 1) * PI2 / 12);
            quad5(LIGHT, a2, b2, [b2[0], top, z2], [a2[0], top, z2], [0, 0, s2]);
          }
        }
        for (const a2 of [-opening, opening]) {
          quad5(LIMESTONE, [a2, low, inner], [a2, low, outer], [a2, spring, outer], [a2, spring, inner], [-Math.sign(a2), 0, 0]);
        }
        vault(LIMESTONE, 0, spring, outer, opening, () => inner, true);
        arch(LIMESTONE, 0, spring, outer + 0.024, opening, 0.08);
        for (let j = -1; j <= 1; j++) {
          const x = j * opening * 0.5;
          box2(METAL, x - 0.014, x + 0.014, low, spring, 1.602, 1.63, 51);
        }
        for (let j = 1; j <= 8; j++) {
          const y2 = low + j * (spring - low) / 8;
          box2(METAL, -opening, opening, y2 - 0.016, y2 + 0.016, 1.627, 1.656, 60);
        }
        arch(METAL, 0, spring, 1.64, opening * 0.55, 0.03);
        for (let j = 1; j < 4; j++) stroke(METAL, 0, spring, opening * Math.cos(j * PI2 / 4), spring + opening * Math.sin(j * PI2 / 4), 1.65, 0.033);
        box2(DARK, -0.294, 0.294, 26.2, 28.09, 1.13, 1.15, 16);
        arch(DARK, 0, 28.09, 1.15, 0.294, 0, true);
        for (let j = 0; j < 17; j++) {
          const y2 = 26.25 + j * 0.128, w = Math.sqrt(0.294 ** 2 - Math.max(0, y2 - 28.09) ** 2);
          quad5(METAL, [-w, y2, 1.195], [w, y2, 1.195], [w, y2 + 0.047, 1.149], [-w, y2 + 0.047, 1.149], [0, 0.046, 0.047]);
        }
      }
    }
    finish();
  }

  // src/quincy_market.js
  var ft = 0.3048;
  var center = 74.5 * ft / 2;
  var half = 535 * ft / 2;
  var wall = 50 * ft / 2;
  var depth = 55 * ft / 2;
  var ax = 35 * ft;
  var az = 25 * ft;
  var peak = 77 * ft;
  var drumY = 14.91;
  var crown = 19.95;
  var eave = 9.31;
  var ridge = 13.43;
  var roofEnd = 82.35;
  var portico = half - 4.4;
  var GRANITE2 = [162, 158, 147, 2];
  var SHADOW = [122, 120, 113, 2];
  var LIGHT2 = [194, 190, 179, 2];
  var CAP2 = [183, 178, 164, 2];
  var PANEL2 = [135, 132, 123, 2];
  var GREEN = [83, 116, 101, 4];
  var SLATE = [77, 82, 83, 4];
  var SEAM = [53, 81, 70];
  var GOLD = [219, 175, 79, 11];
  var IRON = [49, 51, 48];
  var GLASS3 = [51, 66, 66, 5];
  var COPPER2 = [124, 153, 135, 4];
  var TRIM = [214, 211, 196];
  var { PI: PI3, sin, cos } = Math;
  function isQuincyMarket(x, y, yaw, dv, o) {
    if (Math.abs(x - 216675.2) > 0.19 || Math.abs(y - 126775.46) > 0.19 || Math.abs(yaw - 0.1315) > 1e-3) return false;
    if (dv.getUint8(o) !== 5 || dv.getUint8(o + 1) !== 1 || dv.getUint8(o + 3) !== 0) return false;
    const corners = [-3299, 330, -3299, -327, -2504, -321, 3294, -324, 3284, 317];
    for (let i = 0; i < corners.length; i++) if (dv.getInt16(o + 16 + 2 * i, true) !== corners[i]) return false;
    const p = o + 36;
    return dv.getUint8(p + 9) === 2 && dv.getUint8(p + 8) === 3 && dv.getInt16(p + 10, true) === 0 && dv.getInt16(p + 12, true) === -3710 && dv.getInt16(p + 14, true) === 645 && dv.getInt16(p + 16, true) === 0 && dv.getInt16(p + 18, true) === 4064 && dv.getInt16(p + 20, true) === 701;
  }
  function marketDistrict(boxes, lift, yb) {
    if (boxes.length !== 1) return;
    const [x, y, w, d] = boxes[0], left = x - w / 2, right = x + w / 2;
    if (left >= -center || right <= center || d / 2 - Math.abs(y) < az) return;
    boxes.length = 0;
    for (const [a, b] of [[left, -center], [center, right]])
      boxes.push([(a + b) / 2, y, b - a, d, eave + lift, ridge - eave, 1, yb, 0]);
    boxes.push([0, y, center * 2, d, 13.75 + lift, 0, 0, yb, 0]);
    boxes.push([0, 0, ax * 2, az * 2, drumY + lift, crown - drumY, 1, 13.73 + lift, 0]);
    boxes.push([0, 0, 3.43, 3.43, peak + lift - 0.54, 0.54, 0, crown - 0.15 + lift, 0]);
  }
  function quincyMarket(M2, env, seed, lift) {
    const base = M2.oy;
    M2.oy += lift;
    const { frame: frame2, box: box2, quad: quad5, panel, stroke, label, drum, arch, finish } = civicKit(M2, seed);
    function bay(x, z2, w2, y, h, arc = 0, n = 7) {
      const a = x - w2, b = x + w2;
      box2(IRON, a - 0.07, b + 0.07, y - 0.07, h + 0.05, z2 - 0.027, z2 + 0.06, 31);
      panel(GLASS3, a, b, y, h, z2 + 0.075);
      box2(LIGHT2, a - 0.12, b + 0.12, y - 0.135, y - 0.047, z2 - 0.045, z2 + 0.164, 23);
      if (arc > 0) {
        const pt = (j, d, k = 0) => [x + (w2 + k) * cos(PI3 * j / n), h + (arc + k) * sin(PI3 * j / n), z2 + d];
        for (let j = 0; j < n; j++) {
          quad5(IRON, pt(j, 0.072), pt(j + 1, 0.072), [x, h, z2 + 0.072], null, [0, 0, 1]);
          quad5(CAP2, pt(j, 0.095), pt(j + 1, 0.095), pt(j + 1, 0.095, 0.167), pt(j, 0.095, 0.167), [0, 0, 1]);
        }
      } else box2(CAP2, a - 0.15, b + 0.15, h + 0.035, h + 0.16, z2 - 0.04, z2 + 0.15, 19);
    }
    function steps(w2, z2, y, g) {
      for (let i = 0; i < 4; i++) {
        const h = y - (y - g) * i / 4, d = z2 + 0.33 * i;
        box2(GRANITE2, -w2, w2, g - 0.9, h, d, d + 0.33, 23);
        box2(LIGHT2, -w2, w2, h - 0.067, h, d + 0.315, d + 0.362, 23);
      }
    }
    frame2(0, 0, 0);
    box2(GRANITE2, -center, center, -4, 13.67, -depth, depth);
    box2(SHADOW, -center - 0.16, center + 0.16, 12.9, 13.18, -depth - 0.16, depth + 0.16, 59);
    box2(LIGHT2, -center - 0.24, center + 0.24, 13.5, 13.75, -depth - 0.24, depth + 0.24, 55);
    for (const side of [-1, 1]) {
      const mid = side * (portico + center) / 2, span = (portico - center) / 2;
      box2(GRANITE2, mid - span, mid + span, -4, eave, -wall, wall);
      for (const [h, t, z2] of [[4.42, 0.14, wall + 0.16], [8.55, 0.24, wall + 0.18], [9.04, 0.27, wall + 0.37]])
        box2(LIGHT2, mid - span, mid + span, h, h + t, -z2, z2, 59);
      const l = side * center, r2 = side * roofEnd;
      for (const k of [-1, 1]) {
        const z2 = k * (wall + 0.49);
        quad5(SLATE, [l, eave, z2], [r2, eave, z2], [r2, ridge, 0], [l, ridge, 0], [0, Math.abs(z2), k * (ridge - eave)]);
      }
      box2(SLATE, Math.min(l, r2), Math.max(l, r2), ridge - 0.16, ridge + 0.05, -0.136, 0.136, 55);
    }
    for (const side of [-1, 1]) {
      frame2(0, 0, side === 1 ? 0 : PI3);
      for (const end of [-1, 1]) for (let j = 0; j < 27; j++) {
        const pitch = j < 23 ? 173 * ft / 23 : (portico - center - 173 * ft) / 4;
        const u = end * (center + (j < 23 ? 0 : 173 * ft) + (j < 23 ? j + 0.5 : j - 22.5) * pitch);
        bay(u, wall, pitch * 0.319, 5.24, 8.18);
        box2(PANEL2, u - pitch * 0.32, u + pitch * 0.32, 4.69, 5.018, wall + 4e-3, wall + 0.024, 16);
        if (j >= 23) {
          bay(u, wall, 0.955, 1.02, 3.15, 0.96);
          box2(CAP2, u + end * pitch * 0.46 - 0.17, u + end * pitch * 0.46 + 0.17, 0.55, 8.57, wall - 0.02, wall + 0.22, 19);
        }
      }
      const floor = Math.min(1.68, Math.max(0.65, env.groundAt(0, side * (depth + 1.35)) - lift + 0.66));
      steps(10.83, depth + 0.13, floor, floor - 0.66);
      box2(GRANITE2, -10.83, 10.83, -3, floor, depth, depth + 0.135, 23);
      for (const h2 of [5.31, 5.62, 10.75, 12.76])
        box2(LIGHT2, -center - 0.08, center + 0.08, h2, h2 + 0.125, depth - 0.03, depth + 0.23, 31);
      for (let i = -2; i <= 2; i++) {
        const u = i * 4.12, w2 = i === 0 ? 1.528 : 1.27;
        bay(u, depth, w2, Math.abs(i) === 1 ? floor + 0.51 : floor, 4.11, i === 0 ? 0.94 : 0.76, 12);
        bay(u, depth, w2, 6.06, 10.12, w2, 12);
        if (Math.abs(i) !== 1) {
          box2(IRON, u - 0.052, u + 0.052, floor, 4.11, depth + 0.06, depth + 0.14, 31);
          box2(IRON, u - w2, u + w2, floor + 2.3, floor + 2.406, depth + 0.06, depth + 0.14, 31);
        }
        box2(IRON, u - 0.033, u + 0.033, 6.05, 10.12, depth + 0.06, depth + 0.12, 31);
        for (const a of [6.82, 9.95]) box2(IRON, u - w2, u + w2, a, a + 0.08, depth + 0.06, depth + 0.12, 31);
      }
      for (let j = -2.5; j < 3; j++) {
        const u = j * 4.12;
        box2(CAP2, u - 0.38, u + 0.38, 5.676, 12.74, depth - 0.03, depth + 0.145, 19);
        box2(LIGHT2, u - 0.513, u + 0.513, 10.04, 10.31, depth - 0.01, depth + 0.257, 31);
      }
      frame2(0, 0, side * PI3 / 2);
      const ground = env.groundAt(-side * (half + 1.39), 0) - lift;
      const sill = Math.min(1.55, Math.max(0.5, ground + 0.66)), head = sill + 21 * ft;
      box2(GRANITE2, -8.14, 8.14, -4, sill, portico - 0.01, half + 0.09, 23);
      steps(8.14, half + 0.09, sill, Math.min(sill - 0.35, ground));
      for (const u of [-4.28, 0, 4.28]) {
        bay(u, portico, 1.31, u === 0 ? sill : sill + 0.29, 3.05, 1.31, 12);
        bay(u, portico, 1.244, 5.09, 6.95);
        for (const h2 of [3.04, 6.59]) box2(IRON, u - 1.31, u + 1.31, h2, h2 + 0.09, portico + 0.06, portico + 0.14, 31);
        box2(IRON, u - 0.045, u + 0.045, sill, 3.05, portico + 0.06, portico + 0.145, 31);
      }
      for (const u of [-6.48, -2.16, 2.16, 6.48]) {
        const z3 = half - 0.63;
        drum(GRANITE2, u, z3, sill, 21 * ft - 0.43, 1.75 * ft, 0.438, 18);
        drum(LIGHT2, u, z3, head - 0.485, 0.085, 0.461, 0.461, 18);
        drum(CAP2, u, z3, head - 0.4, 0.205, 0.446, 0.643, 18);
        box2(LIGHT2, u - 0.684, u + 0.684, head - 0.195, head + 0.026, z3 - 0.684, z3 + 0.684, 59);
      }
      box2(GRANITE2, -7.91, 7.91, head, eave, portico, half + 0.05);
      box2(CAP2, -8, 8, head + 0.405, head + 0.547, portico, half + 0.14, 31);
      box2(LIGHT2, -8.17, 8.17, eave - 0.319, eave + 0.065, portico, half + 0.31, 31);
      label("QUINCY MARKET", GOLD, 0, head + 1.206, half + 0.119, 0.54);
      quad5(GRANITE2, [-8.11, eave, half + 0.1], [8.11, eave, half + 0.1], [0, ridge, half + 0.1], null, [0, 0, 1]);
      for (const k of [-1, 1]) {
        const u = 8.12 * k;
        stroke(LIGHT2, 0, ridge - 0.09, u, eave - 0.09, half + 0.37, 0.265);
        const z3 = roofEnd;
        quad5(CAP2, [0, ridge, z3], [u, eave, z3], [u, eave - 0.21, z3], [0, ridge - 0.21, z3], [0, 0, 1]);
        quad5(SHADOW, [0, ridge - 0.21, z3], [u, eave - 0.21, z3], [u, eave - 0.21, half + 0.09], [0, ridge - 0.21, half + 0.09], [k * 0.51, -1, 0]);
      }
      const h = eave + 1.49, z2 = half + 0.136;
      for (let j = 0; j < 24; j++) {
        const point = (i, r2, d) => [r2 * cos(i * PI3 / 12), h + r2 * sin(i * PI3 / 12), z2 + d];
        quad5(IRON, point(j, 0.783, 0), point(j + 1, 0.783, 0), [0, h, z2], null, [0, 0, 1]);
        quad5(LIGHT2, point(j, 0.775, 0.084), point(j + 1, 0.775, 0.084), point(j + 1, 0.975, 0.084), point(j, 0.975, 0.084), [0, 0, 1]);
        if (j % 2 === 0) stroke(CAP2, 0, h, 0.76 * cos(j * PI3 / 12), h + 0.76 * sin(j * PI3 / 12), z2 + 0.027, 0.029);
      }
      arch(CAP2, 0, h, z2 + 0.03, 0.32, 0.032);
    }
    frame2(0, 0, 0);
    function ring2(c2, n, a, b, h, k, f = 1, g = 1) {
      const pt = (i, t, H) => [a * t * sin((i - 0.5) * 2 * PI3 / n), H, b * t * cos((i - 0.5) * 2 * PI3 / n)];
      for (let i = 0; i < n; i++) {
        const u = i * 2 * PI3 / n;
        quad5(
          c2,
          pt(i, f, h),
          pt(i + 1, f, h),
          pt(i + 1, g, k),
          pt(i, g, k),
          [sin(u) / a, (f - g) / (k - h) * cos(PI3 / n), cos(u) / b]
        );
      }
    }
    const ar = ax / Math.cos(PI3 / 8), br = az / Math.cos(PI3 / 8);
    ring2(CAP2, 8, ar, br, 13.7, drumY);
    ring2(LIGHT2, 8, ar + 0.12, br + 0.12, drumY - 0.19, drumY + 0.08);
    for (let i = 0; i < 8; i++) {
      const pt = (j) => [(ar + 0.12) * sin((j - 0.5) * PI3 / 4), drumY + 0.08, (br + 0.12) * cos((j - 0.5) * PI3 / 4)];
      quad5(GREEN, pt(i), pt(i + 1), [0, drumY + 0.08, 0], null, [0, 1, 0]);
    }
    const shape = (t) => [cos(t), drumY + 0.08 + (crown - drumY - 0.08) * sin(t)];
    for (let j = 0; j < 9; j++) {
      const [f, h] = shape(1.423 * j / 9), [g, k] = shape(1.423 * (j + 1) / 9);
      ring2(j === 0 ? COPPER2 : GREEN, 48, ax, az, h, k, f, g);
      for (let i = 0; i < 24; i++) {
        const a = i * PI3 / 12, pt = (q, H, w2) => [ax * q * sin(a) + w2 * cos(a), H + 0.038, az * q * cos(a) - w2 * sin(a)];
        quad5(
          SEAM,
          pt(f, h, -0.026),
          pt(f, h, 0.026),
          pt(g, k, 0.026),
          pt(g, k, -0.026),
          [sin(a) / ax, (f - g) / (k - h), cos(a) / az]
        );
      }
    }
    drum(COPPER2, 0, 0, crown - 0.17, 0.37, 1.82, 1.68, 24);
    drum(TRIM, 0, 0, crown + 0.2, 0.21, 1.73, 1.65, 24);
    const r = 1.58, z = r * cos(PI3 / 12), w = r * sin(PI3 / 12);
    for (let i = 0; i < 12; i++) {
      frame2(0, 0, i * PI3 / 6);
      panel(GLASS3, -w, w, crown + 0.39, peak - 0.8, z);
      box2(TRIM, -w - 0.061, -w + 0.061, crown + 0.38, peak - 0.77, z - 0.075, z + 0.087, 31);
      box2(TRIM, -w, w, peak - 1.31, peak - 1.249, z, z + 0.059, 31);
    }
    frame2(0, 0, 0);
    drum(TRIM, 0, 0, peak - 0.81, 0.196, 1.74, 1.74, 24);
    drum(COPPER2, 0, 0, peak - 0.62, 0.62, 1.83, 0.081, 24);
    drum(SEAM, 0, 0, peak - 0.06, 1.35, 0.044, 0.025, 8);
    box2(SEAM, -0.91, 0.91, peak + 0.43, peak + 0.478, -0.031, 0.031);
    box2(GOLD, -0.53, 0.36, peak + 0.85, peak + 1.19, -0.034, 0.034);
    box2(GOLD, 0.31, 0.59, peak + 1.029, peak + 1.282, -0.043, 0.043);
    for (const x of [-0.47, 0.246]) box2(GOLD, x, x + 0.057, peak + 0.579, peak + 0.86, -0.031, 0.031);
    M2.oy = base;
    finish();
  }

  // src/black_tavern.js
  var WHITE = [209, 208, 196, 3];
  var CREAM = [227, 224, 210];
  var GREY2 = [184, 182, 165, 3];
  var ROOF3 = [87, 89, 91, 4];
  var IRON2 = [37, 39, 38];
  var DARK2 = [43, 54, 48];
  var MOSS = [61, 72, 63];
  var STONE2 = [141, 139, 127, 2];
  var BRICK2 = [139, 74, 54, 1];
  var GLASS4 = [41, 60, 66, 5];
  var WOOD = [96, 76, 58];
  var OAK2 = [123, 100, 77];
  var OCHRE = [183, 146, 69];
  var ring = [-463, -782, 429, -781, 429, -539, 59, -540, 60, -173, -139, -173, -139, 103, 154, 103, 154, 548, 120, 548, 120, 1045, -220, 1044, -221, 73, -462, 73];
  function isBlackTavern(x, y, a, dv, o) {
    if (Math.abs(x - 144434.68) > 0.16 || Math.abs(y - 91857.17) > 0.16 || Math.abs(a + 0.3223) > 7e-4) return false;
    if (dv.getUint8(o) !== 14 || dv.getUint8(o + 1) !== 9 || dv.getUint8(o + 3) !== 0) return false;
    for (let i = 0; i < ring.length; i++) if (dv.getInt16(o + 16 + i * 2, true) !== ring[i]) return false;
    const p = o + 16 + 2 * ring.length;
    const gable = (at, a2, b, c2, d) => dv.getUint8(at + 8) === 3 && dv.getUint8(at + 9) === 2 && dv.getInt16(at + 10, true) === a2 && dv.getInt16(at + 12, true) === 0 && dv.getInt16(at + 14, true) === b && dv.getInt16(at + 16, true) === c2 && dv.getInt16(at + 18, true) === 0 && dv.getInt16(at + 20, true) === d;
    return gable(p, -2426, 411, 4752, 448) && gable(p + 22, -5258, 496, 5258, 464) && gable(p + 44, -4939, 564, 4912, 654);
  }
  var PI4 = Math.PI;
  function blackTavern(M2, env, seed, lift = 0) {
    const save = M2.oy;
    M2.oy += lift;
    const { frame: frame2, box: box2, quad: quad5, panel, drum, stroke, arch, finish } = civicKit(M2, seed);
    const west = () => frame2(0, 0, PI4 / 2), south2 = () => frame2(0, 0, PI4);
    const terrain = (u, v) => env.groundAt(u, v) - lift;
    const floor = Math.min(3.59, Math.max(3.22, terrain(-11.53, -12) + 0.32));
    function sash(x, y, z, w = 0.84, h = 1.29, shutters = true, rows = 6) {
      const l2 = x - w / 2, r2 = x + w / 2;
      box2(CREAM, l2 - 0.075, r2 + 0.075, y - 0.05, y + h + 0.078, z - 0.024, z + 0.071, 31);
      box2(IRON2, l2 - 0.025, r2 + 0.025, y - 0.022, y + h + 0.032, z + 0.07, z + 0.088, 31);
      panel(GLASS4, l2, r2, y, y + h, z + 0.094);
      const cols = rows <= 3 ? 3 : 4;
      for (let j = 1; j < cols; j++) stroke(CREAM, l2 + w * j / cols, y, l2 + w * j / cols, y + h, z + 0.105, 0.019);
      for (let j = 1; j < rows; j++) stroke(CREAM, l2, y + h * j / rows, r2, y + h * j / rows, z + 0.107, j === rows / 2 ? 0.046 : 0.018);
      box2(CREAM, l2 - 0.103, r2 + 0.103, y - 0.078, y - 0.023, z - 0.014, z + 0.165, 31);
      box2(CREAM, l2 - 0.113, r2 + 0.113, y + h + 0.067, y + h + 0.116, z - 6e-3, z + 0.133, 31);
      if (shutters) for (const d of [-1, 1]) {
        const a = x + d * (w * 0.5 + 0.27);
        box2(DARK2, a - 0.178, a + 0.178, y - 0.01, y + h + 0.055, z + 0.017, z + 0.089, 31);
        for (const t of [0, 1]) {
          const b = y + 0.052 + t * h / 2;
          quad5(
            MOSS,
            [a - 0.132, b, z + 0.094],
            [a + 0.132, b, z + 0.094],
            [a + 0.132, b + h / 2 - 0.061, z + 0.094],
            [a - 0.132, b + h / 2 - 0.061, z + 0.094],
            [0, 0, 1]
          );
        }
      }
    }
    function entry(x, y, z, w, h, deep = false) {
      const a = x - w / 2, b = x + w / 2;
      box2(IRON2, a - 0.043, b + 0.043, y, y + h + 0.035, z, z + 0.074, 31);
      box2(deep ? DARK2 : GREY2, a, b, y + 0.02, y + h - 0.01, z + 0.073, z + 0.09, 31);
      const pan = deep ? MOSS : WHITE;
      for (const s2 of [-1, 1]) {
        const u = x + s2 * w * 0.225;
        for (let j = 0; j < 3; j++) {
          const v = y + 0.115 + j * (h - 0.16) / 3;
          box2(pan, u - w * 0.174, u + w * 0.174, v, v + (h - 0.16) / 3 - 0.087, z + 0.09, z + 0.112, 31);
        }
        const f = x + s2 * (w / 2 + 0.119);
        box2(CREAM, f - 0.084, f + 0.084, y, y + h + 0.065, z - 0.011, z + 0.154, 31);
        if (deep) for (const dx of [-0.043, 0, 0.043])
          stroke(GREY2, f + dx, y + 0.12, f + dx, y + h - 0.14, z + 0.156, 0.016);
      }
      box2(CREAM, a - 0.24, b + 0.24, y + h + 0.013, y + h + 0.103, z, z + 0.21, 31);
      box2([137, 108, 54], b - 0.106, b - 0.046, y + 0.88, y + 0.965, z + 0.091, z + 0.155, 31);
    }
    function column2(x, z, b, t, r2) {
      box2(CREAM, x - r2 * 1.22, x + r2 * 1.22, b, b + 0.105, z - r2 * 1.22, z + r2 * 1.22);
      drum(CREAM, x, z, b + 0.104, t - b - 0.266, r2, r2 * 0.78, 10);
      drum(CREAM, x, z, t - 0.164, 0.088, r2 * 0.84, r2 * 1.17, 10);
      box2(CREAM, x - r2 * 1.29, x + r2 * 1.29, t - 0.079, t, z - r2 * 1.29, z + r2 * 1.29);
    }
    function gable(l2, r2, b, f, h, top, ridge2, wall3, trim2 = CREAM, back = h) {
      const a = l2 - 0.18, d = r2 + 0.18, peak2 = top + 0.054;
      for (const [z, side, eave2] of [[b, -1, back], [f, 1, h]]) {
        const end = z + side * 0.24, low = eave2 + 0.054 - 0.24 * (top - eave2) / Math.abs(z - ridge2);
        quad5(ROOF3, [a, low, end], [d, low, end], [d, peak2, ridge2], [a, peak2, ridge2], [0, Math.abs(end - ridge2), side * (peak2 - low)]);
        quad5(trim2, [a, low - 0.135, end], [d, low - 0.135, end], [d, eave2 - 0.081, z], [a, eave2 - 0.081, z], [0, -1, 0]);
        box2(trim2, a, d, low - 0.14, low, end - 0.045, end + 0.045);
        for (const [u, s2] of [[a, -1], [d, 1]]) {
          quad5(trim2, [u, low, end], [u, peak2, ridge2], [u, peak2 - 0.136, ridge2], [u, low - 0.136, end], [s2, 0, 0]);
        }
      }
      quad5(wall3, [l2, back, b], [r2, back, b], [r2, back + 0.054, b], [l2, back + 0.054, b], [0, 0, -1]);
      if (back > h) quad5(wall3, [l2, h, b], [r2, h, b], [r2, back, b], [l2, back, b], [0, 0, -1]);
      quad5(wall3, [l2, h, f], [r2, h, f], [r2, h + 0.054, f], [l2, h + 0.054, f], [0, 0, 1]);
      for (const [x, s2] of [[l2, -1], [r2, 1]])
        quad5(wall3, [x, h, b], [x, h, f], [x, peak2, ridge2], [x, back + 0.054, b], [s2, 0, 0]);
      box2(ROOF3, a, d, top + 0.033, top + 0.079, ridge2 - 0.093, ridge2 + 0.093);
    }
    function pediment(x, z, back, h, half2, rise) {
      const a = x - half2, b = x + half2, t = h + rise;
      quad5(WHITE, [a, h, z], [b, h, z], [x, t, z], null, [0, 0, 1]);
      for (const u of [a, b]) {
        quad5(ROOF3, [u, h, z], [u, h, back], [x, t, back], [x, t, z], [u < x ? -rise : rise, half2, 0]);
        stroke(CREAM, u, h, x, t, z + 0.026, 0.112);
      }
      box2(CREAM, a, b, h - 0.123, h, z - 0.11, z + 0.032);
    }
    west();
    box2(STONE2, 4.325, 19.55, -0.72, floor, -1.49, 7.575);
    box2(WHITE, 4.325, 19.55, floor, 8.55, -1.49, 7.575);
    gable(4.325, 19.55, -1.49, 7.575, 8.55, 12.18, 1.497, WHITE, CREAM, 10.382);
    box2(STONE2, -1.825, 4.325, -0.71, floor - 0.03, 3.475, 7.573);
    box2(WHITE, -1.825, 4.325, floor - 0.03, 8.55, 3.475, 7.573);
    gable(-1.825, 4.325, 3.475, 7.573, 8.55, 10.8, 4.13, WHITE, CREAM, 10.46);
    for (const x of [-1.775, 4.32, 19.47]) box2(CREAM, x - 0.075, x + 0.075, floor, 8.48, 7.535, 7.658, 31);
    const main = 11.94;
    for (const x of [6.05, 8.32, 15.57, 17.84]) {
      sash(x, floor + 0.665, 7.575, 0.96, 1.45);
      sash(x, 6.79, 7.575, 0.96, 1.32);
    }
    sash(main, 6.81, 7.575, 0.94, 1.3);
    for (const x of [-0.89, 1.92, 3.55]) {
      sash(x, floor + 0.69, 7.573, 0.79, 1.29, false);
      sash(x, 6.825, 7.573, 0.79, 1.25, false);
    }
    entry(0.455, floor, 7.573, 0.88, 2.04);
    entry(main, floor, 7.575, 1.1, 2.06, true);
    const fy = floor + 2.165;
    arch(GLASS4, main, fy, 7.698, 0.559, 0.01, true);
    arch(CREAM, main, fy, 7.715, 0.56, 0.072);
    for (let j = 1; j < 8; j++) {
      const a = j * PI4 / 8;
      stroke(CREAM, main, fy, main + 0.556 * Math.cos(a), fy + 0.556 * Math.sin(a), 7.734, 0.021);
    }
    for (const d of [-1, 1]) {
      stroke(CREAM, main + d * 0.907, fy + 0.41, main + d * 0.08, fy + 0.783, 7.739, 0.105);
      for (let j = 1; j < 8; j++) {
        const x = main + d * j * 0.105, y = fy + 0.736 - j * 0.047;
        box2(CREAM, x - 0.019, x + 0.019, y - 0.088, y - 0.043, 7.695, 7.755, 31);
      }
    }
    for (const [x, z, w, b, t] of [[main, 1.52, 0.69, 10.84, 13.62], [0.455, 4.81, 0.355, 9.64, 11.965]]) {
      box2(BRICK2, x - w, x + w, b, t, z - 0.407, z + 0.407);
      box2(BRICK2, x - w - 0.075, x + w + 0.075, t - 0.26, t - 0.117, z - 0.477, z + 0.477);
      box2(STONE2, x - w - 0.086, x + w + 0.086, t - 0.07, t + 0.013, z - 0.49, z + 0.49);
    }
    const l = -1.825, r = 19.55, front = 11.55;
    box2(STONE2, l, r, -0.6, floor - 0.15, 7.602, front);
    box2(GREY2, l - 0.033, r + 0.033, floor - 0.15, floor, 7.58, front + 0.061);
    const posts = [l + 0.36, 2, 5.43, 9.83, 14.05, 17.06, r - 0.36];
    function steps(x, w, edge, base) {
      const n = Math.max(1, Math.ceil((floor - base) / 0.17));
      const rise = Math.max(0.024, (floor - base) / (n + 1));
      for (let k = 0; k < n; k++)
        box2(STONE2, x - w, x + w, Math.min(floor, base) - 0.32, floor - (k + 1) * rise, edge + k * 0.32, edge + (k + 1) * 0.32);
    }
    for (const x of posts) {
      box2(GREY2, x - 0.29, x + 0.29, floor, floor + 0.734, front - 0.51, front + 0.04);
      box2(CREAM, x - 0.315, x + 0.315, floor + 0.734, floor + 0.814, front - 0.54, front + 0.068);
      for (const d of [-1, 1]) column2(x + d * 0.147, front - 0.224, floor + 0.814, 6.073, 0.109);
    }
    for (let j = 1; j < posts.length; j++) {
      const a = posts[j - 1], b = posts[j];
      if (j !== 1 && j !== 4) {
        box2(GREY2, a + 0.28, b - 0.28, floor, floor + 0.66, front - 0.345, front - 0.18);
        box2(CREAM, a + 0.28, b - 0.28, floor + 0.658, floor + 0.748, front - 0.4, front - 0.122);
      } else {
        const x = j === 1 ? 0.45 : main;
        steps(x, j === 1 ? 0.82 : 1.41, front + 0.06, terrain(-front - 0.7, -x));
      }
    }
    for (const x of [l + 0.09, r - 0.09]) {
      box2(GREY2, x - 0.065, x + 0.065, floor, floor + 0.65, 7.59, front - 0.45);
      box2(CREAM, x - 0.1, x + 0.1, floor + 0.65, floor + 0.738, 7.59, front - 0.44);
    }
    const e0 = l - 0.1, e1 = r + 0.1, z0 = 7.58, z1 = 11.795;
    quad5(ROOF3, [e0, 6.2, z1], [e1, 6.2, z1], [r - 2.22, 6.607, z0], [l + 2.22, 6.607, z0], [0, 4, 0.407]);
    for (const [x, i, sg] of [[e0, l + 2.22, -1], [e1, r - 2.22, 1]]) {
      quad5(ROOF3, [x, 6.2, z1], [x, 6.2, z0], [i, 6.607, z0], null, [sg * 0.407, 2.32, 0]);
      box2(CREAM, x - 0.052, x + 0.052, 6.02, 6.2, z0, z1);
    }
    box2(CREAM, e0, e1, 6.005, 6.201, z1 - 0.317, z1 + 0.014);
    for (let x = e0 + 0.1; x < e1; x += 0.393) box2(CREAM, x - 0.056, x + 0.056, 5.924, 6.01, z1 - 0.231, z1 - 0.072, 27);
    pediment(main, z1 + 0.034, 7.565, 6.213, 2.34, 0.566);
    south2();
    for (const x of [-6.36, -4.2, -2.04, 0.16]) {
      if (x !== -2.04) sash(x, floor + 0.59, 19.55, 0.86, 1.36);
      sash(x, 6.65, 19.55, 0.86, 1.37);
    }
    sash(-1.49, 9.2, 19.55, 0.82, 1.16, false, 5);
    entry(-2.04, floor, 19.55, 1.012, 2.04, true);
    panel(GLASS4, -2.54, -1.54, floor + 2.16, floor + 2.39, 19.64);
    for (let j = 1; j < 5; j++) stroke(CREAM, -2.54 + j * 0.2, floor + 2.16, -2.54 + j * 0.2, floor + 2.39, 19.672, 0.026);
    box2(STONE2, -3.24, -0.84, -0.52, floor, 19.55, 21.02);
    steps(-2.04, 0.873, 21.02, terrain(-2.04, -21.9));
    for (const x of [-2.96, -1.12]) column2(x, 20.783, floor, 6.097, 0.101);
    pediment(-2.04, 21.236, 19.55, 6.213, 1.393, 0.54);
    box2(BRICK2, 1.475, 10.725, -0.75, floor - 0.045, 13.49, 19.53);
    box2(WHITE, 1.475, 10.725, floor - 0.045, 6.62, 13.49, 19.53);
    const shopStart = 3.375;
    for (const [z, sign] of [[13.49, -1], [19.53, 1]]) {
      quad5(WHITE, [1.49, 6.62, z], [shopStart, 6.62, z], [shopStart, 9.13, z], [1.49, 10.35, z], [0, 0, sign]);
      stroke(CREAM, 1.49, 10.35, shopStart, 9.13, z + sign * 0.16, 0.14);
    }
    quad5(WHITE, [shopStart, 6.62, 13.49], [shopStart, 6.62, 19.53], [shopStart, 9.13, 19.53], [shopStart, 9.13, 13.49], [1, 0, 0]);
    quad5(ROOF3, [1.48, 10.399, 13.35], [3.57, 9.074, 13.35], [3.57, 9.074, 19.71], [1.48, 10.399, 19.71], [1.325, 2.09, 0]);
    box2(CREAM, 3.53, 3.61, 8.95, 9.074, 13.35, 19.71);
    gable(shopStart, 10.725, 13.49, 19.53, 6.62, 8.46, 16.385, WHITE);
    entry(2.637, floor, 19.53, 0.887, 2.17);
    for (const x of [4.75, 6.91, 9.34]) sash(x, floor + 0.759, 19.53, 0.89, 1.388, false);
    for (const x of [5.321, 9.13]) sash(x, 1.58, 19.53, 0.76, 0.87, false, 2);
    entry(7.26, 0.869, 19.53, 1.102, 2.11);
    box2(WHITE, 5.103, 7.771, 6.615, 7.762, 17.614, 19.16);
    pediment(6.437, 19.275, 17.26, 7.872, 1.46, 0.503);
    for (const x of [5.89, 6.973]) sash(x, 6.805, 19.16, 0.815, 0.769, false, 4);
    frame2(0, 0, -PI4 / 2);
    for (const y of [1.63, 4.136, 6.89]) sash(-16.44, y, 10.725, 0.723, y > 6 ? 0.81 : 1.046, false);
    for (const x of [-11.82, -9.09, -6.32]) {
      sash(x, 4.03, 1.49, 0.89, 1.473, false);
      sash(x, 6.65, 1.49, 0.89, 1.357, false);
    }
    for (const x of [-2.57, 0.55]) sash(x, 6.66, -3.475, 0.844, 1.28, false);
    frame2(0, 0, 0);
    for (const x of [4.51, 6.57]) sash(x, 6.844, 1.825, 0.75, 1.11, false);
    sash(5.526, 4.237, 1.825, 0.83, 1.36, false);
    west();
    box2(STONE2, -2.575, -1.825, -0.71, 2.55, 3.475, 5.5);
    box2(WHITE, -2.575, -1.825, 2.55, 5.86, 3.475, 5.5);
    box2(ROOF3, -2.576, -1.824, 5.86, 6.01, 3.41, 5.556);
    box2(STONE2, -26.112, -2.575, -1.8, 2.448, -2.998, 5.5);
    box2(STONE2, -13.7, -2.575, -1.8, 2.446, -3.85, -2.998);
    box2(OCHRE, -13.7, -2.575, 2.446, 6.89, -3.85, 5.5);
    box2(WOOD, -26.112, -13.7, 2.448, 5.963, -2.998, 5.5);
    gable(-13.7, -2.575, -3.85, 5.5, 6.89, 8.47, 0.84, OCHRE, WOOD, 7.08);
    gable(-26.112, -13.7, -2.998, 5.5, 5.963, 9.6, -0.498, WOOD, WOOD, 7.996);
    for (let x = -26.02; x < -2.61; x += 0.221) {
      const barn = x < -13.7;
      box2(barn ? OAK2 : [144, 108, 57], x - 0.012, x + 0.012, 2.45, barn ? 5.94 : 6.86, 5.5, 5.529, 16);
    }
    entry(-7.923, 2.61, 5.5, 0.967, 2.058);
    for (const x of [-12.39, -10.04, -8.02, -6.15, -3.65]) sash(x, 5.173, 5.5, 0.74, 1.115, false, 4);
    box2(IRON2, -21.61, -18.188, 2.41, 5.697, 5.51, 5.588, 31);
    for (const x of [-20.746, -19.05]) {
      box2(OAK2, x - 0.824, x + 0.824, 2.46, 5.335, 5.591, 5.625, 31);
      for (let n = -3; n <= 3; n++) stroke(WOOD, x + n * 0.207, 2.466, x + n * 0.207, 5.31, 5.629, 0.016);
      for (const y of [2.85, 4.907]) stroke(IRON2, x - 0.79, y, x + 0.79, y, 5.645, 0.062);
    }
    panel(GLASS4, -21.54, -18.26, 5.39, 5.662, 5.635);
    for (let i = 1; i < 12; i++) stroke(GREY2, -21.54 + i * 3.28 / 12, 5.39, -21.54 + i * 3.28 / 12, 5.668, 5.643, 0.028);
    frame2(0, 0, -PI4 / 2);
    for (let x = 2.65; x < 13.7; x += 0.221)
      box2([144, 108, 57], x - 0.012, x + 0.012, 2.45, 7.062, 3.85, 3.877, 16);
    for (let x = 13.82; x < 26.11; x += 0.221)
      box2(OAK2, x - 0.012, x + 0.012, 2.45, 7.955, 2.998, 3.024, 16);
    for (const x of [15.693, 19.72, 23.61]) sash(x, 4.91, 2.998, 0.824, 0.58, false, 2);
    for (const x of [16.512, 22.722]) sash(x, 0.5, 2.998, 0.848, 0.749, false, 2);
    entry(19.631, 0.1, 2.998, 0.997, 2.048);
    frame2(0, 0, 0);
    sash(0.26, 0.651, 26.112, 0.829, 0.67, false, 2);
    finish();
    M2.oy = save;
  }

  // src/beacon.js
  function beaconSite(env, P2) {
    if (env.mx < 215736 || env.mx > 215755 || env.my < 126425 || env.my > 126437 || P2.length !== 12) return 0;
    const near = (i, x, y) => Math.hypot(
      env.mx + env.ca * P2[i] - env.sa * P2[i + 1] - x,
      env.my + env.sa * P2[i] + env.ca * P2[i + 1] - y
    ) < 0.18;
    if (near(3, 215749.23, 126416.31) && near(6, 215762.65, 126420.22)) return 39;
    if (near(3, 215735.22, 126412.23) && near(6, 215749.23, 126416.32)) return 40;
    return 0;
  }
  function beaconFront(M2, env, P2, no, eave2, seed) {
    const save = [M2.ox, M2.oz, M2.ux, M2.uz, M2.vx, M2.vz, M2.M, M2.W];
    const [ox, oz, ux, uz, vx, vz] = save;
    const len = Math.hypot(P2[6] - P2[3], P2[7] - P2[4]);
    const u = (P2[6] - P2[3]) / len, v = (P2[7] - P2[4]) / len;
    const ax2 = ux * u + vx * v, az2 = uz * u + vz * v, bx = ux * v - vx * u, bz = uz * v - vz * u;
    const X = ox + ux * P2[3] + vx * P2[4], Z = oz + uz * P2[3] + vz * P2[4];
    const ground = (x, z) => env.g + env.groundAt(P2[3] + u * x + v * z, P2[4] + v * x - u * z);
    function frame2(x, z, c2 = 1, s2 = 0) {
      M2.ox = X + ax2 * x + bx * z;
      M2.oz = Z + az2 * x + bz * z;
      M2.ux = ax2 * c2 + bx * s2;
      M2.uz = az2 * c2 + bz * s2;
      M2.vx = bx * c2 - ax2 * s2;
      M2.vz = bz * c2 - az2 * s2;
    }
    const g = env.g, east2 = no === 39, handed = east2 ? 1 : -1;
    const door = east2 ? 2.19 : len - 2.19;
    const floor = 18.03;
    const roof = Math.min(34.8, Math.max(28.9, Number.isFinite(eave2) ? eave2 + g : 31));
    const cap2 = Math.min(29.92, roof - 0.17);
    const paint = (kind, rgb) => [kind, ...rgb.map((v2) => Math.pow(v2 / 255, 2.2))];
    const brick = paint(1, east2 ? [137, 68, 51] : [126, 62, 48]), stone = paint(2, [154, 148, 137]);
    const white = paint(2, [222, 215, 191]), sill = paint(2, [197, 188, 167]), ashlar = paint(2, [126, 120, 111]);
    const shadow = paint(0, [42, 35, 31]), iron = paint(0, [35, 39, 37]), gold = paint(11, [205, 159, 80]);
    const panel = paint(12, east2 ? [44, 59, 52] : [75, 39, 24]), glass = paint(9, [51, 62, 68]);
    const m = [39, 0, 10, seed], w = [0, 0, 0, 0];
    M2.M = m;
    M2.W = w;
    function tint(col, id = 0) {
      m[0] = 39;
      m[1] = col[0];
      w[0] = col[1];
      w[1] = col[2];
      w[2] = col[3];
      w[3] = id;
    }
    function box2(col, x, W, lo, hi, back, front, faces = 31) {
      if (hi <= lo || front <= back) return;
      tint(col);
      M2.box(x - W / 2, x + W / 2, lo - g, hi - g, back, front, faces);
    }
    function sheet(a2, b2, y, h, z, span = 1) {
      const p = (x, Y, U, V2) => M2.v(x, Y - g, z, 0, 0, 1, U, V2);
      M2.quad(p(a2, y, 0, 0), p(b2, y, span, 0), p(b2, y + h, span, 1), p(a2, y + h, 0, 1));
    }
    function rail(x, width, y, z) {
      m[0] = 7;
      m[1] = 1;
      w[0] = w[1] = w[2] = 0;
      w[3] = -2;
      sheet(x - width / 2, x + width / 2, y, 0.96, z, width);
      box2(iron, x, width + 0.023, y + 0.9, y + 0.949, z - 0.032, z + 0.032, 63);
      box2(iron, x, width + 0.023, y + 0.08, y + 0.11, z - 0.024, z + 0.024, 63);
    }
    let pane = 0;
    function windowAt(x, y, h, width = 1.25) {
      const r = width * 0.5;
      box2(shadow, x, width + 0.18, y - 0.025, y + h + 0.05, 0.014, 0.076);
      tint(glass, ++pane);
      sheet(x - r, x + r, y, h, 0.081);
      for (const k of [-1, 1]) box2(white, x + k * (r - 0.012), 0.066, y, y + h, 0.074, 0.128);
      box2(sill, x, width + 0.37, y - 0.139, y, 0.034, 0.252);
      box2(white, x, width + 0.28, y + h - 0.022, y + h + 0.175, 0.034, 0.165);
      box2(white, x, width + 0.04, y + 0.49 * h, y + 0.49 * h + 0.058, 0.08, 0.135);
      if (h > 1.4) box2(sill, x, 0.19, y + h - 0.046, y + h + 0.202, 0.144, 0.194);
    }
    const a = east2 ? 5.76 : 0.38, b = east2 ? len - 0.38 : len - 5.76, centre2 = (a + b) / 2;
    const radius = (b - a) * 0.5, depth2 = 1.17;
    const bow = (x) => depth2 * (1 - Math.pow((x - centre2) / radius, 2));
    const n = east2 ? 3 : 2, segments = n * 3;
    function section(x, z, x1, z1, curve, k) {
      const l = Math.hypot(x1 - x, z1 - z), r = l / 2;
      frame2((x + x1) / 2, (z + z1) / 2, (x1 - x) / l, (z1 - z) / l);
      const top = curve ? cap2 : roof;
      box2(brick, 0, l + 0.012, floor - 0.12, top, -0.042, 0.044);
      box2(ashlar, 0, l + 0.012, 13.26, floor, -0.046, 0.081);
      for (let i = 0; i < 8; i++) box2(stone, 0, l + 0.018, floor - 0.37 * (i + 1), floor - 0.37 * i - 0.018, 0.075, 0.11);
      box2(sill, 0, l + 0.048, floor - 0.202, floor + 0.036, 0.018, 0.238);
      box2(sill, 0, l + 0.046, 21.54, 21.68, 0.021, 0.191);
      box2(shadow, 0, l + 0.055, cap2 - 0.37, cap2 - 0.236, 0.018, 0.173);
      box2(sill, 0, l + 0.065, cap2 - 0.3, cap2 - 0.121, 0.01, 0.265);
      box2(white, 0, l + 0.125, cap2 - 0.131, cap2 + 0.032, -0.04, 0.4);
      if (l > 0.6) for (let t = 0.14; t < l; t += 0.3) box2(white, t - r, 0.12, cap2 - 0.356, cap2 - 0.196, 0.144, 0.244);
      if (curve) {
        box2(stone, 0, l + 0.19, 21.48, 21.66, -0.01, 0.74);
        box2(iron, 0, l + 0.19, 21.65, 21.717, 0, 0.75);
        rail(0, l + 0.15, 21.69, 0.7);
        box2(iron, -r, 0.052, 21.62, 22.67, 0.66, 0.737, 63);
        box2(iron, 0, 0.078, 21.09, 21.55, 0.032, 0.37);
        if (k % 3 === 1) {
          windowAt(0, 18.59, 2.41);
          windowAt(0, 21.88, 2.87, 1.34);
          windowAt(0, 26.31, 1.87, 1.19);
          if (ground((x + x1) / 2, (z + z1) / 2 + 0.21) < 16.88) windowAt(0, 16.37, 0.99, 1.04);
        }
      }
    }
    section(0, 0, a, 0, false, 0);
    section(b, 0, len, 0, false, 0);
    for (let i = 0; i < segments; i++) {
      const x = a + i * (b - a) / segments, q = a + (i + 1) * (b - a) / segments;
      section(x, bow(x), q, bow(q), true, i);
    }
    frame2(0, 0);
    tint(stone);
    for (let i = 0; i < segments; i++) {
      const x = a + i * (b - a) / segments, q = a + (i + 1) * (b - a) / segments;
      M2.face(
        [x, cap2 - g, -0.07],
        [q, cap2 - g, -0.07],
        [q, cap2 - g, bow(q) + 0.05],
        [x, cap2 - g, bow(x) + 0.05],
        [0, 1, 0],
        [1, 0, 0],
        [0, 0, 1]
      );
    }
    box2(brick, centre2, b - a + 0.01, cap2 - 0.12, roof, -0.04, 0.038);
    if (roof > cap2 + 1.81) for (let i = 0; i < 5; i++)
      windowAt((0.115 + 0.192 * i) * len, cap2 + 0.45, Math.min(1.46, roof - cap2 - 0.77), 1.01);
    for (const x of [a, b]) {
      frame2(x, 0, 0, 1);
      rail(0.37, 0.7, 21.69, 0);
    }
    frame2(0, 0);
    const windowX = door + 2.32 * handed;
    windowAt(windowX, 18.59, 2.41, 1.13);
    for (const x of [door, windowX]) {
      windowAt(x, 21.88, 2.87, 1.24);
      windowAt(x, 26.31, 1.87, 1.14);
    }
    const base = Math.min(floor - 0.15, ground(door, 2.38));
    const count = Math.max(1, Math.round((floor - base) / 0.174));
    const land = 1.09, run = Math.min(1.31, (count - 1) * 0.292);
    const step = run / Math.max(1, count - 1), rise = (floor - base) / count;
    for (let k = 0; k < count; k++) {
      const y = floor - k * rise, z = land + k * step;
      box2(ashlar, door, 2.39, base - 0.51, y - 0.072, k ? z - step - 0.012 : -0.01, z);
      box2(sill, door, 2.456, y - 0.076, y, k ? z - step - 0.01 : -0.01, z + 0.051);
    }
    for (const k of [-1, 1]) {
      const x = door + k * 1.045;
      box2(white, x, 0.364, floor, 21.12, 0.041, 0.214);
      box2(white, x, 0.415, floor, floor + 0.27, 0.57, 0.986, 63);
      box2(white, x, 0.344, floor + 0.27, floor + 0.37, 0.61, 0.95, 63);
      box2(white, x, 0.371, 20.87, 21.04, 0.59, 0.964, 63);
      box2(white, x, 0.446, 21.04, 21.15, 0.55, 1.004, 63);
      tint(white);
      for (let i = 0; i < 14; i++) {
        const vert = (j, y, r) => {
          const t = j * Math.PI / 7, c2 = Math.cos(t), s2 = Math.sin(t);
          return M2.v(x + c2 * r, y - g, 0.777 + s2 * r, c2, 0, s2, j * 0.07, y);
        };
        M2.quad(vert(i, floor + 0.35, 0.148), vert(i + 1, floor + 0.35, 0.148), vert(i + 1, 20.9, 0.119), vert(i, 20.9, 0.119));
      }
      if (run > 0.12) {
        const postZ = land + run - 0.05;
        box2(iron, x, 0.061, base - 0.075, base + rise + 0.91, postZ - 0.03, postZ + 0.03, 63);
        box2(gold, x, 0.076, base + rise + 0.904, base + rise + 0.962, postZ - 0.038, postZ + 0.038, 63);
        m[0] = 7;
        m[1] = 1;
        w[3] = -2;
        const q = (z, y, t) => M2.v(x, y + t - g, z, k, 0, 0, z, t);
        M2.quad(q(0.91, floor, 0), q(postZ, base + rise, 0), q(postZ, base + rise, 0.96), q(0.91, floor, 0.96));
      }
    }
    function knob(x) {
      const profile = [
        [0.045, 0.17],
        [0.045, 0.18],
        [0.039, 0.186],
        [0.023, 0.186],
        [0.015, 0.195],
        [0.015, 0.207],
        [0.027, 0.216],
        [0.033, 0.228],
        [0.033, 0.241],
        [0.028, 0.253],
        [0.016, 0.261],
        [0, 0.264]
      ];
      tint(gold);
      for (let j = 1; j < profile.length; j++) {
        const [r, z] = profile[j - 1], [R4, Z2] = profile[j];
        const at = (i, rad, d) => {
          const a2 = i * Math.PI / 6, c2 = Math.cos(a2), s2 = Math.sin(a2);
          return M2.v(x + c2 * rad, 19.067 + s2 * rad - g, d, c2 * (Z2 - z), s2 * (Z2 - z), r - R4, c2 * rad, s2 * rad);
        };
        for (let i = 0; i < 12; i++) {
          const a2 = at(i, r, z), b2 = at(i + 1, r, z), c2 = at(i + 1, R4, Z2);
          if (!R4) M2.tri(a2, b2, c2);
          else M2.quad(a2, b2, c2, at(i, R4, Z2));
        }
      }
    }
    box2(shadow, door, 1.89, floor, 20.24, 0.046, 0.138);
    box2(panel, door, 1.43, floor, 20.2, 0.128, 0.173);
    function field(x, y, h) {
      const profile = [
        [0, 0.174],
        [7e-3, 0.188],
        [0.013, 0.193],
        [0.021, 0.193],
        [0.028, 0.186],
        [0.032, 0.178],
        [0.036, 0.177],
        [0.055, 0.201]
      ];
      tint(panel);
      for (let j = 1; j < profile.length; j++) {
        const [u2, z] = profile[j - 1], [v2, d] = profile[j];
        for (const [nx, ny] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
          const pt = (side, a2, f) => {
            const X2 = x + (0.275 - a2) * (nx + side * ny), Y = y + 0.5 * h + (0.5 * h - a2) * (ny - side * nx) - g;
            return M2.v(X2, Y, f, nx * (d - z), ny * (d - z), v2 - u2, X2, Y);
          };
          M2.quad(pt(-1, u2, z), pt(1, u2, z), pt(1, v2, d), pt(-1, v2, d));
        }
      }
      box2(panel, x, 0.44, y + 0.055, y + h - 0.055, 0.175, 0.201, 16);
    }
    for (const sign of [-1, 1]) {
      const x = door + 0.346 * sign;
      for (const [y, h] of [[18.19, 0.47], [18.82, 0.42], [19.38, 0.681]]) field(x, y, h);
      knob(door + sign * 0.102);
      box2(white, door + sign * 0.815, 0.145, floor, 20.28, 0.126, 0.241);
    }
    box2(shadow, door, 0.014, floor + 0.04, 20.168, 0.17, 0.18);
    box2(white, door, 1.486, floor - 0.01, floor + 0.039, 0.167, 0.281);
    box2(stone, door, 1.54, floor - 0.015, floor + 0.021, 0.275, 0.355);
    box2(gold, door, 1.434, floor + 0.036, floor + 0.045, 0.182, 0.264);
    box2(white, door, 1.91, 20.169, 20.273, 0.12, 0.313);
    const spring = 20.26 - g, N = 32, R3 = 0.748;
    const ring2 = [
      [R3, 0.166],
      [R3, 0.229],
      [0.764, 0.246],
      [0.803, 0.246],
      [0.816, 0.262],
      [0.846, 0.262],
      [0.861, 0.241],
      [0.891, 0.241],
      [0.891, 0.034]
    ];
    tint(paint(10, [54, 68, 77]), ++pane);
    const hub = M2.v(door, spring, 0.176, 0, 0, 1, 0.5, 0);
    const arc = (i, r, z, radial, front) => {
      const a2 = i * Math.PI / N, c2 = Math.cos(a2), s2 = Math.sin(a2);
      return M2.v(door + c2 * r, spring + s2 * r, z, radial * c2, radial * s2, front, 0.5 + c2 * r / (2 * R3), s2 * r / R3);
    };
    for (let i = 0; i < N; i++) M2.tri(hub, arc(i, R3, 0.176, 0, 1), arc(i + 1, R3, 0.176, 0, 1));
    tint(white);
    for (let k = 1; k < ring2.length; k++) {
      const [r, z] = ring2[k - 1], [r1, z1] = ring2[k];
      const at = (i, radius2, d) => arc(i, radius2, d, z - z1, r1 - r);
      for (let i = 0; i < N; i++) M2.quad(at(i, r, z), at(i + 1, r, z), at(i + 1, r1, z1), at(i, r1, z1));
    }
    for (let j = 1; j < 8; j++) {
      const a2 = j * Math.PI / 8, c2 = Math.cos(a2), s2 = Math.sin(a2);
      const pt = (r, t, d) => [door + c2 * r - s2 * t, spring + s2 * r + c2 * t, d];
      const lo = 0.036, hi = R3 + 2e-3, back = 0.174, front = 0.207, half2 = 0.011;
      M2.face(
        pt(lo, -half2, front),
        pt(hi, -half2, front),
        pt(hi, half2, front),
        pt(lo, half2, front),
        [0, 0, 1],
        [1, 0, 0],
        [0, 1, 0]
      );
      for (const k of [-1, 1]) {
        const t = k * half2;
        M2.face(
          pt(lo, t, back),
          pt(hi, t, back),
          pt(hi, t, front),
          pt(lo, t, front),
          [-k * s2, k * c2, 0],
          [c2, s2, 0],
          [0, 0, 1]
        );
      }
    }
    for (let i = 0; i < N; i += 2) {
      M2.tri(arc(i, 0, 0.22, 0, 1), arc(i, 0.052, 0.22, 0, 1), arc(i + 2, 0.052, 0.22, 0, 1));
      M2.quad(arc(i, 0.052, 0.22, 1, 0), arc(i + 2, 0.052, 0.22, 1, 0), arc(i + 2, 0.052, 0.174, 1, 0), arc(i, 0.052, 0.174, 1, 0));
    }
    box2(sill, door, 2.63, 21.13, 21.443, 0.036, 1.117);
    box2(white, door, 2.73, 21.427, 21.54, 0.035, 1.21);
    box2(iron, door, 2.775, 21.53, 21.617, 0.03, 1.232);
    [M2.ox, M2.oz, M2.ux, M2.uz, M2.vx, M2.vz, M2.M, M2.W] = save;
  }

  // src/cars.js
  var CM = { PAINT: 0, GLASS: 1, DARK: 2, TYRE: 3, HUB: 4, HEAD: 5, TAIL: 6, PLATE: 7, CLAD: 8 };
  var SPEC = [
    {
      // a mid-size sedan
      top: [[-2.31, 0.73], [-2.2, 0.8], [-1.95, 0.86], [-0.92, 0.955], [-0.12, 1.4], [0.28, 1.44], [0.85, 1.42], [1.58, 1.04], [2.18, 1], [2.31, 0.9]],
      belt: [[-2.31, 0.69], [-2.2, 0.76], [-1.95, 0.82], [-0.92, 0.92], [0.28, 0.955], [1.58, 1], [2.18, 0.965], [2.31, 0.87]],
      hw: [[-2.31, 0.72], [-2.2, 0.84], [-1.95, 0.895], [-0.92, 0.91], [1.58, 0.91], [2.18, 0.85], [2.31, 0.74]],
      under: [[-2.31, 0.34], [-2.2, 0.27], [-1.95, 0.2], [1.95, 0.2], [2.18, 0.29], [2.31, 0.4]],
      wheel: { zf: -1.4, zr: 1.36, r: 0.33, x: 0.775, w: 0.23, arch: 0.42 },
      a0: -0.92,
      a1: -0.12,
      c0: 0.85,
      c1: 1.58,
      pillars: [0.4],
      clad: 0
    },
    {
      // a crossover
      top: [[-2.29, 0.8], [-2.19, 0.9], [-1.92, 0.99], [-0.98, 1.09], [-0.24, 1.6], [0.3, 1.665], [1.72, 1.63], [2.13, 1.14], [2.24, 1.06], [2.29, 0.96]],
      belt: [[-2.29, 0.76], [-2.19, 0.86], [-1.92, 0.95], [-0.98, 1.05], [0.3, 1.09], [1.72, 1.13], [2.13, 1.11], [2.24, 1.03], [2.29, 0.93]],
      hw: [[-2.29, 0.75], [-2.19, 0.87], [-1.92, 0.925], [-0.98, 0.935], [1.72, 0.935], [2.13, 0.915], [2.24, 0.86], [2.29, 0.78]],
      under: [[-2.29, 0.42], [-2.19, 0.35], [-1.92, 0.27], [1.92, 0.27], [2.13, 0.33], [2.29, 0.46]],
      wheel: { zf: -1.38, zr: 1.36, r: 0.36, x: 0.8, w: 0.24, arch: 0.455 },
      a0: -0.98,
      a1: -0.24,
      c0: 1.72,
      c1: 2.13,
      pillars: [0.26, 1.06],
      clad: 1
    }
  ];
  var key = (K, z) => {
    if (z <= K[0][0]) return K[0][1];
    for (let i = 1; i < K.length; i++) if (z <= K[i][0]) {
      const a = K[i - 1], b = K[i];
      return a[1] + (b[1] - a[1]) * (z - a[0]) / (b[0] - a[0]);
    }
    return K[K.length - 1][1];
  };
  var mix2 = (a, b, t) => a + (b - a) * t;
  function carMesh(variant = 0, detail = 0) {
    const S = SPEC[variant], W = S.wheel;
    const P2 = [], N = [], M2 = [];
    const tri4 = (a, b, c2, na, nb, nc, m) => {
      P2.push(a[0], a[1], a[2], b[0], b[1], b[2], c2[0], c2[1], c2[2]);
      N.push(na[0], na[1], na[2], nb[0], nb[1], nb[2], nc[0], nc[1], nc[2]);
      M2.push(m, m, m);
    };
    const flat2 = (pts, want, m) => {
      const a = pts[0], b = pts[1], c2 = pts[2];
      let nx = (b[1] - a[1]) * (c2[2] - a[2]) - (b[2] - a[2]) * (c2[1] - a[1]), ny = (b[2] - a[2]) * (c2[0] - a[0]) - (b[0] - a[0]) * (c2[2] - a[2]), nz = (b[0] - a[0]) * (c2[1] - a[1]) - (b[1] - a[1]) * (c2[0] - a[0]);
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l;
      ny /= l;
      nz /= l;
      const back = nx * want[0] + ny * want[1] + nz * want[2] < 0;
      const n = back ? [-nx, -ny, -nz] : [nx, ny, nz];
      for (let i = 1; i < pts.length - 1; i++) back ? tri4(a, pts[i + 1], pts[i], n, n, n, m) : tri4(a, pts[i], pts[i + 1], n, n, n, m);
    };
    const box2 = (x0, x1, y0, y1, z0, z1, m) => {
      flat2([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], [1, 0, 0], m);
      flat2([[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]], [-1, 0, 0], m);
      flat2([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0], m);
      flat2([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], m);
      flat2([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], m);
      flat2([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1], m);
    };
    let zs = [];
    for (const K of [S.top, S.belt, S.hw, S.under]) for (const k of K) zs.push(k[0]);
    const arcs = detail ? [-1, -0.9, -0.71, -0.4, 0, 0.4, 0.71, 0.9, 1] : [-1, -0.66, 0, 0.66, 1];
    for (const zc of [W.zf, W.zr]) for (const t of arcs) zs.push(zc + t * W.arch);
    for (const zp of S.pillars) zs.push(zp - 0.045, zp + 0.045);
    zs.sort((a, b) => a - b);
    let st2 = [];
    for (const z of zs) if (!st2.length || z - st2[st2.length - 1] > 0.025) st2.push(z);
    if (detail) {
      const o = [];
      for (let i = 0; i < st2.length; i++) {
        if (i) {
          const d = st2[i] - st2[i - 1], k = Math.ceil(d / 0.36);
          for (let j = 1; j < k; j++) o.push(st2[i - 1] + d * j / k);
        }
        o.push(st2[i]);
      }
      st2 = o;
    }
    for (const zc of [S.a0, S.c1]) {
      let b = 0;
      for (let i = 1; i < st2.length; i++) if (Math.abs(st2[i] - zc) < Math.abs(st2[b] - zc)) b = i;
      st2.splice(b, 0, st2[b]);
    }
    const cabin = (z) => z <= S.a0 ? 0 : z < S.a1 ? (z - S.a0) / (S.a1 - S.a0) : z <= S.c0 ? 1 : z < S.c1 ? (S.c1 - z) / (S.c1 - S.c0) : 0;
    const KR = 10, RN = 2 * KR - 2;
    const ring2 = (z) => {
      const w = key(S.hw, z), yb = key(S.belt, z), yt = Math.max(key(S.top, z), yb + 0.012), yu = key(S.under, z), g = cabin(z);
      let ya = 0;
      for (const zc of [W.zf, W.zr]) {
        const d = Math.abs(z - zc);
        if (d < W.arch + 1e-6) ya = Math.max(ya, W.r * 0.93 + Math.sqrt(Math.max(W.arch * W.arch - d * d, 0)));
      }
      const ys0 = yu + 0.1, ys = Math.max(ys0, ya), yw = Math.max(yu, ya);
      const ym = Math.max(ys0 + (yb - ys0) * (S.clad ? 0.3 : 0.42), ys + 0.035);
      const x6 = w - mix2(0.15, 0.2, g), y6 = yb + (yt - yb) * mix2(0.5, 0.87, g);
      const x7 = x6 - mix2(0.14, 0.11, g), y7 = yb + (yt - yb) * mix2(0.8, 0.976, g);
      const h = [[0, yu], [w - 0.27, yw], [w - 0.012, ys], [w + 0.01, ym], [w, yb - 0.055], [w - 0.045, yb], [w - 0.045, yb], [x6, y6], [x7, y7], [0, yt]];
      const out = [];
      for (let j = 0; j < KR; j++) out.push([h[j][0], h[j][1], z]);
      for (let j = KR - 2; j >= 1; j--) out.push([-h[j][0], h[j][1], z]);
      return out;
    };
    const G = st2.map(ring2), ns = st2.length;
    const bandMat = (b, zm) => {
      if (b > 8) b = 17 - b;
      if (b <= 1) return CM.DARK;
      if (b === 2) return S.clad ? CM.CLAD : CM.PAINT;
      if (b === 6) {
        if (zm < S.a0 || zm > S.c0) return CM.PAINT;
        for (const zp of S.pillars) if (Math.abs(zm - zp) < 0.045) return CM.DARK;
        return CM.GLASS;
      }
      if (b === 8) return zm > S.a0 && zm < S.a1 || zm > S.c0 && zm < S.c1 ? CM.GLASS : CM.PAINT;
      return CM.PAINT;
    };
    const nrm = G.map((r) => r.map(() => [0, 0, 0]));
    const live = (i, k) => st2[i + 1] - st2[i] > 1e-6 && k !== 5 && k !== 12;
    for (let i = 0; i < ns - 1; i++) for (let k = 0; k < RN; k++) {
      if (!live(i, k)) continue;
      const k1 = (k + 1) % RN, A = G[i][k], B = G[i][k1], C2 = G[i + 1][k1], D2 = G[i + 1][k];
      const ux = C2[0] - A[0], uy = C2[1] - A[1], uz = C2[2] - A[2], vx = D2[0] - B[0], vy = D2[1] - B[1], vz = D2[2] - B[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const q of [nrm[i][k], nrm[i][k1], nrm[i + 1][k1], nrm[i + 1][k]]) {
        q[0] += nx;
        q[1] += ny;
        q[2] += nz;
      }
    }
    for (const r of nrm) for (const q of r) {
      const l = Math.hypot(q[0], q[1], q[2]) || 1;
      q[0] /= l;
      q[1] /= l;
      q[2] /= l;
    }
    for (let i = 0; i < ns; i++) for (const k of [0, KR - 1]) {
      const q = nrm[i][k];
      q[0] = 0;
      const l = Math.hypot(q[1], q[2]) || 1;
      q[1] /= l;
      q[2] /= l;
    }
    for (let i = 0; i < ns - 1; i++) for (let k = 0; k < RN; k++) {
      if (!live(i, k)) continue;
      const k1 = (k + 1) % RN, m = bandMat(k, (st2[i] + st2[i + 1]) / 2);
      tri4(G[i][k], G[i][k1], G[i + 1][k1], nrm[i][k], nrm[i][k1], nrm[i + 1][k1], m);
      tri4(G[i][k], G[i + 1][k1], G[i + 1][k], nrm[i][k], nrm[i + 1][k1], nrm[i + 1][k], m);
    }
    const cap2 = (r, dir) => {
      let cy = 0;
      for (const p of r) cy += p[1];
      cy /= r.length;
      const c2 = [0, cy, r[0][2]];
      for (let k = 0; k < RN; k++) {
        const k1 = (k + 1) % RN;
        if (k === 5 || k === 12) continue;
        flat2([c2, r[k], r[k1]], [0, 0, dir], CM.PAINT);
      }
    };
    cap2(G[0], -1);
    cap2(G[ns - 1], 1);
    const zF = st2[0] - 6e-3, zB = st2[ns - 1] + 6e-3;
    const wF = key(S.hw, st2[0]), bF = key(S.belt, st2[0]), uF = key(S.under, st2[0]);
    const wB = key(S.hw, st2[ns - 1]), bB = key(S.belt, st2[ns - 1]), uB = key(S.under, st2[ns - 1]);
    const panel = (x0, x1, y0, y1, z, dir, m) => flat2([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], [0, 0, dir], m);
    for (const sx of [-1, 1]) panel(sx * 0.5 * wF, sx * (0.95 * wF - 0.02), bF - 0.125, bF - 0.02, zF, -1, CM.HEAD);
    panel(-0.44 * wF, 0.44 * wF, bF - 0.135, bF - 0.035, zF, -1, CM.DARK);
    panel(-0.64 * wF, 0.64 * wF, uF + 0.035, uF + 0.115, zF, -1, CM.DARK);
    if (!detail || variant) for (const sx of [-1, 1]) panel(sx * 0.48 * wB, sx * (0.95 * wB - 0.02), bB - 0.15, bB - 0.03, zB, 1, CM.TAIL);
    const plates = [[-0.155, 0.155, bB - 0.32, bB - 0.165, zB + (detail && !variant ? 0.014 : 0), 1], [-0.155, 0.155, uF + 0.06, uF + 0.215, zF - 0.01, -1]];
    for (const [x0, x1, y0, y1, z, dir] of plates) panel(x0, x1, y0, y1, z, dir, CM.PLATE);
    panel(-0.66 * wB, 0.66 * wB, uB + 0.03, uB + 0.1, zB, 1, CM.DARK);
    {
      const zm = S.a0 + 0.3, wm = key(S.hw, zm), ym = key(S.belt, zm) + 0.03;
      for (const sx of [-1, 1]) {
        const xa = sx * (wm - 0.06), xb = sx * (wm + 0.15);
        box2(Math.min(xa, xb), Math.max(xa, xb), ym, ym + 0.105, zm - 0.04, zm + 0.045, CM.PAINT);
      }
    }
    if (detail && !variant) {
      const rear = (s2, pts, m, z = 0) => flat2(pts.map(([x, y, d = 0]) => [s2 * x, y, zB + d + z]), [s2 * 0.12, 0, 1], m);
      panel(-0.177, 0.177, 0.53, 0.717, zB + 0.01, 1, CM.DARK);
      panel(-0.168, 0.168, 0.539, 0.712, zB + 0.012, 1, CM.HUB);
      panel(-0.62, 0.62, 0.454, 0.473, zB + 6e-3, 1, CM.CLAD);
      panel(-0.58, 0.58, 0.466, 0.475, zB + 8e-3, 1, CM.HUB);
      panel(-0.26, 0.26, 0.761, 0.776, zB + 0.012, 1, CM.HUB);
      panel(-0.056, 0.056, 0.745, 0.804, zB + 0.016, 1, CM.DARK);
      rear(1, [[0, 0.748], [0.043, 0.774], [0, 0.802], [-0.043, 0.774]], CM.HUB, 0.018);
      flat2([[-0.19, 1.061, 1.56], [0.19, 1.061, 1.56], [0.165, 1.093, 1.505], [-0.165, 1.093, 1.505]], [0, 0.5, 1], CM.TAIL);
      for (const s2 of [-1, 1]) {
        rear(s2, [[0.24, 0.79], [0.31, 0.717], [0.688, 0.714], [0.73, 0.86], [0.61, 0.875], [0.25, 0.846]], CM.CLAD);
        rear(s2, [[0.258, 0.798], [0.32, 0.739], [0.675, 0.736], [0.711, 0.852], [0.61, 0.86], [0.26, 0.833]], CM.TAIL, 5e-3);
        rear(s2, [[0.27, 0.809], [0.34, 0.761], [0.65, 0.762], [0.683, 0.825], [0.5, 0.817]], CM.DARK, 8e-3);
        rear(s2, [[0.32, 0.81], [0.37, 0.781], [0.49, 0.78], [0.49, 0.805]], CM.HEAD, 0.011);
        rear(s2, [[0.57, 0.81], [0.65, 0.808], [0.64, 0.782], [0.57, 0.782]], CM.TAIL, 0.012);
        rear(s2, [[0.683, 0.718], [0.754, 0.74, -3e-3], [0.866, 0.815, -0.136], [0.85, 0.935, -0.14], [0.73, 0.865]], CM.TAIL);
        rear(s2, [[0.51, 0.519], [0.676, 0.519], [0.69, 0.55], [0.535, 0.55]], CM.TAIL, 3e-3);
        rear(s2, [[0.22, 0.42], [0.25, 0.365], [0.52, 0.365], [0.55, 0.42]], CM.CLAD, 4e-3);
        rear(s2, [[0.33, 0.375], [0.47, 0.375], [0.483, 0.415], [0.32, 0.415]], CM.HUB, 9e-3);
        rear(s2, [[0.345, 0.382], [0.46, 0.382], [0.47, 0.409], [0.332, 0.409]], CM.DARK, 0.012);
        const bar = (x0, x1, y0, y1, z0, z1, m) => box2(s2 > 0 ? x0 : -x1, s2 > 0 ? x1 : -x0, y0, y1, z0, z1, m);
        bar(0.874, 1.009, 0.97, 1.044, -0.572, -0.566, CM.DARK);
        bar(0.885, 1.002, 0.978, 1.036, -0.565, -0.562, CM.HUB);
        bar(0.907, 0.925, 0.27, 0.304, -0.96, 0.92, CM.CLAD);
        for (const z of [0.18, 1.04]) bar(0.91, 0.939, 0.814, 0.845, z, z + 0.157, CM.HUB);
        for (const [a, b] of [[-0.92, 0.29], [0.29, 1.47]]) {
          const edge = (z, y) => [s2 * (key(S.hw, z) - 0.036), key(S.belt, z) + y, z];
          flat2([edge(a, -0.014), edge(a, 0.012), edge(b, 0.012), edge(b, -0.014)], [s2, 0, 0], CM.HUB);
        }
        for (let j = 0; j < 3; j++) panel(s2 * 0.01, s2 * 0.3, 0.575 + j * 0.032, 0.585 + j * 0.032, zF - 4e-3, -1, CM.HUB);
      }
      for (let i = 0; i < 5; i++) panel(-0.45, 0.45, uF + 0.04 + i * 0.016, uF + 0.045 + i * 0.016, zF - 5e-3, -1, CM.CLAD);
    }
    const wheelStart = M2.length;
    const seg = detail ? 20 : 10, rh = W.r * 0.6;
    for (const sx of [-1, 1]) for (const zc of [W.zf, W.zr]) {
      const xo = sx * (W.x + W.w / 2), xi = sx * (W.x - W.w / 2), xh = xo - sx * 0.014, yc = W.r;
      for (let k = 0; k < seg; k++) {
        const a0 = k / seg * 2 * Math.PI, a1 = (k + 1) / seg * 2 * Math.PI, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
        const o0 = [xo, yc + W.r * s0, zc + W.r * c0], o1 = [xo, yc + W.r * s1, zc + W.r * c1], i0 = [xi, yc + W.r * s0, zc + W.r * c0], i1 = [xi, yc + W.r * s1, zc + W.r * c1];
        const n0 = [0, s0, c0], n1 = [0, s1, c1];
        if (sx > 0) {
          tri4(i0, o0, o1, n0, n0, n1, CM.TYRE);
          tri4(i0, o1, i1, n0, n1, n1, CM.TYRE);
        } else {
          tri4(i0, o1, o0, n0, n1, n0, CM.TYRE);
          tri4(i0, i1, o1, n0, n1, n1, CM.TYRE);
        }
        const h0 = [xo, yc + rh * s0, zc + rh * c0], h12 = [xo, yc + rh * s1, zc + rh * c1];
        flat2([o0, o1, h12, h0], [sx, 0, 0], CM.TYRE);
        const rc = rh * 0.3, spoke = Math.floor(k * 10 / seg) % 2 === 0;
        flat2([[xh, yc, zc], [xh, yc + rc * s0, zc + rc * c0], [xh, yc + rc * s1, zc + rc * c1]], [sx, 0, 0], CM.HUB);
        flat2([[xh, yc + rc * s0, zc + rc * c0], [xh, yc + rh * s0, zc + rh * c0], [xh, yc + rh * s1, zc + rh * c1], [xh, yc + rc * s1, zc + rc * c1]], [sx, 0, 0], spoke ? CM.HUB : CM.DARK);
        flat2([[xi, yc, zc], i0, i1], [-sx, 0, 0], CM.TYRE);
      }
    }
    return { pos: new Float32Array(P2), nor: new Float32Array(N), mat: new Uint8Array(M2), n: M2.length, len: st2[ns - 1] - st2[0], wheel: W, wheelStart, plates };
  }

  // src/district_roofs.js
  function districtPlan(dv, o, nv, ns) {
    const rings = [];
    function ring2(p, n) {
      const xy = [];
      let twice = 0;
      for (let i = 0; i < n; i++, p += 4) xy.push(dv.getInt16(p, true) * 0.025, dv.getInt16(p + 2, true) * 0.025);
      for (let i = 0, j = xy.length - 2; i < xy.length; j = i, i += 2) twice += xy[j] * xy[i + 1] - xy[i] * xy[j + 1];
      if (Math.abs(twice) >= 2) rings.push(xy);
    }
    ring2(o + 16, nv);
    if (!rings.length) return null;
    const nh = dv.getUint8(o + 3);
    if (nh) {
      let p = o + 16 + 4 * nv;
      for (let i = 0; i < ns; i++) p += 10 + 6 * dv.getUint8(p + 9) + (dv.getUint8(p + 8) & 64 ? 2 : 0);
      for (let i = 0; i < nh; i++) {
        const n = dv.getUint8(p++);
        ring2(p, n);
        p += 4 * n;
      }
    }
    return rings;
  }
  function inside(plan, x, y) {
    let hit = false;
    for (const r of plan) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      if (r[i + 1] > y !== r[j + 1] > y && x < r[i] + (r[j] - r[i]) * (y - r[i + 1]) / (r[j + 1] - r[i + 1])) hit = !hit;
    }
    return hit;
  }
  function roofExtrema(plan, planes, x0, y0, x1, y1, c2, s2) {
    let low = Infinity, peak2 = -Infinity, left, right, near, far;
    let xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity;
    const p = planes.slice();
    for (let i = 0; i < p.length; i += 3) {
      p[i] = c2 * planes[i] + s2 * planes[i + 1];
      p[i + 1] = c2 * planes[i + 1] - s2 * planes[i];
    }
    function visit(x, y, boundary) {
      if (x < x0 - 1e-7 || x > x1 + 1e-7 || y < y0 - 1e-7 || y > y1 + 1e-7) return;
      if (!boundary && plan && !inside(plan, c2 * x - s2 * y, s2 * x + c2 * y)) return;
      xmin = Math.min(xmin, x);
      xmax = Math.max(xmax, x);
      ymin = Math.min(ymin, y);
      ymax = Math.max(ymax, y);
      let h = Infinity;
      for (let i = 0; i < p.length; i += 3) h = Math.min(h, p[i] * x + p[i + 1] * y + p[i + 2]);
      low = Math.min(low, h);
      if (h > peak2 + 1e-6) {
        left = right = x;
        near = far = y;
      } else if (h >= peak2 - 1e-6) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        near = Math.min(near, y);
        far = Math.max(far, y);
      }
      peak2 = Math.max(peak2, h);
    }
    function edge(x, y, u, v, boundary) {
      let a = 0, b = 1;
      const dx = u - x, dy = v - y;
      if (boundary) {
        if (Math.max(x, u) < x0 || Math.min(x, u) > x1 || Math.max(y, v) < y0 || Math.min(y, v) > y1) return;
        if (dx) {
          a = Math.max(a, ((dx > 0 ? x0 : x1) - x) / dx);
          b = Math.min(b, ((dx > 0 ? x1 : x0) - x) / dx);
        }
        if (dy) {
          a = Math.max(a, ((dy > 0 ? y0 : y1) - y) / dy);
          b = Math.min(b, ((dy > 0 ? y1 : y0) - y) / dy);
        }
        if (b < a) return;
      }
      visit(x + a * dx, y + a * dy, boundary);
      visit(x + b * dx, y + b * dy, boundary);
      for (let i = 0; i < p.length; i += 3) for (let j = 0; j < i; j += 3) {
        const A = p[i] - p[j], B = p[i + 1] - p[j + 1], den = A * dx + B * dy;
        if (Math.abs(den) < 1e-10) continue;
        const t = (p[j + 2] - p[i + 2] - A * x - B * y) / den;
        if (t > a && t < b) visit(x + t * dx, y + t * dy, boundary);
      }
    }
    edge(x0, y0, x1, y0, false);
    edge(x1, y0, x1, y1, false);
    edge(x1, y1, x0, y1, false);
    edge(x0, y1, x0, y0, false);
    if (plan) for (const r of plan) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2)
      edge(c2 * r[j] + s2 * r[j + 1], c2 * r[j + 1] - s2 * r[j], c2 * r[i] + s2 * r[i + 1], c2 * r[i + 1] - s2 * r[i], true);
    for (let i = 6; i < p.length; i += 3) for (let j = 3; j < i; j += 3) for (let k = 0; k < j; k += 3) {
      const a = p[i] - p[j], b = p[i + 1] - p[j + 1], z = p[j + 2] - p[i + 2];
      const d = p[i] - p[k], e = p[i + 1] - p[k + 1], f = p[k + 2] - p[i + 2];
      const det = a * e - b * d;
      if (Math.abs(det) > 1e-10) visit((e * z - b * f) / det, (a * f - d * z) / det, false);
    }
    if (!Number.isFinite(peak2)) return null;
    const turn = Math.max(right - left, far - near) > 0.15 ? Number(right - left > far - near) : null;
    return { low, peak: peak2, turn, xmin, xmax, ymin, ymax };
  }
  function supportedSection(fit, x0, y0, x1, y1) {
    if (!fit) return null;
    const l = fit.xmin > x0 + 0.1 ? fit.xmin : x0, r = fit.xmax < x1 - 0.1 ? fit.xmax : x1;
    const b = fit.ymin > y0 + 0.1 ? fit.ymin : y0, t = fit.ymax < y1 - 0.1 ? fit.ymax : y1;
    if (l === x0 && r === x1 && b === y0 && t === y1 || r - l < 0.8 || t - b < 0.8) return null;
    return [(l + r) / 2, (b + t) / 2, r - l, t - b];
  }
  function flatWings(plan, x0, y0, x1, y1) {
    if (!plan || plan.length === 1 && plan[0].length < 12 || plan.length > 6) return null;
    const xs = [x0, x1], edges = [];
    for (const [k, r] of plan.entries()) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      const x = r[i], y = r[i + 1], u = r[j], v = r[j + 1];
      if (x === u) continue;
      if (y !== v || edges.length > 64) return null;
      if (x > x0 && x < x1) xs.push(x);
      if (u > x0 && u < x1) xs.push(u);
      edges.push([Math.min(x, u), Math.max(x, u), y, 1 << k]);
    }
    xs.sort((a, b) => a - b);
    const parts = [];
    for (let i = 1; i < xs.length; i++) {
      const a = xs[i - 1], b = xs[i], x = (a + b) * 0.5;
      if (a === b) continue;
      const crossings2 = edges.filter(([lo, hi]) => lo < x && x < hi).sort((a2, b2) => a2[2] - b2[2]);
      let active = 0, start = null;
      for (let j = 0; j < crossings2.length; ) {
        const y = crossings2[j][2];
        while (j < crossings2.length && crossings2[j][2] === y) active ^= crossings2[j++][3];
        if (active === 1) {
          if (start === null) start = y;
          continue;
        }
        if (start === null) continue;
        const l = Math.max(start, y0), h = Math.min(y, y1);
        start = null;
        if (l >= h) continue;
        const prev = parts.find((q) => q[2] === a && q[1] === l && q[3] === h);
        if (prev) prev[2] = b;
        else if (parts.length < 12) parts.push([a, l, b, h]);
        else return null;
      }
      if (active) return null;
    }
    return parts.length && parts.every((p) => p[2] - p[0] >= 0.8 && p[3] - p[1] >= 0.8) ? parts : null;
  }
  function splitFlatWing(ring2, c2, s2, u, v, w, d) {
    const n = ring2.length / 2;
    if (n < 5 || n > 40 || w < 4 || d < 4) return null;
    const x = [], y = [];
    for (let i = 0; i < ring2.length; i += 2) {
      x.push(c2 * ring2[i] + s2 * ring2[i + 1] - u);
      y.push(c2 * ring2[i + 1] - s2 * ring2[i] - v);
    }
    let gain = Math.max(24, 0.09 * w * d), result = null;
    for (let axis = 0; axis < 2; axis++) {
      const a = axis ? y : x, b = axis ? x : y, half2 = (axis ? d : w) / 2, span = (axis ? w : d) / 2;
      for (let k = 0; k <= n; k++) {
        const cut = k === n ? 0 : a[k];
        if (Math.abs(cut) > half2 - 2) continue;
        let lo = Infinity, hi = -Infinity, lo2 = Infinity, hi2 = -Infinity;
        for (let i = 0, j = n - 1; i < n; j = i++) {
          if (a[i] < cut) {
            lo = Math.min(lo, b[i]);
            hi = Math.max(hi, b[i]);
          }
          if (a[i] > cut) {
            lo2 = Math.min(lo2, b[i]);
            hi2 = Math.max(hi2, b[i]);
          }
          if (a[i] !== a[j] && cut >= Math.min(a[i], a[j]) && cut <= Math.max(a[i], a[j])) {
            const r = b[i] + (b[j] - b[i]) * ((cut - a[i]) / (a[j] - a[i]));
            if (a[i] < cut || a[j] < cut) {
              lo = Math.min(lo, r);
              hi = Math.max(hi, r);
            }
            if (a[i] > cut || a[j] > cut) {
              lo2 = Math.min(lo2, r);
              hi2 = Math.max(hi2, r);
            }
          }
        }
        lo = Math.max(-span, lo - 0.025);
        hi = Math.min(span, hi + 0.025);
        lo2 = Math.max(-span, lo2 - 0.025);
        hi2 = Math.min(span, hi2 + 0.025);
        if (hi - lo < 2 || hi2 - lo2 < 2 || Math.min(hi, hi2) - Math.max(lo, lo2) < 1) continue;
        const saved = w * d - (cut + half2) * (hi - lo) - (half2 - cut) * (hi2 - lo2);
        if (saved <= gain) continue;
        gain = saved;
        const box2 = (i, j, l, h) => axis ? [u + (l + h) / 2, v + (i + j) / 2, h - l, j - i] : [u + (i + j) / 2, v + (l + h) / 2, j - i, h - l];
        result = [box2(-half2, cut, lo, hi), box2(cut, half2, lo2, hi2)];
      }
    }
    return result;
  }
  function refinedFlatWings(plan, c2, s2, u, v, w, d) {
    const previous = splitFlatWing(plan[0], c2, s2, u, v, w, d);
    if (plan.length === 1 && plan[0].length < 10 || plan.reduce((n, r) => n + r.length, 0) > 128) return previous;
    const parts = previous || [[u, v, w, d]];
    const rings = plan.map((r) => r.map((x, i) => i % 2 ? c2 * x - s2 * r[i - 1] : c2 * x + s2 * r[i + 1]));
    let best = 0, replacement = null;
    for (const part2 of parts) {
      const [x, y, width, depth2] = part2;
      if (width * depth2 < 180 || Math.min(width, depth2) < 6) continue;
      for (let axis = 0; axis < 2; axis++) {
        const a = part2[axis], b = part2[1 - axis], da = part2[2 + axis] / 2, db = part2[3 - axis] / 2;
        const left = a - da, right = a + da, bottom = b - db, top = b + db;
        const cuts2 = [left, right], edges = [];
        for (const r of rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
          const x0 = r[i + axis], y0 = r[i + 1 - axis], x1 = r[j + axis], y1 = r[j + 1 - axis];
          if (Math.max(x0, x1) <= left || Math.min(x0, x1) >= right || Math.max(y0, y1) <= bottom || Math.min(y0, y1) >= top) continue;
          if (x0 > left && x0 < right) cuts2.push(x0);
          if (x1 > left && x1 < right) cuts2.push(x1);
          edges.push(x0 < x1 ? [x0, y0, x1, y1] : [x1, y1, x0, y0]);
        }
        cuts2.sort((l, r) => l - r);
        for (let i = 1; i < cuts2.length; i++) {
          const l = cuts2[i - 1], r = cuts2[i];
          if (r - l < 3 || l > left && l - left < 2 || r < right && right - r < 2) continue;
          const spans2 = [];
          for (const [x0, y0, x1, y1] of edges) {
            if (x0 >= r || x1 <= l) continue;
            const slope = (y1 - y0) / (x1 - x0);
            const p = y0 + (l - x0) * slope, q = y1 + (r - x1) * slope;
            spans2.push([Math.min(p, q) - 0.025, Math.max(p, q) + 0.025]);
          }
          spans2.sort((p, q) => p[0] - q[0]);
          let lo = bottom;
          for (let k = 0; k <= spans2.length; k++) {
            if (lo >= top) break;
            const hi = k === spans2.length ? top : Math.min(top, spans2[k][0]);
            const area = (r - l) * (hi - lo);
            const count = +(l > left) + (r < right) + (lo > bottom) + (hi < top);
            if (hi - lo >= 3 && count >= 2 && area > Math.max(24, 0.04 * width * depth2, best) * (count - 1) && (lo === bottom || lo - bottom >= 2) && (hi === top || top - hi >= 2)) {
              const p = (l + r) / 2, q = (lo + hi) / 2;
              if (!inside([rings[0]], axis ? q : p, axis ? p : q) || rings.some((ring2, k2) => k2 && inside([ring2], axis ? q : p, axis ? p : q))) {
                let add = function(i2, j, m, n) {
                  if (i2 < j && m < n) out.push(axis ? [(m + n) / 2, (i2 + j) / 2, n - m, j - i2] : [(i2 + j) / 2, (m + n) / 2, j - i2, n - m]);
                };
                const out = parts.filter((t) => t !== part2);
                add(left, l, bottom, top);
                add(r, right, bottom, top);
                add(l, r, bottom, lo);
                add(l, r, hi, top);
                replacement = out;
                best = area / (count - 1);
              }
            }
            if (k < spans2.length) lo = Math.max(lo, spans2[k][1]);
          }
        }
      }
    }
    return replacement || previous;
  }

  // src/yard_access.js
  function garageAprons(wall3, front, others) {
    const [u, v, , , nu, nv] = wall3, aprons = [];
    function add(w, doors) {
      const [x, y, , , nx, ny, length] = w;
      const cos2 = nx * nu + ny * nv, sin2 = ny * nu - nx * nv;
      if (cos2 < 0.985) return;
      for (const [offset, double] of doors) {
        const half2 = double ? 2.6 : 1.35;
        if (Math.min(offset, length - offset) < half2 - 0.28) continue;
        const a = (y - v) * nu - (x - u) * nv + offset * cos2;
        const o = (x - u) * nu + (y - v) * nv - offset * sin2;
        aprons.push({ a, width: 2 * half2 * cos2, start: o + 0.04, skew: -sin2 * half2 });
      }
    }
    if (front) add(wall3, front);
    if (others) for (const { wall: w, gar } of others) add(w, gar);
    return aprons.sort((a, b) => b.width - a.width);
  }
  function cuts(x, y, X, Y, half2, start, end) {
    if (Math.max(x, X) < -half2 || Math.min(x, X) > half2 || Math.min(y, Y) > end || Math.max(y, Y) < start) return false;
    if (x === X || y === Y) return true;
    const p = (-half2 - x) / (X - x), q = (half2 - x) / (X - x);
    const r = (start - y) / (Y - y), s2 = (end - y) / (Y - y);
    return Math.max(0, Math.min(p, q), Math.min(r, s2)) <= Math.min(1, Math.max(p, q), Math.max(r, s2));
  }
  var grids = /* @__PURE__ */ new WeakMap();
  var cell = (x) => Math.floor(x / 48);
  function barrierGrid(f) {
    if (grids.has(f)) return grids.get(f);
    const grid = /* @__PURE__ */ new Map();
    for (let g = 0; g < f.nB; g++) {
      const end = f.bStart[g] + f.bCount[g];
      const radius = f.bKind[g] === 1 ? 0.06 : f.bKind[g] === 2 ? 0.5 : 0.35;
      for (let j = f.bStart[g] + 1; j < end; j++) {
        const x = cell(f.bx[j - 1]), X = cell(f.bx[j]), y = cell(f.by[j - 1]), Y = cell(f.by[j]);
        for (let i = Math.min(x, X); i <= Math.max(x, X); i++) for (let k = Math.min(y, Y); k <= Math.max(y, Y); k++) {
          const key2 = i * 65536 + k;
          let bin = grid.get(key2);
          if (!bin) grid.set(key2, bin = []);
          bin.push(j, radius);
        }
      }
    }
    grids.set(f, grid);
    return grid;
  }
  function obstructed(env, wall3, outline, u, v, half2, start, end) {
    const nu = wall3[4], nv = wall3[5];
    if (outline) {
      for (let i = 0, j = outline.length - 3; i < outline.length; j = i, i += 3) {
        const x2 = outline[i] - u, y2 = outline[i + 1] - v, X = outline[j] - u, Y = outline[j + 1] - v;
        if (cuts(y2 * nu - x2 * nv, x2 * nu + y2 * nv, Y * nu - X * nv, X * nu + Y * nv, half2 - 0.06, start + 0.04, end)) return true;
      }
    }
    const f = env.reg?.feat;
    if (!f?.nB) return false;
    const grid = barrierGrid(f);
    const x = env.mx - env.reg.x0 + env.ca * u - env.sa * v, y = env.my - env.reg.y0 + env.sa * u + env.ca * v;
    const nx = env.ca * nu - env.sa * nv, ny = env.sa * nu + env.ca * nv;
    const x0 = x + nx * start, x1 = x + nx * end, y0 = y + ny * start, y1 = y + ny * end, pad = half2 + 0.55;
    for (let i = cell(Math.min(x0, x1) - pad); i <= cell(Math.max(x0, x1) + pad); i++) {
      for (let j = cell(Math.min(y0, y1) - pad); j <= cell(Math.max(y0, y1) + pad); j++) {
        const bin = grid.get(i * 65536 + j);
        if (!bin) continue;
        for (let k = 0; k < bin.length; k += 2) {
          const p = bin[k], r = bin[k + 1];
          const a = f.bx[p - 1] - x, b = f.by[p - 1] - y, A = f.bx[p] - x, B = f.by[p] - y;
          if (cuts(b * nx - a * ny, a * nx + b * ny, B * nx - A * ny, A * nx + B * ny, half2 + r, start - r, end + r)) return true;
        }
      }
    }
    return false;
  }
  function yardPath(env, wall3, at, outline, a, width, start, road, skew = 0) {
    const half2 = width / 2, nu = wall3[4], nv = wall3[5];
    const edge = (sign) => {
      const origin = start + sign * skew + 0.1;
      const [u2, v2] = at(a + sign * half2, origin);
      const d = env.roadEdge(u2, v2, nu, nv, Math.min(52, road - origin + width + 1), true);
      return d > 0 ? origin + d : NaN;
    };
    const l = edge(-1), r = edge(1);
    if (!Number.isFinite(l + r) || Math.abs(l - r) > width * 1.25 || Math.abs((l + r) * 0.5 - road) > 0.65) return null;
    const back = env.back(...at(a, road - 0.25));
    const raised = back > 0.25, setback = raised ? back * Math.hypot(1, (l - r) / width) - 0.15 : 0.025;
    const left = l - setback, right = r - setback, first = start + Math.abs(skew);
    const last = Math.min(left, right), far = Math.max(left, right);
    if (last - first < 0.18) return null;
    const [u, v] = at(a, 0);
    if (obstructed(env, wall3, outline, u, v, half2, first, far)) return null;
    const count = Math.ceil((last - first) / 1.8);
    const rows = [];
    for (let i = 0; i <= count; i++) {
      const o = first + (last - first) * i / count;
      const lo = !i ? start - skew : i === count ? left : o;
      const ro = !i ? start + skew : i === count ? right : o;
      const L2 = at(a - half2, lo), R3 = at(a + half2, ro);
      if (env.occupied(...L2) || env.occupied(...R3) || env.occupied(...at(a, (lo + ro) * 0.5))) return null;
      const lift = i === count ? raised ? 0.12 : 0.012 : 0.06;
      const yl = env.groundAt(...L2) + lift, yr = env.groundAt(...R3) + lift;
      if (!Number.isFinite(yl + yr) || Math.abs(yl - yr) > 0.18 + 0.32 * Math.hypot(width, ro - lo)) return null;
      if (i) {
        const prev = rows[i - 1];
        if (Math.abs(yl - prev.yl) > 0.18 + 0.32 * (lo - prev.lo) || Math.abs(yr - prev.yr) > 0.18 + 0.32 * (ro - prev.ro)) return null;
      }
      rows.push({ lo, ro, yl, yr });
    }
    return { a, width, rows, first, last, road };
  }
  function deckAt(path, x, o) {
    const t = x / path.width + 0.5, rows = path.rows;
    for (let i = 1; i < rows.length; i++) {
      const p = rows[i - 1], q = rows[i];
      if (o > q.lo * (1 - t) + q.ro * t) continue;
      const diag = p.lo * (1 - t) + q.ro * t;
      const y = p.yl * (1 - t) + q.yr * t;
      return y + (o - diag) * (o < diag ? (q.yr - p.yr) / (q.ro - p.ro) : (q.yl - p.yl) / (q.lo - p.lo));
    }
    return NaN;
  }
  function parkingPose(path, seed) {
    const room = path.last - path.first - 5.3;
    if (room < 0) return null;
    const o = path.first + 2.65 + seed * Math.min(6, room);
    const l = deckAt(path, -0.79, o - 1.38), r = deckAt(path, 0.79, o - 1.38);
    const L2 = deckAt(path, -0.79, o + 1.38), R3 = deckAt(path, 0.79, o + 1.38);
    const cross = (r - l + R3 - L2) / 3.16, rise = (L2 - l + R3 - r) / 5.52;
    if (!Number.isFinite(cross + rise) || Math.abs(cross) > 0.14 || Math.abs(rise) > 0.24 || Math.abs(l + R3 - r - L2) > 0.125) return null;
    const y = (l + r + L2 + R3) / 4;
    for (const x of [-0.8, 0.8]) for (const z of [-2.31, 0, 2.31]) {
      if (deckAt(path, x, o + z) > y + x * cross + z * rise + 0.105) return null;
    }
    return { o, y: y - 0.016, cross, rise };
  }

  // src/front_extension.js
  function terminalWings(edges, W) {
    const n = edges.length, result = [];
    if (n < 6 || W < 3 || W > 60) return result;
    const eps = 0.08, angle = Math.cos(25 * Math.PI / 180);
    const next = (i, k) => edges[(i + k + n) % n];
    const front = (e) => e.s1 - e.s0 > e.len * angle && e.len > 0.05;
    if (edges.some((e) => {
      const p = next(e.i, 1);
      return Math.abs(e.s1 - p.s0) > 1e-6 || Math.abs(e.d1 - p.d0) > 1e-6;
    })) return result;
    const outer = edges.filter(front);
    const left = outer.filter((e) => Math.abs(e.s0) < eps), right = outer.filter((e) => Math.abs(W - e.s1) < eps);
    if (!left.length || !right.length) return result;
    for (const [ends, step] of [[left, 1], [right, -1]]) {
      if (ends.length !== 1) continue;
      const run = [ends[0]];
      while (run.length < n && front(next(run.at(-1).i, step))) run.push(next(run.at(-1).i, step));
      if (run.length > n - 2) continue;
      const turn = next(run.at(-1).i, step), anchor = next(turn.i, step);
      if (step < 0) run.reverse();
      const { s0, d0 } = run[0], { s1, d1 } = run.at(-1);
      const span = s1 - s0, depth2 = Math.max(Math.abs(d0), Math.abs(d1));
      if (s0 < -eps || s1 > W + eps || d0 * d1 <= 0) continue;
      const z = (x) => d0 + (d1 - d0) * (x - s0) / span;
      if (run.some((e) => Math.abs(e.d0 - z(e.s0)) > eps)) continue;
      if (!front(anchor) || anchor.len < 1.2 || Math.max(Math.abs(anchor.d0), Math.abs(anchor.d1)) > eps || anchor.s0 < -eps || anchor.s1 > W + eps || turn.len <= 0) continue;
      const side = next(ends[0].i, -step);
      const bounded = edges.every((e) => e.s0 >= -eps && e.s0 <= W + eps);
      const outerEnd = bounded && (step > 0 ? side.d0 < d0 - eps : side.d1 < d1 - eps);
      if (depth2 >= span || Math.abs(turn.s1 - turn.s0) > eps) {
        const opposite = step > 0 ? right : left;
        if (!outerEnd || opposite.length !== 1 || opposite[0] !== anchor || outer.length !== run.length + 1 || edges.some((e) => e.d0 > eps) || Math.abs(d0 - d1) > eps || d0 >= -eps || d1 >= -eps || anchor.len <= Math.max(turn.len, span) + eps || turn.s1 - turn.s0 < -eps || Math.abs(turn.d1 - turn.d0) <= turn.len * angle) continue;
      }
      if (edges.some((p) => {
        if (run.includes(p) || Math.max(p.s0, p.s1) <= s0 + eps || Math.min(p.s0, p.s1) >= s1 - eps) return false;
        if (front(p)) return true;
        return p.d0 >= z(p.s0) - eps || p.d1 >= z(p.s1) - eps;
      })) continue;
      for (const e of run) if (!e.inside && e.len >= 1.2)
        result.push({ ...e, left: s0, right: s1, outerEnd: outerEnd ? step : 0 });
    }
    return result;
  }
  function wingPosition(e, W, q, half2) {
    const scale = e.len / (e.s1 - e.s0), x = (q * W - e.s0) * scale;
    const guard = half2 + Math.max(0.05, e.len / 500);
    if (Math.min(x, e.len - x) < guard) return null;
    const buffer = W * 0.1 + guard / scale;
    if (e.outerEnd !== 1 && q * W - e.left < buffer) return null;
    if (e.outerEnd !== -1 && e.right - q * W < buffer) return null;
    return x;
  }
  function recessedEnds(edges, W) {
    const n = edges.length, result = [], eps = 0.08, cos2 = Math.cos(25 * Math.PI / 180);
    if (n < 6 || W < 3 || W > 60) return result;
    const at = (i, k) => edges[(i + k + n) % n];
    for (const e of edges) {
      const p = at(e.i, 1);
      if (e.len < 0.01 || Math.abs(e.s1 - p.s0) > 1e-6 || Math.abs(e.d1 - p.d0) > 1e-6 || e.s0 < -eps || e.s0 > W + eps) return result;
    }
    const fronts = edges.filter((e) => e.s1 - e.s0 > e.len * cos2 && e.len > 0.05);
    const left = fronts.filter((e) => Math.abs(e.s0) < eps), right = fronts.filter((e) => Math.abs(W - e.s1) < eps);
    if (left.length !== 1 || right.length !== 1 || left[0] === right[0]) return result;
    for (const [e, step] of [[left[0], 1], [right[0], -1]]) {
      if (e.inside || e.len < 1.2 || Math.max(e.d0, e.d1) > -eps) continue;
      const side = at(e.i, -step), turn = at(e.i, step), main = at(e.i, 2 * step);
      if ((step === 1 ? side.d0 >= e.d0 - eps : side.d1 >= e.d1 - eps) || !fronts.includes(main) || Math.max(Math.abs(main.d0), Math.abs(main.d1)) > eps || main.len < 1.2 || turn.s1 - turn.s0 < -eps || Math.abs(turn.d0 - turn.d1) < cos2 * turn.len) continue;
      if (Math.max(-e.d0, -e.d1) >= Math.max(e.len, main.len) - eps || turn.len >= Math.max(e.len, main.len) - eps) continue;
      if (edges.some((p) => {
        if (p === e || Math.max(p.s0, p.s1) <= e.s0 + eps || Math.min(p.s0, p.s1) >= e.s1 - eps) return false;
        return fronts.includes(p) || Math.max(p.d0, p.d1) >= Math.min(e.d0, e.d1) - eps;
      })) continue;
      result.push(e);
    }
    return result;
  }
  function uniqueRecessPosition(edges, e, W, q, half2) {
    const s2 = q * W, span = e.s1 - e.s0, x = (s2 - e.s0) * e.len / span;
    const pad = Math.max(0.05, e.len / 500);
    if (Math.min(x, e.len - x) < half2 + pad) return null;
    const uncertainty = 0.102 * W + 0.08;
    for (const p of edges) {
      if (p === e || p.s1 <= p.s0) continue;
      const along2 = (p.s1 - p.s0) / p.len;
      const n = edges.length;
      const joins = (k) => {
        const t = edges[(p.i + n + k) % n];
        return t.s1 > t.s0 && ((p.s1 - p.s0) * (t.s1 - t.s0) + (p.d1 - p.d0) * (t.d1 - t.d0)) / (t.len * p.len) > 0.99;
      };
      const inset2 = along2 > 0.96 && p.len >= 2 * half2 && !joins(1) && !joins(-1) ? half2 * along2 : 0;
      if (p.s1 - inset2 >= s2 - uncertainty && p.s0 + inset2 <= s2 + uncertainty) return null;
    }
    return x;
  }

  // src/houses.js
  var CLS = { HOUSE: 0, CAPE: 1, RANCH: 2, TRIPLE: 3, GARAGE: 4, BARN: 5, APART: 6, COMM: 7, INDUS: 8, CHURCH: 9, CIVIC: 10, TOWER: 11, CANOPY: 12, RETAIL: 13, ROW: 14, MULTI: 15 };
  var ROOF4 = { FLAT: 0, GABLE: 1, HIP: 2, GAMBREL: 3 };
  var MAT = {
    WALL: 0,
    ROOF: 1,
    TRIM: 2,
    FLATROOF: 3,
    BRICK: 4,
    CONCRETE: 5,
    DECK: 6,
    RAIL: 7,
    METAL: 8,
    GLASSBOX: 9,
    ASPHALT: 10,
    CAR: 11,
    CARDARK: 12,
    CARGLASS: 13,
    CARPALE: 14,
    CARTAIL: 15,
    ROADWAY: 16,
    TRACK: 17,
    TUNROAD: 18,
    TUNWALL: 19,
    // the engineered coast (coast.js): seawalls of poured concrete, of granite blocks, of timber, of steel sheet piling;
    // armour stone (revetments, groins, jetties, breakwaters); a pier's deck planks; piles
    SEACONC: 20,
    SEASTONE: 21,
    TIMBER: 22,
    SHEETPILE: 23,
    ARMOR: 24,
    PLANKS: 25,
    PILE: 26,
    // water falling over a dam's spillway (dams.js); a solar panel (solar.js); a church's steeple (steeples.js)
    FALLS: 27,
    SOLAR: 28,
    STEEPLE: 29,
    // a shop's sign (shopSigns, HOUSE_FS); a shrub planted along a home's front (site, HOUSE_FS)
    SIGN: 30,
    SHRUB: 31,
    MULCH: 32,
    // a front fence's panel and its posts (site, fence; HOUSE_FS)
    FENCE: 33,
    FENCEPOST: 34,
    // a window air conditioner, a satellite dish, a trash or recycling cart (windowACs, dishes, carts; HOUSE_FS)
    AC: 35,
    DISH: 36,
    CART: 37,
    // a shop's awning (awnings; HOUSE_FS)
    AWNING: 38,
    CIVIC_DETAIL: 39
  };
  var FLOOR = [2.75, 2.6, 2.7, 3, 2.6, 5, 3, 3.7, 7, 8, 3.9, 3.9, 4.6, 6, 3.1, 2.8];
  var FOUND2 = [0.5, 0.45, 0.35, 0.6, 0.1, 0.2, 0.4, 0.2, 0.15, 0.6, 0.5, 0.3, 0, 0.15, 0.7, 0.6];
  var KNEE = [0, 0.7, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.6];
  var PITCH = [0.62, 0.95, 0.38, 0.22, 0.5, 0.75, 0, 0.55, 0.25, 1.15, 0.45, 0, 0, 0, 0.5, 0.68];
  var BREC = 12;
  var plainRec = false;
  var h1 = (a, b) => {
    let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) | 0;
    h = Math.imul(h ^ h >>> 13, 1274126177);
    return ((h ^ h >>> 16) >>> 0) / 4294967296;
  };
  function cellBuildings(reg, cx, cy) {
    if (!reg || !reg.nBld || cx < 0 || cy < 0 || cx >= reg.cells || cy >= reg.cells) return null;
    const c2 = cy * reg.cells + cx, a = reg.bCell[c2], n = reg.bCell[c2 + 1] - a;
    if (n <= 0) return null;
    const out = new Float32Array(n * 16), b = reg.b;
    for (let i = 0; i < n; i++) {
      const o = (a + i) * BREC, k = i * 16;
      out[k] = reg.x0 + (b[o] | b[o + 1] << 8) * 0.2;
      out[k + 1] = reg.y0 + (b[o + 2] | b[o + 3] << 8) * 0.2;
      const wq = b[o + 4] / 16, dq = b[o + 5] / 16, hq = b[o + 7] / 16;
      out[k + 2] = wq * wq;
      out[k + 3] = dq * dq;
      out[k + 4] = b[o + 6] / 256 * Math.PI;
      out[k + 5] = hq * hq;
      const cb = b[o + 8], lb = b[o + 9];
      out[k + 6] = cb & 15;
      out[k + 7] = cb >> 4 & 3;
      out[k + 8] = cb >> 6 & 3;
      out[k + 9] = lb & 63;
      out[k + 10] = lb >> 6 & 1;
      out[k + 11] = lb >> 7 & 1;
      out[k + 12] = b[o + 10] & 7;
      out[k + 13] = b[o + 11];
      out[k + 14] = a + i;
      out[k + 15] = reg.roof ? reg.roof[a + i] : 0;
    }
    return out;
  }
  var Mesh = class {
    constructor() {
      this.n = 0;
      this.cap = 8192;
      this.ni = 0;
      this.icap = 16384;
      this.pos = new Float32Array(this.cap * 3);
      this.nor = new Int8Array(this.cap * 4);
      this.uv = new Float32Array(this.cap * 2);
      this.w = new Float32Array(this.cap * 4);
      this.m = new Uint8Array(this.cap * 4);
      this.c = new Float32Array(this.cap * 3);
      this.k = new Uint8Array(this.cap * 4);
      this.j = new Uint8Array(this.cap * 4);
      this.t = new Uint16Array(this.cap * 4);
      this.rows = [];
      this.dd = new Uint16Array(this.cap * 4);
      this.idx = new Uint32Array(this.icap);
      this.W = [0, 0, 0, -1];
      this.M = [0, 0, 0, 0];
      this.C = [0, 0, 0];
      this.K = [0, 0, 0, 0];
      this.J = [0, 0, 0, 0];
      this.T = [0, 0, 0, 0];
      this.anyLay = false;
      this.L = new Uint32Array(16);
      this.packs = 0;
      this.D = [0, 0, 0, 0];
      this.ox = 0;
      this.oy = 0;
      this.oz = 0;
      this.ux = 1;
      this.uz = 0;
      this.vx = 0;
      this.vz = 1;
    }
    grow() {
      const g = (a, k) => {
        const b = new a.constructor(this.cap * 2 * k);
        b.set(a);
        return b;
      };
      this.pos = g(this.pos, 3);
      this.nor = g(this.nor, 4);
      this.uv = g(this.uv, 2);
      this.w = g(this.w, 4);
      this.m = g(this.m, 4);
      this.c = g(this.c, 3);
      this.k = g(this.k, 4);
      this.j = g(this.j, 4);
      this.t = g(this.t, 4);
      this.dd = g(this.dd, 4);
      for (let k = 0; k < this.rows.length; k++) this.rows[k] = g(this.rows[k], 4);
      this.cap *= 2;
    }
    // Most tiles need no window stream. Each additional group of three
    // columns only costs memory on a tile with a wider measured row.
    layoutStream() {
      if (!this.anyLay) return null;
      const n = this.n * 4, stream = new Float32Array(n * Math.max(1, this.rows.length));
      for (let k = 0; k < this.rows.length; k++) stream.set(this.rows[k].subarray(0, n), k * n);
      return stream;
    }
    // a vertex given in the building's frame (u along the footprint's yaw, y up, v across), with its normal there.  The
    // normal is stored as three signed bytes, so it is brought to unit length first: a longer one (a mitred offset passed
    // by mistake) would wrap past 127 and point somewhere else, and tri() winds the triangles by it
    v(pu, py, pv, nu, ny, nv, tu, tv) {
      if (this.n === this.cap) this.grow();
      const i = this.n++, p = this.pos, q = this.nor;
      p[i * 3] = this.ox + this.ux * pu + this.vx * pv;
      p[i * 3 + 1] = this.oy + py;
      p[i * 3 + 2] = this.oz + this.uz * pu + this.vz * pv;
      const wx = this.ux * nu + this.vx * nv, wz = this.uz * nu + this.vz * nv, nl = 127 / (Math.hypot(wx, ny, wz) || 1);
      q[i * 4] = Math.round(wx * nl);
      q[i * 4 + 1] = Math.round(ny * nl);
      q[i * 4 + 2] = Math.round(wz * nl);
      this.uv[i * 2] = tu;
      this.uv[i * 2 + 1] = tv;
      this.w.set(this.W, i * 4);
      this.m.set(this.M, i * 4);
      this.c.set(this.C, i * 3);
      this.k.set(this.K, i * 4);
      this.j.set(this.J, i * 4);
      this.t.set(this.T, i * 4);
      for (let k = 0; k < this.packs; k++) this.rows[k].set(this.L.subarray(4 * k, 4 * k + 4), i * 4);
      this.dd.set(this.D, i * 4);
      return i;
    }
    tri(a, b, c2) {
      if (this.ni + 3 > this.icap) {
        const t = new Uint32Array(this.icap * 2);
        t.set(this.idx);
        this.idx = t;
        this.icap *= 2;
      }
      const p = this.pos, q = this.nor;
      const ax2 = p[a * 3], ay = p[a * 3 + 1], az2 = p[a * 3 + 2];
      const e1x = p[b * 3] - ax2, e1y = p[b * 3 + 1] - ay, e1z = p[b * 3 + 2] - az2, e2x = p[c2 * 3] - ax2, e2y = p[c2 * 3 + 1] - ay, e2z = p[c2 * 3 + 2] - az2;
      const gx = e1y * e2z - e1z * e2y, gy = e1z * e2x - e1x * e2z, gz = e1x * e2y - e1y * e2x;
      const flip = gx * q[a * 4] + gy * q[a * 4 + 1] + gz * q[a * 4 + 2] < 0;
      this.idx[this.ni++] = a;
      this.idx[this.ni++] = flip ? c2 : b;
      this.idx[this.ni++] = flip ? b : c2;
    }
    quad(a, b, c2, d) {
      this.tri(a, b, c2);
      this.tri(a, c2, d);
    }
    // a planar quad from four corners [u, y, v], normal given, texture coordinates from two axes in the plane
    face(P0, P1, P2, P3, n, ta, tb) {
      const f = (P4) => this.v(P4[0], P4[1], P4[2], n[0], n[1], n[2], P4[0] * ta[0] + P4[1] * ta[1] + P4[2] * ta[2], P4[0] * tb[0] + P4[1] * tb[1] + P4[2] * tb[2]);
      this.quad(f(P0), f(P1), f(P2), f(P3));
    }
    // an axis-aligned box in the building frame (u0..u1, y0..y1, v0..v1); which = faces to emit: bits +u,-u,+y,-y,+v,-v
    box(u0, u1, y0, y1, v0, v1, which = 63) {
      const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
      if (which & 1) this.face([u1, y0, v0], [u1, y0, v1], [u1, y1, v1], [u1, y1, v0], [1, 0, 0], Z, Y);
      if (which & 2) this.face([u0, y0, v0], [u0, y0, v1], [u0, y1, v1], [u0, y1, v0], [-1, 0, 0], Z, Y);
      if (which & 4) this.face([u0, y1, v0], [u1, y1, v0], [u1, y1, v1], [u0, y1, v1], [0, 1, 0], X, Z);
      if (which & 8) this.face([u0, y0, v0], [u1, y0, v0], [u1, y0, v1], [u0, y0, v1], [0, -1, 0], X, Z);
      if (which & 16) this.face([u0, y0, v1], [u1, y0, v1], [u1, y1, v1], [u0, y1, v1], [0, 0, 1], X, Y);
      if (which & 32) this.face([u0, y0, v0], [u1, y0, v0], [u1, y1, v0], [u0, y1, v0], [0, 0, -1], X, Y);
    }
  };
  var CARS = null;
  var CAR_MAT = [MAT.CAR, MAT.CARGLASS, MAT.CARDARK, MAT.CARDARK, MAT.CARPALE, MAT.CARPALE, MAT.CARTAIL, MAT.CARPALE, MAT.CARDARK];
  function putCar(M2, setM, variant, cu, cv, nu, nv, sign, pose) {
    if (!CARS) CARS = [carMesh(0, 0), carMesh(1, 0)];
    const m = CARS[variant], P2 = m.pos, N = m.nor, ix = [0, 0, 0];
    const { y: cy, cross, rise } = pose, il = 1 / Math.hypot(1, cross, rise), fo = sign / Math.hypot(1, rise);
    const uu = (nv * cross - nu * rise) * il, uy = il, uv = (-nu * cross - nv * rise) * il;
    const fu = nu * fo, fy = rise * fo, fv = nv * fo;
    const ru = uy * fv - uv * fy, ry = uv * fu - uu * fv, rv = uu * fy - uy * fu;
    let last = -1;
    for (let i = 0; i < m.n; i += 3) {
      const mm = CAR_MAT[m.mat[i]];
      if (mm !== last) {
        setM(mm);
        last = mm;
      }
      for (let j = 0; j < 3; j++) {
        const q = (i + j) * 3, x = P2[q], y = P2[q + 1], z = P2[q + 2], nx = N[q], ny = N[q + 1], nz = N[q + 2];
        ix[j] = M2.v(
          cu + x * ru + y * uu - z * fu,
          cy + x * ry + y * uy - z * fy,
          cv + x * rv + y * uv - z * fv,
          nx * ru + ny * uu - nz * fu,
          nx * ry + ny * uy - nz * fy,
          nx * rv + ny * uv - nz * fv,
          0,
          0
        );
      }
      M2.tri(ix[0], ix[1], ix[2]);
    }
  }
  function wallsOf(w, d) {
    const a = w / 2, b = d / 2;
    return [[a, -b, a, b, 1, 0, d], [a, b, -a, b, 0, 1, w], [-a, b, -a, -b, -1, 0, d], [-a, -b, a, -b, 0, -1, w]];
  }
  var isHome = (cls) => cls <= CLS.TRIPLE || cls === CLS.ROW || cls === CLS.MULTI;
  function bayWidth(cls) {
    return cls === CLS.TRIPLE || cls === CLS.MULTI || cls === CLS.ROW ? 2.5 : cls >= CLS.APART && cls !== CLS.CHURCH && cls !== CLS.ROW ? 3.4 : 2.9;
  }
  function doorAt(len, cls, seed, tb) {
    const bp = ((tb | 0) >> 4 & 255) * 0.1;
    const nb = bp > 0 ? Math.max(1, Math.round(len / bp)) : Math.max(1, Math.floor((len - 0.6) / bayWidth(cls)));
    let bi = nb >> 1;
    if (nb >= 2 && (cls === CLS.TRIPLE || cls === CLS.MULTI || cls === CLS.ROW)) bi = seed & 1 ? 0 : nb - 1;
    return (bi + 0.5) * len / nb;
  }
  var STORES = null;
  function setStores(buf) {
    STORES = null;
    if (!buf || buf.byteLength < 8) return;
    const dv = new DataView(buf);
    if (dv.getUint32(0, true) !== 827609933) return;
    const n = dv.getUint32(4, true), cells = /* @__PURE__ */ new Map();
    const X = new Int32Array(buf, 8, n), Y = new Int32Array(buf, 8 + 4 * n, n);
    for (let i = 0; i < n; i++) {
      const k = Math.floor(Y[i] / 2e3) * 4096 + Math.floor(X[i] / 2e3);
      let L2 = cells.get(k);
      if (!L2) cells.set(k, L2 = []);
      L2.push(i);
    }
    STORES = { X, Y, cells };
  }
  var SIGNED = new Uint8Array(16);
  for (const c2 of [CLS.APART, CLS.COMM, CLS.CIVIC, CLS.TOWER, CLS.RETAIL]) SIGNED[c2] = 1;
  function shopSigns(M2, setM, walls, front, env, cls, found, y0, wallTop, id) {
    if (!STORES || !SIGNED[cls]) return null;
    let R3 = 0;
    for (const q of walls) R3 = Math.max(R3, Math.hypot(q[0], q[1]));
    const { X, Y, cells } = STORES, mx = env.mx, my = env.my, r = R3 + 8;
    const near = [];
    for (let gy = Math.floor((my - r) * 10 / 2e3); gy <= Math.floor((my + r) * 10 / 2e3); gy++)
      for (let gx = Math.floor((mx - r) * 10 / 2e3); gx <= Math.floor((mx + r) * 10 / 2e3); gx++)
        for (const i of cells.get(gy * 4096 + gx) || []) {
          const dx = X[i] / 10 - mx, dy = Y[i] / 10 - my;
          if (dx * dx + dy * dy < r * r) near.push(i, env.ca * dx + env.sa * dy, -env.sa * dx + env.ca * dy);
        }
    if (!near.length) return null;
    const fh = FLOOR[cls], placed = [], faces = /* @__PURE__ */ new Map();
    const shopWall = (wi) => (cls === CLS.COMM || cls === CLS.RETAIL) && wi === front && walls[wi][6] > 5;
    for (let j = 0; j < near.length; j += 3) {
      const pu = near[j + 1], pv = near[j + 2];
      let best = -1, bs = 1e9, bt = 0;
      for (let wi = 0; wi < walls.length; wi++) {
        const [u02, v02, u12, v12, nu2, nv2, len2] = walls[wi];
        if (len2 < 2.8 || cls === CLS.RETAIL && wi !== front) continue;
        const du2 = (u12 - u02) / len2, dv2 = (v12 - v02) / len2, t = (pu - u02) * du2 + (pv - v02) * dv2, o = (pu - u02) * nu2 + (pv - v02) * nv2;
        if (t < 0.3 || t > len2 - 0.3 || o < -2.5 || o > 8) continue;
        const sc = Math.abs(o - 2);
        if (sc < bs) {
          bs = sc;
          best = wi;
          bt = t;
        }
      }
      if (best < 0) continue;
      const [u0, v0, u1, v1, nu, nv, len] = walls[best];
      let faces0 = faces.get(best);
      if (faces0 === void 0) {
        const mu = (u0 + u1) / 2 + nu * 0.4, mv = (v0 + v1) / 2 + nv * 0.4;
        faces0 = env.roadEdge(mu, mv, nu, nv, 35) >= 0;
        faces.set(best, faces0);
      }
      if (!faces0) continue;
      const shop = shopWall(best), H = cls === CLS.RETAIL ? 0.9 : 0.7;
      const head = shop ? Math.min(fh - 0.75, 2.9) : cls === CLS.CIVIC ? 2.7 : cls === CLS.TOWER ? 2.9 : 2.45;
      const yb0 = y0 + found + head + 0.12, yb1 = yb0 + H;
      if (yb1 > y0 + wallTop - 0.25) continue;
      const W = Math.min(clamp2(len * 0.5, 2.2, 5), len - 0.6), tc = clamp2(bt, W / 2 + 0.3, len - W / 2 - 0.3);
      let clash = false;
      for (let q = 0; q < placed.length && !clash; q += 3) clash = placed[q] === best && Math.abs(placed[q + 1] - tc) < (W + placed[q + 2]) / 2 + 0.2;
      if (clash) continue;
      placed.push(best, tc, W);
      const du = (u1 - u0) / len, dv = (v1 - v0) / len;
      const au = u0 + du * (tc - W / 2), av = v0 + dv * (tc - W / 2), bu = u0 + du * (tc + W / 2), bv = v0 + dv * (tc + W / 2);
      const o0 = 0.02, o1 = 0.09;
      const gseed = (id * 7 + j * 13 + Math.round(tc * 10)) % 4096;
      const ci = Math.floor(h1(id * 5 + j + 3, gseed + 17) * 8) % 8;
      setM(MAT.SIGN);
      M2.W[0] = 0;
      M2.W[1] = W;
      M2.W[2] = ci + 8 * Math.round(H * 100) + 1024 * gseed;
      M2.W[3] = 0;
      const fa = M2.v(au + nu * o1, yb0, av + nv * o1, nu, 0, nv, 0, 0), fb = M2.v(bu + nu * o1, yb0, bv + nv * o1, nu, 0, nv, W, 0);
      const fc = M2.v(bu + nu * o1, yb1, bv + nv * o1, nu, 0, nv, W, H), fd = M2.v(au + nu * o1, yb1, av + nv * o1, nu, 0, nv, 0, H);
      M2.quad(fa, fb, fc, fd);
      M2.W[1] = 0;
      const A0 = [au + nu * o0, av + nv * o0], A1 = [au + nu * o1, av + nv * o1], B0 = [bu + nu * o0, bv + nv * o0], B1 = [bu + nu * o1, bv + nv * o1];
      const side = (P2, Q, n0, n1, n2) => {
        const a = M2.v(P2[0], yb0, P2[1], n0, n1, n2, 0, 0), b = M2.v(Q[0], yb0, Q[1], n0, n1, n2, 0, 0);
        const c2 = M2.v(Q[0], yb1, Q[1], n0, n1, n2, 0, 0), d = M2.v(P2[0], yb1, P2[1], n0, n1, n2, 0, 0);
        M2.quad(a, b, c2, d);
      };
      side(A0, A1, -du, 0, -dv);
      side(B1, B0, du, 0, dv);
      const lid = (y, ny) => {
        const a = M2.v(A0[0], y, A0[1], 0, ny, 0, 0, 0), b = M2.v(B0[0], y, B0[1], 0, ny, 0, 0, 0);
        const c2 = M2.v(B1[0], y, B1[1], 0, ny, 0, 0, 0), d = M2.v(A1[0], y, A1[1], 0, ny, 0, 0, 0);
        M2.quad(a, b, c2, d);
      };
      lid(yb1, 1);
      lid(yb0, -1);
    }
    M2.W[0] = 0;
    M2.W[1] = 0;
    M2.W[2] = 0;
    M2.W[3] = -1;
    const out = /* @__PURE__ */ new Set();
    for (let q = 0; q < placed.length; q += 3) out.add(placed[q]);
    return out;
  }
  function awnings(M2, cls, seed, id, tb, wall3, pieces, env) {
    if (cls !== CLS.COMM || !pieces.length) return;
    const [p0u, p0v, p1u, p1v, nu, nv, len] = wall3, tu = (p1u - p0u) / len, tv = (p1v - p0v) / len;
    if (len <= 5) return;
    const core = env.core(p0u + tu * len / 2, p0v + tv * len / 2);
    if (h1(id * 3 + 11, seed + 61) >= (core >= 0.3 ? 0.45 : 0.15)) return;
    const bp = ((tb | 0) >> 4 & 255) * 0.1, nb = bp > 0 ? Math.max(1, Math.round(len / bp)) : Math.max(1, Math.floor((len - 0.6) / bayWidth(cls))), bw = len / nb, found = FOUND2[cls];
    const kind = Math.floor(h1(id, seed + 67) * 9) % 9;
    M2.M[0] = MAT.AWNING;
    M2.W[0] = kind;
    M2.W[1] = 0;
    M2.W[2] = 0;
    M2.W[3] = -1;
    let lo = Infinity, hi = -Infinity;
    for (const pc of pieces) {
      lo = Math.min(lo, pc.a0);
      hi = Math.max(hi, pc.a1);
    }
    for (let bi = 0; bi < nb; bi++) {
      const a0 = bi * bw + 0.15, a1 = (bi + 1) * bw - 0.15, am = (a0 + a1) / 2;
      if (a0 < lo - 0.01 || a1 > hi + 0.01) continue;
      const pc = pieces.find((q) => am >= q.a0 && am <= q.a1);
      if (!pc) continue;
      const fh = Math.max((pc.eave - found) / pc.lev, 2.2), head = Math.min(fh - 0.75, 2.9);
      if (head < 2.2 || pc.eave < found + head + 1) continue;
      const yt = pc.y0 + found + head + 0.5, yf = yt - 0.75, yv = yf - 0.22;
      {
        const P2 = (a, o, y) => [p0u + tu * a + nu * o, y, p0v + tv * a + nv * o];
        const w0 = P2(a0, 0.02, yt), w1 = P2(a1, 0.02, yt), f0 = P2(a0, 1.1, yf), f1 = P2(a1, 1.1, yf), v0 = P2(a0, 1.1, yv), v1 = P2(a1, 1.1, yv);
        const sl = Math.hypot(1.08, 0.75), ny = 1.08 / sl, nn = 0.75 / sl, wdt = a1 - a0;
        const q = (A, n, uu, vv) => M2.v(A[0], A[1], A[2], n[0], n[1], n[2], uu, vv);
        const ns = [nu * nn, ny, nv * nn], nf = [nu, 0, nv];
        M2.quad(q(w0, ns, 0, 0), q(w1, ns, wdt, 0), q(f1, ns, wdt, sl), q(f0, ns, 0, sl));
        M2.quad(q(f0, nf, 0, sl), q(f1, nf, wdt, sl), q(v1, nf, wdt, sl + 0.22), q(v0, nf, 0, sl + 0.22));
        for (const [A, sg] of [[[w0, f0, P2(a0, 0.02, yf)], -1], [[w1, f1, P2(a1, 0.02, yf)], 1]]) {
          const n = [tu * sg, 0, tv * sg];
          M2.tri(q(A[0], n, 0, 0), q(A[1], n, 1.1, 0.75), q(A[2], n, 0, 0.75));
        }
      }
    }
    M2.W[0] = 0;
    M2.W[1] = 0;
    M2.W[2] = 0;
    M2.W[3] = -1;
  }
  function building(M2, B, k, g, gmin, gmax, env) {
    const w = B[k + 2], d = B[k + 3], wallH = B[k + 5], cls = B[k + 6], roof = B[k + 7], levels = Math.max(1, B[k + 9]);
    const mat = B[k + 12], seed = B[k + 13], id = B[k + 14], chimney = B[k + 11] > 0;
    const allowPorch = !brickCore(cls, mat, env);
    const r1 = h1(id, seed * 7 + 1), r2 = h1(id * 3 + 5, seed + 11), r3 = h1(id + 77, seed * 3 + 2);
    const split = isHome(cls) && styleOf(env.reg, id) === 1;
    const y0 = clamp2(gmax - g, 0, 2.5);
    const yb = env.raised ? 0 : Math.min(gmin - g, 0) - 0.6;
    const found = FOUND2[cls];
    const flat2 = roof === ROOF4.FLAT;
    const pitch = PITCH[cls] * (0.9 + 0.25 * r1) * (roof === ROOF4.HIP ? 0.8 : 1);
    const par = flat2 ? cls === CLS.TRIPLE || cls === CLS.ROW ? 0 : cls === CLS.CANOPY ? 0 : 0.5 + 0.5 * r2 : 0;
    const He = y0 + wallH, top = He + par;
    const rise = flat2 ? 0 : w / 2 * pitch;
    const Hr = He + rise;
    const W4 = wallsOf(w, d);
    M2.C[1] = M2.oy;
    const setM = (m) => {
      M2.M[0] = m;
      M2.M[1] = mat;
      M2.M[2] = cls;
      M2.M[3] = seed;
    };
    let LF = cls === CLS.CANOPY ? null : env.lift;
    if (LF) {
      LF.soff = liftSoffit(LF, He);
      if (!(LF.soff === LF.soff)) LF = null;
    }
    if (cls === CLS.CANOPY) {
      setM(MAT.METAL);
      M2.W[0] = 0;
      M2.W[1] = 0;
      M2.W[2] = 0;
      M2.W[3] = -1;
      M2.box(-w / 2, w / 2, He - 0.45, He, -d / 2, d / 2);
      const px = Math.max(w / 2 - 0.6, 0.2), pv = Math.max(d / 2 - 0.6, 0.2);
      for (const su of [-1, 1]) for (const sv of [-1, 1]) M2.box(su * px - 0.14, su * px + 0.14, yb, He - 0.45, sv * pv - 0.14, sv * pv + 0.14, 51);
      return;
    }
    setM(MAT.WALL);
    const lays = isHome(cls) ? faceLayouts(frontOf(env.reg, id, B, k), env, W4.map((q) => [q[0], q[1], q[2], q[3], q[6]])) : null;
    const side = entranceWall(lays, B[k + 8]), observed = lays && lays.get(side);
    const porch = allowPorch && (observed?.face === 0 ? [2, 3].includes(observed.porchType) : M2.T[3] & 2 ? B[k + 10] > 0 : rulePorch(cls, id, seed, M2.T[3], mat) >= 0);
    const gwR = isHome(cls) ? gb(yardOf(env.reg, id)) : 0;
    for (let s2 = 0; s2 < 4; s2++) {
      const [p0u, p0v, p1u, p1v, nu, nv, len] = W4[s2];
      const gableEnd = !flat2 && roof !== ROOF4.HIP && (s2 === 1 || s2 === 3);
      const front = s2 === side;
      let flags = (gableEnd ? 1 : 0) | (front ? 2 : 0);
      let door = -1;
      if (front) {
        door = doorAt(len, cls, seed, M2.T[3]);
        if (cls === CLS.GARAGE || cls === CLS.BARN) flags |= 4;
        if ((cls === CLS.COMM || cls === CLS.RETAIL) && len > 5) flags |= 8;
      } else if (cls === CLS.INDUS && s2 === (side + 2) % 4) {
        door = len * (0.3 + 0.4 * r2);
        flags |= 4;
      }
      if (split) flags |= 32;
      const lay = lays && lays.get(s2);
      layoutAttrs(M2, lay || null, len);
      if (lay) {
        flags |= 64;
        door = lay.doors.length ? lay.doors[0] : -1;
      }
      const lv = split ? clamp2(Math.round((He - y0 - SPLIT_FLOOR - 0.3) / FLOOR[cls]), 1, 3) : lay ? wallStoreys(cls, He - y0, lay.storeys || levels, lay.win) : levels;
      M2.W[0] = len;
      M2.W[1] = He - y0;
      M2.W[2] = lv + 64 * (flags | (plainRec ? 16 : 0) | gwR);
      M2.W[3] = door;
      const c2 = M2.v(p1u, top, p1v, nu, 0, nv, len, top - y0), e = M2.v(p0u, top, p0v, nu, 0, nv, 0, top - y0);
      if (!LF) {
        const a = M2.v(p0u, yb, p0v, nu, 0, nv, 0, yb - y0), b = M2.v(p1u, yb, p1v, nu, 0, nv, len, yb - y0);
        M2.quad(a, b, c2, e);
      } else {
        const ts = [0, 1];
        corrCuts(LF, p0u, p0v, p1u, p1v, ts);
        ts.sort((x, y) => x - y);
        for (let q = 0; q + 1 < ts.length; q++) {
          const ta = ts[q], tb = ts[q + 1];
          if (tb - ta < 1e-4) continue;
          const tm = (ta + tb) / 2, foot = inCorr(LF, p0u + (p1u - p0u) * tm, p0v + (p1v - p0v) * tm, 0.02) ? LF.soff : yb;
          const ua = p0u + (p1u - p0u) * ta, va = p0v + (p1v - p0v) * ta, ub = p0u + (p1u - p0u) * tb, vb = p0v + (p1v - p0v) * tb;
          const a = M2.v(ua, foot, va, nu, 0, nv, len * ta, foot - y0), b = M2.v(ub, foot, vb, nu, 0, nv, len * tb, foot - y0);
          const c22 = M2.v(ub, top, vb, nu, 0, nv, len * tb, top - y0), e2 = M2.v(ua, top, va, nu, 0, nv, len * ta, top - y0);
          M2.quad(a, b, c22, e2);
        }
      }
      if (gableEnd) {
        const t = M2.v((p0u + p1u) / 2, Hr, (p0v + p1v) / 2, nu, 0, nv, len / 2, Hr - y0);
        if (roof === ROOF4.GAMBREL) {
          const ku = len * 0.22, ky = He + rise * 0.72;
          const k0 = M2.v(p0u + (p1u - p0u) * 0.22, ky, p0v + (p1v - p0v) * 0.22, nu, 0, nv, ku, ky - y0);
          const k1 = M2.v(p0u + (p1u - p0u) * 0.78, ky, p0v + (p1v - p0v) * 0.78, nu, 0, nv, len - ku, ky - y0);
          M2.tri(e, c2, k1);
          M2.tri(e, k1, k0);
          M2.tri(k0, k1, t);
        } else M2.tri(e, c2, t);
      }
      if ((front || lay) && !LF) windowProfiles(M2, cls, mat, p0u, p0v, (p1u - p0u) / len, (p1v - p0v) / len, len, 0, len, y0, lay);
      if (flat2 && par > 0) {
        setM(MAT.CONCRETE);
        M2.W[3] = -1;
        const i0 = M2.v(p0u, He, p0v, -nu, 0, -nv, 0, 0), i1 = M2.v(p1u, He, p1v, -nu, 0, -nv, len, 0), i2 = M2.v(p1u, top, p1v, -nu, 0, -nv, len, par), i3 = M2.v(p0u, top, p0v, -nu, 0, -nv, 0, par);
        M2.quad(i0, i1, i2, i3);
        setM(MAT.WALL);
      }
    }
    M2.W[3] = -1;
    M2.W[2] = 0;
    layoutAttrs(M2, null);
    if (LF) {
      const P2 = [-w / 2, -d / 2, 0, w / 2, -d / 2, 0, w / 2, d / 2, 0, -w / 2, d / 2, 0];
      if (!LF.R) underside(M2, setM, P2, null, [], LF.soff);
      else {
        for (const r of LF.R) underside(M2, setM, P2, null, r.K, LF.soff);
        abutments(M2, setM, LF, P2, [], yb, LF.soff);
      }
      M2.W[0] = 0;
      M2.W[1] = 0;
      M2.W[2] = 0;
      M2.W[3] = -1;
    }
    const signs = shopSigns(M2, setM, W4, side, env, cls, found, y0, He - y0, id);
    if (!LF && !(signs && signs.has(side))) awnings(M2, cls, seed, id, M2.T[3], W4[side], [{ a0: 0, a1: W4[side][6], eave: He - y0, lev: levels, y0 }], env);
    const ov = cls === CLS.GARAGE ? 0.2 : cls === CLS.RANCH ? 0.5 : 0.36, rk = cls === CLS.GARAGE ? 0.15 : 0.26, th = 0.17;
    if (flat2) {
      setM(MAT.FLATROOF);
      M2.face([-w / 2, He, -d / 2], [w / 2, He, -d / 2], [w / 2, He, d / 2], [-w / 2, He, d / 2], [0, 1, 0], [1, 0, 0], [0, 0, 1]);
      if (cls === CLS.TRIPLE || cls === CLS.ROW) {
        setM(MAT.TRIM);
        const o = 0.38, a = w / 2 + o, b = d / 2 + o;
        M2.box(-a, a, He - 0.42, He + 0.12, -b, b, 51 | 8);
        setM(MAT.FLATROOF);
        M2.face([-a, He + 0.12, -b], [a, He + 0.12, -b], [a, He + 0.12, b], [-a, He + 0.12, b], [0, 1, 0], [1, 0, 0], [0, 0, 1]);
      } else if (w * d > 380) {
        setM(MAT.METAL);
        const nU = Math.min(5, 1 + Math.floor(w * d / 900));
        for (let i = 0; i < nU; i++) {
          const a = h1(id + i * 13, 5), b = h1(id + i * 29, 9), sz = 1.4 + 2.2 * h1(id + i, 21);
          const cu = (a - 0.5) * (w - sz - 3), cv = (b - 0.5) * (d - sz - 3);
          M2.box(cu - sz / 2, cu + sz / 2, He, He + 0.9 + 0.9 * a, cv - sz * 0.4, cv + sz * 0.4, 55);
        }
      }
    } else if (roof === ROOF4.HIP) {
      const a = w / 2 + ov, b = d / 2 + ov, ye = He - ov * pitch, rl = Math.max(d / 2 - w / 2, 0);
      const sl = Math.hypot(1, pitch), nu = pitch / sl, ny = 1 / sl;
      setM(MAT.ROOF);
      for (const s2 of [1, -1]) {
        const e0 = M2.v(s2 * a, ye, -b, s2 * nu, ny, 0, -b, 0), e1 = M2.v(s2 * a, ye, b, s2 * nu, ny, 0, b, 0);
        const r1v = M2.v(0, Hr, rl, s2 * nu, ny, 0, rl, a * sl), r0v = M2.v(0, Hr, -rl, s2 * nu, ny, 0, -rl, a * sl);
        M2.quad(e0, e1, r1v, r0v);
      }
      for (const s2 of [1, -1]) {
        const e0 = M2.v(-a, ye, s2 * b, 0, ny, s2 * nu, -a, 0), e1 = M2.v(a, ye, s2 * b, 0, ny, s2 * nu, a, 0), rr = M2.v(0, Hr, s2 * rl, 0, ny, s2 * nu, 0, a * sl);
        M2.tri(e0, e1, rr);
      }
      setM(MAT.TRIM);
      M2.box(-a, a, ye - th, ye, -b, b, 51 | 8);
    } else {
      const a = w / 2 + ov, b = d / 2 + rk;
      const prof = roof === ROOF4.GAMBREL ? [[a, He - ov * pitch * 1.6], [w * 0.28, He + rise * 0.72], [0, Hr]] : [[a, He - ov * pitch], [0, Hr]];
      for (const s2 of [1, -1]) {
        for (let i = 0; i + 1 < prof.length; i++) {
          const [u0, ya] = prof[i], [u1, yb2] = prof[i + 1];
          const run = u0 - u1, rs = yb2 - ya, sl = Math.hypot(run, rs), nu = rs / sl, ny = run / sl;
          const base = i === 0 ? 0 : Math.hypot(prof[0][0] - prof[1][0], prof[1][1] - prof[0][1]);
          setM(MAT.ROOF);
          const e0 = M2.v(s2 * u0, ya, -b, s2 * nu, ny, 0, -b, base), e1 = M2.v(s2 * u0, ya, b, s2 * nu, ny, 0, b, base);
          const q1 = M2.v(s2 * u1, yb2, b, s2 * nu, ny, 0, b, base + sl), q0 = M2.v(s2 * u1, yb2, -b, s2 * nu, ny, 0, -b, base + sl);
          M2.quad(e0, e1, q1, q0);
          setM(MAT.TRIM);
          for (const sv of [1, -1]) {
            M2.face([s2 * u0, ya - th, sv * b], [s2 * u0, ya, sv * b], [s2 * u1, yb2, sv * b], [s2 * u1, yb2 - th, sv * b], [0, 0, sv], [1, 0, 0], [0, 1, 0]);
            M2.face([s2 * u0, ya - th, sv * b], [s2 * u1, yb2 - th, sv * b], [s2 * u1, yb2 - th, sv * d / 2], [s2 * u0, ya - th, sv * d / 2], [-s2 * nu, -ny, 0], [0, 0, 1], [1, 0, 0]);
          }
        }
        setM(MAT.TRIM);
        const ye = prof[0][1];
        M2.face([s2 * a, ye - th, -b], [s2 * a, ye - th, b], [s2 * a, ye, b], [s2 * a, ye, -b], [s2, 0, 0], [0, 0, 1], [0, 1, 0]);
        M2.face([s2 * w / 2, ye - th, -b], [s2 * a, ye - th, -b], [s2 * a, ye - th, b], [s2 * w / 2, ye - th, b], [0, -1, 0], [1, 0, 0], [0, 0, 1]);
      }
    }
    if (chimney && !flat2) {
      setM(MAT.BRICK);
      const cv = (r2 - 0.5) * 0.55 * d, cu = roof === ROOF4.HIP ? 0 : (r3 - 0.5) * 0.3 * w;
      const yc = Hr - Math.abs(cu) * pitch;
      M2.box(cu - 0.32, cu + 0.32, yc - 0.9, yc + 0.95, cv - 0.42, cv + 0.42, 55);
    } else if (chimney && flat2) {
      setM(MAT.BRICK);
      const cv = (r2 - 0.5) * 0.6 * d;
      M2.box(w / 2 - 0.75, w / 2 - 0.1, He - 0.2, He + 1.25, cv - 0.4, cv + 0.4, 55);
    }
    if (cls === CLS.CHURCH) {
      const [p0u, p0v, p1u, p1v, nu, nv, len] = W4[side];
      const mu = (p0u + p1u) / 2 - nu * 1.2, mv = (p0v + p1v) / 2 - nv * 1.2, hw = Math.min(2.1, len * 0.28);
      const tw = Hr + 3.5 + 2.5 * r1;
      setM(MAT.TRIM);
      M2.box(mu - hw, mu + hw, He - 0.5, tw, mv - hw, mv + hw, 51);
      setM(MAT.ROOF);
      const sp = tw + 6 + 5 * r2, sl = Math.hypot(hw, sp - tw), ny = hw / sl, nn = (sp - tw) / sl;
      const apex = [mu, sp, mv];
      for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const c0 = [mu + du * hw - dv * hw, tw, mv + dv * hw - du * hw], c1 = [mu + du * hw + dv * hw, tw, mv + dv * hw + du * hw];
        const i0 = M2.v(c0[0], c0[1], c0[2], du * nn, ny, dv * nn, 0, 0), i1 = M2.v(c1[0], c1[1], c1[2], du * nn, ny, dv * nn, hw * 2, 0), i2 = M2.v(apex[0], apex[1], apex[2], du * nn, ny, dv * nn, hw, sl);
        M2.tri(i0, i1, i2);
      }
    }
    if (!LF && !env.raised) {
      if (!split && !(lays && lays.get(side))) {
        const fw = W4[side], lv = levels;
        windowACs(M2, cls, seed, id, M2.T[3], mat, fw, doorAt(fw[6], cls, seed, M2.T[3]), [{ a0: 0, a1: fw[6], eave: He - y0, lev: lv, y0 }]);
      }
      dish(M2, cls, seed, id, W4.map((q) => [...q, He]), env);
      site2(M2, setM, W4[side], side === 0 || side === 2 ? w : d, cls, levels, seed, porch, split ? 0.45 : found, y0, yb, r1, r2, r3, env, lays && lays.get(side), mat, yardOf(env.reg, id));
    }
  }
  function wallBox(M2, u, v, tu, tv, nu, nv) {
    const a = [tu, 0, tv], b = [nu, 0, nv], up = [0, 1, 0];
    const A = [-tu, 0, -tv], B = [-nu, 0, -nv], down = [0, -1, 0];
    const pt = (x, y, z) => [u + tu * x + nu * z, y, v + tv * x + nv * z];
    return (x, X, z, Z, y, Y, mask = 63) => {
      if (X <= x || Z <= z || Y <= y) return;
      const p = pt(x, y, z), q = pt(X, y, z), r = pt(X, y, Z), s2 = pt(x, y, Z);
      const P2 = pt(x, Y, z), Q = pt(X, Y, z), R3 = pt(X, Y, Z), S = pt(x, Y, Z);
      if (mask & 1) M2.face(q, r, R3, Q, a, b, up);
      if (mask & 2) M2.face(s2, p, P2, S, A, b, up);
      if (mask & 4) M2.face(P2, Q, R3, S, up, a, b);
      if (mask & 8) M2.face(s2, r, q, p, down, a, b);
      if (mask & 16) M2.face(r, s2, S, R3, b, a, up);
      if (mask & 32) M2.face(p, q, Q, P2, B, a, up);
    };
  }
  function stairPlan(floor, base, door, len, edge, ground) {
    let foot = ground(door, 1.5), plan;
    const clearance = edge < 0 ? 10 : Math.max(0.32, edge - Math.min(1.25, edge * 0.4));
    for (let pass = 0; pass < 3; pass++) {
      const bottom = Math.max(base, Math.min(floor - 0.08, foot));
      const height = floor - bottom;
      const steps = Math.max(0, Math.min(14, Math.round(height / 0.177) - 1));
      const direction = door + 1 + steps * 0.28 <= len ? 1 : door - 1 - steps * 0.28 >= 0 ? -1 : 0;
      const turn = (steps > 5 || 1 + steps * 0.28 > clearance) && steps > 0 ? direction : 0;
      const land = Math.min(turn ? 1.5 : 1, turn ? clearance : Math.max(0.24, clearance - steps * 0.25));
      const tread = turn || !steps ? 0.28 : Math.min(0.28, Math.max(0, clearance - land) / steps);
      const reach = turn ? land : land + steps * tread;
      plan = { bottom, height, steps, turn, land, tread, rise: height / (steps + 1), reach };
      if (pass === 2) break;
      const h = turn ? ground(door + turn * (0.8 + steps * tread), land * 0.5) : ground(door, reach);
      if (Math.abs(h - foot) < 0.025) break;
      foot = h;
    }
    return plan;
  }
  function stairClearance(env, u, v, tu, tv, nu, nv, half2, limit) {
    if (!env) return -1;
    let closest = -1;
    for (const x of [0, -half2, half2]) {
      const d = env.roadEdge(u + tu * x, v + tv * x, nu, nv, limit);
      if (d >= 0 && (closest < 0 || d < closest)) closest = d;
    }
    return closest;
  }
  function porchAt(M2, setM, p0u, p0v, tu, tv, nu, nv, a0, a1, dep, floorY, roofY, yb, stepAl, decks, fh, yd, env) {
    const pw = a1 - a0, rl = yd && yd.railing !== 255 ? yd.railing : -1, metalPosts = !!yd && yd.posts === 4;
    const wbox = wallBox(M2, p0u, p0v, tu, tv, nu, nv);
    const steps = stepAl === stepAl;
    const high = floorY - (yb + 0.6) > 0.8;
    if (high) {
      setM(MAT.TRIM);
      M2.W[0] = 0;
      M2.W[1] = 0;
      M2.W[2] = 0;
      M2.W[3] = -1;
      const np2 = Math.max(2, Math.ceil(pw / 2.4) + 1);
      for (let i = 0; i < np2; i++) {
        const al = a0 + 0.1 + (pw - 0.2) * i / (np2 - 1);
        wbox(al - 0.09, al + 0.09, dep - 0.2, dep - 0.02, yb, floorY - 0.24, 55);
      }
      wbox(a0 + 0.01, a0 + 0.19, 0.1, 0.28, yb, floorY - 0.24, 55);
      wbox(a1 - 0.19, a1 - 0.01, 0.1, 0.28, yb, floorY - 0.24, 55);
      setM(MAT.RAIL);
      const g0 = yb + 0.6, g1 = floorY - 0.24, hh = Math.max(g1 - g0, 0.1);
      const skirt = (q0, q1, n) => {
        const ln = Math.hypot(q1[0] - q0[0], q1[1] - q0[1]);
        const i0 = M2.v(q0[0], yb, q0[1], n[0], 0, n[1], 0, -0.6 / hh * 0.95), i1 = M2.v(q1[0], yb, q1[1], n[0], 0, n[1], ln, -0.6 / hh * 0.95);
        const i2 = M2.v(q1[0], g1, q1[1], n[0], 0, n[1], ln, 0.95), i3 = M2.v(q0[0], g1, q0[1], n[0], 0, n[1], 0, 0.95);
        M2.quad(i0, i1, i2, i3);
      };
      const Q = (al, o) => [p0u + tu * al + nu * o, p0v + tv * al + nv * o];
      skirt(Q(a0, dep - 0.04), Q(a1, dep - 0.04), [nu, nv]);
      skirt(Q(a0 + 0.02, 0), Q(a0 + 0.02, dep), [-tu, -tv]);
      skirt(Q(a1 - 0.02, 0), Q(a1 - 0.02, dep), [tu, tv]);
    }
    for (let lv = 0; lv < decks; lv++) {
      const fy = floorY + lv * fh;
      setM(MAT.DECK);
      M2.W[0] = pw;
      M2.W[1] = 0;
      M2.W[2] = 0;
      M2.W[3] = -1;
      wbox(a0, a1, 0, dep, lv === 0 ? high ? fy - 0.24 : yb : fy - 0.22, fy, 63);
      setM(lv === 0 && rl === 2 ? MAT.TRIM : MAT.RAIL);
      const rail = lv === 0 && rl === 0 ? () => {
      } : (q0, q1, n) => {
        const ln = Math.hypot(q1[0] - q0[0], q1[1] - q0[1]);
        const i0 = M2.v(q0[0], fy, q0[1], n[0], 0, n[1], 0, 0), i1 = M2.v(q1[0], fy, q1[1], n[0], 0, n[1], ln, 0);
        const i2 = M2.v(q1[0], fy + 0.95, q1[1], n[0], 0, n[1], ln, 0.95), i3 = M2.v(q0[0], fy + 0.95, q0[1], n[0], 0, n[1], 0, 0.95);
        M2.quad(i0, i1, i2, i3);
      };
      const P2 = (al, o) => [p0u + tu * al + nu * o, p0v + tv * al + nv * o];
      const gap0 = lv === 0 && steps ? clamp2(stepAl - 0.75, a0, a1) : -1, gap1 = lv === 0 && steps ? clamp2(stepAl + 0.75, a0, a1) : -1;
      if (lv === 0 && gap1 > gap0) {
        if (gap0 - a0 > 0.4) rail(P2(a0, dep), P2(gap0, dep), [nu, nv]);
        if (a1 - gap1 > 0.4) rail(P2(gap1, dep), P2(a1, dep), [nu, nv]);
      } else rail(P2(a0, dep), P2(a1, dep), [nu, nv]);
      rail(P2(a0, 0), P2(a0, dep), [-tu, -tv]);
      rail(P2(a1, 0), P2(a1, dep), [tu, tv]);
      const hk = h1(Math.round(p0u * 10) * 31 + lv * 7, Math.round(p0v * 10) + Math.round(a0 * 10));
      if (hk < 0.4 && pw > 2.2 && dep > 1.5) {
        const n = hk < 0.16 ? 2 : 1, kind = h1(Math.round(a1 * 10), Math.round(p0u * 10)) < 0.6 ? 4 : 5;
        M2.M[0] = MAT.CART;
        M2.W[0] = kind;
        M2.W[1] = 0;
        M2.W[2] = 0;
        M2.W[3] = -1;
        for (let c2 = 0; c2 < n; c2++) {
          let ac = a0 + 0.6 + (pw - 1.2) * h1(Math.round(p0v * 10) + c2 * 13, lv * 17 + 5);
          if (lv === 0 && steps && Math.abs(ac - stepAl) < 1) ac = stepAl + (ac < stepAl ? -1 : 1);
          if (ac < a0 + 0.4 || ac > a1 - 0.4) continue;
          const oc = dep * 0.5;
          wbox(ac - 0.25, ac + 0.25, oc - 0.24, oc + 0.24, fy + 0.4, fy + 0.45, 63);
          wbox(ac - 0.25, ac + 0.25, oc - 0.28, oc - 0.23, fy + 0.45, fy + 0.92, 63);
          wbox(ac - 0.27, ac - 0.23, oc - 0.24, oc + 0.24, fy, fy + 0.64, 63);
          wbox(ac + 0.23, ac + 0.27, oc - 0.24, oc + 0.24, fy, fy + 0.64, 63);
        }
        M2.W[0] = pw;
      }
    }
    setM(metalPosts ? MAT.CARDARK : MAT.TRIM);
    const np = Math.max(2, Math.round(pw / 2.6) + 1), ph = metalPosts ? 0.035 : 0.08;
    for (let i = 0; i < np; i++) {
      const al = a0 + 0.09 + (pw - 0.18) * i / (np - 1);
      wbox(al - ph, al + ph, dep - 0.1 - ph, dep - 0.1 + ph, floorY, roofY, 51);
    }
    setM(MAT.ROOF);
    const o1 = dep + 0.28;
    const q = (al, o, y) => [p0u + tu * al + nu * o, y, p0v + tv * al + nv * o];
    const pr = yd && yd.porchRoof !== 255 ? yd.porchRoof : 1, xa = a0 - 0.2, xb = a1 + 0.2, ye = roofY + 0.12;
    const tri32 = (A, Bq, C2) => {
      const ax2 = Bq[0] - A[0], ay = Bq[1] - A[1], az2 = Bq[2] - A[2], bx = C2[0] - A[0], by = C2[1] - A[1], bz = C2[2] - A[2];
      let x = ay * bz - az2 * by, y = az2 * bx - ax2 * bz, z = ax2 * by - ay * bx;
      const l = Math.hypot(x, y, z) || 1;
      if (y < 0) {
        x = -x;
        y = -y;
        z = -z;
      }
      M2.tri(M2.v(A[0], A[1], A[2], x / l, y / l, z / l, 0, 0), M2.v(Bq[0], Bq[1], Bq[2], x / l, y / l, z / l, Math.hypot(ax2, az2), 0), M2.v(C2[0], C2[1], C2[2], x / l, y / l, z / l, 0, Math.hypot(bx, by, bz)));
    };
    if (pr === 3) {
      const am = (a0 + a1) / 2, hg = Math.min((xb - xa) / 2 * 0.55, 1.3), yr = ye + hg;
      tri32(q(xa, 0, ye), q(xa, o1, ye), q(am, o1, yr));
      tri32(q(xa, 0, ye), q(am, o1, yr), q(am, 0, yr));
      tri32(q(xb, 0, ye), q(xb, o1, ye), q(am, o1, yr));
      tri32(q(xb, 0, ye), q(am, o1, yr), q(am, 0, yr));
      setM(MAT.TRIM);
      const Pa = q(xa, o1 + 0.01, ye), Pb = q(xb, o1 + 0.01, ye), Pc = q(am, o1 + 0.01, yr);
      M2.tri(M2.v(Pa[0], Pa[1], Pa[2], nu, 0, nv, 0, 0), M2.v(Pb[0], Pb[1], Pb[2], nu, 0, nv, xb - xa, 0), M2.v(Pc[0], Pc[1], Pc[2], nu, 0, nv, am - xa, hg));
      setM(MAT.ROOF);
    } else if (pr === 2) {
      const rh = 0.45, ins = Math.min(o1, (xb - xa) / 2 - 0.05), yr = ye + rh;
      const sl = Math.hypot(o1, rh), n = [nu * rh / sl, o1 / sl, nv * rh / sl];
      M2.face(q(xa + ins, 0, yr), q(xb - ins, 0, yr), q(xb, o1, ye), q(xa, o1, ye), n, [tu, 0, tv], [nu, 0, nv]);
      tri32(q(xa, 0, ye), q(xa, o1, ye), q(xa + ins, 0, yr));
      tri32(q(xb, 0, ye), q(xb, o1, ye), q(xb - ins, 0, yr));
    } else {
      const sl = Math.hypot(o1, 0.3), n = [nu * 0.3 / sl, o1 / sl, nv * 0.3 / sl];
      M2.face(q(xa, 0, roofY + 0.42), q(xb, 0, roofY + 0.42), q(xb, o1, ye), q(xa, o1, ye), n, [tu, 0, tv], [nu, 0, nv]);
    }
    setM(MAT.TRIM);
    M2.face(q(a0 - 0.2, o1, roofY - 0.08), q(a1 + 0.2, o1, roofY - 0.08), q(a1 + 0.2, o1, roofY + 0.12), q(a0 - 0.2, o1, roofY + 0.12), [nu, 0, nv], [tu, 0, tv], [0, 1, 0]);
    M2.face(q(a0 - 0.2, 0, roofY - 0.08), q(a1 + 0.2, 0, roofY - 0.08), q(a1 + 0.2, o1, roofY - 0.08), q(a0 - 0.2, o1, roofY - 0.08), [0, -1, 0], [tu, 0, tv], [nu, 0, nv]);
    if (!steps) return dep;
    const u = p0u + tu * stepAl, v = p0v + tv * stepAl;
    const edge = stairClearance(env, u, v, tu, tv, nu, nv, 0.7, dep + 5.8);
    const reach = edge < 0 ? 4.2 : Math.max(0, edge - dep - 1.25);
    let run = Math.min(1, reach), st2, rise;
    for (let pass = 0; pass < 3; pass++) {
      const foot = env.groundAt(u + nu * (dep + run), v + nv * (dep + run));
      const h = Math.max(0, floorY - foot);
      st2 = Math.min(15, Math.max(0, Math.round(h / 0.177) - 1));
      rise = h / (st2 + 1);
      run = Math.min(reach, st2 * 0.28);
    }
    if (!st2 || run < 0.08) return dep;
    setM(MAT.CONCRETE);
    const s0 = clamp2(stepAl - 0.7, a0, a1 - 1.4), s1 = clamp2(stepAl + 0.7, a0 + 1.4, a1);
    for (let i = 0; i < st2; i++) {
      const y = floorY - rise * (i + 1);
      wbox(s0, s1, dep + i * run / st2, dep + (i + 1) * run / st2, st2 > 6 && i < st2 - 1 ? y - rise - 0.14 : Math.min(y - rise - 0.15, yb), y, 63);
    }
    return dep + run;
  }
  function readSections(dv, p, ns) {
    const secs = [];
    let low = Infinity;
    for (let s2 = 0; s2 < ns; s2++) {
      const x0 = dv.getInt16(p, true) * 0.025, yy0 = dv.getInt16(p + 2, true) * 0.025, x1 = dv.getInt16(p + 4, true) * 0.025, yy1 = dv.getInt16(p + 6, true) * 0.025;
      const mod = dv.getUint8(p + 8), npl = dv.getUint8(p + 9);
      p += 10;
      const pl = [];
      for (let q = 0; q < npl; q++, p += 6) pl.push([dv.getInt16(p, true) / 8192, dv.getInt16(p + 2, true) / 8192, dv.getInt16(p + 4, true) * 0.02]);
      let rc = 1, rs = 0;
      if (mod & 64) {
        const r = dv.getInt16(p, true) / 1e4;
        p += 2;
        rc = Math.cos(r);
        rs = Math.sin(r);
      }
      let sl = Infinity, sh = -Infinity;
      for (const [qu, qv] of [[x0, yy0], [x1, yy0], [x1, yy1], [x0, yy1]]) {
        const u = rc * qu - rs * qv, v = rs * qu + rc * qv;
        let h = Infinity;
        for (const q of pl) h = Math.min(h, q[0] * u + q[1] * v + q[2]);
        sl = Math.min(sl, h);
        sh = Math.max(sh, h);
      }
      if (sh < 0.5) continue;
      secs.push([x0, yy0, x1, yy1, pl, rc, rs, sl]);
      if (sl < low) low = sl;
    }
    return { secs, low, end: p };
  }
  function sectionCuts(secs, u0, v0, u1, v1, cuts2) {
    for (const sc of secs) {
      const rc = sc[5], rs = sc[6];
      const qu0 = rc * u0 + rs * v0, dqu = rc * (u1 - u0) + rs * (v1 - v0), qv0 = -rs * u0 + rc * v0, dqv = -rs * (u1 - u0) + rc * (v1 - v0);
      if (Math.abs(dqu) > 1e-6) for (const x of [sc[0], sc[2]]) {
        const t = (x - qu0) / dqu;
        if (t > 0.01 && t < 0.99) cuts2.push(t);
      }
      if (Math.abs(dqv) > 1e-6) for (const y of [sc[1], sc[3]]) {
        const t = (y - qv0) / dqv;
        if (t > 0.01 && t < 0.99) cuts2.push(t);
      }
    }
  }
  function dropsAtCorner([a, b, c2, d, len], from, to, half2, { secs, low }, minTop) {
    if (!secs.length) return false;
    const cuts2 = [0, 1], left = to > from;
    sectionCuts(secs, a, b, c2, d, cuts2);
    cuts2.sort((x, y) => left ? x - y : y - x);
    const width = (left ? to : len - to) + half2 + len / 500;
    let previous = -Infinity;
    for (let i = 1; i < cuts2.length; i++) {
      const start = cuts2[i - 1], end = cuts2[i];
      if ((left ? start : 1 - start) * len >= width) break;
      if (Math.abs(end - start) < 1e-4) continue;
      const t = (start + end) / 2, u = a + (c2 - a) * t, v = b + (d - b) * t;
      const over = [];
      for (const sc of secs) if (inSec(sc, u, v, 0.03)) over.push(sc[4]);
      const at = (q) => over.length ? roofAt(over, a + (c2 - a) * q, b + (d - b) * q) : clamp2(low - 0.15, 2.2, 400);
      const h = at(start), tail = at(left ? Math.min(end, width / len) : Math.max(end, 1 - width / len));
      if (h < previous - 0.01 || tail < h - 0.01 || Math.min(h, tail) < minTop || minTop > 0 && previous !== -Infinity && Math.abs(previous - h) > 0.01) return true;
      previous = tail;
    }
    return false;
  }
  function frontOf(reg, id, B, k, roof = null) {
    const fs = featsOf(reg, id);
    if (!fs) return null;
    for (const [kind, o, n] of fs) {
      if (kind !== 4 || n < 21) continue;
      const dv = reg.hf.dv, cx = B[k], cy = B[k + 1], info2 = dv.getUint8(o + 8);
      const F = {
        L: [cx + dv.getInt16(o, true) * 0.01, cy + dv.getInt16(o + 2, true) * 0.01],
        R: [cx + dv.getInt16(o + 4, true) * 0.01, cy + dv.getInt16(o + 6, true) * 0.01],
        face: info2 & 3,
        gable: (info2 & 4) !== 0,
        storeys: info2 >> 4,
        porch: dv.getUint8(o + 9),
        // Standard house windows have a 46 cm half sash and 8.5 cm frame.
        // Keep the wider row house and curtain wall treatments separate.
        rowSash: B[k + 6] === 14 && B[k + 12] !== 3 && B[k + 12] !== 7,
        // a split foyer's door keeps the windows of both its levels clear (the wall shader's doorBay)
        split: styleOf(reg, id) === 1,
        datum: FOUND2[B[k + 6]] + KNEE[B[k + 6]],
        entrySteps: 250,
        sashSteps: (B[k + 6] <= 3 || B[k + 6] === 15) && B[k + 12] !== 3 && B[k + 12] !== 7 ? 250 : 0,
        pf: dv.getUint8(o + 10) / 250,
        pt: dv.getUint8(o + 11) / 250,
        gcol: dv.getUint16(o + 12, true),
        doors: null,
        win: null,
        attic: null,
        gar: null
      };
      let q = o + 20;
      const take = (c3) => {
        const a = [];
        for (let i = 0; i < c3; i++) a.push(dv.getUint8(q++) / 250);
        return a;
      };
      const c2 = [];
      for (let i = 0; i < 6; i++) c2.push(dv.getUint8(o + 14 + i));
      F.doors = take(c2[0]);
      F.win = [take(c2[1]), take(c2[2]), take(c2[3])];
      F.attic = take(c2[4]);
      const g = take(c2[5]), gw = dv.getUint8(q);
      F.gar = g.map((x, i) => [x, gw >> i & 1]);
      F.garageSteps = g.length <= 2 ? 250 : 0;
      if (roof) F.roofSections = () => roof;
      else if (reg.real && id < reg.real.n && reg.real.off[id + 1] > reg.real.off[id]) {
        const { dv: dv2, base, off: off2 } = reg.real, start = base + off2[id];
        F.roofSections = () => roof ?? (roof = readSections(dv2, start + 16 + 4 * dv2.getUint8(start), dv2.getUint8(start + 1)));
      }
      F.bays = [];
      F.dorm = [];
      F.awn = [];
      let e = q + 1;
      const end = o + n;
      if (e < end) {
        const nb = dv.getUint8(e++);
        for (let i = 0; i < nb && e + 3 <= end; i++, e += 3) F.bays.push([dv.getUint8(e) / 250, dv.getUint8(e + 1) / 250, dv.getUint8(e + 2)]);
      }
      if (e < end) {
        const nd = dv.getUint8(e++);
        for (let i = 0; i < nd && e + 2 <= end; i++, e += 2) F.dorm.push([dv.getUint8(e) / 250, dv.getUint8(e + 1)]);
      }
      if (e < end) {
        const na = dv.getUint8(e++);
        for (let i = 0; i < na && e < end; i++) F.awn.push(dv.getUint8(e++) / 250);
      }
      return F;
    }
    return null;
  }
  function exposedOpening(walls, i, x, half2, tu, tv) {
    const [u, v, p, q, len] = walls[i], du = (p - u) / len, dv = (q - v) / len;
    const along2 = du * tu + dv * tv;
    if (along2 <= 0) return false;
    const slope = (du * tv - dv * tu) / along2, width = half2 * along2;
    const cx = u + du * x, cy = v + dv * x;
    for (let j = 0; j < walls.length; j++) {
      if (j === i) continue;
      const [a, b, c2, d] = walls[j];
      const s0 = (a - cx) * tu + (b - cy) * tv, s1 = (c2 - cx) * tu + (d - cy) * tv;
      if (Math.max(s0, s1) <= -width || Math.min(s0, s1) >= width) continue;
      const z0 = (a - cx) * tv - (b - cy) * tu - slope * s0, z1 = (c2 - cx) * tv - (d - cy) * tu - slope * s1;
      if (Math.max(z0, z1) < -5e-3) continue;
      if (Math.abs(s1 - s0) < 1e-8) return false;
      const l = clamp2((-width - s0) / (s1 - s0), 0, 1), r = clamp2((width - s0) / (s1 - s0), 0, 1);
      if (Math.max(z0 + l * (z1 - z0), z0 + r * (z1 - z0)) >= -5e-3) return false;
    }
    return true;
  }
  function faceLayouts(F, env, walls) {
    if (!F) return null;
    const tf = (X, Y) => {
      const dx = X - env.mx, dy = Y - env.my;
      return [env.ca * dx + env.sa * dy, -env.sa * dx + env.ca * dy];
    };
    const L2 = tf(F.L[0], F.L[1]), R3 = tf(F.R[0], F.R[1]), W = Math.hypot(R3[0] - L2[0], R3[1] - L2[1]);
    if (W < 2) return null;
    const tu = (R3[0] - L2[0]) / W, tv = (R3[1] - L2[1]) / W;
    const spans2 = [], out = /* @__PURE__ */ new Map();
    const layout = (len) => ({
      win: [[], [], []],
      q: [[], [], [], []],
      attic: [],
      doors: [],
      gar: [],
      porch: null,
      bays: [],
      gcol: F.gcol,
      face: F.face,
      porchType: F.porch,
      storeys: F.storeys,
      gable: F.gable,
      len
    });
    for (let i = 0; i < walls.length; i++) {
      const [u0, v0, u1, v1, len] = walls[i];
      if (len < 1.2) continue;
      const s0 = (u0 - L2[0]) * tu + (v0 - L2[1]) * tv, s1 = (u1 - L2[0]) * tu + (v1 - L2[1]) * tv;
      const along2 = (s1 - s0) / len;
      if (along2 < 0.96 || Math.min(s1, W) - Math.max(s0, 0) < Math.min(len, W) * 0.4) continue;
      const d0 = (u0 - L2[0]) * tv - (v0 - L2[1]) * tu, d1 = (u1 - L2[0]) * tv - (v1 - L2[1]) * tu;
      const depth2 = Math.max(Math.abs(d0), Math.abs(d1));
      const direct = depth2 <= 1.6 + 1e-7;
      if (!direct && (along2 < 0.993 || depth2 > Math.min(4, W * 0.28) + 1e-7 || s0 < -0.18 || s1 > W + 0.18)) continue;
      const lay = layout(len);
      spans2.push({ i, s0, s1, d0, d1, direct, lay });
      if (direct) out.set(i, lay);
    }
    if (!out.size) return null;
    const candidates = spans2.filter((b) => b.direct || spans2.some((a) => a.direct && ((b.i - a.i + walls.length) % walls.length === 2 && Math.abs(a.s1 - b.s0) < 0.26 || (a.i - b.i + walls.length) % walls.length === 2 && Math.abs(b.s1 - a.s0) < 0.26)));
    let wings, edges, terminals, recesses;
    function traceWings() {
      const limit = Math.min(4, W * 0.28) + 1e-7, n = walls.length;
      edges = walls.map(([u, v, p, q, len], i) => {
        const s0 = (u - L2[0]) * tu + (v - L2[1]) * tv, s1 = (p - L2[0]) * tu + (q - L2[1]) * tv;
        const d0 = (u - L2[0]) * tv - (v - L2[1]) * tu, d1 = (p - L2[0]) * tv - (q - L2[1]) * tu;
        const inside2 = Math.min(s0, s1) >= -0.18 && Math.max(s0, s1) <= W + 0.18 && Math.max(Math.abs(d0), Math.abs(d1)) <= limit;
        return { i, s0, s1, d0, d1, len, inside: inside2 };
      });
      const anchors = new Set(spans2.filter((a) => a.direct && Math.max(Math.abs(a.d0), Math.abs(a.d1)) < 0.35).map((a) => a.i));
      function connected(start, step) {
        let prev = start, drift = 0, travel = 0;
        const origin = step > 0 ? start.d1 : start.d0;
        for (let k = 1; k < n; k++) {
          const e = edges[(prev.i + step + n) % n];
          const a = step > 0 ? prev : e, b = step > 0 ? e : prev;
          if (Math.abs(a.s1 - b.s0) > 0.01 || Math.abs(a.d1 - b.d0) > 0.01) return false;
          if (anchors.has(e.i)) return true;
          drift += Math.max(0, e.s0 - e.s1);
          travel += Math.abs(e.d1 - e.d0);
          if (!e.inside || drift > 0.1 || travel > Math.abs((step > 0 ? e.d1 : e.d0) - origin) + 0.3) return false;
          prev = e;
        }
        return false;
      }
      const result = [];
      for (const e of edges) {
        if (!e.inside || e.len < 1.2 || (e.s1 - e.s0) / e.len < Math.cos(25 * Math.PI / 180) || candidates.some((a) => a.i === e.i)) continue;
        if (connected(e, 1) || connected(e, -1)) result.push({ ...e, lay: layout(e.len) });
      }
      return result;
    }
    const at = (s2, q) => (q * W - s2.s0) * s2.lay.len / (s2.s1 - s2.s0);
    function packedPosition(s2, q, margin, steps, garage) {
      if (s2.direct) return null;
      const len = s2.lay.len, span = s2.s1 - s2.s0;
      const u = at(s2, q), dist = Math.min(u, len - u);
      if (dist >= margin || dist < 0.5 * W * len / (steps * span) || span >= W) return null;
      const pitch = garage ? 0.1 : len / 250;
      const guard = garage ? margin + 0.02 : margin;
      const lo = Math.ceil(guard / pitch), hi = Math.floor((len - guard) / pitch);
      if (lo > hi) return null;
      const code = clamp2(Math.round(u / pitch), lo, hi);
      const x = code * pitch, roundTrip = (s2.s0 + span * x / len) / W;
      if (Math.abs(roundTrip - q) * steps >= 0.5 - 1e-8 || Math.min(x, len - x) < guard) return null;
      return exposedOpening(walls, s2.i, x, guard, tu, tv) ? x : null;
    }
    function place(q, margin, add, kind = "opening", floor = 0) {
      let best = null, rank = -Infinity, x = 0;
      for (const s2 of candidates) {
        const u2 = at(s2, q), edge = Math.min(u2, s2.lay.len - u2);
        if (edge <= -0.3 || !s2.direct && edge < margin - 1e-7) continue;
        const depth2 = s2.d0 + (s2.d1 - s2.d0) * u2 / s2.lay.len;
        const score = (edge >= 0 ? 16 : 0) + depth2 + 1e-3 * Math.min(edge, margin);
        if (score > rank) {
          rank = score;
          best = s2;
          x = u2;
        }
      }
      if (!best) {
        wings ?? (wings = traceWings());
        for (const s2 of wings) {
          const u2 = at(s2, q), clear = margin + (margin >= 1.42 ? Math.max(0.05, s2.len / 500) : 0);
          if (Math.min(u2, s2.len - u2) < clear || !exposedOpening(walls, s2.i, u2, clear, tu, tv)) continue;
          if (best) return;
          best = s2;
          x = u2;
        }
        if (!best && kind !== "bay") {
          terminals ?? (terminals = terminalWings(edges, W));
          for (const s2 of terminals) {
            const u2 = wingPosition(s2, W, q, margin);
            if (u2 == null) continue;
            const clear = margin + Math.max(0.05, s2.len / 500);
            if (best || !exposedOpening(walls, s2.i, u2, clear, tu, tv)) return;
            best = s2;
            x = u2;
          }
          if (best) best.lay ?? (best.lay = out.get(best.i) || layout(best.len));
        }
        const steps = kind === "sash" ? F.sashSteps : kind === "garage" ? F.garageSteps : 0;
        if (!best && steps && Math.round(q * steps) / steps === q) {
          for (const s2 of candidates.concat(wings)) {
            const u2 = packedPosition(s2, q, margin, steps, kind === "garage");
            if (u2 == null) continue;
            if (best) return;
            best = s2;
            x = u2;
          }
        }
        const rowSash = kind === "sash" && F.rowSash;
        const intervalSteps = kind === "entry" ? F.entrySteps : rowSash ? 250 : steps;
        if (!best && intervalSteps === 250 && Math.round(q * 250) / 250 === q) {
          recesses ?? (recesses = recessedEnds(edges, W));
          for (const e of recesses) {
            const half3 = rowSash ? 0.65 : margin;
            const u2 = uniqueRecessPosition(edges, e, W, q, half3);
            if (u2 == null) continue;
            const clear = Math.max(kind === "entry" ? 1 : 0, half3 + Math.max(0.05, e.len / 500));
            if (Math.min(u2, e.len - u2) < clear) continue;
            if (best || !exposedOpening(walls, e.i, u2, clear, tu, tv)) return;
            if (kind === "entry") {
              const [a, b, c2, d] = walls[e.i];
              if (!exposedOpening(walls, e.i, u2, clear, (c2 - a) / e.len, (d - b) / e.len)) return;
            }
            e.lay ?? (e.lay = out.get(e.i) || layout(e.len));
            best = e;
            x = u2;
          }
        }
        if (!best) return;
      }
      const { lay, i } = best;
      out.set(i, lay);
      const from = clamp2(x, 0, lay.len);
      let u = from;
      if ((kind === "sash" || kind === "garage") && Math.min(x, lay.len - x) < (kind === "sash" && F.rowSash ? 0.65 : margin) - 1e-9) {
        const room = kind === "garage" ? margin + 0.02 : sash + 0.14, pitch = kind === "garage" ? 0.1 : lay.len / 250;
        const lo = Math.ceil(room / pitch - 1e-9) * pitch, hi = Math.floor((lay.len - room) / pitch + 1e-9) * pitch;
        if (lo <= hi && Math.abs(clamp2(x, lo, hi) - x) <= 0.102 * W + 0.08) u = clamp2(x, lo, hi);
      }
      if (kind === "sash" && u !== from && F.roofSections && dropsAtCorner(
        walls[i],
        from,
        u,
        sash + 0.09,
        F.roofSections(),
        floor ? F.split ? 1.25 + floor * 2.3 : (F.datum ?? 0.5) + (floor + 1) * (F.rowSash ? 2.5 : 2.3) : 0
      )) u = from;
      add(lay, u, best, from);
    }
    const sash = F.rowSash ? 0.56 : 0.46, half2 = (g) => g[1] ? 2.45 : 1.3, low = (f) => f === 0 || f === 1 && F.split;
    const moved = [];
    const keep = (lay, list, entry, u, from) => {
      if (u !== from) moved.push([lay, list, list.length, from]);
      list.push(entry);
    };
    for (let f = 0; f < 3; f++) for (const q of F.win[f]) place(q, 0.55, (lay, u, s2, from) => {
      keep(lay, lay.win[f], u, u, from);
      lay.q[f].push(q);
    }, "sash", f);
    for (const q of F.attic) place(q, 0.45, (lay, u) => {
      lay.attic.push(u);
      lay.q[3].push(q);
    });
    for (const q of F.doors) place(q, 0.6, (lay, u) => lay.doors.push(clamp2(u, 0.6, lay.len - 0.6)), "entry");
    for (const [q, d] of F.gar) place(q, d ? 2.57 : 1.42, (lay, u, s2, from) => keep(lay, lay.gar, [u, d], u, from), "garage");
    for (const [lay, list, k, from] of moved) {
      const car = list === lay.gar, u = car ? list[k][0] : list[k], slack = 0.05 + lay.len / 500;
      const near = (c2, reach) => Math.abs(u - c2) < reach + slack && Math.abs(u - c2) < Math.abs(from - c2);
      let crowded;
      if (car) {
        const hw = half2(list[k]);
        crowded = lay.doors.some((c2) => near(c2, hw + 0.7)) || list.some((g, j) => j !== k && near(g[0], hw + half2(g) + 0.24)) || lay.win.some((row, f) => low(f) && row.some((c2) => near(c2, hw + sash + 0.1) && Math.abs(from - c2) >= hw + 0.25));
      } else {
        crowded = list.some((c2, j) => j !== k && near(c2, 2 * sash + 0.09)) || low(lay.win.indexOf(list)) && (lay.doors.some((c2) => near(c2, sash + 1.005)) || lay.gar.some((g) => near(g[0], half2(g) + sash + 0.1)));
      }
      if (crowded) {
        if (car) list[k][0] = from;
        else list[k] = from;
      }
    }
    for (const [q0, q1, st2] of F.bays || []) place((q0 + q1) / 2, 0.5, (lay, u, s2) => {
      const a = clamp2(at(s2, q0), 0.1, lay.len - 0.1), b = clamp2(at(s2, q1), 0.1, lay.len - 0.1);
      if (b - a > 1) lay.bays.push([a, b, Math.max(1, st2)]);
    }, "bay");
    if (F.pt > F.pf) for (const s2 of wings ? candidates.concat(wings.filter((s3) => out.has(s3.i))) : candidates) {
      const lay = s2.lay;
      const a = clamp2(at(s2, F.pf), 0, lay.len), b = clamp2(at(s2, F.pt), 0, lay.len);
      if (b - a > 1.5) {
        lay.porch = [a, b];
        out.set(s2.i, lay);
      }
    }
    if (F.face === 0 && F.doors.length === 1) for (const [i, lay] of out) {
      const x = lay.doors[0], len = lay.len;
      if (len < 2 || len > 2.5 || x == null || Math.min(x, len - x) < 0.95 || lay.gar.length || lay.win[0].length) continue;
      const [a, b, c2, d] = walls[i];
      if (exposedOpening(walls, i, x, 0.95, (c2 - a) / len, (d - b) / len)) lay.narrowEntry = true;
    }
    return out;
  }
  function entranceWall(lays, fallback) {
    let best = fallback, rank = -1;
    if (lays) for (const [i, lay] of lays) {
      if (lay.face !== 0 || lay.len < 2.5 && !lay.narrowEntry) continue;
      const score = (lay.doors.length ? 8 : 0) + (lay.porch ? 4 : 0) + (i === fallback ? 2 : 0) + Math.min(lay.len / 100, 1);
      if (score > rank) {
        best = i;
        rank = score;
      }
    }
    return best;
  }
  var SILL_CLEARANCE = 0.1;
  function stepLayouts(F, env, walls, lays, pieces, steps, cls, record) {
    if (!F || !lays || !steps.length || cls === CLS.ROW && !F.rowSash) return null;
    const tf = (X, Y) => {
      const dx = X - env.mx, dy = Y - env.my;
      return [env.ca * dx + env.sa * dy, -env.sa * dx + env.ca * dy];
    };
    const L2 = tf(F.L[0], F.L[1]), R3 = tf(F.R[0], F.R[1]), W = Math.hypot(R3[0] - L2[0], R3[1] - L2[1]);
    if (W < 2) return null;
    const tu = (R3[0] - L2[0]) / W, tv = (R3[1] - L2[1]) / W;
    const onFace = (u, v) => [(u - L2[0]) * tu + (v - L2[1]) * tv, (u - L2[0]) * tv - (v - L2[1]) * tu];
    const sash = F.rowSash ? 0.56 : 0.46, room = sash + 0.14, most = 0.102 * W + 0.08, limit = Math.min(4, W * 0.28) + 1e-7;
    const sill = cls === 1 || cls === 2 ? 0.9 : sash > 0.5 ? 0.85 : 0.82, found = FOUND2[cls], storeys = F.storeys || record;
    const back = [];
    steps.forEach((st2, n) => {
      const [s0, d0] = onFace(st2.u0, st2.v0), [s1, d1] = onFace(st2.u1, st2.v1);
      if (st2.len >= 2 * room && (s1 - s0) / st2.len >= Math.cos(25 * Math.PI / 180) && Math.max(Math.abs(d0), Math.abs(d1)) <= limit)
        back.push({ n, st: st2, s0, s1, d0, d1, rows: [[], [], []], attic: [] });
    });
    if (!back.length) return null;
    const can = (b, f) => wallStoreys(cls, b.st.eave, storeys, f > 1 ? [[], [0], [0]] : [[], [0], []]) > f;
    const packed = (len, x) => Math.round(x * 250 / len) * len / 250;
    const gableAt = (st2, x) => {
      if (!st2.gable || cls === 4 || Math.min(x, st2.len - x) <= 1.6 + st2.len / 500 + 1e-6) return false;
      x = packed(st2.len, x);
      return Math.min(st2.top(x - 0.44), st2.top(x), st2.top(x + 0.44)) >= st2.eave + 1.64;
    };
    const gableClear = (st2, x) => {
      x = packed(st2.len, x);
      return Math.max(st2.under(x - 0.44), st2.under(x), st2.under(x + 0.44)) <= st2.eave + 0.6 - SILL_CLEARANCE;
    };
    const gablePlace = (st2, x) => {
      const pitch = st2.len / 250;
      let at = gableAt(st2, x) ? x : null;
      for (let k = 1; at === null && k * pitch <= most; k++) for (const c2 of [x - k * pitch, x + k * pitch]) if (at === null && gableAt(st2, c2)) at = c2;
      return at !== null && gableClear(st2, at) ? at : null;
    };
    let unplaced = false;
    for (const [i, lay] of lays) {
      const [u0, v0, u1, v1, len] = walls[i], [s0, d0] = onFace(u0, v0), [s1, d1] = onFace(u1, v1);
      if (!(s1 - s0 > 1e-6)) continue;
      for (let f = 1; f < 3; f++) lay.win[f].forEach((u, k) => {
        const pc = pieces.find((p) => p.i === i && u >= p.a0 - 1e-6 && u <= p.a1 + 1e-6);
        if (!pc || f < pc.lev) return;
        const center2 = Math.round(u * 250 / len) * len / 250;
        if (pieces.some((p) => p.i === i && f < p.lev && p.a0 < center2 + room && p.a1 > center2 - room)) return;
        const s2 = lay.q[f][k] * W, t = (s2 - s0) / (s1 - s0);
        if (Math.abs(t * len - u) > most + len / 250) return;
        const depth2 = d0 + (d1 - d0) * clamp2(t, 0, 1);
        let best = null;
        for (const b of back) {
          if (s2 < b.s0 || s2 > b.s1 || !can(b, f)) continue;
          const x = (s2 - b.s0) / (b.s1 - b.s0), d = b.d0 + (b.d1 - b.d0) * x;
          if (d < depth2 - 0.3 && (!best || d > best.d)) best = { b, d, x: x * b.st.len };
        }
        if (best) best.b.rows[f].push(best.x);
      });
      lay.attic.forEach((u, k) => {
        const pc = pieces.find((p) => p.i === i && u >= p.a0 - 1e-6 && u <= p.a1 + 1e-6);
        if (!pc) return;
        const center2 = Math.round(u * 250 / len) * len / 250;
        if (pieces.some((p) => p !== pc && p.i === i && p.gable && p.a0 < center2 + 0.44 && p.a1 > center2 - 0.44)) return;
        if (pc.gable && Math.max(...[center2 - 0.44, center2 - 0.22, center2, center2 + 0.22, center2 + 0.44].map((x) => pc.top(x))) >= pc.eave + 0.6) {
          if (Math.min(u, len - u) <= 1.6 || pc.top(u) < pc.eave + 1.08) unplaced = true;
          return;
        }
        const s2 = lay.q[3][k] * W, t = (s2 - s0) / (s1 - s0);
        if (Math.abs(t * len - u) > most + len / 250) return;
        const depth2 = d0 + (d1 - d0) * clamp2(t, 0, 1);
        let best = null;
        for (const b of back) {
          if (s2 < b.s0 || s2 > b.s1) continue;
          const k2 = (s2 - b.s0) / (b.s1 - b.s0), d = b.d0 + (b.d1 - b.d0) * k2;
          if (!(d < depth2 - 0.3) || best && d <= best.d) continue;
          const x = gablePlace(b.st, k2 * b.st.len);
          if (x !== null) best = { b, d, x };
        }
        if (!best) unplaced = true;
        else if (!best.b.attic.some((c2) => Math.abs(packed(best.b.st.len, c2) - packed(best.b.st.len, best.x)) < 0.9)) best.b.attic.push(best.x);
      });
    }
    let out = null;
    for (const b of back) {
      const { st: st2 } = b, len = st2.len, pitch = len / 250, slack = 0.05 + len / 500;
      const lo = Math.ceil(room / pitch - 1e-9) * pitch, hi = Math.floor((len - room) / pitch + 1e-9) * pitch;
      if (lo > hi || !(b.rows[1].length || b.rows[2].length)) continue;
      let rows = b.rows.map((row) => {
        const kept = row.filter((x) => Math.min(x, len - x) >= (F.rowSash ? 0.65 : 0.55) - 1e-9);
        for (const x of row) {
          if (kept.includes(x)) continue;
          const u = clamp2(x, lo, hi);
          if (Math.abs(u - x) <= most && !kept.some((c2) => Math.abs(u - c2) < 2 * sash + 0.09 + slack && Math.abs(u - c2) < Math.abs(x - c2))) kept.push(u);
        }
        return kept.sort((x, y) => x - y);
      });
      for (let pass = 0; pass < 4; pass++) {
        const lev = wallStoreys(cls, st2.eave, storeys, rows), fh = Math.max((st2.eave - found - KNEE[cls]) / lev, 2.2);
        const next = rows.map((row, f) => f >= lev ? [] : row.filter((x) => {
          const top = found + f * fh + sill - SILL_CLEARANCE;
          const center2 = packed(len, x);
          if (f === 2 && lev > 3) return false;
          return st2.under(center2 - sash) <= top && st2.under(center2) <= top && st2.under(center2 + sash) <= top;
        }));
        const settled = next.every((row, f) => row.length === rows[f].length);
        rows = next;
        if (!settled) continue;
        if (!(rows[1].length || rows[2].length)) break;
        const attic = b.attic.length ? b.attic.sort((x, y) => x - y).slice(0, 4) : unplaced && gableAt(st2, len / 2) && gableClear(st2, len / 2) ? [len / 2] : [];
        (out ?? (out = /* @__PURE__ */ new Map())).set(b.n, { win: rows, attic, doors: [], gar: [], bays: [], gcol: 0, storeys: F.storeys, len, eave: st2.eave });
        break;
      }
    }
    return out;
  }
  function openings(M2, floor, row, len) {
    const n = Math.min(floor === 3 ? 4 : 12, row.length);
    for (let i = 1; i < n; i++) if (row[i] < row[i - 1]) {
      row = row.slice(0, n).sort((a, b) => a - b);
      break;
    }
    for (let i = 0; i < n; i++) {
      const q = 1 + clamp2(Math.round(row[i] * 250 / len), 0, 250);
      M2.L[floor + 4 * Math.floor(i / 3)] |= q << i % 3 * 8;
    }
    M2.packs = Math.max(M2.packs, Math.ceil(n / 3));
    while (M2.rows.length < M2.packs) M2.rows.push(new Float32Array(M2.cap * 4));
  }
  function layoutAttrs(M2, lay, len) {
    M2.packs = 0;
    M2.L.fill(0);
    if (!lay) {
      M2.D.fill(0);
      return;
    }
    M2.anyLay = true;
    for (let f = 0; f < 3; f++) openings(M2, f, lay.win[f], len);
    openings(M2, 3, lay.attic, len);
    M2.D[0] = lay.doors.length > 1 ? 32768 | Math.min(Math.round(lay.doors[1] * 10), 16383) : 0;
    for (let g = 0; g < 2; g++) {
      const G = lay.gar[g];
      M2.D[1 + g] = G ? 32768 | (G[1] ? 16384 : 0) | Math.min(Math.round(G[0] * 10), 16383) : 0;
    }
    M2.D[3] = lay.gar.length ? lay.gcol : 0;
    if (lay.doors.length > 2 || lay.gar.length > 2) {
      const pos = (u) => 1 + clamp2(Math.round(u * 250 / len), 0, 250);
      if (lay.doors.length > 2) M2.L[7] |= pos(lay.doors[2]) << 8;
      if (lay.gar.length > 2) {
        M2.L[7] |= pos(lay.gar[2][0]) << 16;
        if (lay.gar[2][1]) M2.D[0] |= 16384;
      }
      M2.packs = Math.max(2, M2.packs);
      while (M2.rows.length < M2.packs) M2.rows.push(new Float32Array(M2.cap * 4));
    }
  }
  function featsOf(reg, id) {
    const F = reg && reg.hf;
    if (!F || !F.n) return null;
    let lo = 0, hi = F.n;
    while (lo < hi) {
      const m = lo + hi >> 1;
      if (F.b[m] < id) lo = m + 1;
      else hi = m;
    }
    if (lo >= F.n || F.b[lo] !== id) return null;
    const out = [];
    for (let i = lo; i < F.n && F.b[i] === id; i++) out.push([F.k[i], F.p[i], F.len[i]]);
    return out;
  }
  function styleOf(reg, id) {
    const fs = featsOf(reg, id);
    if (fs) {
      for (const [kind, o, n] of fs) if (kind === 3 && n >= 1) return reg.hf.dv.getUint8(o);
    }
    return 0;
  }
  var SPLIT_FLOOR = 1.25;
  var gb = (yd) => yd && yd.grilles >= 1 && yd.grilles <= 3 ? yd.grilles << 7 : 0;
  function yardOf(reg, id) {
    const fs = featsOf(reg, id);
    if (fs) for (const [kind, o, n] of fs) {
      if (kind !== 5 || n < 4) continue;
      const dv = reg.hf.dv, b = (i) => i < n ? dv.getUint8(o + i) : 255;
      return { fence: b(0), mailbox: b(1), shrubs: b(2), drive: b(3), porchRoof: b(4), posts: b(5), railing: b(6), solar: b(7), grilles: b(8) };
    }
    return null;
  }
  var RULE_PORCH = { [CLS.HOUSE]: [0.65, 0.015, 0.46], [CLS.MULTI]: [0.72, 0.08, 0.36], [CLS.TRIPLE]: [0.74, 0.36, 0.42] };
  function rulePorch(cls, id, seed, tb, mat) {
    if ((tb | 0) & 2 || (mat === 1 || mat === 2) && cls === CLS.ROW) return -1;
    const r = RULE_PORCH[cls];
    if (!r || h1(id * 13 + 7, seed + 41) >= (mat === 1 ? r[2] : r[0])) return -1;
    return h1(id * 17 + 3, seed + 59) < r[1] ? 2 : 0;
  }
  var brickCore = (cls, mat, env) => (mat === 1 && (cls === CLS.ROW || cls === CLS.MULTI) || mat === 2 && cls === CLS.ROW) && !!env && env.core(0, 0) >= 0.6;
  function porchesOf(reg, id, P2, nv, front, cls, seed, tb, lay, mat) {
    if (front < 0) return null;
    let type = -1;
    const fs = featsOf(reg, id);
    if (fs) {
      for (const [kind, o, n] of fs) if (kind === 2) {
        type = n >= 1 ? reg.hf.dv.getUint8(o) & 3 : 0;
        break;
      }
    }
    if (lay?.face === 0) {
      if (lay.porchType !== 2 && lay.porchType !== 3) return null;
      type = lay.porchType === 3 ? 2 : 0;
    } else if (type < 0) type = rulePorch(cls, id, seed, tb, mat);
    if (type < 0) return null;
    const j = (front + 1) % nv, len = Math.hypot(P2[j * 3] - P2[front * 3], P2[j * 3 + 1] - P2[front * 3 + 1]);
    if (len < 3) return null;
    const multi = cls === CLS.TRIPLE || cls === CLS.MULTI || cls === CLS.ROW;
    const du = lay && lay.doors.length ? lay.doors[0] : doorAt(len, cls, seed, tb), pw = multi || len < 9 ? len : clamp2(len * 0.45, 3, 6);
    let a0 = clamp2(du - pw / 2, 0, len - pw), a1 = a0 + pw;
    if (lay && lay.porch && lay.porch[1] - lay.porch[0] >= 2) {
      a0 = lay.porch[0];
      a1 = lay.porch[1];
    }
    return [{ edge: front, a0, a1, dep: type === 2 ? 2.1 : 1.9, decks: type === 2 ? 3 : 1, type, door: NaN }];
  }
  function site2(M2, setM, wall3, depth2, cls, levels, seed, porch, found, y0, yb, r1, r2, r3, env, lay, mat, yd, garageWalls, outline) {
    if (!(cls <= CLS.TRIPLE || cls === CLS.ROW || cls === CLS.MULTI)) return;
    const [p0u, p0v, p1u, p1v, nu, nv, len] = wall3;
    const tu = (p1u - p0u) / len, tv = (p1v - p0v) / len;
    const noDoor = !!lay && !lay.doors.length;
    const du = porch && typeof porch === "object" && porch.door === porch.door ? porch.door : lay && lay.doors.length ? lay.doors[0] : doorAt(len, cls, seed, M2.T[3]);
    const floorY = y0 + found;
    let walkFrom = 0.25;
    let walkAl = du;
    let pSpan = null;
    const wbox = wallBox(M2, p0u, p0v, tu, tv, nu, nv);
    if (porch && typeof porch === "object") {
      walkFrom = noDoor ? -1 : porch.walkFrom;
      pSpan = [porch.a0, porch.a1];
    } else if (noDoor) {
      walkFrom = -1;
    } else if (porch && len > 4.2) {
      const full = cls !== CLS.TRIPLE || (seed & 2) > 0;
      const pw = full ? len : Math.max(3, len * 0.55);
      const start = full ? 0 : clamp2(du - pw / 2, 0, len - pw);
      const [a0, a1] = lay?.porch || [start, start + pw];
      const stacked = lay?.face === 0 ? lay.porchType === 3 : cls === CLS.TRIPLE;
      const dep = stacked ? 2.1 : 1.9;
      const decks = stacked ? Math.min(levels, 3) : !lay && cls === CLS.MULTI && seed & 4 ? 2 : 1;
      const fh = FLOOR[cls];
      walkFrom = porchAt(M2, setM, p0u, p0v, tu, tv, nu, nv, a0, a1, dep, floorY, floorY + decks * fh - 0.25, yb, du, decks, fh, yd, env);
      pSpan = [a0, a1];
    } else if (found > 0.2 && (len > 2.5 || lay?.narrowEntry)) {
      const ground = (al, o) => env ? env.groundAt(p0u + tu * al + nu * o, p0v + tv * al + nv * o) : yb + 0.6;
      const edge = stairClearance(env, p0u + tu * du, p0v + tv * du, tu, tv, nu, nv, 0.8, 6.5);
      const { bottom, height: H, steps: tr, rise, turn, land, tread, reach } = stairPlan(floorY, yb, du, len, edge, ground);
      const run = tr * tread;
      pSpan = turn > 0 ? [du - 0.8, du + 0.8 + run] : turn < 0 ? [du - 0.8 - run, du + 0.8] : [du - 0.8, du + 0.8];
      setM(MAT.CONCRETE);
      M2.W[0] = brickCore(cls, mat, env) ? -3 : 1.6;
      M2.W[1] = 0;
      M2.W[2] = 0;
      M2.W[3] = -1;
      if (H > 1.4) {
        if (brickCore(cls, mat, env) && land > 0.5) {
          const bottomY = Math.max(yb, bottom - 0.13);
          for (const x of [du - 0.65, du + 0.65]) {
            wbox(x - 0.205, x + 0.205, land - 0.355, land + 0.055, bottomY, bottom + 0.21, 55);
            wbox(x - 0.19, x + 0.19, land - 0.34, land + 0.04, floorY - 0.49, floorY - 0.306, 63);
          }
          wbox(du - 0.838, du + 0.838, 0.01, land + 0.048, floorY - 0.105, floorY + 8e-3, 63);
        }
        wbox(du - 0.8, du + 0.8, 0, land, floorY - 0.32, floorY, 55);
        wbox(du - 0.8, du - 0.5, land - 0.3, land, yb, floorY - 0.32, 55);
        wbox(du + 0.5, du + 0.8, land - 0.3, land, yb, floorY - 0.32, 55);
      } else wbox(du - 0.8, du + 0.8, 0, land, yb, floorY, 55);
      const open = H > 1.12;
      const lip = brickCore(cls, mat, env) && tread > 0.145 && rise > 0.105 && land > 0.43;
      for (let i = 1; i <= tr; i++) {
        const top = floorY - i * rise, base = open && i < tr ? top - rise - 0.13 : Math.min(yb, bottom - 0.1);
        if (!turn) {
          const p = land + (i - 1) * tread, q = land + i * tread;
          if (lip) {
            wbox(du - 0.773, du + 0.773, p, q - 0.035, base, top - 0.057, open ? 59 : 51);
            wbox(du - 0.8, du + 0.8, p, q, top - 0.057, top, 63);
          } else wbox(du - 0.8, du + 0.8, p, q, base, top, open ? 63 : 55);
        } else {
          const a0 = turn > 0 ? du + 0.8 + (i - 1) * tread : du - 0.8 - i * tread;
          if (lip) {
            wbox(a0 + (turn < 0 ? 0.035 : 0), a0 + tread - (turn > 0 ? 0.035 : 0), 0.077, land - 0.127, base, top - 0.057, open ? 59 : 51);
            wbox(a0, a0 + tread, 0.05, land - 0.1, top - 0.057, top, 63);
          } else wbox(a0, a0 + tread, 0.05, land - 0.1, base, top, open ? 63 : 55);
        }
      }
      if (open && run > 0.08 && (!turn || land > 0.38)) {
        const along2 = turn || 1, width = turn ? land - 0.15 : 1.6;
        const unit = turn ? [tu * along2, 0, tv * along2] : [nu, 0, nv];
        const cross = turn ? [nu, 0, nv] : [tu, 0, tv], up = [0, 1, 0];
        const origin = turn ? du + turn * 0.8 : du - 0.8, out = turn ? 0.05 : land;
        const point = (x, z, y) => [
          p0u + tu * origin + nu * out + x * unit[0] + z * cross[0],
          y,
          p0v + tv * origin + nv * out + x * unit[2] + z * cross[2]
        ];
        const t0 = floorY - 0.028, t1 = bottom + rise - 0.028;
        const depth3 = Math.max(0.29, rise + 0.115);
        const floorN = [-(t0 - t1) * unit[0], -run, -(t0 - t1) * unit[2]].map((v) => v / Math.hypot(run, t0 - t1));
        for (const lo of [0.025, width - 0.159]) {
          const hi = lo + 0.134;
          const p = point(0, lo, t0 - depth3), q = point(run, lo, t1 - depth3), r = point(run, hi, t1 - depth3), s2 = point(0, hi, t0 - depth3);
          const a = point(0, lo, t0), b = point(run, lo, t1), c2 = point(run, hi, t1), d = point(0, hi, t0);
          M2.face(p, q, b, a, cross.map((x) => -x), unit, up);
          M2.face(s2, r, c2, d, cross, unit, up);
          M2.face(p, q, r, s2, floorN, unit, cross);
          M2.face(a, b, c2, d, floorN.map((x) => -x), unit, cross);
          M2.face(q, r, c2, b, unit, cross, up);
        }
      }
      walkFrom = turn ? 0.1 : reach;
      if (turn) walkAl = du + turn * (0.8 + run + 0.62);
      if (H > 0.6) {
        setM(MAT.RAIL);
        M2.W[0] = 0;
        M2.W[3] = -2;
        const Q = (al, o) => [p0u + tu * al + nu * o, p0v + tv * al + nv * o];
        const railQ = (q0, q1, y0r, y1r, n) => {
          const ln = Math.hypot(q1[0] - q0[0], q1[1] - q0[1]);
          const i0 = M2.v(q0[0], y0r, q0[1], n[0], 0, n[1], 0, 0), i1 = M2.v(q1[0], y1r, q1[1], n[0], 0, n[1], ln, 0);
          const i2 = M2.v(q1[0], y1r + 0.95, q1[1], n[0], 0, n[1], ln, 0.95), i3 = M2.v(q0[0], y0r + 0.95, q0[1], n[0], 0, n[1], 0, 0.95);
          M2.quad(i0, i1, i2, i3);
        };
        if (!turn) {
          for (const sg of [-1, 1]) {
            const al = du + sg * 0.76, n = [tu * sg, tv * sg];
            railQ(Q(al, 0.05), Q(al, land), floorY, floorY, n);
            if (run > 0.01) railQ(Q(al, land), Q(al, walkFrom), floorY, bottom + rise, n);
          }
        } else {
          const far = du - turn * 0.78, foot = du + turn * (0.8 + run);
          railQ(Q(far, 0.05), Q(far, land - 0.02), floorY, floorY, [-tu * turn, -tv * turn]);
          railQ(Q(far, land - 0.02), Q(du + turn * 0.8, land - 0.02), floorY, floorY, [nu, nv]);
          railQ(Q(du + turn * 0.8, land - 0.12), Q(foot, land - 0.12), floorY, bottom + rise, [nu, nv]);
        }
        if (brickCore(cls, mat, env)) {
          setM(MAT.CARDARK);
          const post3 = (a, o, y) => {
            wbox(a - 0.034, a + 0.034, o - 0.034, o + 0.034, y - 0.14, y + 0.97, 55);
            wbox(a - 0.056, a + 0.056, o - 0.056, o + 0.056, y + 0.94, y + 1.006, 55);
          };
          if (turn) {
            post3(du - turn * 0.78, land - 0.02, floorY);
            post3(du + turn * 0.8, land - 0.1, floorY);
            post3(du + turn * (0.8 + run), land - 0.12, bottom + rise);
          } else for (const s2 of [-1, 1]) {
            post3(du + s2 * 0.76, land, floorY);
            post3(du + s2 * 0.76, reach, bottom + rise);
          }
        }
        M2.W[3] = -1;
      }
    }
    if (env && cls !== CLS.GARAGE && cls !== CLS.BARN) {
      const at = (al, o) => [p0u + tu * al + nu * o, p0v + tv * al + nv * o];
      const strip = (al, wid, o0, o1, lift = 0.07, u0 = 0) => {
        const n = Math.max(1, Math.ceil((o1 - o0) / 2.2));
        let pl = -1, pr = -1;
        for (let i = 0; i <= n; i++) {
          const o = o0 + (o1 - o0) * i / n, L2 = at(al - wid / 2, o), Rr = at(al + wid / 2, o);
          const il = M2.v(L2[0], env.groundAt(L2[0], L2[1]) + lift, L2[1], 0, 1, 0, u0, o), ir = M2.v(Rr[0], env.groundAt(Rr[0], Rr[1]) + lift, Rr[1], 0, 1, 0, u0 + wid, o);
          if (i > 0) M2.quad(pl, pr, ir, il);
          pl = il;
          pr = ir;
        }
      };
      M2.W[0] = 0;
      M2.W[1] = 0;
      M2.W[2] = 0;
      M2.W[3] = -1;
      let bricked = false;
      if (brickCore(cls, mat, env) && len > 3) {
        const Y = env.roadEdge(p0u + tu * len / 2 + nu * 0.5, p0v + tv * len / 2 + nv * 0.5, nu, nv, 30);
        const bk = Y > 0 ? env.back(...at(len / 2, 0.2 + Y)) : -1;
        const fo = bk >= 0 ? 0.5 + Y - (bk > 0 ? bk : 1.2) - 0.05 : -1;
        if (fo > 0.8 && fo < 9) {
          let n = 0, pav = 0;
          for (let a = 0.5; a < len; a += 1) for (let o = 0.5; o < fo; o += 0.8) {
            const S = at(a, o), k = env.lc(S[0], S[1]);
            if (k < 0) continue;
            n++;
            if (k === 1) pav++;
          }
          if (n >= 3 && pav >= 0.6 * n) {
            setM(MAT.BRICK);
            M2.W[0] = -2;
            strip(len / 2, len, 0.02, fo, 0.05);
            M2.W[0] = 0;
            bricked = true;
          }
        }
      }
      let mbAl = NaN, mbOut = 0, mbW = 0;
      const edge = (a, o, max) => env.roadEdge(...at(a, o), nu, nv, max, true);
      if (walkFrom >= 0 && !bricked) {
        const reach = edge(walkAl, walkFrom + 0.3, 30);
        if (reach > 0.5) {
          const walk = yardPath(env, wall3, at, outline, walkAl, 1.15, walkFrom - 0.05, walkFrom + 0.3 + reach);
          if (walk) {
            setM(MAT.CONCRETE);
            layPaving(M2, at, walk, tu, tv, nu, nv);
            if (reach > 1.5 && reach < 25) {
              mbAl = walkAl;
              mbOut = walk.road;
              mbW = walk.width;
            }
          }
        }
      }
      const reserved = (a, half2) => walkFrom >= 0 && Math.abs(walkAl - a) < half2 + 0.63 || pSpan && a + half2 > pSpan[0] && a - half2 < pSpan[1] || lay?.doors.some((x) => Math.abs(x - a) < half2 + 0.6);
      const garages = garageAprons(wall3, lay?.gar, garageWalls);
      const drives = [];
      if (lay?.gar.length || garageWalls?.length) {
        for (const g of garages) {
          const { a, width, start, skew } = g;
          if (reserved(a, width / 2) || drives.some((d) => Math.abs(d.a - a) < (d.width + width) * 0.5)) continue;
          const r = edge(a, start + 0.4, 40);
          if (r <= 2.5) continue;
          const path = yardPath(env, wall3, at, outline, a, width, start, start + 0.4 + r, skew);
          if (path) drives.push(path);
        }
      } else if (cls !== CLS.ROW && len > 4 && yd?.drive !== 0) {
        const candidates = [];
        let known = false;
        for (const a of [-1.85, len + 1.85, -3.6, len + 3.6, len * 0.2, len * 0.5, len * 0.8]) {
          if (reserved(a, 1.5)) continue;
          const r = edge(a, 0.4, 32);
          if (r <= 2.5) continue;
          let seen = 0, paved = 0;
          for (let o = 1; o < r - 0.5; o++) for (const dx of [-0.8, 0, 0.8]) {
            const k = env.lc(...at(a + dx, o));
            if (k < 0) continue;
            seen++;
            if (k === 1) paved++;
          }
          if (seen >= 3) {
            known = true;
            if (paved >= seen * 0.6) candidates.push({ a, r, score: paved / seen });
          }
        }
        if (!known && r3 < 0.74) {
          const a = seed & 8 ? -1.85 : len + 1.85, r = edge(a, 0.4, 32);
          if (r > 2.5 && !reserved(a, 1.5)) candidates.push({ a, r, score: 0 });
        }
        candidates.sort((x, y) => y.score - x.score);
        for (const { a, r } of candidates) {
          const beside = a < 0 || a > len;
          const start = beside ? -Math.min(6.5, Math.max(3, depth2 * 0.6)) : 0.15;
          const path = yardPath(env, wall3, at, outline, a, 2.7, start, 0.4 + r);
          if (path) {
            path.beside = beside;
            drives.push(path);
            break;
          }
        }
      }
      for (const drive of drives) {
        const { a, width, road } = drive;
        if (road < 30) {
          mbAl = a;
          mbOut = road;
          mbW = width;
        }
        const dm = yd?.drive;
        if (dm === 2) setM(MAT.CONCRETE);
        else if (dm === 4) {
          setM(MAT.BRICK);
          M2.W[0] = -2;
        } else {
          setM(MAT.ASPHALT);
          if (dm === 3) M2.W[0] = 1;
        }
        layPaving(M2, at, drive, tu, tv, nu, nv);
        M2.W[0] = 0;
        const pose = r2 < 0.55 && drive === drives[0] && parkingPose(drive, r1);
        if (pose) putCar(M2, setM, r3 * 7.3 % 1 > 0.55 ? 1 : 0, ...at(a, pose.o), nu, nv, seed & 16 ? 1 : -1, pose);
        if (drive.beside) carts(M2, at, env, a < 0 ? -1 : 1, len, seed, Math.floor(r1 * 65536));
      }
      const mbRead = yd && yd.mailbox !== 255 ? yd.mailbox : -1;
      if (!Number.isNaN(mbAl) && (mbRead === 1 || mbRead < 0 && cls <= CLS.RANCH)) {
        const side = seed & 32 ? 1 : -1, a = mbAl + side * (mbW / 2 + 0.45), o = mbOut - 0.7;
        const E = at(mbAl, mbOut + 0.5), wk = env.walk(E[0], E[1]);
        if (wk !== null && (wk <= 0 || mbRead === 1) && o > 1 && !(walkFrom >= 0 && Math.abs(a - walkAl) < 0.74) && !drives.some((d) => Math.abs(a - d.a) < d.width / 2 + 0.18)) {
          const B = at(a, o), gb2 = env.groundAt(B[0], B[1]);
          const pbox = (a0, a1, o0, o1, ya, yb2) => wbox(a0, a1, o0, o1, ya, yb2, 63);
          setM(MAT.TRIM);
          M2.W[0] = 0;
          M2.W[1] = 0;
          M2.W[2] = 0;
          M2.W[3] = -1;
          pbox(a - 0.045, a + 0.045, o - 0.045, o + 0.045, gb2 - 0.3, gb2 + 1);
          pbox(a - 0.05, a + 0.05, o - 0.24, o + 0.05, gb2 + 0.96, gb2 + 1);
          setM(MAT.CARDARK);
          pbox(a - 0.09, a + 0.09, o - 0.17, o + 0.31, gb2 + 1, gb2 + 1.17);
          pbox(a - 0.065, a + 0.065, o - 0.17, o + 0.31, gb2 + 1.17, gb2 + 1.215);
        }
      }
      const plantP = PLANT[cls] || 0, shRead = yd && yd.shrubs !== 255 ? yd.shrubs : -1;
      const yard = plantP > 0 && len > 3 ? env.roadEdge(p0u + tu * len / 2 + nu * 0.5, p0v + tv * len / 2 + nv * 0.5, nu, nv, 30) : -1;
      if (plantP > 0 && (shRead >= 0 ? shRead > 0 : h1(seed * 13 + 7, len * 10 | 0) < plantP) && len > 3) {
        if (yard < 0 || yard > 2.5) {
          const kind = shrubKind(h1(seed * 5 + 3, 91)), blocked = [[du - 1.15, du + 1.15]];
          if (walkFrom >= 0) blocked.push([walkAl - 0.95, walkAl + 0.95]);
          if (pSpan) blocked.push([pSpan[0] - 0.25, pSpan[1] + 0.25]);
          for (const x of lay?.doors || []) blocked.push([x - 0.95, x + 0.95]);
          for (const { a: a2, width } of garages.length ? garages : drives) blocked.push([a2 - width / 2 - 0.45, a2 + width / 2 + 0.45]);
          const SZ = SHRUB_SIZE[kind];
          let a = 0.3 + 0.5 * h1(seed, 17), q = 0;
          while (a < len - 0.5 && q < 40) {
            const r = h1(seed * 31 + q, 977), wd = SZ[0] + (SZ[1] - SZ[0]) * r, c2 = a + wd / 2;
            if (c2 + wd / 2 > len - 0.2) break;
            if (!blocked.some(([b0, b1]) => c2 + wd / 2 > b0 && c2 - wd / 2 < b1) && (shRead !== 1 || h1(seed * 41 + q, 523) < 0.5)) {
              const o = 0.35 + wd * 0.42, U = p0u + tu * c2 + nu * o, V2 = p0v + tv * c2 + nv * o;
              if (env.lc(U, V2) !== 1) {
                const ht = SZ[2] + (SZ[3] - SZ[2]) * h1(seed * 7 + q, 313);
                M2.M[0] = MAT.MULCH;
                M2.M[1] = 0;
                M2.W[0] = 0;
                M2.W[1] = 0;
                M2.W[2] = 0;
                M2.W[3] = -1;
                mulchBed(M2, at, env, c2, wd + 0.7, o + wd * 0.42 + 0.4);
                shrub(M2, U, V2, env.groundAt(U, V2), tu, tv, nu, nv, wd / 2, wd * 0.42 * (0.9 + 0.2 * r), ht, kind, h1(seed + q * 3, 51));
              }
            }
            a += wd + SZ[4] * h1(seed * 17 + q, 211);
            q++;
          }
        }
      }
      const fRead = yd && yd.fence !== 255 ? yd.fence : -1;
      if (yard > 3 && yard < (fRead >= 0 ? 40 : 26)) {
        const E = at(len / 2, 0.5 + yard), mxE = env.mx + env.ca * E[0] - env.sa * E[1], myE = env.my + env.sa * E[0] + env.ca * E[1];
        const core = env.core(E[0], E[1]), cape = mxE > 262e3 && myE < 95e3;
        const pr = h1(seed * 19 + 5, 733);
        let fk = -1;
        if (fRead >= 0) fk = FENCE_READ[fRead] ?? -1;
        else if (cls === CLS.ROW || brickCore(cls, mat, env)) fk = core > 0.5 && pr < 0.55 ? 2 : -1;
        else if (core > 0.6) fk = pr < (cls === CLS.TRIPLE || cls === CLS.MULTI ? 0.42 : 0.3) ? 0 : pr < 0.36 ? 2 : -1;
        else if (core > 0.25) fk = pr < 0.12 ? 0 : pr < 0.18 ? 1 : -1;
        else if (cape) fk = pr < 0.22 ? 1 : pr < 0.32 ? 3 : -1;
        else fk = pr < 0.07 ? 1 : pr < 0.1 ? 3 : -1;
        const back = env.back(E[0] - nu * 0.3, E[1] - nv * 0.3);
        const fo = 0.5 + yard - (back > 0 ? back : back === 0 ? 1.2 : -1) - 0.12;
        if (fk >= 0 && back >= 0 && fo > 1.4 && !(env.fenceNear && env.fenceNear(E[0], E[1]))) {
          const ext = (sg) => {
            for (const e of [1.5, 0.75]) {
              const Q = at(sg < 0 ? -e : len + e, fo);
              if (!env.occupied(Q[0], Q[1]) && !env.occupied(Q[0] + nu * 1.5, Q[1] + nv * 1.5)) return e;
            }
            return 0;
          };
          const gaps = [];
          if (walkFrom >= 0) gaps.push([walkAl - 0.71, walkAl + 0.71]);
          for (const { a, width } of garages.length ? garages : drives) gaps.push([a - width / 2 - 0.3, a + width / 2 + 0.3]);
          gaps.sort((x, y) => x[0] - y[0]);
          let a0 = -ext(-1);
          const a1 = len + ext(1), runs = [];
          const clear = (a) => {
            const Q = at(a, fo), r = env.roadEdge(Q[0], Q[1], nu, nv, 12);
            return r < 0 || r > (back > 0 ? back : 1.2) * 0.85;
          };
          let atF = at, ok = clear(a0) && clear(a1);
          if (!ok && fRead >= 0) {
            const A = at(a0, 0.5), Bq = at(a1, 0.5), rA = env.roadEdge(A[0], A[1], nu, nv, 40), rB = env.roadEdge(Bq[0], Bq[1], nu, nv, 40);
            const off2 = (back > 0 ? back : 1.2) + 0.12, sk = (rB - rA) / (a1 - a0);
            if (rA > 0 && rB > 0 && Math.abs(sk) < 1 && 0.5 + Math.min(rA, rB) - off2 > 1) {
              atF = (a, o) => at(a, 0.5 + rA + sk * (a - a0) - off2 + (o - fo));
              ok = true;
            }
          }
          if (ok) {
            for (const [g0, g1] of gaps) {
              if (g0 > a0 + 0.3) runs.push([a0, Math.min(g0, a1)]);
              a0 = Math.max(a0, g1);
            }
            if (a1 > a0 + 0.3) runs.push([a0, a1]);
          }
          for (const [r0, r12] of runs) {
            if (fk === HEDGE) hedge(M2, atF, env, r0, r12, fo, nu, nv, tu, tv, seed);
            else fence(M2, atF, env, r0, r12, fo, nu, nv, tu, tv, fk, gaps.length > 0);
          }
        }
      }
    }
  }
  function layPaving(M2, at, path, tu, tv, nu, nv) {
    const { a, width, rows } = path;
    let prev;
    for (let i = 0; i < rows.length; i++) {
      const { lo, ro, yl, yr } = rows[i], L2 = at(a - width / 2, lo), R3 = at(a + width / 2, ro);
      const p = rows[Math.max(0, i - 1)], q = rows[Math.min(i + 1, rows.length - 1)];
      const slope = (q.yl - p.yl + q.yr - p.yr) / (q.lo - p.lo + q.ro - p.ro);
      const camber = (yr - yl - (ro - lo) * slope) / width;
      const nx = -camber * tu - slope * nu, nz = -camber * tv - slope * nv;
      const l = M2.v(L2[0], yl, L2[1], nx, 1, nz, 0, lo), r = M2.v(R3[0], yr, R3[1], nx, 1, nz, width, ro);
      if (prev) {
        M2.quad(prev.l, prev.r, r, l);
        for (const sign of [-1, 1]) {
          const [X, Z] = sign < 0 ? L2 : R3, y = sign < 0 ? yl : yr;
          const [U, V2] = sign < 0 ? prev.L : prev.R, h = sign < 0 ? p.yl : p.yr;
          M2.face([U, h, V2], [X, y, Z], [X, y - 0.19, Z], [U, h - 0.19, V2], [tu * sign, 0, tv * sign], [nu, 0, nv], [0, 1, 0]);
        }
      }
      prev = { l, r, L: L2, R: R3 };
    }
  }
  var FENCE = [[1.07, 3, 0.03], [0.95, 2.4, 0.045], [1.05, 2.4, 0.03], [1, 3, 0.06]];
  var HEDGE = 9;
  var FENCE_READ = [-1, 0, 1, 2, 3, -1, -1, -1, HEDGE];
  function hedge(M2, at, env, r0, r1, fo, nu, nv, tu, tv, seed) {
    const kind = seed & 64 ? 1 : 0, n = Math.max(1, Math.round((r1 - r0) / 0.8)), sp = (r1 - r0) / n;
    for (let i = 0; i < n; i++) {
      const Q = at(r0 + sp * (i + 0.5), fo - 0.5);
      shrub(M2, Q[0], Q[1], env.groundAt(Q[0], Q[1]), tu, tv, nu, nv, sp * 0.75, 0.48, 1.1 + 0.25 * h1(seed * 7 + i, 389), kind, h1(seed + i * 5, 61));
    }
  }
  function fence(M2, at, env, r0, r1, fo, nu, nv, tu, tv, fk, gates) {
    const [fh, sp, pw] = FENCE[fk], n = Math.max(1, Math.round((r1 - r0) / sp));
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const a = r0 + (r1 - r0) * i / n, Q = at(a, fo);
      pts.push([a, Q[0], Q[1], env.groundAt(Q[0], Q[1])]);
    }
    M2.M[0] = MAT.FENCE;
    M2.M[1] = fk;
    M2.W[0] = fk;
    M2.W[1] = fh;
    M2.W[2] = 0;
    M2.W[3] = -1;
    for (let i = 0; i < n; i++) {
      const [aa, xa, va, ga] = pts[i], [ab, xb, vb, gb2] = pts[i + 1];
      const lo = fk === 3 ? 0 : 0.04;
      M2.quad(M2.v(xa, ga + lo, va, nu, 0, nv, aa, lo), M2.v(xb, gb2 + lo, vb, nu, 0, nv, ab, lo), M2.v(xb, gb2 + fh, vb, nu, 0, nv, ab, fh), M2.v(xa, ga + fh, va, nu, 0, nv, aa, fh));
    }
    M2.M[0] = MAT.FENCEPOST;
    const up = fk === 1 ? 0.08 : fk === 3 ? 0.05 : 0.04;
    for (let i = 0; i <= n; i++) {
      const [, x, v, g] = pts[i], w = (i === 0 || i === n) && gates ? pw * 1.3 : pw;
      obox(M2, x, v, tu, tv, w, w, g - 0.3, g + fh + up);
    }
    M2.W[0] = 0;
    M2.W[1] = 0;
    M2.W[2] = 0;
    M2.W[3] = -1;
  }
  function beam(M2, a, b, r) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], dl = Math.hypot(d[0], d[1], d[2]) || 1;
    d[0] /= dl;
    d[1] /= dl;
    d[2] /= dl;
    const h = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let p = [d[1] * h[2] - d[2] * h[1], d[2] * h[0] - d[0] * h[2], d[0] * h[1] - d[1] * h[0]];
    const pl = Math.hypot(p[0], p[1], p[2]) || 1;
    p = [p[0] / pl, p[1] / pl, p[2] / pl];
    const q = [d[1] * p[2] - d[2] * p[1], d[2] * p[0] - d[0] * p[2], d[0] * p[1] - d[1] * p[0]];
    const sides = [[p, q], [q, [-p[0], -p[1], -p[2]]], [[-p[0], -p[1], -p[2]], [-q[0], -q[1], -q[2]]], [[-q[0], -q[1], -q[2]], p]];
    for (const [e, f] of sides) {
      const n = [e[0] + f[0], e[1] + f[1], e[2] + f[2]], nl = Math.hypot(n[0], n[1], n[2]) || 1;
      const v = (o, w) => M2.v(o[0] + w[0] * r, o[1] + w[1] * r, o[2] + w[2] * r, n[0] / nl, n[1] / nl, n[2] / nl, 0, 0);
      M2.quad(v(a, e), v(b, e), v(b, f), v(a, f));
    }
  }
  function box6(M2, cu, cv, eu, ew, a, b, y0, y1) {
    obox(M2, cu, cv, eu, ew, a, b, y0, y1);
    const nu = ew, nw = -eu;
    for (const [y, ny] of [[y1, 1], [y0, -1]]) {
      const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([su, sn]) => M2.v(cu + eu * su * a + nu * sn * b, y, cv + ew * su * a + nw * sn * b, 0, ny, 0, 0, 0));
      M2.quad(q[0], q[1], q[2], q[3]);
    }
  }
  var AC_SHARE = { [CLS.TRIPLE]: 0.18, [CLS.MULTI]: 0.13, [CLS.APART]: 0.1, [CLS.ROW]: 0.06, [CLS.HOUSE]: 0.04, [CLS.CAPE]: 0.03, [CLS.RANCH]: 0.03 };
  function windowACs(M2, cls, seed, id, tb, mat, wall3, door, pieces) {
    const share = AC_SHARE[cls];
    if (!share || mat === 4 || !pieces.length) return;
    const [p0u, p0v, p1u, p1v, nu, nv, len] = wall3, tu = (p1u - p0u) / len, tv = (p1v - p0v) / len;
    const bp = ((tb | 0) >> 4 & 255) * 0.1, nb = bp > 0 ? Math.max(1, Math.round(len / bp)) : Math.max(1, Math.floor((len - 0.6) / bayWidth(cls))), bw = len / nb;
    const sill = cls === CLS.CAPE || cls === CLS.RANCH ? 0.9 : cls === CLS.APART || cls === CLS.ROW ? 0.85 : 0.82;
    const found = FOUND2[cls], knee = cls === CLS.CAPE ? 0.7 : cls === CLS.MULTI ? 0.6 : 0;
    for (const pc of pieces) {
      const fh = Math.max((pc.eave - found - knee) / pc.lev, 2.2);
      for (let bi = 0; bi < nb; bi++) {
        const uc = (bi + 0.5) * bw;
        if (uc < pc.a0 + 0.45 || uc > pc.a1 - 0.45) continue;
        for (let fl = 0; fl < pc.lev; fl++) {
          if (fl === 0 && door >= 0 && Math.abs(uc - door) < bw * 0.5) continue;
          const vs = found + fl * fh + sill;
          if (vs + 1 > pc.eave) continue;
          const r = h1(id * 31 + bi * 7 + fl * 131, seed * 3 + 17);
          if (r >= share) continue;
          M2.M[0] = MAT.AC;
          M2.W[0] = r < share * 0.55 ? 0 : r < share * 0.85 ? 1 : 2;
          M2.W[1] = 0;
          M2.W[2] = 0;
          M2.W[3] = -1;
          const y = pc.y0 + vs - 0.07;
          box6(M2, p0u + tu * uc + nu * 0.15, p0v + tv * uc + nv * 0.15, tu, tv, 0.29, 0.21, y, y + 0.38);
        }
      }
    }
    M2.W[0] = 0;
    M2.W[1] = 0;
    M2.W[2] = 0;
    M2.W[3] = -1;
  }
  var DISH_SHARE = { [CLS.TRIPLE]: 0.14, [CLS.MULTI]: 0.09, [CLS.APART]: 0.06, [CLS.HOUSE]: 0.05, [CLS.CAPE]: 0.04, [CLS.RANCH]: 0.04, [CLS.ROW]: 0.03 };
  var DISH_AZ = 220 * Math.PI / 180;
  var DISH_EL = 36 * Math.PI / 180;
  function dish(M2, cls, seed, id, walls, env) {
    const share = DISH_SHARE[cls];
    if (!share || h1(id * 7 + 3, seed * 11 + 5) >= share) return;
    const dx = Math.sin(DISH_AZ), dy = Math.cos(DISH_AZ), hu = dx * env.ca + dy * env.sa, hv = -dx * env.sa + dy * env.ca;
    let best = null, bd = Math.cos(70 * Math.PI / 180), at = 0;
    for (const W of walls) {
      if (!(W[6] > 3 && W[7] > 2.5 && W[4] * hu + W[5] * hv > bd)) continue;
      const l = W[6], eu = (W[2] - W[0]) / l, ew = (W[3] - W[1]) / l, a = eu * hu + ew * hv > 0 ? l - 0.9 : 0.9;
      if (env.occupied && env.occupied(W[0] + eu * a + W[4] * 0.7, W[1] + ew * a + W[5] * 0.7)) continue;
      bd = W[4] * hu + W[5] * hv;
      best = W;
      at = a;
    }
    if (!best) return;
    const [p0u, p0v, p1u, p1v, nu, nv, len, eave2] = best, tu = (p1u - p0u) / len, tv = (p1v - p0v) / len;
    const wu = p0u + tu * at, wv = p0v + tv * at, y = eave2 - Math.min(0.9, eave2 * 0.2);
    M2.M[0] = MAT.DISH;
    M2.W[0] = h1(id, seed + 3) < 0.6 ? 0 : 1;
    M2.W[1] = 0;
    M2.W[2] = 0;
    M2.W[3] = -1;
    const cu = wu + nu * 0.42, cv = wv + nv * 0.42, cy = y + 0.12;
    beam(M2, [wu, y, wv], [cu, cy, cv], 0.025);
    const ce = Math.cos(DISH_EL), se = Math.sin(DISH_EL), ax2 = [hu * ce, se, hv * ce];
    const sx = [-hv, 0, hu], sl = Math.hypot(sx[0], sx[2]) || 1;
    sx[0] /= sl;
    sx[2] /= sl;
    const sy = [ax2[1] * sx[2] - ax2[2] * sx[1], ax2[2] * sx[0] - ax2[0] * sx[2], ax2[0] * sx[1] - ax2[1] * sx[0]];
    const R3 = 0.3, D2 = 0.07, S = 10, back = M2.v(cu - ax2[0] * D2, cy - ax2[1] * D2, cv - ax2[2] * D2, ax2[0], ax2[1], ax2[2], 0, 0), rim = [];
    for (let i = 0; i <= S; i++) {
      const t = i * 2 * Math.PI / S, c2 = Math.cos(t), s2 = Math.sin(t);
      const ox = sx[0] * c2 + sy[0] * s2, oy = sx[1] * c2 + sy[1] * s2, oz = sx[2] * c2 + sy[2] * s2;
      const nx = ax2[0] - ox * 0.45, ny = ax2[1] - oy * 0.45, nz = ax2[2] - oz * 0.45, nl = Math.hypot(nx, ny, nz);
      rim.push(M2.v(cu + ox * R3, cy + oy * R3, cv + oz * R3, nx / nl, ny / nl, nz / nl, t * R3, R3));
    }
    for (let i = 0; i < S; i++) M2.tri(back, rim[i], rim[i + 1]);
    const fu = cu + ax2[0] * 0.32, fy = cy + ax2[1] * 0.32, fv = cv + ax2[2] * 0.32;
    const lu = cu - sy[0] * R3 * 0.95, ly = cy - sy[1] * R3 * 0.95, lv = cv - sy[2] * R3 * 0.95;
    beam(M2, [lu, ly, lv], [fu, fy, fv], 0.012);
    box6(M2, fu, fv, tu, tv, 0.04, 0.04, fy - 0.04, fy + 0.04);
    M2.W[0] = 0;
    M2.W[1] = 0;
    M2.W[2] = 0;
    M2.W[3] = -1;
  }
  function carts(M2, at, env, side, len, seed, id) {
    if (h1(id * 5 + 1, seed + 23) >= 0.45) return;
    const a = side < 0 ? -0.45 : len + 0.45;
    const kinds = [h1(id, seed + 31) < 0.45 ? 0 : h1(id, seed + 31) < 0.8 ? 1 : 3, 2];
    for (let i = 0; i < 2; i++) {
      const o = 0.55 + i * 0.8, Q = at(a, o), [tu, tv] = [at(a + 1, o)[0] - Q[0], at(a + 1, o)[1] - Q[1]], g = env.groundAt(Q[0], Q[1]);
      M2.M[0] = MAT.CART;
      M2.W[0] = kinds[i];
      M2.W[1] = 0;
      M2.W[2] = 0;
      M2.W[3] = -1;
      box6(M2, Q[0], Q[1], tv, -tu, 0.36, 0.29, g, g + 0.98);
      box6(M2, Q[0], Q[1], tv, -tu, 0.39, 0.31, g + 0.98, g + 1.06);
    }
    M2.W[0] = 0;
    M2.W[1] = 0;
    M2.W[2] = 0;
    M2.W[3] = -1;
  }
  var PLANT = { [CLS.HOUSE]: 0.85, [CLS.CAPE]: 0.85, [CLS.RANCH]: 0.9, [CLS.TRIPLE]: 0.4, [CLS.ROW]: 0.3, [CLS.MULTI]: 0.6 };
  var shrubKind = (r) => r < 0.38 ? 0 : r < 0.52 ? 1 : r < 0.76 ? 2 : r < 0.86 ? 3 : r < 0.94 ? 4 : 5;
  var SHRUB_SIZE = [[0.8, 1.3, 0.75, 1.25, 0.6], [0.6, 0.9, 0.55, 0.85, 0.25], [1, 1.6, 1, 1.7, 0.7], [0.9, 1.5, 0.45, 0.8, 0.5], [0.9, 1.3, 0.8, 1.2, 0.5], [0.9, 1.3, 0.8, 1.2, 0.5]];
  var SHRUB_RINGS = [[-0.08, 0.78, -0.3], [0.3, 0.98, 0.1], [0.62, 0.92, 0.45], [0.88, 0.55, 0.82], [1, 0, 1]];
  function shrub(M2, cu, cv, gy, au, av, nu, nv, a, b, h, kind, sid) {
    M2.M[0] = MAT.SHRUB;
    M2.M[1] = kind;
    M2.W[0] = sid;
    M2.W[1] = h;
    M2.W[2] = b;
    M2.W[3] = kind;
    const per = Math.PI * (a + b), ids = [], S = 8;
    const bump = [];
    for (let k = 0; k < S; k++) bump.push(0.86 + 0.28 * h1(sid * 977 | 0, k * 31 + 7));
    bump.push(bump[0]);
    for (let r = 0; r < SHRUB_RINGS.length; r++) {
      const [hf, rf, ny] = SHRUB_RINGS[r], row = [];
      for (let k = 0; k <= S; k++) {
        const t = -Math.PI / 2 + k * 2 * Math.PI / S, f = rf * (r === SHRUB_RINGS.length - 1 ? 1 : bump[k]);
        const x = Math.cos(t) * a * f, z = Math.sin(t) * b * f;
        const nx = Math.cos(t) / a, nz = Math.sin(t) / b, nl = Math.hypot(nx, nz) || 1, sxy = Math.sqrt(Math.max(0, 1 - ny * ny));
        row.push(M2.v(cu + au * x + nu * z, gy + h * hf * (r === SHRUB_RINGS.length - 1 ? 0.96 + 0.08 * bump[0] : 1), cv + av * x + nv * z, (au * nx + nu * nz) / nl * sxy, ny, (av * nx + nv * nz) / nl * sxy, per * k / S, h * hf));
      }
      ids.push(row);
    }
    for (let r = 0; r + 1 < ids.length; r++) for (let k = 0; k < S; k++) {
      if (r + 2 === ids.length) M2.tri(ids[r][k], ids[r][k + 1], ids[r + 1][k]);
      else M2.quad(ids[r][k], ids[r][k + 1], ids[r + 1][k + 1], ids[r + 1][k]);
    }
    M2.W[0] = 0;
    M2.W[1] = 0;
    M2.W[2] = 0;
    M2.W[3] = -1;
  }
  function mulchBed(M2, at, env, c2, w, e) {
    const n = 7, ids = [];
    const C2 = at(c2, 0.02), ic = M2.v(C2[0], env.groundAt(C2[0], C2[1]) + 0.035, C2[1], 0, 1, 0, c2, 0.02);
    for (let k = 0; k <= n; k++) {
      const t = Math.PI * k / n, al = c2 - Math.cos(t) * w / 2, o = 0.02 + Math.sin(t) * (e - 0.02), Q = at(al, o);
      ids.push(M2.v(Q[0], env.groundAt(Q[0], Q[1]) + 0.035, Q[1], 0, 1, 0, al, o));
    }
    for (let k = 0; k < n; k++) M2.tri(ic, ids[k], ids[k + 1]);
  }
  function parseReal(buf) {
    const dv = new DataView(buf);
    if (dv.getUint32(0, true) !== 860113986) throw new Error("bad building file");
    const n = dv.getUint32(4, true);
    return { n, off: new Uint32Array(buf.slice(8, 8 + (n + 1) * 4)), dv, base: 8 + (n + 1) * 4 };
  }
  var CUT = 2;
  function clipPoly(P2, a, b, c2, out) {
    out.length = 0;
    const n = P2.length / 3;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const su = P2[i * 3], sv = P2[i * 3 + 1], eu = P2[j * 3], ev = P2[j * 3 + 1];
      const ds = a * su + b * sv + c2, de = a * eu + b * ev + c2;
      if (de >= 0) {
        if (ds < 0) {
          const t = ds / (ds - de);
          out.push(su + (eu - su) * t, sv + (ev - sv) * t, P2[i * 3 + 2]);
        }
        out.push(eu, ev, P2[j * 3 + 2]);
      } else if (ds >= 0) {
        const t = ds / (ds - de);
        out.push(su + (eu - su) * t, sv + (ev - sv) * t, CUT);
      }
    }
    return out;
  }
  function polyArea(P2) {
    let s2 = 0;
    const n = P2.length / 3;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      s2 += P2[i * 3] * P2[j * 3 + 1] - P2[j * 3] * P2[i * 3 + 1];
    }
    return s2 / 2;
  }
  function ears(P2, tri4) {
    const n0 = P2.length / 3;
    if (n0 < 3) return;
    let area = 0;
    for (let i = 0; i < n0; i++) {
      const j = (i + 1) % n0;
      area += P2[i * 3] * P2[j * 3 + 1] - P2[j * 3] * P2[i * 3 + 1];
    }
    const sg = area >= 0 ? 1 : -1;
    const idx = [];
    for (let i = 0; i < n0; i++) {
      const j = idx.length ? idx[idx.length - 1] : -1;
      if (j >= 0 && Math.abs(P2[i * 3] - P2[j * 3]) < 1e-6 && Math.abs(P2[i * 3 + 1] - P2[j * 3 + 1]) < 1e-6) continue;
      idx.push(i);
    }
    while (idx.length > 3 && Math.abs(P2[idx[0] * 3] - P2[idx[idx.length - 1] * 3]) < 1e-6 && Math.abs(P2[idx[0] * 3 + 1] - P2[idx[idx.length - 1] * 3 + 1]) < 1e-6) idx.pop();
    const X = (i) => P2[i * 3], Y = (i) => P2[i * 3 + 1];
    const cross = (a, b, c2) => sg * ((X(b) - X(a)) * (Y(c2) - Y(a)) - (Y(b) - Y(a)) * (X(c2) - X(a)));
    const same = (a, b) => Math.abs(X(a) - X(b)) < 1e-6 && Math.abs(Y(a) - Y(b)) < 1e-6;
    const inside2 = (x, y) => {
      let c2 = false;
      for (let i = 0, j = n0 - 1; i < n0; j = i++) {
        const xi = P2[i * 3], yi = P2[i * 3 + 1], xj = P2[j * 3], yj = P2[j * 3 + 1];
        if (yi > y !== yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c2 = !c2;
      }
      return c2;
    };
    const eps = 1e-7;
    let guard = 0;
    while (idx.length > 3 && guard++ < 4 * n0 + 50) {
      let cut = false;
      for (let k = 0; k < idx.length; k++) {
        const i0 = idx[(k + idx.length - 1) % idx.length], i1 = idx[k], i2 = idx[(k + 1) % idx.length];
        const cr = cross(i0, i1, i2);
        if (Math.abs(cr) <= 1e-9) {
          idx.splice(k, 1);
          cut = true;
          break;
        }
        if (cr < 0) continue;
        let ok = true;
        for (const q of idx) {
          if (q === i0 || q === i1 || q === i2 || same(q, i0) || same(q, i1) || same(q, i2)) continue;
          const d0 = cross(i0, i1, q), d1 = cross(i1, i2, q), d2 = cross(i2, i0, q);
          if (d0 >= -eps && d1 >= -eps && d2 >= -eps) {
            ok = false;
            break;
          }
        }
        if (!ok) continue;
        tri4(i0, i1, i2);
        idx.splice(k, 1);
        cut = true;
        break;
      }
      if (!cut) break;
    }
    if (idx.length === 3) {
      if (cross(idx[0], idx[1], idx[2]) > 1e-9) tri4(idx[0], idx[1], idx[2]);
      return;
    }
    for (let k = 1; k + 1 < idx.length; k++) {
      const a = idx[0], b = idx[k], c2 = idx[k + 1];
      if (cross(a, b, c2) <= 1e-9) continue;
      if (inside2((X(a) + X(b) + X(c2)) / 3, (Y(a) + Y(b) + Y(c2)) / 3)) tri4(a, b, c2);
    }
  }
  var _A = [];
  var _B = [];
  var _F = [];
  var _G = [];
  function roofOf(M2, setM, P2, pl, lift) {
    const np = pl.length;
    for (let q = 0; q < np; q++) {
      let F = P2;
      if (np > 1) {
        F = _F;
        F.length = 0;
        for (let i = 0; i < P2.length; i++) F.push(P2[i]);
        for (let r = 0; r < np && F.length >= 9; r++) {
          if (r === q) continue;
          const a2 = pl[r][0] - pl[q][0], b2 = pl[r][1] - pl[q][1], c3 = pl[r][2] - pl[q][2];
          if (Math.abs(a2) < 1e-6 && Math.abs(b2) < 1e-6) {
            if (c3 < 0 || c3 === 0 && r < q) F.length = 0;
            continue;
          }
          clipPoly(F, a2, b2, c3, _G);
          F.length = 0;
          for (let i = 0; i < _G.length; i++) F.push(_G[i]);
        }
      }
      if (F.length < 9 || polyArea(F) < 0.02) continue;
      const a = pl[q][0], b = pl[q][1], c2 = pl[q][2] + lift, gl = Math.hypot(a, b), sl = Math.hypot(1, gl);
      const flat2 = gl < 0.14;
      setM(flat2 ? MAT.FLATROOF : MAT.ROOF);
      const ids = [];
      for (let i = 0; i < F.length / 3; i++) {
        const u = F[i * 3], v = F[i * 3 + 1];
        const tu = flat2 ? u : (-b * u + a * v) / gl, tv = flat2 ? v : (a * u + b * v) / gl * sl;
        ids.push(M2.v(u, a * u + b * v + c2, v, -a / sl, 1 / sl, -b / sl, tu, tv));
      }
      ears(F, (i0, i1, i2) => M2.tri(ids[i0], ids[i1], ids[i2]));
    }
  }
  function inRing(R3, x, y, stride = 3) {
    let c2 = false;
    for (let i = 0, n = R3.length / stride, j = n - 1; i < n; j = i++) {
      const xi = R3[i * stride], yi = R3[i * stride + 1], xj = R3[j * stride], yj = R3[j * stride + 1];
      if (yi > y !== yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c2 = !c2;
    }
    return c2;
  }
  var orient = (ax2, ay, bx, by, cx, cy) => (bx - ax2) * (cy - ay) - (by - ay) * (cx - ax2);
  function onOpen(px, py, ax2, ay, bx, by) {
    if (Math.abs(orient(ax2, ay, bx, by, px, py)) > 1e-9) return false;
    const d = (px - ax2) * (bx - ax2) + (py - ay) * (by - ay), l2 = (bx - ax2) * (bx - ax2) + (by - ay) * (by - ay);
    return d > 1e-12 && d < l2 - 1e-12;
  }
  function stops(ax2, ay, bx, by, cx, cy, dx, dy) {
    const ca = cx === ax2 && cy === ay || cx === bx && cy === by, da = dx === ax2 && dy === ay || dx === bx && dy === by;
    if (ca && da) return true;
    if (ca) return onOpen(dx, dy, ax2, ay, bx, by);
    if (da) return onOpen(cx, cy, ax2, ay, bx, by);
    const E = 1e-9, d1 = orient(ax2, ay, bx, by, cx, cy), d2 = orient(ax2, ay, bx, by, dx, dy), d3 = orient(cx, cy, dx, dy, ax2, ay), d4 = orient(cx, cy, dx, dy, bx, by);
    if ((d1 > E && d2 < -E || d1 < -E && d2 > E) && (d3 > E && d4 < -E || d3 < -E && d4 > E)) return true;
    const on = (px, py, qx, qy, rx, ry) => Math.min(qx, rx) - 1e-9 <= px && px <= Math.max(qx, rx) + 1e-9 && Math.min(qy, ry) - 1e-9 <= py && py <= Math.max(qy, ry) + 1e-9;
    return Math.abs(d1) <= E && on(cx, cy, ax2, ay, bx, by) || Math.abs(d2) <= E && on(dx, dy, ax2, ay, bx, by) || Math.abs(d3) <= E && on(ax2, ay, cx, cy, dx, dy) || Math.abs(d4) <= E && on(bx, by, cx, cy, dx, dy);
  }
  function clearCut(ax2, ay, bx, by, rings) {
    for (const R3 of rings) {
      const n = R3.length / 3;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        if (stops(ax2, ay, bx, by, R3[i * 3], R3[i * 3 + 1], R3[j * 3], R3[j * 3 + 1])) return false;
      }
    }
    return true;
  }
  function planTriangles(P2, holes) {
    let Q = P2.slice(), ends = new Uint8Array(Q.length / 3);
    const kept = [], left = holes.slice();
    while (left.length) {
      const H = left.shift(), nh = H.length / 3, nq = Q.length / 3;
      const D2 = [];
      for (let i2 = 0; i2 < nh; i2++) for (let j2 = 0; j2 < nq; j2++) {
        if (ends[j2]) continue;
        const du = H[i2 * 3] - Q[j2 * 3], dv = H[i2 * 3 + 1] - Q[j2 * 3 + 1];
        D2.push([du * du + dv * dv, i2, j2]);
      }
      D2.sort((x, y) => x[0] - y[0]);
      let hit = null;
      for (let k = 0; k < D2.length && k < 600; k++) {
        const [, i2, j2] = D2[k];
        if (clearCut(H[i2 * 3], H[i2 * 3 + 1], Q[j2 * 3], Q[j2 * 3 + 1], [Q, H, ...left])) {
          hit = D2[k];
          break;
        }
      }
      if (!hit) continue;
      const [, i, j] = hit, ins = [];
      for (let t = 0; t <= nh; t++) {
        const q = (i + t) % nh;
        ins.push(H[q * 3], H[q * 3 + 1], 0);
      }
      ins.push(Q[j * 3], Q[j * 3 + 1], Q[j * 3 + 2]);
      Q = Q.slice(0, (j + 1) * 3).concat(ins, Q.slice((j + 1) * 3));
      const e2 = new Uint8Array(Q.length / 3);
      e2.set(ends.subarray(0, j + 1), 0);
      e2.set(ends.subarray(j + 1), j + nh + 3);
      e2[j] = 1;
      e2[j + 1] = 1;
      e2[j + 1 + nh] = 1;
      e2[j + 2 + nh] = 1;
      ends = e2;
      kept.push(H);
    }
    holes.length = 0;
    if (!kept.length) return null;
    const T = [];
    let sum = 0;
    ears(Q, (a, b, c2) => {
      T.push(Q[a * 3], Q[a * 3 + 1], Q[b * 3], Q[b * 3 + 1], Q[c2 * 3], Q[c2 * 3 + 1]);
      sum += orient(Q[a * 3], Q[a * 3 + 1], Q[b * 3], Q[b * 3 + 1], Q[c2 * 3], Q[c2 * 3 + 1]) / 2;
    });
    let want = polyArea(P2);
    for (const H of kept) want += polyArea(H);
    if (!(want > 0) || Math.abs(sum - want) > 0.01 * want + 0.05) return null;
    for (const H of kept) holes.push(H);
    return T;
  }
  var _K = [];
  function roofOfTris(M2, setM, T, K, pl, lift) {
    const np = pl.length;
    for (let q = 0; q < np; q++) {
      _K.length = 0;
      for (const h of K) _K.push(h);
      let empty = false;
      for (let r = 0; r < np; r++) {
        if (r === q) continue;
        const a2 = pl[r][0] - pl[q][0], b2 = pl[r][1] - pl[q][1], c3 = pl[r][2] - pl[q][2];
        if (Math.abs(a2) < 1e-6 && Math.abs(b2) < 1e-6) {
          if (c3 < 0 || c3 === 0 && r < q) {
            empty = true;
            break;
          }
          continue;
        }
        _K.push([a2, b2, c3]);
      }
      if (empty) continue;
      const a = pl[q][0], b = pl[q][1], c2 = pl[q][2] + lift, gl = Math.hypot(a, b), sl = Math.hypot(1, gl);
      const flat2 = gl < 0.14;
      setM(flat2 ? MAT.FLATROOF : MAT.ROOF);
      for (let t = 0; t < T.length; t += 6) {
        const F = _F;
        F.length = 0;
        F.push(T[t], T[t + 1], 0, T[t + 2], T[t + 3], 0, T[t + 4], T[t + 5], 0);
        for (const h of _K) {
          clipPoly(F, h[0], h[1], h[2], _G);
          F.length = 0;
          for (let i = 0; i < _G.length; i++) F.push(_G[i]);
          if (F.length < 9) break;
        }
        if (F.length < 9 || polyArea(F) < 1e-4) continue;
        const ids = [];
        for (let i = 0; i < F.length / 3; i++) {
          const u = F[i * 3], v = F[i * 3 + 1];
          const tu = flat2 ? u : (-b * u + a * v) / gl, tv = flat2 ? v : (a * u + b * v) / gl * sl;
          ids.push(M2.v(u, a * u + b * v + c2, v, -a / sl, 1 / sl, -b / sl, tu, tv));
        }
        for (let i = 1; i + 1 < F.length / 3; i++) {
          if (orient(F[0], F[1], F[i * 3], F[i * 3 + 1], F[i * 3 + 3], F[i * 3 + 4]) > 1e-9) M2.tri(ids[0], ids[i], ids[i + 1]);
        }
      }
    }
  }
  function outsideHoles(u0, v0, u1, v1, holes) {
    const ts = [0, 1], ex = u1 - u0, ey = v1 - v0;
    for (const H of holes) {
      const n = H.length / 3;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, cu = H[i * 3], cv = H[i * 3 + 1], du = H[j * 3] - cu, dv = H[j * 3 + 1] - cv, den = ex * dv - ey * du;
        if (Math.abs(den) < 1e-12) continue;
        const t = ((cu - u0) * dv - (cv - v0) * du) / den, s2 = ((cu - u0) * ey - (cv - v0) * ex) / den;
        if (t > 0 && t < 1 && s2 >= 0 && s2 <= 1) ts.push(t);
      }
    }
    ts.sort((x, y) => x - y);
    const out = [];
    for (let k = 0; k + 1 < ts.length; k++) {
      const ta = ts[k], tb = ts[k + 1];
      if (tb - ta < 1e-4) continue;
      const tm = (ta + tb) / 2, um = u0 + ex * tm, vm = v0 + ey * tm;
      let open = false;
      for (const H of holes) if (inRing(H, um, vm)) {
        open = true;
        break;
      }
      if (open) continue;
      if (out.length && out[out.length - 1][1] >= ta - 1e-4) out[out.length - 1][1] = tb;
      else out.push([ta, tb]);
    }
    return out;
  }
  var _T = [];
  function wallStoreys(cls, eave2, record, rows = null) {
    const guess = clamp2(Math.round((eave2 - FOUND2[cls] - 0.3) / FLOOR[cls]), 1, 60);
    const home = isHome(cls);
    if (!home && cls !== 6 && cls !== 7 && cls !== 10 && cls !== 11 && cls !== 13) return guess;
    const usable = eave2 - FOUND2[cls] - KNEE[cls];
    const min = home ? cls === 14 ? 2.5 : 2.3 : cls === 6 ? 2.5 : 2.6;
    const max = home ? 3.9 : cls === 6 || cls === 11 ? 4.6 : cls === 13 ? 6 : 5.5;
    const seen = !rows ? 0 : rows[2].length ? 3 : rows[1].length ? 2 : rows[0].length ? 1 : 0;
    const wanted = Math.max(seen, record);
    if (wanted >= 1 && wanted <= 63 && usable >= min * wanted && usable <= max * wanted) return wanted;
    if (seen > guess && usable >= min * seen && usable <= max * seen) return seen;
    return guess;
  }
  function windowProfiles(M2, cls, mat, u, v, tu, tv, len, a, b, y0, lay) {
    const [, eave2, bits, door] = M2.W, flags = bits >> 6 & 127;
    if (!(flags & 2) && !lay || flags & 48 || mat === 3 || mat === 4 || mat === 7 || !isHome(cls) && cls !== CLS.APART && cls !== CLS.COMM || len < 1.52 || b - a < 1.19 || lay && lay.bays.length) return;
    const levels = bits & 63;
    if (levels < 1 || levels > 8) return;
    const found = FOUND2[cls], fh = Math.max((eave2 - found - KNEE[cls]) / levels, 2.2);
    const bp = (M2.T[3] >> 4 & 255) * 0.1;
    const nb = bp > 0 ? Math.max(1, Math.round(len / bp)) : Math.max(1, Math.floor((len - 0.6) / bayWidth(cls)));
    if (!lay && nb > 16) return;
    const bw = len / nb, w = cls === 6 || cls === 7 || cls === 14 ? 0.56 : 0.46;
    const masonry = mat === 1 || mat === 2 || mat === 6;
    const sill = cls === 1 || cls === 2 ? 0.9 : w > 0.5 ? 0.85 : 0.82;
    const head = cls === 1 || cls === 2 ? 2.1 : w > 0.5 ? 2.45 : 2.22;
    const put2 = wallBox(M2, u, v, tu, tv, tv, -tu);
    const prev = M2.M[0];
    M2.M[0] = MAT.TRIM;
    if ((cls === CLS.ROW || cls === CLS.MULTI) && masonry && door > a + 0.798 && door < b - 0.798 && eave2 > found + 2.84 && !(flags & 8) && (!lay || lay.doors.length === 1)) {
      const y = y0 + found;
      for (const sign of [-1, 1]) {
        const x = door + sign * 0.578;
        put2(x - 0.075, x + 0.075, -8e-3, 0.098, y, y + 2.51, 31);
        put2(x - 0.094, x + 0.094, 0.01, 0.135, y, y + 0.245, 31);
        put2(x - 0.099, x + 0.099, 0.01, 0.136, y + 2.34, y + 2.525, 31);
      }
      put2(door - 0.694, door + 0.694, -0.012, 0.16, y + 2.512, y + 2.68, 31);
      put2(door - 0.781, door + 0.781, -0.012, 0.237, y + 2.678, y + 2.765, 31);
    }
    for (let floor = 0; floor < Math.min(4, levels); floor++) {
      if (!floor && flags & 8) continue;
      const height = found + floor * fh;
      const row = Math.min(floor, 2);
      const at = (i) => len / 250 * ((M2.L[row + 4 * Math.floor(i / 3)] >>> i % 3 * 8 & 255) - 1);
      const count = lay ? Math.min(12, lay.win[row].length) : nb;
      for (let slot = 0; slot < count; slot++) {
        const centre2 = lay ? at(slot) : (slot + 0.5) * len / count;
        if (centre2 < a + w + 0.14 || centre2 > b - w - 0.14) continue;
        if (!floor && door >= 0 && Math.abs(centre2 - door) < (lay ? 0.92 : bw * 0.5 - 1e-3)) continue;
        let left = centre2 - w - 0.124, right = centre2 + w + 0.124;
        if (lay) {
          if (!floor && lay.doors.some((d) => Math.abs(centre2 - d) < 1.08)) continue;
          if (height + sill < 2.46 && lay.gar.some(([x, dbl]) => Math.abs(centre2 - x) < w + (dbl ? 2.51 : 1.4))) continue;
          let prev2 = -Infinity, next = Infinity;
          for (let k = 0; k < count; k++) {
            const x = at(k);
            if (x < centre2 || x === centre2 && k < slot) prev2 = Math.max(prev2, x);
            else if (x > centre2 || k > slot && x === centre2) next = Math.min(next, x);
          }
          if (centre2 - prev2 < 2 * w + 0.32) left = (prev2 + centre2) * 0.5;
          if (next - centre2 < 2 * w + 0.32) right = (next + centre2) * 0.5;
          if (right - left < 0.02) continue;
        }
        const low = y0 + height + sill, top = y0 + height + head;
        if (low > y0 + eave2 - 0.36) continue;
        put2(left, right, -0.015, masonry ? 0.13 : 0.083, low - (masonry ? 0.153 : 0.094), low - 0.019, 31);
        if (height + head + (masonry ? 0.24 : 0.104) < eave2 && height + head + 0.1 < found + (floor + 1) * fh) {
          put2(left + (lay ? 0 : 0.017), right - (lay ? 0 : 0.017), -0.015, masonry ? 0.073 : 0.055, top + 0.021, top + (masonry ? 0.218 : 0.098), 31);
          if (mat === 1 && cls === CLS.ROW && !lay && left > a + 0.05 && right < b - 0.05 && bw > 1.56) {
            put2(left - 0.031, right + 0.031, 0.017, 0.122, top + 0.165, top + 0.228, 31);
            put2(left + 0.078, right - 0.078, -6e-3, 0.078, low - 0.205, low - 0.149, 31);
          }
        }
      }
    }
    M2.M[0] = prev;
  }
  function wallOf(M2, u0, v0, u1, v1, ta, tb, over, yb, lift, len, info2) {
    const nu = (v1 - v0) / len, nv = -(u1 - u0) / len;
    const all = [];
    for (const pl of over) for (const q of pl) all.push(q);
    const ts = _T;
    ts.length = 0;
    ts.push(ta, tb);
    for (let q = 0; q < all.length; q++) for (let r = q + 1; r < all.length; r++) {
      const da = all[q][0] - all[r][0], db = all[q][1] - all[r][1], dc = all[q][2] - all[r][2];
      const d0 = da * u0 + db * v0 + dc, d1 = da * u1 + db * v1 + dc;
      if (d0 < 0 !== d1 < 0 && d0 !== d1) {
        const t = d0 / (d0 - d1);
        if (t > ta + 4e-3 && t < tb - 4e-3) ts.push(t);
      }
    }
    ts.sort((x, y) => x - y);
    const H = (t) => {
      const u = u0 + (u1 - u0) * t, v = v0 + (v1 - v0) * t;
      let top = -Infinity;
      for (const pl of over) {
        let h = Infinity;
        for (const q of pl) {
          const z = q[0] * u + q[1] * v + q[2];
          if (z < h) h = z;
        }
        if (h > top) top = h;
      }
      return top + lift;
    };
    let lo = Infinity, hi = -Infinity;
    const hs = [];
    for (let k = 0; k < ts.length; k++) {
      const h = H(ts[k]);
      hs.push(h);
      if (h < lo) lo = h;
      if (h > hi) hi = h;
    }
    if (hi <= yb + 0.05) return;
    const wi = info2 ? info2(lo, hi - lo > 0.6, (tb - ta) * len) : null;
    M2.W[0] = len;
    M2.W[1] = wi ? wi[0] : 0;
    M2.W[2] = wi ? wi[1] : 1 + 64 * 16;
    M2.W[3] = wi ? wi[2] : -1;
    const y0 = wi ? wi[3] : 0;
    for (let k = 0; k + 1 < ts.length; k++) {
      const t0 = ts[k], t1 = ts[k + 1];
      if (t1 - t0 < 1e-4) continue;
      const ua = u0 + (u1 - u0) * t0, va = v0 + (v1 - v0) * t0, ub = u0 + (u1 - u0) * t1, vb = v0 + (v1 - v0) * t1;
      const a = M2.v(ua, yb, va, nu, 0, nv, len * t0, yb - y0), b = M2.v(ub, yb, vb, nu, 0, nv, len * t1, yb - y0);
      const c2 = M2.v(ub, hs[k + 1], vb, nu, 0, nv, len * t1, hs[k + 1] - y0), e = M2.v(ua, hs[k], va, nu, 0, nv, len * t0, hs[k] - y0);
      M2.quad(a, b, c2, e);
    }
    return wi;
  }
  function liftFrame(L2, reg, mx, my, ca, sa, g) {
    if (!L2) return null;
    const F = { s: L2.s != null ? L2.s - g : L2.h != null ? L2.h : NaN, t: L2.t || 0, R: null, soff: NaN, tube: false };
    if (L2.c) {
      F.R = [];
      F.tube = L2.c.every((c2) => c2[5]);
      for (const c2 of L2.c) {
        const dx0 = reg.x0 + c2[0] - mx, dy0 = reg.y0 + c2[1] - my, dx1 = reg.x0 + c2[2] - mx, dy1 = reg.y0 + c2[3] - my, hw = c2[4];
        const u0 = ca * dx0 + sa * dy0, v0 = -sa * dx0 + ca * dy0, u1 = ca * dx1 + sa * dy1, v1 = -sa * dx1 + ca * dy1;
        const len = Math.hypot(u1 - u0, v1 - v0);
        if (len < 0.1) continue;
        const tu = (u1 - u0) / len, tv = (v1 - v0) / len, nu = -tv, nv = tu, o = nu * u0 + nv * v0;
        F.R.push({
          K: [[-nu, -nv, o + hw], [nu, nv, hw - o], [tu, tv, -(tu * u0 + tv * v0)], [-tu, -tv, tu * u1 + tv * v1]],
          C: [u0 + nu * hw, v0 + nv * hw, u1 + nu * hw, v1 + nv * hw, u1 - nu * hw, v1 - nv * hw, u0 - nu * hw, v0 - nv * hw]
        });
      }
      if (!F.R.length) return null;
    }
    return F;
  }
  function onStructure(list, k) {
    return list[k + 2] * list[k + 3] <= 200 && list[k + 5] <= 4.5;
  }
  function inCorridors(L2, reg, mx, my) {
    const lx = mx - reg.x0, ly = my - reg.y0;
    for (const c2 of L2.c) {
      const dx = c2[2] - c2[0], dy = c2[3] - c2[1], l2 = dx * dx + dy * dy;
      const t = l2 > 0 ? ((lx - c2[0]) * dx + (ly - c2[1]) * dy) / l2 : 0;
      if (t < 0 || t > 1) continue;
      if (Math.hypot(lx - c2[0] - dx * t, ly - c2[1] - dy * t) <= c2[4]) return true;
    }
    return false;
  }
  function liftSoffit(F, top) {
    let s2 = F.t ? Math.max(top - F.t, Math.min(4.5, top - 1.2)) : F.s;
    s2 = Math.min(s2, top - 1);
    return s2 >= 2.4 || F.tube && s2 > -12 ? s2 : NaN;
  }
  function secOverCorr(sc, F) {
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) {
      const qu = sc[0] + (sc[2] - sc[0]) * i / 4, qv = sc[1] + (sc[3] - sc[1]) * j / 4;
      if (inCorr(F, sc[5] * qu - sc[6] * qv, sc[6] * qu + sc[5] * qv, -0.05)) return true;
    }
    return false;
  }
  function inCorr(F, u, v, e) {
    if (!F.R) return true;
    for (const r of F.R) {
      let ok = true;
      for (const h of r.K) if (h[0] * u + h[1] * v + h[2] < -e) {
        ok = false;
        break;
      }
      if (ok) return true;
    }
    return false;
  }
  function corrCuts(F, u0, v0, u1, v1, ts) {
    if (!F.R) return;
    for (const r of F.R) for (const h of r.K) {
      const d0 = h[0] * u0 + h[1] * v0 + h[2], d1 = h[0] * u1 + h[1] * v1 + h[2];
      if (d0 < 0 !== d1 < 0 && d0 !== d1) {
        const t = d0 / (d0 - d1);
        if (t > 0.01 && t < 0.99) ts.push(t);
      }
    }
  }
  function underside(M2, setM, P2, T, K, y) {
    setM(MAT.CONCRETE);
    M2.W[0] = 0;
    M2.W[1] = 0;
    M2.W[2] = 0;
    M2.W[3] = -1;
    const emit = (F) => {
      const ids = [];
      for (let i = 0; i < F.length / 3; i++) ids.push(M2.v(F[i * 3], y, F[i * 3 + 1], 0, -1, 0, F[i * 3], F[i * 3 + 1]));
      ears(F, (a, b, c2) => M2.tri(ids[a], ids[b], ids[c2]));
    };
    const cut = (F) => {
      for (const h of K) {
        F = clipPoly(F, h[0], h[1], h[2], []);
        if (F.length < 9) return null;
      }
      return Math.abs(polyArea(F)) > 1e-3 ? F : null;
    };
    if (T) for (let t = 0; t < T.length; t += 6) {
      const F = cut([T[t], T[t + 1], 0, T[t + 2], T[t + 3], 0, T[t + 4], T[t + 5], 0]);
      if (F) emit(F);
    }
    else {
      const F = cut(P2.slice());
      if (F) emit(F);
    }
  }
  function abutments(M2, setM, F, P2, holes, yb, soff) {
    setM(MAT.CONCRETE);
    M2.W[0] = 0;
    M2.W[1] = 0;
    M2.W[2] = 0;
    M2.W[3] = -1;
    const rings = [P2, ...holes];
    for (const r of F.R) {
      const C2 = r.C;
      for (const [s2, a, b] of [[0, 0, 1], [1, 2, 3], [2, 3, 0], [3, 1, 2]]) {
        const ua = C2[a * 2], va = C2[a * 2 + 1], ub = C2[b * 2], vb = C2[b * 2 + 1], ex = ub - ua, ey = vb - va, len = Math.hypot(ex, ey);
        if (len < 0.05) continue;
        const ts = [0, 1];
        for (const R3 of rings) {
          const n = R3.length / 3;
          for (let i = 0; i < n; i++) {
            const j = (i + 1) % n, cu = R3[i * 3], cv = R3[i * 3 + 1], du = R3[j * 3] - cu, dv = R3[j * 3 + 1] - cv, den = ex * dv - ey * du;
            if (Math.abs(den) < 1e-12) continue;
            const t = ((cu - ua) * dv - (cv - va) * du) / den, q = ((cu - ua) * ey - (cv - va) * ex) / den;
            if (t > 0 && t < 1 && q >= 0 && q <= 1) ts.push(t);
          }
        }
        for (const o of F.R) if (o !== r) for (const h2 of o.K) {
          const d0 = h2[0] * ua + h2[1] * va + h2[2], d1 = h2[0] * ub + h2[1] * vb + h2[2];
          if (d0 < 0 !== d1 < 0 && d0 !== d1) {
            const t = d0 / (d0 - d1);
            if (t > 0 && t < 1) ts.push(t);
          }
        }
        ts.sort((x, y) => x - y);
        const h = r.K[s2], nl = Math.hypot(h[0], h[1]), nu = h[0] / nl, nv = h[1] / nl;
        for (let k = 0; k + 1 < ts.length; k++) {
          const ta = ts[k], tb = ts[k + 1];
          if (tb - ta < 1e-3) continue;
          const tm = (ta + tb) / 2, um = ua + ex * tm, vm = va + ey * tm;
          if (!inRing(P2, um, vm)) continue;
          let skip = false;
          for (const H of holes) if (inRing(H, um, vm)) {
            skip = true;
            break;
          }
          if (!skip) for (const o of F.R) {
            if (o === r) continue;
            let inside2 = true;
            for (const q of o.K) if (q[0] * um + q[1] * vm + q[2] < 1e-3) {
              inside2 = false;
              break;
            }
            if (inside2) {
              skip = true;
              break;
            }
          }
          if (skip) continue;
          const pa = [ua + ex * ta, yb, va + ey * ta], pb = [ua + ex * tb, yb, va + ey * tb];
          M2.face(pa, pb, [pb[0], soff, pb[2]], [pa[0], soff, pa[2]], [nu, 0, nv], [-nv, 0, nu], [0, 1, 0]);
        }
      }
    }
  }
  function inSec(sc, u, v, e) {
    const qu = sc[5] * u + sc[6] * v, qv = -sc[6] * u + sc[5] * v;
    return qu > sc[0] - e && qu < sc[2] + e && qv > sc[1] - e && qv < sc[3] + e;
  }
  function secK(sc) {
    const c2 = sc[5], s2 = sc[6];
    return [[c2, s2, -sc[0]], [-c2, -s2, sc[2]], [-s2, c2, -sc[1]], [s2, -c2, sc[3]]];
  }
  var EAVE = [
    [0.3, 0.18, 0, 0],
    [0.2, 0.16, 0, 0],
    [0.45, 0.18, 0, 0],
    [0.3, 0.18, 0.42, 0.46],
    [0.22, 0.14, 0, 0],
    [0.25, 0.16, 0, 0],
    [0.3, 0.18, 0, 0],
    [0.3, 0.18, 0, 0],
    [0.25, 0.16, 0, 0],
    [0.35, 0.22, 0, 0],
    [0.35, 0.22, 0, 0],
    null,
    null,
    [0.3, 0.18, 0, 0],
    [0.25, 0.18, 0.36, 0.42],
    [0.3, 0.18, 0.36, 0.42]
  ];
  var GUT = 0.12;
  var _rq = null;
  function roofAt(over, u, v) {
    let top = -Infinity;
    _rq = null;
    for (const pl of over) {
      let h = Infinity, b = null;
      for (const q of pl) {
        const z = q[0] * u + q[1] * v + q[2];
        if (z < h) {
          h = z;
          b = q;
        }
      }
      if (h > top) {
        top = h;
        _rq = b;
      }
    }
    return top;
  }
  function eavePiece(over, um, vm, nu, nw, E) {
    const hw = roofAt(over, um, vm), q = _rq;
    if (!q) return null;
    if (Math.hypot(q[0], q[1]) < 0.25) return E[2] > 0 ? { flat: true, drop: E[3] } : null;
    return { flat: false, drop: Math.max(hw - roofAt(over, um + nu * E[0], vm + nw * E[0]), 0) + E[1] };
  }
  function obox(M2, cu, cv, eu, ew, a, b, y0, y1) {
    const nu = ew, nw = -eu;
    for (const [su, sn] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const fu = su * eu + sn * nu, fw = su * ew + sn * nw;
      const gu = -fw, gw = fu, hx = su ? b : a;
      const ou = cu + fu * (su ? a : b), ow = cv + fw * (su ? a : b);
      const i0 = M2.v(ou - gu * hx, y0, ow - gw * hx, fu, 0, fw, 0, 0), i1 = M2.v(ou + gu * hx, y0, ow + gw * hx, fu, 0, fw, 2 * hx, 0);
      const i2 = M2.v(ou + gu * hx, y1, ow + gw * hx, fu, 0, fw, 2 * hx, y1 - y0), i3 = M2.v(ou - gu * hx, y1, ow - gw * hx, fu, 0, fw, 0, y1 - y0);
      M2.quad(i0, i1, i2, i3);
    }
  }
  var _evAll = [];
  function eaves(M2, setM, P2, nv, pieces, E, lift, home, seed, env) {
    const N = new Float64Array(nv * 2), endAt = new Uint8Array(nv), startAt = new Uint8Array(nv);
    for (let i = 0; i < nv; i++) {
      const j = (i + 1) % nv, du = P2[j * 3] - P2[i * 3], dv = P2[j * 3 + 1] - P2[i * 3 + 1], l = Math.hypot(du, dv) || 1;
      N[i * 2] = dv / l;
      N[i * 2 + 1] = -du / l;
    }
    for (const pc of pieces) {
      if (pc.tb >= 1) endAt[(pc.i + 1) % nv] |= pc.flat ? 2 : 1;
      if (pc.ta <= 0) startAt[pc.i] |= pc.flat ? 2 : 1;
    }
    const corner = (i, o, flat2) => {
      const want = flat2 ? 2 : 1;
      if (!(endAt[i] & want) || !(startAt[i] & want)) return null;
      const h = (i + nv - 1) % nv, ax2 = N[h * 2], ay = N[h * 2 + 1], bx = N[i * 2], by = N[i * 2 + 1], dt = 1 + ax2 * bx + ay * by;
      if (dt < 0.3) return null;
      return [P2[i * 3] + (ax2 + bx) / dt * o, P2[i * 3 + 1] + (ay + by) / dt * o];
    };
    const spouts = /* @__PURE__ */ new Set();
    for (const pc of pieces) {
      const i = pc.i, j = (i + 1) % nv, u0 = P2[i * 3], v0 = P2[i * 3 + 1], u1 = P2[j * 3], v1 = P2[j * 3 + 1];
      const len = Math.hypot(u1 - u0, v1 - v0), eu = (u1 - u0) / len, ew = (v1 - v0) / len, nu = N[i * 2], nw = N[i * 2 + 1];
      const o = pc.flat ? E[2] : E[0], t2 = pc.flat ? E[3] : E[1];
      _evAll.length = 0;
      for (const pl of pc.over) for (const q of pl) _evAll.push(q);
      const ts = [pc.ta, pc.tb];
      for (let a = 0; a < _evAll.length; a++) for (let b = a + 1; b < _evAll.length; b++) {
        const da = _evAll[a][0] - _evAll[b][0], db = _evAll[a][1] - _evAll[b][1], dc = _evAll[a][2] - _evAll[b][2];
        const d0 = da * u0 + db * v0 + dc, d1 = da * u1 + db * v1 + dc;
        if (d0 < 0 !== d1 < 0 && d0 !== d1) {
          const t = d0 / (d0 - d1);
          if (t > pc.ta + 4e-3 && t < pc.tb - 4e-3) ts.push(t);
        }
      }
      ts.sort((a, b) => a - b);
      let cs = pc.ta <= 0 ? corner(i, o, pc.flat) : null, ce = pc.tb >= 1 ? corner(j, o, pc.flat) : null;
      const n = ts.length;
      const at = (k, oo, c0, c1) => {
        if (k === 0 && c0) return c0;
        if (k === n - 1 && c1) return c1;
        const t = ts[k];
        return [u0 + (u1 - u0) * t + nu * oo, v0 + (v1 - v0) * t + nw * oo];
      };
      if (cs || ce) {
        const A = at(0, o, cs, ce), B2 = at(n - 1, o, cs, ce);
        if ((B2[0] - A[0]) * eu + (B2[1] - A[1]) * ew < 0.05) cs = ce = null;
      }
      const Wu = [], Wv = [], Wh = [], Ou = [], Ov = [], Oh = [];
      for (let k = 0; k < n; k++) {
        const t = ts[k], wu = u0 + (u1 - u0) * t, wv = v0 + (v1 - v0) * t, Q = at(k, o, cs, ce);
        Wu.push(wu);
        Wv.push(wv);
        Wh.push(roofAt(pc.over, wu, wv) + lift);
        Ou.push(Q[0]);
        Ov.push(Q[1]);
        Oh.push(pc.flat ? Wh[k] : roofAt(pc.over, Q[0], Q[1]) + lift);
      }
      for (let k = 0; k + 1 < n; k++) {
        if (ts[k + 1] - ts[k] < 1e-4) continue;
        const sa = ts[k] * len, sb = ts[k + 1] * len;
        roofAt(pc.over, (Wu[k] + Wu[k + 1] + Ou[k] + Ou[k + 1]) / 4, (Wv[k] + Wv[k + 1] + Ov[k] + Ov[k + 1]) / 4);
        const q = _rq, ga = Math.hypot(q[0], q[1]), flat2 = pc.flat || ga < 0.14, sl = Math.hypot(1, ga);
        setM(flat2 ? MAT.FLATROOF : MAT.ROOF);
        const rv = (u, v, h) => M2.v(u, h, v, flat2 ? 0 : -q[0] / sl, flat2 ? 1 : 1 / sl, flat2 ? 0 : -q[1] / sl, flat2 ? u : (-q[1] * u + q[0] * v) / ga, flat2 ? v : (q[0] * u + q[1] * v) / ga * sl);
        M2.quad(rv(Wu[k], Wv[k], Wh[k]), rv(Wu[k + 1], Wv[k + 1], Wh[k + 1]), rv(Ou[k + 1], Ov[k + 1], Oh[k + 1]), rv(Ou[k], Ov[k], Oh[k]));
        setM(MAT.TRIM);
        M2.quad(
          M2.v(Ou[k], Oh[k] - t2, Ov[k], nu, 0, nw, sa, 0),
          M2.v(Ou[k + 1], Oh[k + 1] - t2, Ov[k + 1], nu, 0, nw, sb, 0),
          M2.v(Ou[k + 1], Oh[k + 1], Ov[k + 1], nu, 0, nw, sb, t2),
          M2.v(Ou[k], Oh[k], Ov[k], nu, 0, nw, sa, t2)
        );
        M2.quad(
          M2.v(Wu[k], Math.min(Wh[k], Oh[k]) - t2, Wv[k], 0, -1, 0, sa, 0),
          M2.v(Wu[k + 1], Math.min(Wh[k + 1], Oh[k + 1]) - t2, Wv[k + 1], 0, -1, 0, sb, 0),
          M2.v(Ou[k + 1], Oh[k + 1] - t2, Ov[k + 1], 0, -1, 0, sb, o),
          M2.v(Ou[k], Oh[k] - t2, Ov[k], 0, -1, 0, sa, o)
        );
        if (!pc.flat && Wh[k] - Oh[k] > 0.05 && Wh[k + 1] - Oh[k + 1] > 0.05) {
          const G02 = at(k, o + GUT, cs && corner(i, o + GUT, false), ce && corner(j, o + GUT, false)), G1 = at(k + 1, o + GUT, cs && corner(i, o + GUT, false), ce && corner(j, o + GUT, false));
          const ya = Oh[k] - 0.02, yb2 = Oh[k + 1] - 0.02;
          M2.quad(
            M2.v(G02[0], ya - GUT, G02[1], nu, 0, nw, sa, 0),
            M2.v(G1[0], yb2 - GUT, G1[1], nu, 0, nw, sb, 0),
            M2.v(G1[0], yb2, G1[1], nu, 0, nw, sb, GUT),
            M2.v(G02[0], ya, G02[1], nu, 0, nw, sa, GUT)
          );
          M2.quad(
            M2.v(Ou[k], ya - GUT, Ov[k], 0, -1, 0, sa, 0),
            M2.v(Ou[k + 1], yb2 - GUT, Ov[k + 1], 0, -1, 0, sb, 0),
            M2.v(G1[0], yb2 - GUT, G1[1], 0, -1, 0, sb, GUT),
            M2.v(G02[0], ya - GUT, G02[1], 0, -1, 0, sa, GUT)
          );
          if (home) for (const end of [0, 1]) {
            const kk = end ? k + 1 : k, vtx5 = end ? j : i;
            if ((end ? ts[kk] < 1 : ts[kk] > 0) || spouts.has(vtx5)) continue;
            if (len < 9 && (seed + i & 1) !== end) continue;
            const sg = end ? -1 : 1, cu = P2[vtx5 * 3] + eu * sg * 0.16 + nu * 0.05, cv = P2[vtx5 * 3 + 1] + ew * sg * 0.16 + nw * 0.05;
            const top = Oh[kk] - 0.02 - GUT, gy = env.groundAt(cu, cv);
            if (top - gy < 1.2) continue;
            spouts.add(vtx5);
            obox(M2, cu, cv, eu, ew, 0.05, 0.04, gy - 0.05, top - 0.28);
            obox(M2, cu + nu * (o + GUT * 0.5 - 0.05) * 0.5, cv + nw * (o + GUT * 0.5 - 0.05) * 0.5, eu, ew, 0.05, (o + GUT * 0.5) * 0.5, top - 0.28, top);
          }
        }
      }
      setM(MAT.TRIM);
      for (const end of [0, 1]) {
        if (end ? ce : cs) continue;
        const kk = end ? n - 1 : 0, s2 = end ? 1 : -1;
        M2.quad(
          M2.v(Wu[kk], Math.min(Wh[kk], Oh[kk]) - t2, Wv[kk], eu * s2, 0, ew * s2, 0, 0),
          M2.v(Ou[kk], Oh[kk] - t2, Ov[kk], eu * s2, 0, ew * s2, o, 0),
          M2.v(Ou[kk], Oh[kk], Ov[kk], eu * s2, 0, ew * s2, o, t2),
          M2.v(Wu[kk], Wh[kk], Wv[kk], eu * s2, 0, ew * s2, 0, t2)
        );
      }
    }
  }
  function chimneyBase(secs, P2, holes, base, u, v, width, depth2, centre2) {
    const old = centre2 - 0.6, du = width * 0.5, dv = depth2 * 0.5;
    let support = base;
    for (const sc of secs) {
      const c2 = sc[5], s2 = sc[6], x = c2 * u + s2 * v, y = c2 * v - s2 * u;
      const a = Math.abs(c2) * du + Math.abs(s2) * dv, b = Math.abs(s2) * du + Math.abs(c2) * dv;
      if (x - a < sc[0] || x + a > sc[2] || y - b < sc[1] || y + b > sc[3]) continue;
      let h = Infinity;
      for (const q of sc[4])
        h = Math.min(h, q[0] * u + q[1] * v + q[2] - Math.abs(q[0]) * du - Math.abs(q[1]) * dv);
      support = Math.max(support, h);
      if (old <= support - 0.02) break;
    }
    function crosses(R3) {
      for (let i = 0, j = R3.length - 3; i < R3.length; j = i, i += 3) {
        const x = R3[j] - u, y = R3[j + 1] - v, X = R3[i] - u, Y = R3[i + 1] - v;
        if (Math.min(x, X) > du + 1e-8 || Math.max(x, X) < -du - 1e-8 || Math.min(y, Y) > dv + 1e-8 || Math.max(y, Y) < -dv - 1e-8) continue;
        if (Math.abs(x * Y - y * X) <= du * Math.abs(Y - y) + dv * Math.abs(X - x) + 1e-8) return true;
      }
      return false;
    }
    if (!inRing(P2, u, v) || crosses(P2)) return { bottom: old, mask: 63 };
    for (const H of holes) if (inRing(H, u, v) || crosses(H)) return { bottom: old, mask: 63 };
    return { bottom: Math.min(old, support - 0.02), mask: 55 };
  }
  function realBuilding(M2, real, id, B, k, g, gmin, gmax, env, theta) {
    const dv = real.dv, o = real.base + real.off[id];
    const nv = dv.getUint8(o), ns = dv.getUint8(o + 1);
    if (!ns || nv < 3) return false;
    if (!env.lift && isBlackTavern(env.mx, env.my, theta, dv, o)) {
      blackTavern(M2, env, B[k + 13], Math.min(gmin - g, 0));
      return true;
    }
    if (B[k + 6] === CLS.COMM && !env.lift && isQuincyMarket(env.mx, env.my, theta, dv, o)) {
      quincyMarket(M2, env, B[k + 13], Math.min(gmin - g, 0));
      return true;
    }
    if (B[k + 6] === CLS.CIVIC && !env.lift) {
      const site3 = civicSite(env.mx, env.my, theta, nv);
      if (site3) {
        civicMesh(M2, site3, env, B[k + 13]);
        if (site3 === "hall" || site3 === "library") {
          const mat0 = M2.M, w0 = M2.W;
          M2.M = [0, 0, CLS.CIVIC, B[k + 13]];
          M2.W = [0, 0, 0, 0];
          for (let i = 0; i < 16; i++) {
            const r = h1(i, 317), t = h1(i, 886);
            if (site3 === "hall") {
              const u = -3.33 + (i % 2 ? 1 : -1) * (11.1 + (i >> 1) * 1.05);
              shrub(M2, u, 35, env.groundAt(u, 35), 1, 0, 0, 1, 0.85, 0.71, 0.76 + 0.6 * r, 1, t);
            } else {
              const v = 16.02 - i * 0.91;
              shrub(M2, -13.63, v, env.groundAt(-13.63, v), 0, 1, -1, 0, 0.65, 0.54, 0.51 + 0.48 * r, i % 3 ? 1 : 2, t);
            }
          }
          M2.M = mat0;
          M2.W = w0;
        }
        return true;
      }
    }
    const cls = B[k + 6], side = B[k + 8], mat = B[k + 12], seed = B[k + 13], yawOld = B[k + 4];
    const r1 = h1(id, seed * 7 + 1), r2 = h1(id * 3 + 5, seed + 11), r3 = h1(id + 77, seed * 3 + 2);
    const split = isHome(cls) && styleOf(env.reg, id) === 1;
    let y0 = clamp2(gmax - g, 0, 2.5);
    const yb = Math.min(gmin - g, 0) - 0.6, lift = Math.min(gmin - g, 0), found = FOUND2[cls];
    M2.C[1] = M2.oy;
    const setM = (m) => {
      M2.M[0] = m;
      M2.M[1] = mat;
      M2.M[2] = cls;
      M2.M[3] = seed;
    };
    let p = o + 16;
    const P2 = _A;
    P2.length = 0;
    let minu = Infinity, maxu = -Infinity, minv = Infinity, maxv = -Infinity;
    for (let i = 0; i < nv; i++, p += 4) {
      const u = dv.getInt16(p, true) * 0.025, v = dv.getInt16(p + 2, true) * 0.025;
      P2.push(u, v, 0);
      if (u < minu) minu = u;
      if (u > maxu) maxu = u;
      if (v < minv) minv = v;
      if (v > maxv) maxv = v;
    }
    const ver = dv.getUint8(o + 2), nch = dv.getUint16(o + 14, true);
    const parsed = readSections(dv, p, ns), { secs, low } = parsed;
    p = parsed.end;
    if (!secs.length) return false;
    const holes = [];
    for (let h = 0, nh = dv.getUint8(o + 3); h < nh; h++) {
      const n = dv.getUint8(p);
      p += 1;
      const H = [];
      for (let i = 0; i < n; i++, p += 4) H.push(dv.getInt16(p, true) * 0.025, dv.getInt16(p + 2, true) * 0.025, 0);
      if (n < 3 || Math.abs(polyArea(H)) < 1) continue;
      if (polyArea(H) > 0) for (let a = 0, b = n - 1; a < b; a++, b--) for (let c2 = 0; c2 < 3; c2++) {
        const t = H[a * 3 + c2];
        H[a * 3 + c2] = H[b * 3 + c2];
        H[b * 3 + c2] = t;
      }
      holes.push(H);
    }
    const T = holes.length ? planTriangles(P2, holes) : null;
    const basePl = [[0, 0, clamp2(low - 0.15, 2.2, 400)]];
    let LF = env.lift;
    if (LF) {
      let lowC = low;
      if (LF.R) {
        lowC = Infinity;
        for (const sc of secs) if (secOverCorr(sc, LF)) lowC = Math.min(lowC, sc[7]);
        if (lowC === Infinity) lowC = low;
      }
      LF.soff = liftSoffit(LF, lowC + lift);
      if (!(LF.soff === LF.soff)) LF = null;
    }
    const fa = yawOld + side * Math.PI / 2 - theta, fu = Math.cos(fa), fv = Math.sin(fa);
    let front = -1, fl = 2.5;
    for (let i = 0; i < nv; i++) {
      const j = (i + 1) % nv, du = P2[j * 3] - P2[i * 3], dw = P2[j * 3 + 1] - P2[i * 3 + 1], len = Math.hypot(du, dw);
      if (len > fl && (dw * fu - du * fv) / len > 0.7) {
        fl = len;
        front = i;
      }
    }
    let lays = null, F = null;
    const E = [];
    if (isHome(cls)) {
      F = frontOf(env.reg, id, B, k, parsed);
      if (F) {
        for (let i = 0; i < nv; i++) {
          const j = (i + 1) % nv;
          E.push([P2[i * 3], P2[i * 3 + 1], P2[j * 3], P2[j * 3 + 1], Math.hypot(P2[j * 3] - P2[i * 3], P2[j * 3 + 1] - P2[i * 3 + 1])]);
        }
        lays = faceLayouts(F, env, E);
        front = entranceWall(lays, front);
      }
    }
    const beacon = !LF && !lays ? beaconSite(env, P2) : 0;
    if (beacon) front = -1;
    const frontLay = lays && front >= 0 ? lays.get(front) || null : null;
    if (!LF && y0 > 0.65 && front >= 0 && isHome(cls) && (!frontLay || frontLay.doors.length)) {
      const a = 3 * front, b = 3 * ((front + 1) % nv), dx = P2[b] - P2[a], dy = P2[b + 1] - P2[a + 1];
      const len = Math.hypot(dx, dy);
      if (len > 2.5 || frontLay?.narrowEntry) {
        const d = frontLay ? frontLay.doors[0] : doorAt(len, cls, seed, M2.T[3]);
        if (d > 0 && d < len) {
          const grade = env.groundAt(P2[a] + (d * dx + 0.36 * dy) / len, P2[a + 1] + (d * dy - 0.36 * dx) / len);
          const clearance = brickCore(cls, mat, env) ? 1.52 : split ? 0.65 : 0.89;
          if (Number.isFinite(grade)) y0 = clamp2(grade + clearance, 0, y0);
        }
      }
    }
    const yd = isHome(cls) ? yardOf(env.reg, id) : null, gw = gb(yd);
    const porches = !beacon && isHome(cls) && !LF && !brickCore(cls, mat, env) ? porchesOf(env.reg, id, P2, nv, front, cls, seed, M2.T[3], frontLay, mat) : null;
    const edgeDoor = /* @__PURE__ */ new Map();
    if (porches) for (const pc of porches) {
      const i = pc.edge, j = (i + 1) % nv, len = Math.hypot(P2[j * 3] - P2[i * 3], P2[j * 3 + 1] - P2[i * 3 + 1]);
      const lay = lays && lays.get(i);
      pc.door = lay ? lay.doors[0] ?? NaN : clamp2(doorAt(len, cls, seed, M2.T[3]), pc.a0 + 0.7, pc.a1 - 0.7);
      if (!lay) edgeDoor.set(i, pc.door);
    }
    const cuts2 = [];
    let frontWall = null, garageWalls = null;
    const EV = LF ? null : EAVE[cls], evPieces = [];
    const acPieces = [], edgeEave = new Float64Array(nv).fill(Infinity), layPieces = [];
    let frontDoor = -1;
    const ringWalls = (R3, front2) => {
      const nr = R3.length / 3;
      for (let i = 0; i < nr; i++) {
        const j = (i + 1) % nr, u0 = R3[i * 3], v0 = R3[i * 3 + 1], u1 = R3[j * 3], v1 = R3[j * 3 + 1], len = Math.hypot(u1 - u0, v1 - v0);
        if (len < 0.05) continue;
        cuts2.length = 0;
        cuts2.push(0, 1);
        sectionCuts(secs, u0, v0, u1, v1, cuts2);
        if (LF) corrCuts(LF, u0, v0, u1, v1, cuts2);
        cuts2.sort((x, y) => x - y);
        const lay = R3 === P2 && lays ? lays.get(i) || null : null;
        const isFront = i === front2, door = R3 === P2 && edgeDoor.has(i) ? edgeDoor.get(i) : lay ? lay.doors.length ? lay.doors[0] : -1 : isFront ? doorAt(len, cls, seed, M2.T[3]) : -1;
        if (isFront) {
          frontWall = [u0, v0, u1, v1, (v1 - v0) / len, -(u1 - u0) / len, len];
          frontDoor = door;
        } else if (lay?.face === 0 && lay.gar.length) {
          (garageWalls ?? (garageWalls = [])).push({ wall: [u0, v0, u1, v1, (v1 - v0) / len, (u0 - u1) / len, len], gar: lay.gar });
        }
        setM(beacon && R3 === P2 && i === 1 ? MAT.BRICK : MAT.WALL);
        layoutAttrs(M2, lay, len);
        for (let c2 = 0; c2 + 1 < cuts2.length; c2++) {
          const ta = cuts2[c2], tb = cuts2[c2 + 1];
          if (tb - ta < 1e-4) continue;
          const tm = (ta + tb) / 2, um = u0 + (u1 - u0) * tm, vm = v0 + (v1 - v0) * tm;
          const over = [];
          for (const sc of secs) if (inSec(sc, um, vm, 0.03)) over.push(sc[4]);
          if (!over.length) over.push(basePl);
          const foot = LF && inCorr(LF, um, vm, 0.02) ? LF.soff : yb;
          let drop = 0;
          if (EV && R3 === P2 && over[0] !== basePl) {
            const nu = (v1 - v0) / len, nw = -(u1 - u0) / len, pv = eavePiece(over, um, vm, nu, nw, EV);
            if (pv && !env.occupied(um + nu * 0.6, vm + nw * 0.6)) {
              evPieces.push({ i, ta, tb, over, flat: pv.flat });
              drop = pv.drop;
            }
          }
          const piece = wallOf(M2, u0, v0, u1, v1, ta, tb, over, foot, lift, len, (lo, varies, plen) => {
            if (len < 1.2 && !lay) return null;
            const soffit = Math.max(lo - y0 - (varies ? 0 : drop), 0.3);
            let eave2 = soffit;
            let flags = varies && plen > 3 ? 1 : 0;
            if (isFront) {
              flags |= 2;
              if (cls === CLS.GARAGE || cls === CLS.BARN) flags |= 4;
              if ((cls === CLS.COMM || cls === CLS.RETAIL) && len > 5) flags |= 8;
            }
            if (plainRec) flags |= 16;
            if (lay) flags |= 64;
            if (split) return [eave2, clamp2(Math.round((eave2 - SPLIT_FLOOR - 0.3) / FLOOR[cls]), 1, 3) + 64 * (flags | 32 | gw), door, y0];
            const record = lay?.storeys || B[k + 9];
            let lev = wallStoreys(cls, eave2, record, lay?.win);
            if (drop && !varies && isHome(cls)) {
              const supported = wallStoreys(cls, Math.max(lo - y0, 0.3), record, lay?.win);
              if (lev < supported && env.boxOccupied(um + (v1 - v0) * 0.6 / len, vm - (u1 - u0) * 0.6 / len))
                lev = supported;
              else if (lev < supported && supported === record && supported <= 3 && KNEE[cls] > 0 && drop <= KNEE[cls] && mat !== 3 && mat !== 4 && mat !== 7 && !plainRec && !beacon) {
                const fh = (lo - y0 - FOUND2[cls] - KNEE[cls]) / supported;
                const head = cls === CLS.CAPE ? 2.1 : 2.22;
                if (fh >= 2.3 && FOUND2[cls] + (supported - 1) * fh + head + 0.1 <= eave2) {
                  lev = supported;
                  eave2 = lo - y0;
                }
              }
            }
            if (R3 === P2) {
              if (y0 + soffit < edgeEave[i]) edgeEave[i] = y0 + soffit;
              if (isFront) acPieces.push({ a0: ta * len, a1: tb * len, eave: eave2, lev, y0 });
              if (lay) layPieces.push({ i, a0: ta * len, a1: tb * len, eave: eave2, lev, gable: (flags & 1) !== 0, top: (a) => {
                const t = a / len, u = u0 + (u1 - u0) * t, v = v0 + (v1 - v0) * t;
                let top = -Infinity;
                for (const pl of over) {
                  let h = Infinity;
                  for (const q of pl) h = Math.min(h, q[0] * u + q[1] * v + q[2]);
                  if (h > top) top = h;
                }
                return top + lift - y0;
              } });
            }
            return [eave2, lev + 64 * (flags | gw), door, y0];
          });
          if (piece && (lay || isFront) && !LF && R3 === P2)
            windowProfiles(M2, cls, mat, u0, v0, (u1 - u0) / len, (v1 - v0) / len, len, ta * len, tb * len, y0, lay);
        }
      }
    };
    ringWalls(P2, front);
    layoutAttrs(M2, null);
    if (beacon) beaconFront(M2, env, P2, beacon, edgeEave[1], seed);
    M2.W[0] = 0;
    M2.W[1] = 0;
    M2.W[2] = 0;
    M2.W[3] = -1;
    if (lays && !LF) for (const [i, lay] of lays) {
      if (!lay.bays.length) continue;
      const j = (i + 1) % nv, u0 = P2[i * 3], v0 = P2[i * 3 + 1], len = Math.hypot(P2[j * 3] - u0, P2[j * 3 + 1] - v0);
      const tu = (P2[j * 3] - u0) / len, tv = (P2[j * 3 + 1] - v0) / len;
      for (const [a, b, st2] of lay.bays) {
        const mid = (a + b) / 2, pc = layPieces.find((q) => q.i === i && q.a0 <= mid && q.a1 >= mid);
        if (!pc || lay.porch && b > lay.porch[0] && a < lay.porch[1]) continue;
        const fh = Math.max((pc.eave - found - KNEE[cls]) / pc.lev, 2.2);
        bayWindow(M2, setM, u0, v0, tu, tv, tv, -tu, a, b, Math.min(st2, pc.lev), y0, yb, found, fh, cls, gw);
      }
    }
    if (evPieces.length) eaves(M2, setM, P2, nv, evPieces, EV, lift, isHome(cls) && cls !== CLS.GARAGE, seed, env);
    if (!LF && !split) {
      if (frontWall && !frontLay) windowACs(M2, cls, seed, id, M2.T[3], mat, frontWall, frontDoor, acPieces);
      const Wd = [];
      for (let i = 0; i < nv; i++) {
        if (!(edgeEave[i] < Infinity)) continue;
        const j = (i + 1) % nv, u0 = P2[i * 3], v0 = P2[i * 3 + 1], u1 = P2[j * 3], v1 = P2[j * 3 + 1], l = Math.hypot(u1 - u0, v1 - v0);
        if (l > 0.05) Wd.push([u0, v0, u1, v1, (v1 - v0) / l, -(u1 - u0) / l, l, edgeEave[i]]);
      }
      dish(M2, cls, seed, id, Wd, env);
    }
    for (const H of holes) ringWalls(H, -1);
    layoutAttrs(M2, null);
    M2.W[0] = 0;
    M2.W[1] = 0;
    M2.W[2] = 0;
    M2.W[3] = -1;
    let signs = null;
    if (SIGNED[cls] && STORES) {
      const nP = P2.length / 3, Wl = [];
      for (let i = 0; i < nP; i++) {
        const j = (i + 1) % nP, u0 = P2[i * 3], v0 = P2[i * 3 + 1], u1 = P2[j * 3], v1 = P2[j * 3 + 1], len = Math.hypot(u1 - u0, v1 - v0);
        Wl.push([u0, v0, u1, v1, len > 0 ? (v1 - v0) / len : 0, len > 0 ? -(u1 - u0) / len : 0, len]);
      }
      signs = shopSigns(M2, setM, Wl, front, env, cls, found, y0, B[k + 5], id);
    }
    if (!LF && frontWall && cls === CLS.COMM && !(signs && signs.has(front))) awnings(M2, cls, seed, id, M2.T[3], frontWall, acPieces, env);
    if (LF) {
      if (!LF.R) underside(M2, setM, P2, T, [], LF.soff);
      else {
        for (const r of LF.R) underside(M2, setM, P2, T, r.K, LF.soff);
        abutments(M2, setM, LF, P2, holes, yb, LF.soff);
      }
      M2.W[0] = 0;
      M2.W[1] = 0;
      M2.W[2] = 0;
      M2.W[3] = -1;
    }
    const clipped = [];
    for (const sc of secs) {
      const pl = sc[4], K = secK(sc);
      let Q = P2;
      for (const k2 of K) Q = clipPoly(Q, k2[0], k2[1], k2[2], _B).slice();
      if (Q.length < 9 || polyArea(Q) < 0.5) continue;
      if (T) roofOfTris(M2, setM, T, K, pl, lift);
      else roofOf(M2, setM, Q, pl, lift);
      clipped.push([Q, pl]);
    }
    if (T) roofOfTris(M2, setM, T, [], basePl, lift);
    else roofOf(M2, setM, P2, basePl, lift);
    setM(MAT.WALL);
    let up = null;
    const stepInfo = (lo, varies, plen) => {
      if (plen < 1.2) return null;
      const eave2 = Math.max(lo - y0, 0.3);
      if (up && eave2 !== up.eave) {
        up = null;
        layoutAttrs(M2, null);
      }
      const flags = (varies && plen > 3 ? 1 : 0) | (plainRec ? 16 : 0);
      if (up) return [eave2, wallStoreys(cls, eave2, up.storeys || B[k + 9], up.win) + 64 * (flags | 64 | gw), -1, y0];
      return [eave2, wallStoreys(cls, eave2, B[k + 9]) + 64 * flags, -1, y0];
    };
    const steps = [];
    for (const [Q, pl] of clipped) {
      const n = Q.length / 3;
      for (let i = 0; i < n; i++) {
        if (Q[i * 3 + 2] !== CUT) continue;
        const j = (i + 1) % n, len = Math.hypot(Q[j * 3] - Q[i * 3], Q[j * 3 + 1] - Q[i * 3 + 1]);
        if (len > 0.05) steps.push([Q[i * 3], Q[i * 3 + 1], Q[j * 3], Q[j * 3 + 1], len, pl]);
      }
    }
    let ups = null;
    if (lays && steps.length && !LF && !split && !holes.length && !plainRec && mat !== 3 && mat !== 4 && mat !== 7) ups = stepLayouts(F, env, E, lays, layPieces, steps.map(([u0, v0, u1, v1, len, pl]) => {
      const roof = (planes, u, v) => {
        let h = Infinity;
        for (const q of planes) h = Math.min(h, q[0] * u + q[1] * v + q[2]);
        return h;
      };
      const top = (x) => roof(pl, u0 + (u1 - u0) * (x / len), v0 + (v1 - v0) * (x / len)) + lift - y0;
      const lo = Math.min(top(0), top(len));
      let hi = Math.max(top(0), top(len));
      for (let q = 0; q < pl.length; q++) for (let r = q + 1; r < pl.length; r++) {
        const da = pl[q][0] - pl[r][0], db = pl[q][1] - pl[r][1], dc = pl[q][2] - pl[r][2];
        const e0 = da * u0 + db * v0 + dc, e1 = da * u1 + db * v1 + dc;
        if (e0 < 0 !== e1 < 0 && e0 !== e1) {
          const t = e0 / (e0 - e1);
          if (t > 4e-3 && t < 0.996) hi = Math.max(hi, top(t * len));
        }
      }
      return {
        u0,
        v0,
        u1,
        v1,
        len,
        eave: Math.max(lo, 0.3),
        gable: hi - lo > 0.6 && len > 3,
        top,
        // A porch can rise in front of the wall. Check other roof sections
        // from 5 cm outside the wall through the full 4 m setback allowance.
        under: (x) => {
          const du = (u1 - u0) / len, dv2 = (v1 - v0) / len;
          let h = basePl[0][2];
          for (let j = 0; j <= 16; j++) {
            const d = j ? 0.25 * j : 0.05, u = u0 + du * x + dv2 * d, v = v0 + dv2 * x - du * d;
            for (const sc of secs) if (sc[4] !== pl && inSec(sc, u, v, 0)) h = Math.max(h, roof(sc[4], u, v));
          }
          return h + lift - y0;
        }
      };
    }), cls, B[k + 9]);
    steps.forEach(([u0, v0, u1, v1, len, pl], n) => {
      up = ups ? ups.get(n) || null : null;
      if (up) layoutAttrs(M2, up, len);
      if (holes.length) for (const [ta, tb] of outsideHoles(u0, v0, u1, v1, holes)) wallOf(M2, u0, v0, u1, v1, ta, tb, [pl], basePl[0][2] + lift - 0.05, lift, len, stepInfo);
      else if (wallOf(M2, u0, v0, u1, v1, 0, 1, [pl], basePl[0][2] + lift - 0.05, lift, len, stepInfo) && up) windowProfiles(M2, cls, mat, u0, v0, (u1 - u0) / len, (v1 - v0) / len, len, 0, len, y0, up);
      if (up) layoutAttrs(M2, null);
    });
    M2.W[0] = 0;
    M2.W[1] = 0;
    M2.W[2] = 0;
    M2.W[3] = -1;
    if (ver >= 2) {
      for (let c2 = 0; c2 < nch; c2++, p += 8) {
        const cu = dv.getInt16(p, true) * 0.025, cv = dv.getInt16(p + 2, true) * 0.025, su = dv.getUint8(p + 4) * 0.01, sv = dv.getUint8(p + 5) * 0.01, top = dv.getInt16(p + 6, true) * 0.02;
        let hr = -Infinity;
        for (const sc of secs) {
          if (!inSec(sc, cu, cv, 0)) continue;
          let h = Infinity;
          for (const q of sc[4]) h = Math.min(h, q[0] * cu + q[1] * cv + q[2]);
          if (h > hr) hr = h;
        }
        if (hr === -Infinity) hr = basePl[0][2];
        if (top < hr + 0.3) continue;
        setM(cls <= CLS.TRIPLE || cls >= CLS.ROW ? MAT.BRICK : MAT.CONCRETE);
        const { bottom, mask } = env.lift ? { bottom: hr - 0.6, mask: 55 } : chimneyBase(secs, P2, holes, basePl[0][2], cu, cv, su, sv, hr);
        M2.box(cu - su / 2, cu + su / 2, bottom + lift, top + lift, cv - sv / 2, cv + sv / 2, mask);
      }
      M2.W[0] = 0;
      M2.W[1] = 0;
      M2.W[2] = 0;
      M2.W[3] = -1;
    }
    if (ver < 2 && B[k + 11] > 0 && (cls <= CLS.TRIPLE || cls >= CLS.ROW)) {
      let best = null, ba = 0;
      for (const sc of secs) {
        const a = (sc[2] - sc[0]) * (sc[3] - sc[1]);
        if (sc[4].length >= 2 && a > ba) {
          ba = a;
          best = sc;
        }
      }
      if (best) {
        const [x0, yy0, x1, yy1, pl] = best;
        const env2 = (u, v) => {
          let h = Infinity;
          for (const q of pl) h = Math.min(h, q[0] * u + q[1] * v + q[2]);
          return h;
        };
        const along2 = x1 - x0 >= yy1 - yy0, t = 0.5 + (r2 - 0.5) * 0.5;
        let ru = 0, rv = 0, rh = -Infinity;
        for (let i = 1; i < 16; i++) {
          const u = along2 ? x0 + (x1 - x0) * t : x0 + (x1 - x0) * i / 16, v = along2 ? yy0 + (yy1 - yy0) * i / 16 : yy0 + (yy1 - yy0) * t;
          const h = env2(u, v);
          if (h > rh) {
            rh = h;
            ru = u;
            rv = v;
          }
        }
        const off2 = (r3 < 0.5 ? -1 : 1) * 0.55, cu = along2 ? ru : ru + off2, cv = along2 ? rv + off2 : rv;
        let inside2 = false;
        for (let i = 0, j = nv - 1; i < nv; j = i++) {
          const ui = P2[i * 3], vi = P2[i * 3 + 1], uj = P2[j * 3], vj = P2[j * 3 + 1];
          if (vi > cv !== vj > cv && cu < (uj - ui) * (cv - vi) / (vj - vi) + ui) inside2 = !inside2;
        }
        for (const H of holes) if (inRing(H, cu, cv)) inside2 = false;
        if (inside2 && rh > 2.5) {
          setM(MAT.BRICK);
          M2.box(cu - 0.32, cu + 0.32, env2(cu, cv) - 0.8 + lift, rh + 0.8 + lift, cv - 0.42, cv + 0.42, 55);
        }
      }
    }
    M2.W[0] = 0;
    M2.W[1] = 0;
    M2.W[2] = 0;
    M2.W[3] = -1;
    if (yd && yd.solar === 1 && !LF) {
      let best = null, ba = 0;
      for (const sc of secs) {
        const a = (sc[2] - sc[0]) * (sc[3] - sc[1]);
        if (sc[4].length >= 1 && a > ba) {
          ba = a;
          best = sc;
        }
      }
      if (best) solarRoof(M2, best, P2, nv, fu, fv, lift, seed);
      M2.W[0] = 0;
      M2.W[1] = 0;
      M2.W[2] = 0;
      M2.W[3] = -1;
    }
    const rD = h1(id * 5 + 3, seed + 29);
    if (ver < 2 && (cls === CLS.CAPE && rD < 0.6 || cls === CLS.HOUSE && rD < 0.15)) {
      let best = null, ba = 0;
      for (const sc of secs) {
        const a = (sc[2] - sc[0]) * (sc[3] - sc[1]);
        if (sc[4].length >= 2 && a > ba) {
          ba = a;
          best = sc;
        }
      }
      if (best) dormers(M2, setM, best, P2, nv, fu, fv, found, lift);
      M2.W[0] = 0;
      M2.W[1] = 0;
      M2.W[2] = 0;
      M2.W[3] = -1;
    }
    let frontPorch = false;
    if (porches) {
      const floorY = y0 + found, fh = FLOOR[cls];
      for (const pc of porches) {
        const i = pc.edge, j = (i + 1) % nv, du = P2[j * 3] - P2[i * 3], dw = P2[j * 3 + 1] - P2[i * 3 + 1], len = Math.hypot(du, dw);
        const decks = Math.max(1, Math.min(pc.decks, B[k + 9] || 1));
        const wf = porchAt(M2, setM, P2[i * 3], P2[i * 3 + 1], du / len, dw / len, dw / len, -du / len, pc.a0, pc.a1, pc.dep, floorY, floorY + decks * fh - 0.25, yb, pc.door, decks, fh, i === front ? yd : null, env);
        if (i === front) frontPorch = { walkFrom: wf, door: pc.door, a0: pc.a0, a1: pc.a1 };
      }
      M2.W[0] = 0;
      M2.W[1] = 0;
      M2.W[2] = 0;
      M2.W[3] = -1;
    }
    if (frontWall && !LF) site2(M2, setM, frontWall, Math.min(maxu - minu, maxv - minv), cls, 1, seed, frontPorch, split ? 0.45 : found, y0, yb, r1, r2, r3, env, frontLay, mat, yd, garageWalls, P2);
    return true;
  }
  function bayWindow(M2, setM, p0u, p0v, tu, tv, nu, nv, a, b, st2, y0, yb, found, fh, cls, gw) {
    const wd = b - a;
    if (wd < 1) return;
    const dp = clamp2(wd * 0.28, 0.45, 0.8), cant = wd >= 1.8 ? dp : 0, rise = 0.45;
    const top = y0 + found + st2 * fh, eaveW = found + st2 * fh + KNEE[cls];
    const P2 = (s2, o) => [p0u + tu * s2 + nu * o, p0v + tv * s2 + nv * o];
    const pts = [[a, 0], [a + cant, dp], [b - cant, dp], [b, 0]];
    setM(MAT.WALL);
    M2.anyLay = true;
    M2.D[0] = M2.D[1] = M2.D[2] = M2.D[3] = 0;
    for (let f = 0; f < 3; f++) {
      const A = P2(pts[f][0], pts[f][1]), Bq = P2(pts[f + 1][0], pts[f + 1][1]), fl = Math.hypot(Bq[0] - A[0], Bq[1] - A[1]);
      if (fl < 0.3) continue;
      const fnu = (Bq[1] - A[1]) / fl, fnv = -(Bq[0] - A[0]) / fl;
      const centres = f === 1 && fl > 2.2 ? [0.27, 0.73] : [0.5];
      M2.L.fill(0);
      M2.packs = 0;
      for (let floor = 0; floor < Math.min(3, st2); floor++) openings(M2, floor, centres, 1);
      M2.W[0] = fl;
      M2.W[1] = eaveW;
      M2.W[2] = st2 + 64 * (64 | gw);
      M2.W[3] = -1;
      M2.quad(
        M2.v(A[0], yb, A[1], fnu, 0, fnv, 0, yb - y0),
        M2.v(Bq[0], yb, Bq[1], fnu, 0, fnv, fl, yb - y0),
        M2.v(Bq[0], top, Bq[1], fnu, 0, fnv, fl, top - y0),
        M2.v(A[0], top, A[1], fnu, 0, fnv, 0, top - y0)
      );
    }
    layoutAttrs(M2, null);
    setM(MAT.TRIM);
    M2.W[0] = 0;
    M2.W[1] = 0;
    M2.W[2] = 0;
    M2.W[3] = -1;
    for (let f = 0; f < 3; f++) {
      const A = P2(pts[f][0], pts[f][1]), Bq = P2(pts[f + 1][0], pts[f + 1][1]), fl = Math.hypot(Bq[0] - A[0], Bq[1] - A[1]);
      if (fl < 0.05) continue;
      const fnu = (Bq[1] - A[1]) / fl, fnv = -(Bq[0] - A[0]) / fl, o = 0.03;
      M2.quad(
        M2.v(A[0] + fnu * o, top - 0.18, A[1] + fnv * o, fnu, 0, fnv, 0, 0),
        M2.v(Bq[0] + fnu * o, top - 0.18, Bq[1] + fnv * o, fnu, 0, fnv, fl, 0),
        M2.v(Bq[0] + fnu * o, top + 0.02, Bq[1] + fnv * o, fnu, 0, fnv, fl, 0.2),
        M2.v(A[0] + fnu * o, top + 0.02, A[1] + fnv * o, fnu, 0, fnv, 0, 0.2)
      );
    }
    setM(MAT.ROOF);
    M2.W[0] = 0;
    M2.W[1] = 0;
    M2.W[2] = 0;
    M2.W[3] = -1;
    const E = pts.map(([s2, o]) => P2(s2, o)), R1 = P2(a + cant, 0), R22 = P2(b - cant, 0), yt = top + 0.02, yr = top + 0.02 + rise;
    const sl = Math.hypot(rise, dp), fn = [nu * rise / sl, dp / sl, nv * rise / sl];
    M2.quad(
      M2.v(E[1][0], yt, E[1][1], fn[0], fn[1], fn[2], a + cant, 0),
      M2.v(E[2][0], yt, E[2][1], fn[0], fn[1], fn[2], b - cant, 0),
      M2.v(R22[0], yr, R22[1], fn[0], fn[1], fn[2], b - cant, sl),
      M2.v(R1[0], yr, R1[1], fn[0], fn[1], fn[2], a + cant, sl)
    );
    if (cant > 0) for (const [e0, e1, r] of [[E[0], E[1], R1], [E[2], E[3], R22]]) {
      const ax2 = e1[0] - e0[0], az2 = e1[1] - e0[1], bx = r[0] - e0[0], by = rise, bz = r[1] - e0[1];
      let x = -az2 * by, y = az2 * bx - ax2 * bz, z = ax2 * by;
      const l = Math.hypot(x, y, z) || 1;
      if (y < 0) {
        x = -x;
        y = -y;
        z = -z;
      }
      M2.tri(M2.v(e0[0], yt, e0[1], x / l, y / l, z / l, 0, 0), M2.v(e1[0], yt, e1[1], x / l, y / l, z / l, Math.hypot(ax2, az2), 0), M2.v(r[0], yr, r[1], x / l, y / l, z / l, 0, sl));
    }
  }
  function solarRoof(M2, sc, P2, nv, fu, fv, lift, seed) {
    const [x0, yy0, x1, yy1, pl] = sc;
    let q = -1, facing = 0.3;
    for (let i = 0; i < pl.length; i++) {
      const m2 = Math.hypot(pl[i][0], pl[i][1]);
      if (m2 < 0.18 || m2 > 1.35) continue;
      const f = -(pl[i][0] * fu + pl[i][1] * fv) / m2;
      if (f > facing) {
        facing = f;
        q = i;
      }
    }
    if (q < 0) return;
    const a = pl[q][0], b = pl[q][1], c2 = pl[q][2], m = Math.hypot(a, b), sl = Math.hypot(1, m);
    const tu = a / m, tv = b / m, su = -tv, sv = tu;
    const on = (u, v) => {
      let h = Infinity;
      for (const p of pl) h = Math.min(h, p[0] * u + p[1] * v + p[2]);
      return Math.abs(h - (a * u + b * v + c2)) < 0.02;
    };
    const inside2 = (u, v) => {
      if (u < x0 || u > x1 || v < yy0 || v > yy1) return false;
      let k = false;
      for (let i = 0, j = nv - 1; i < nv; j = i++) {
        const ui = P2[i * 3], vi = P2[i * 3 + 1], uj = P2[j * 3], vj = P2[j * 3 + 1];
        if (vi > v !== vj > v && u < (uj - ui) * (v - vi) / (vj - vi) + ui) k = !k;
      }
      return k;
    };
    const ok = (s2, t) => {
      const u = su * s2 + tu * t, v = sv * s2 + tv * t;
      return on(u, v) && inside2(u, v);
    };
    let s0 = Infinity, s1 = -Infinity, t0 = Infinity;
    for (const [u, v] of [[x0, yy0], [x1, yy0], [x1, yy1], [x0, yy1]]) {
      const s2 = u * su + v * sv, t = u * tu + v * tv;
      if (s2 < s0) s0 = s2;
      if (s2 > s1) s1 = s2;
      if (t < t0) t0 = t;
    }
    const dt = 1.7 / sl, nMax = Math.min(6, Math.floor((s1 - s0 - 1.2) / 1));
    if (nMax < 2) return;
    const sm = (s0 + s1) / 2, nx = -a / sl, ny = 1 / sl, nz = -b / sl;
    M2.M[0] = MAT.SOLAR;
    M2.M[1] = 0;
    M2.M[2] = 0;
    M2.M[3] = seed & 255;
    M2.W[0] = -100;
    M2.W[1] = 0;
    M2.W[2] = 1;
    M2.W[3] = 0;
    const V2 = (s2, t, us, ut) => M2.v(su * s2 + tu * t + nx * 0.12, c2 + m * t + lift + ny * 0.12, sv * s2 + tv * t + nz * 0.12, nx, ny, nz, us, ut);
    let rows = 0;
    for (let r = 0; r < 4; r++) {
      const ta = t0 + 0.6 / sl + r * dt, tb = ta + dt;
      let n = nMax;
      for (; n >= 2; n--) {
        const sa2 = sm - n / 2, sb2 = sm + n / 2;
        let good = true;
        for (const [s2, t] of [[sa2, ta], [sb2, ta], [sa2, tb], [sb2, tb], [sm, tb]]) if (!ok(s2, t)) {
          good = false;
          break;
        }
        if (good) break;
      }
      if (n < 2) break;
      const sa = sm - n / 2, sb = sm + n / 2;
      M2.quad(V2(sa, ta, 0, 0), V2(sb, ta, n, 0), V2(sb, tb, n, 1.7), V2(sa, tb, 0, 1.7));
      rows++;
    }
    return rows;
  }
  var D_HE = 1.6;
  var D_W = 1.6;
  var D_PITCH = 0.6;
  var D_BACK = 0.9;
  function dormers(M2, setM, sc, P2, nv, fu, fv, found, lift) {
    const [x0, yy0, x1, yy1, pl] = sc;
    let q = -1, facing = 0.5;
    for (let i = 0; i < pl.length; i++) {
      const m2 = Math.hypot(pl[i][0], pl[i][1]);
      if (m2 < 0.5 || m2 > 1.35) continue;
      const f = -(pl[i][0] * fu + pl[i][1] * fv) / m2;
      if (f > facing) {
        facing = f;
        q = i;
      }
    }
    if (q < 0) return;
    const a = pl[q][0], b = pl[q][1], c2 = pl[q][2], m = Math.hypot(a, b);
    const tu = a / m, tv = b / m, su = -tv, sv = tu;
    const on = (u, v) => {
      let h = Infinity;
      for (const p of pl) h = Math.min(h, p[0] * u + p[1] * v + p[2]);
      return Math.abs(h - (a * u + b * v + c2)) < 0.02;
    };
    const inside2 = (u, v) => {
      let k2 = false;
      for (let i = 0, j = nv - 1; i < nv; j = i++) {
        const ui = P2[i * 3], vi = P2[i * 3 + 1], uj = P2[j * 3], vj = P2[j * 3 + 1];
        if (vi > v !== vj > v && u < (uj - ui) * (v - vi) / (vj - vi) + ui) k2 = !k2;
      }
      return k2;
    };
    let s0 = Infinity, s1 = -Infinity, t0 = Infinity;
    for (const [u, v] of [[x0, yy0], [x1, yy0], [x1, yy1], [x0, yy1]]) {
      const s2 = u * su + v * sv, t = u * tu + v * tv;
      if (s2 < s0) s0 = s2;
      if (s2 > s1) s1 = s2;
      if (t < t0) t0 = t;
    }
    const Ls = s1 - s0;
    if (Ls < 4.6) return;
    const n = Ls >= 8.2 ? 2 : 1, hw = D_W / 2, peakUp = D_HE + hw * D_PITCH, k = Math.hypot(1, D_PITCH), OV = 0.12, OF = 0.15;
    for (let d = 0; d < n; d++) {
      const sm = s0 + Ls * (n === 2 ? d ? 0.72 : 0.28 : 0.5), ta = t0 + D_BACK, tb = ta + D_HE / m, tc = ta + peakUp / m;
      let ok = true;
      for (const [s2, t] of [[sm - hw, ta - 0.05], [sm + hw, ta - 0.05], [sm - hw, tb], [sm + hw, tb], [sm, tc + 0.15]]) {
        const u = su * s2 + tu * t, v = sv * s2 + tv * t;
        if (!on(u, v) || !inside2(u, v)) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      const hb = c2 + m * ta + lift, top = hb + D_HE, peak2 = hb + peakUp;
      const V2 = (s2, t, y, nu, ny, nw, xu, xv) => M2.v(su * s2 + tu * t, y, sv * s2 + tv * t, nu, ny, nw, xu, xv);
      setM(MAT.WALL);
      M2.W[0] = D_W;
      M2.W[1] = found + 0.72 + D_HE;
      M2.W[2] = 1 + 64 * 2;
      M2.W[3] = -1;
      const f0 = found + 0.72;
      const A = V2(sm - hw, ta, hb, -tu, 0, -tv, 0, f0), B = V2(sm + hw, ta, hb, -tu, 0, -tv, D_W, f0), C2 = V2(sm + hw, ta, top, -tu, 0, -tv, D_W, f0 + D_HE);
      const D2 = V2(sm, ta, peak2, -tu, 0, -tv, hw, f0 + peakUp), E = V2(sm - hw, ta, top, -tu, 0, -tv, 0, f0 + D_HE);
      M2.tri(A, B, C2);
      M2.tri(A, C2, E);
      M2.tri(E, C2, D2);
      M2.W[0] = D_HE / m;
      M2.W[1] = 12;
      M2.W[2] = 1;
      M2.W[3] = -1;
      for (const sg of [-1, 1]) {
        const s2 = sm + sg * hw, c0 = found + 2.4;
        const i0 = V2(s2, ta, hb, sg * su, 0, sg * sv, 0, c0), i1 = V2(s2, ta, top, sg * su, 0, sg * sv, 0, c0 + D_HE), i2 = V2(s2, tb, top, sg * su, 0, sg * sv, D_HE / m, c0 + D_HE);
        M2.tri(i0, i1, i2);
      }
      setM(MAT.ROOF);
      M2.W[0] = 0;
      M2.W[1] = 0;
      M2.W[2] = 0;
      M2.W[3] = -1;
      const eave2 = top - OV * D_PITCH, te = ta + (D_HE - OV * D_PITCH) / m;
      for (const sg of [-1, 1]) {
        const se = sm + sg * (hw + OV), nu = sg * D_PITCH * su / k, nw = sg * D_PITCH * sv / k;
        const i0 = V2(se, ta - OF, eave2, nu, 1 / k, nw, 0, 0), i1 = V2(sm, ta - OF, peak2, nu, 1 / k, nw, 0, (hw + OV) * k);
        const i2 = V2(sm, tc, peak2, nu, 1 / k, nw, tc - ta + OF, (hw + OV) * k), i3 = V2(se, te, eave2, nu, 1 / k, nw, te - ta + OF, 0);
        M2.quad(i0, i1, i2, i3);
      }
    }
  }
  var _sec = [];
  function farBoxes(world2, list, k, reg, cx, cy, cz, out, minSize = 0, withProfile = false, refine = false) {
    const real = reg && reg.real ? reg.real : null;
    let mx = list[k], my = list[k + 1], a = list[k + 4];
    const w = list[k + 2], d = list[k + 3], id = list[k + 14], cls = list[k + 6], seed = list[k + 13], mat = list[k + 12], rc = list[k + 15];
    if (world2.isHidden && world2.isHidden(reg, id)) return;
    let measured2 = false;
    if (real && id < real.n && real.off[id + 1] > real.off[id]) {
      const o = real.base + real.off[id];
      mx = reg.x0 + real.dv.getInt32(o + 4, true) * 0.01;
      my = reg.y0 + real.dv.getInt32(o + 8, true) * 0.01;
      a = real.dv.getInt16(o + 12, true) / 1e4;
      measured2 = true;
    }
    const g = world2.groundH(mx, my, true), wg = world2.g;
    if (wg.water && !measured2) return 0;
    let cap2 = 1e9;
    if (wg.deck > -1e8) {
      cap2 = wg.deck - DECK_T - 0.8 - g;
      if (cap2 < 2.6) return 0;
    }
    const ca = Math.cos(a), sa = Math.sin(a);
    let gmin = g, gmax = g;
    for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const hh = world2.groundH(mx + (ca * su * w - sa * sv * d) / 2, my + (sa * su * w + ca * sv * d) / 2, false);
      if (hh < gmin) gmin = hh;
      if (hh > gmax) gmax = hh;
    }
    gmax = Math.min(gmax, g + 2.5);
    gmin = Math.max(gmin, g - 12);
    const lift = Math.min(gmin - g, 0), yb = lift - 0.6, y0 = clamp2(gmax - g, 0, 2.5);
    const boxes = _sec;
    boxes.length = 0;
    const L2 = world2.liftOf ? world2.liftOf(reg, id) : null;
    let parsed = false, archiveSize = 0;
    if (measured2 && cap2 > 1e8) {
      const dv = real.dv, o = real.base + real.off[id];
      const nv = dv.getUint8(o), ns = dv.getUint8(o + 1);
      if (ns && nv >= 3) {
        const plan = L2 ? null : districtPlan(dv, o, nv, ns);
        const market = cls === CLS.COMM && !L2 && isQuincyMarket(mx, my, a, dv, o);
        const trim2 = withProfile === "planes" && plan && !market;
        let p = o + 16 + nv * 4;
        for (let s2 = 0; s2 < ns; s2++) {
          const x0 = dv.getInt16(p, true) * 0.025, v0 = dv.getInt16(p + 2, true) * 0.025, x1 = dv.getInt16(p + 4, true) * 0.025, v1 = dv.getInt16(p + 6, true) * 0.025;
          const mod = dv.getUint8(p + 8), npl = dv.getUint8(p + 9);
          p += 10;
          const pl = [];
          for (let q = 0; q < npl; q++, p += 6) pl.push(dv.getInt16(p, true) / 8192, dv.getInt16(p + 2, true) / 8192, dv.getInt16(p + 4, true) * 0.02);
          let rot = 0;
          if (mod & 64) {
            rot = dv.getInt16(p, true) / 1e4;
            p += 2;
          }
          if (x1 - x0 < 0.8 || v1 - v0 < 0.8 || !npl) continue;
          const rc2 = Math.cos(rot), rs = Math.sin(rot);
          const z = (qu, qv) => {
            const u2 = rc2 * qu - rs * qv, v2 = rs * qu + rc2 * qv;
            let h = Infinity;
            for (let q = 0; q < pl.length; q += 3) h = Math.min(h, pl[q] * u2 + pl[q + 1] * v2 + pl[q + 2]);
            return h;
          };
          const qm = (x0 + x1) / 2, vq = (v0 + v1) / 2, um = rc2 * qm - rs * vq, vm = rs * qm + rc2 * vq;
          const zc = z(qm, vq), zu0 = z(x0, vq), zu1 = z(x1, vq), zv0 = z(qm, v0), zv1 = z(qm, v1);
          const corners = [z(x0, v0), z(x1, v0), z(x1, v1), z(x0, v1)];
          if (Math.max(...corners) < 0.5) continue;
          const oldTop = Math.max(zc, zu0, zu1, zv0, zv1, ...corners);
          archiveSize = Math.max(archiveSize, x1 - x0, v1 - v0, oldTop + lift);
          const flat2 = npl === 1 && pl[0] === 0 && pl[1] === 0;
          if (flat2 && !rot && plan && (plan.length > 1 || Math.max(x1 - x0, v1 - v0) >= 10)) {
            const parts = flatWings(plan, x0, v0, x1, v1);
            if (parts) {
              for (const [l, b, r, t] of parts) boxes.push([(l + r) / 2, (b + t) / 2, r - l, t - b, oldTop + lift, 0, 0, yb, 0]);
              continue;
            }
          }
          const fit = !L2 && (!flat2 || trim2) ? roofExtrema(plan, pl, x0, v0, x1, v1, rc2, rs) : null;
          const eave2 = Math.max(fit?.low ?? Math.min(...corners), 2);
          const top = fit ? Math.max(fit.peak, Math.min(2.2, oldTop)) : oldTop, rise = top - eave2;
          const turn = fit?.turn ?? Number(Math.abs(zc - (zu0 + zu1) / 2) < Math.abs(zc - (zv0 + zv1) / 2));
          let u = um, v = vm, width = x1 - x0, depth2 = v1 - v0;
          let profile = withProfile === "planes" && fit && !flat2 && planeProfile(pl, rc2, rs, u, v, width, depth2, turn, eave2, top);
          const cut = trim2 && supportedSection(fit, x0, v0, x1, v1);
          if (cut) {
            let [x, y, w2, d2] = cut;
            const shape = !flat2 && planeProfile(pl, rc2, rs, rc2 * x - rs * y, rs * x + rc2 * y, w2, d2, turn, eave2, top);
            if (shape || !profile) {
              if (!shape && rise >= 1) {
                if (turn) {
                  y = vq;
                  d2 = depth2;
                } else {
                  x = qm;
                  w2 = width;
                }
              }
              u = rc2 * x - rs * y;
              v = rs * x + rc2 * y;
              width = w2;
              depth2 = d2;
              profile = shape;
            }
          }
          if (refine && flat2 && trim2 && fit && width * depth2 >= 180) {
            const parts = refinedFlatWings(plan, rc2, rs, rc2 * u + rs * v, rc2 * v - rs * u, width, depth2);
            if (parts) {
              for (const [x, y, w2, d2] of parts) boxes.push([rc2 * x - rs * y, rs * x + rc2 * y, w2, d2, top + lift, 0, 0, yb, rot]);
              continue;
            }
          }
          if (!profile && trim2 && fit && (npl === 3 || npl === 4))
            profile = hipProfile(pl, rc2, rs, u, v, width, depth2, turn, eave2, top);
          if (profile) boxes.push([u, v, width, depth2, eave2 + lift, rise, turn, yb, rot, profile]);
          else if (rise < 1) boxes.push([u, v, width, depth2, top + lift, 0, 0, yb, rot]);
          else boxes.push([u, v, width, depth2, eave2 + lift, rise, turn, yb, rot]);
        }
        if (market) marketDistrict(boxes, lift, yb);
        if (refine && withProfile === "planes" && !L2 && cls === CLS.CIVIC && ns === 3 && boxes.length && civicSite(mx, my, a, nv) === "hall") hallDistrict(boxes);
        parsed = boxes.length > 0;
      }
    }
    if (!parsed) {
      const roof = cap2 < 1e8 ? ROOF4.FLAT : list[k + 7], wallH = cap2 < 1e8 ? Math.min(list[k + 5], cap2 - 0.6) : list[k + 5];
      const r1 = h1(id, seed * 7 + 1);
      const flat2 = roof === ROOF4.FLAT;
      const pitch = PITCH[cls] * (0.9 + 0.25 * r1) * (roof === ROOF4.HIP ? 0.8 : 1);
      const He = y0 + wallH;
      if (cls === CLS.CANOPY) boxes.push([0, 0, w, d, He, 0, 0, He - 0.45]);
      else boxes.push([0, 0, w, d, He, flat2 ? 0 : w / 2 * pitch, 0]);
    }
    if (L2 && cls !== CLS.CANOPY) {
      const F = liftFrame(L2, reg, mx, my, ca, sa, g);
      let top = Infinity;
      for (const b of boxes) top = Math.min(top, b[4]);
      const s2 = F && !F.tube ? liftSoffit(F, top) : NaN;
      let open = 1;
      if (F && F.R) {
        const ra = list[k + 4], rca = Math.cos(ra), rsa = Math.sin(ra), G = liftFrame(L2, reg, list[k], list[k + 1], rca, rsa, g);
        const Pr = [-w / 2, -d / 2, 0, w / 2, -d / 2, 0, w / 2, d / 2, 0, -w / 2, d / 2, 0];
        open = 0;
        if (G) for (const r of G.R) {
          let F2 = Pr.slice();
          for (const h of r.K) {
            F2 = clipPoly(F2, h[0], h[1], h[2], []);
            if (F2.length < 9) break;
          }
          if (F2.length >= 9) open += Math.abs(polyArea(F2));
        }
        open /= Math.max(w * d, 1);
      }
      if (s2 === s2 && open >= 0.3) for (const b of boxes) {
        b[7] = Math.max(b.length > 7 && b[7] !== void 0 ? b[7] : yb, s2);
        if (b.length < 9) b[8] = 0;
      }
      else if (L2.c && L2.s != null && L2.s - g > 2.4 && L2.s - g > top - 1 && onStructure(list, k) && inCorridors(L2, reg, mx, my)) {
        const up = L2.s - g;
        for (const b of boxes) {
          b[4] += up;
          b[7] = up;
          if (b.length < 9) b[8] = 0;
        }
      }
    }
    let big = archiveSize;
    if (!parsed || L2) for (const b of boxes) big = Math.max(big, b[2], b[3], b[4] + b[5]);
    if (minSize > 0 && big < minSize) return 0;
    const mul = clamp2(0.3 + big * 0.025, 0.45, 1);
    const wc = reg && reg.wall ? reg.wall[id] : 0;
    const bp = withProfile && reg && reg.fac ? (reg.fac[id * 4 + 3] >> 4 & 255) * 0.1 : 0;
    const plain = withProfile && world2.isPlain && world2.isPlain(reg, id);
    const P2 = _p3a, B = _p3b;
    cyl(mx, my, g, B);
    for (const b of boxes) {
      const [u, v, bw, bd, eave2, rise, turn] = b;
      const foot = b.length > 7 ? b[7] : yb;
      const fx = mx + ca * u - sa * v, fy = my + sa * u + ca * v;
      cyl(fx, fy, g + foot, P2);
      const a2 = a + (b.length > 8 ? b[8] : 0);
      const yaw = turn ? a2 + Math.PI / 2 : a2, W = turn ? bd : bw, D2 = turn ? bw : bd;
      out.push(P2[0] - cx, P2[1] - cy, P2[2] - cz, yaw, W, D2, Math.min(eave2, cap2) - foot, cap2 < 1e8 ? 0 : rise, seed, cls, mat, b.solid565 || rc, B[0] - cx, B[1] - cy, B[2] - cz, mul, b.solid565 || wc);
      if (withProfile) {
        const h = Math.min(eave2, cap2) - foot;
        const bottom = clamp2(y0 - foot + FOUND2[cls], 0, Math.max(0, h - 0.4));
        const usable = Math.max(0.4, h - bottom - KNEE[cls]);
        const levels = parsed ? wallStoreys(cls, Math.max(0.3, Math.min(eave2, cap2) - y0), list[k + 9]) : Math.max(1, list[k + 9]);
        out.push(bp > 0 ? bp : -bayWidth(cls), b.solid565 ? -2 : plain || cls === CLS.CANOPY ? -1 : levels, bottom, usable);
        if (withProfile === "planes") {
          if (b[9]) out.push(...b[9]);
          else out.push(0, 0, 0);
        }
      }
    }
    return boxes.length;
  }
  var _p3a = new Float64Array(3);
  var _p3b = new Float64Array(3);
  function neighbours(reg, list) {
    const grid = /* @__PURE__ */ new Map(), real = reg?.real;
    for (let q = 0; q < list.length; q += 16) {
      const id = list[q + 14];
      let mx = list[q], my = list[q + 1], angle = list[q + 4], plan = null;
      if (real && id < real.n && real.off[id + 1] > real.off[id]) {
        const dv = real.dv, o = real.base + real.off[id], nv = dv.getUint8(o), ns = dv.getUint8(o + 1);
        if (nv >= 3 && ns) plan = districtPlan(dv, o, nv, ns);
        if (plan) {
          mx = reg.x0 + dv.getInt32(o + 4, true) * 0.01;
          my = reg.y0 + dv.getInt32(o + 8, true) * 0.01;
          angle = dv.getInt16(o + 12, true) / 1e4;
        }
      }
      const c2 = Math.cos(angle), s2 = Math.sin(angle), w = list[q + 2] / 2, d = list[q + 3] / 2;
      const dx = Math.abs(c2) * w + Math.abs(s2) * d, dy = Math.abs(c2) * d + Math.abs(s2) * w;
      let l = plan ? Infinity : mx - dx, r = plan ? -Infinity : mx + dx;
      let b = plan ? Infinity : my - dy, t = plan ? -Infinity : my + dy;
      if (plan) for (const ring2 of plan) for (let i = 0; i < ring2.length; i += 2) {
        const u = ring2[i], v = ring2[i + 1];
        const x = ring2[i] = mx + c2 * u - s2 * v, y = ring2[i + 1] = my + s2 * u + c2 * v;
        if (ring2 !== plan[0]) continue;
        l = Math.min(l, x);
        b = Math.min(b, y);
        r = Math.max(r, x);
        t = Math.max(t, y);
      }
      const house = { q, plan, c: c2, s: s2 };
      for (let y = Math.floor(b / 8); y <= Math.floor(t / 8); y++)
        for (let x = Math.floor(l / 8); x <= Math.floor(r / 8); x++) {
          const key2 = x * 65536 + y;
          let a = grid.get(key2);
          if (!a) grid.set(key2, a = []);
          a.push(house);
        }
    }
    return (x, y, self2) => {
      const a = grid.get(Math.floor(x / 8) * 65536 + Math.floor(y / 8));
      if (!a) return false;
      houses: for (const { q, plan, c: c2, s: s2 } of a) {
        if (q === self2) continue;
        if (!plan) {
          const dx = x - list[q], dy = y - list[q + 1];
          if (Math.abs(dx * c2 + dy * s2) <= list[q + 2] / 2 && Math.abs(dy * c2 - dx * s2) <= list[q + 3] / 2) return true;
          continue;
        }
        if (!inRing(plan[0], x, y, 2)) continue;
        for (let i = 1; i < plan.length; i++) if (inRing(plan[i], x, y, 2)) continue houses;
        return true;
      }
      return false;
    };
  }
  function buildHouseTile(world2, list, sel, cx, cy, cz, th, reg) {
    const real = reg && reg.real ? reg.real : null;
    const M2 = new Mesh();
    const c2 = Math.cos(th), s2 = Math.sin(th);
    const p32 = new Float64Array(3);
    let count = 0;
    const env = {
      mx: 0,
      my: 0,
      ca: 1,
      sa: 0,
      g: 0,
      reg,
      groundAt(u, v) {
        return world2.groundH(this.mx + this.ca * u - this.sa * v, this.my + this.sa * u + this.ca * v, true) - this.g;
      },
      // the 1 m land cover's kind at (u, v) (1: paved or roofed), -1 where it is not in memory (the worker only)
      lc(u, v) {
        return world2.lcAt ? world2.lcAt(this.mx + this.ca * u - this.sa * v, this.my + this.sa * u + this.ca * v) : -1;
      },
      // the street's side at (u, v): 1 with a sidewalk, 0 a kerb and none, -1 no kerb, null where it is not known
      walk(u, v) {
        return world2.sidewalkAt ? world2.sidewalkAt(this.mx + this.ca * u - this.sa * v, this.my + this.sa * u + this.ca * v) : null;
      },
      // how far back from the paving's edge the street's side at (u, v) reaches (0 with no kerb), or -1 where not known
      back(u, v) {
        return world2.walkBack ? world2.walkBack(this.mx + this.ca * u - this.sa * v, this.my + this.sa * u + this.ca * v) : -1;
      },
      // whether a wall, fence or hedge OpenStreetMap maps (feat.js) stands within about 4 m of (u, v)
      fenceNear(u, v) {
        return world2.fenceNear ? world2.fenceNear(this.mx + this.ca * u - this.sa * v, this.my + this.sa * u + this.ca * v) : false;
      },
      // how built up the place at (u, v) is: the city's core (common.js coreAt), 0 to 1
      core(u, v) {
        return world2.coreAt ? world2.coreAt(this.mx + this.ca * u - this.sa * v, this.my + this.sa * u + this.ca * v) : 0;
      },
      // how far from (u, v) along (nu, nv) the nearest street's edge is, or -1 if none within `max` metres
      roadEdge(u, v, nu, nv, max, access = false) {
        let o = 0;
        for (let i = 0; i < 14 && o <= max; i++) {
          const pu = u + nu * o, pv = v + nv * o;
          const e = world2.nearestRoad(this.mx + this.ca * pu - this.sa * pv, this.my + this.sa * pu + this.ca * pv);
          if (e < 0.25) {
            const nr = world2._nr, cls = nr.reg.rCls[nr.road];
            if (cls >= 14) return -1;
            if (!access) return o;
            if (cls < 2 || cls === 3 || cls === 5 || cls === 7 || cls === 9) return -1;
            const c3 = Math.abs((this.ca * nu - this.sa * nv) * nr.ty - (this.sa * nu + this.ca * nv) * nr.tx);
            if (c3 < 0.55) return -1;
            return Math.max(0, o + e / (c3 || 1));
          }
          o += Math.max(Math.min(e, 40), 0.8);
        }
        return -1;
      },
      // Whether another building occupies this point in plan.
      self: -1,
      boxOccupied(u, v) {
        if (!boxes) boxes = neighbours(null, list);
        return boxes(this.mx + this.ca * u - this.sa * v, this.my + this.sa * u + this.ca * v, this.self);
      },
      occupied(u, v) {
        if (!occ) occ = neighbours(reg, list);
        return occ(this.mx + this.ca * u - this.sa * v, this.my + this.sa * u + this.ca * v, this.self);
      }
    };
    let occ = null, boxes = null;
    for (const k of sel) {
      let mx = list[k], my = list[k + 1], a = list[k + 4];
      const w = list[k + 2], d = list[k + 3], id = list[k + 14];
      if (world2.isHidden && world2.isHidden(reg, id)) continue;
      const c0 = list[k + 6];
      if (world2.alleys && c0 !== CLS.GARAGE && c0 !== CLS.BARN && c0 !== CLS.INDUS && c0 !== CLS.TOWER && c0 !== CLS.CANOPY) {
        const o = world2._nr, sd = list[k + 8], f = a + sd * Math.PI / 2, ex = (sd & 1 ? d : w) / 2 + 4;
        if (world2._near(mx + Math.cos(f) * ex, my + Math.sin(f) * ex, false, o, 1e9, false, 13) < 1e8 && o.d < 10 && o.road >= 0 && o.reg.rCls[o.road] === 13 && world2.alleys.has(o.reg.rName[o.road]) && world2._near(mx, my, false, o, 1e9, false, 12) < 1e8 && o.d < 60) {
          const rx = -o.side * o.ty * o.d, ry = o.side * o.tx * o.d, ca2 = Math.cos(a), sa2 = Math.sin(a);
          const ru = rx * ca2 + ry * sa2, rv = -rx * sa2 + ry * ca2;
          list[k + 8] = Math.abs(ru) > Math.abs(rv) ? ru > 0 ? 0 : 2 : rv > 0 ? 1 : 3;
        }
      }
      let measured2 = false;
      if (real && id < real.n && real.off[id + 1] > real.off[id]) {
        const o = real.base + real.off[id];
        mx = reg.x0 + real.dv.getInt32(o + 4, true) * 0.01;
        my = reg.y0 + real.dv.getInt32(o + 8, true) * 0.01;
        a = real.dv.getInt16(o + 12, true) / 1e4;
        measured2 = true;
      }
      let g = world2.groundH(mx, my, true);
      if (world2.g.water && !measured2) continue;
      const ca = Math.cos(a), sa = Math.sin(a);
      let gmin = g, gmax = g;
      for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const hx = mx + (ca * su * w - sa * sv * d) / 2, hy = my + (sa * su * w + ca * sv * d) / 2;
        const hh = world2.groundH(hx, hy, false);
        if (hh < gmin) gmin = hh;
        if (hh > gmax) gmax = hh;
      }
      gmax = Math.min(gmax, g + 2.5);
      gmin = Math.max(gmin, g - 12);
      const Lr = world2.liftOf ? world2.liftOf(reg, id) : null;
      let raised = false;
      if (Lr && Lr.c && Lr.s != null && Lr.s > g + 2.4 && Lr.s - g > list[k + 5] - 1 && onStructure(list, k) && inCorridors(Lr, reg, mx, my)) {
        g = gmin = gmax = Lr.s;
        raised = true;
        measured2 = false;
      }
      if (reg && reg.nDeck) {
        let cap2 = 1e9;
        for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
          const px = mx + (ca * i * w - sa * j * d) / 4, py = my + (sa * i * w + ca * j * d) / 4;
          let zmax = 1e9;
          for (let t = 0; t < 4 && world2.nearestDeck(px, py, zmax) < 0.35; t++) {
            const zd = world2._nd.z;
            if (zd > g + 1.5) cap2 = Math.min(cap2, zd - DECK_T - 0.8 - g);
            zmax = zd - 0.5;
          }
        }
        if (cap2 < 2.6) continue;
        if (cap2 < 1e8) {
          measured2 = false;
          list[k + 5] = Math.min(list[k + 5], cap2 - 0.6);
          list[k + 7] = ROOF4.FLAT;
          list[k + 11] = 0;
          list[k + 9] = clamp2(Math.floor(list[k + 5] / 3), 1, Math.max(1, list[k + 9]));
        }
      }
      cyl(mx, my, g, p32);
      const dx = p32[0] - cx, dy = p32[1] - cy, dz = p32[2] - cz;
      M2.ox = dx;
      M2.oy = c2 * dy + s2 * dz;
      M2.oz = -s2 * dy + c2 * dz;
      M2.ux = ca;
      M2.uz = -sa;
      M2.vx = -sa;
      M2.vz = -ca;
      M2.C[0] = M2.ox;
      M2.C[1] = M2.oy;
      M2.C[2] = M2.oz;
      env.mx = mx;
      env.my = my;
      env.ca = ca;
      env.sa = sa;
      env.g = g;
      env.self = k;
      env.lift = raised ? null : liftFrame(Lr, reg, mx, my, ca, sa, g);
      env.raised = raised;
      const rc = list[k + 15];
      if (rc > 0) {
        M2.K[0] = (rc >> 11 & 31) * 255 / 31;
        M2.K[1] = (rc >> 5 & 63) * 255 / 63;
        M2.K[2] = (rc & 31) * 255 / 31;
        M2.K[3] = 255;
      } else M2.K[0] = M2.K[1] = M2.K[2] = M2.K[3] = 0;
      const wc = reg && reg.wall ? reg.wall[id] : 0;
      if (wc > 0) {
        M2.J[0] = (wc >> 11 & 31) * 255 / 31;
        M2.J[1] = (wc >> 5 & 63) * 255 / 63;
        M2.J[2] = (wc & 31) * 255 / 31;
        M2.J[3] = 255;
      } else M2.J[0] = M2.J[1] = M2.J[2] = M2.J[3] = 0;
      if (reg && reg.fac && reg.fac[id * 4 + 3]) for (let q = 0; q < 4; q++) M2.T[q] = reg.fac[id * 4 + q];
      else M2.T[0] = M2.T[1] = M2.T[2] = M2.T[3] = 0;
      plainRec = !!(world2.isPlain && world2.isPlain(reg, id));
      if (!(measured2 && realBuilding(M2, real, id, list, k, g, gmin, gmax, env, a))) building(M2, list, k, g, gmin, gmax, env);
      plainRec = false;
      count++;
    }
    return { n: M2.n, count, pos: M2.pos.slice(0, M2.n * 3), nor: M2.nor.slice(0, M2.n * 4), uv: M2.uv.slice(0, M2.n * 2), w: M2.w.slice(0, M2.n * 4), m: M2.m.slice(0, M2.n * 4), c: M2.c.slice(0, M2.n * 3), k: M2.k.slice(0, M2.n * 4), j: M2.j.slice(0, M2.n * 4), t: M2.t.slice(0, M2.n * 4), l: M2.layoutStream(), dd: M2.anyLay ? M2.dd.slice(0, M2.n * 4) : null, idx: M2.idx.slice(0, M2.ni) };
  }

  // src/boston_colours.js
  var colours = [
    [47087, 9710, 37509, 4163576980, 1618565018, 15658700, null],
    // way 241045785
    [47328, 15724, 38161, 3028013183, 984024360, 6710835, null],
    // way 241953128
    [47329, 15824, 38265, 2043713338, 3419285195, 4465152, null],
    // way 241953123
    [49384, 21903, 39073, 2076928604, 72515345, 2236962, null],
    // way 203020490
    [50084, 19841, 41687, 1418107743, 483754309, 14540202, null],
    // way 240390129
    [50184, 20698, 42332, 907255184, 1464553700, 15658734, null],
    // way 244539286
    [51457, 20306, 42539, 2772912993, 1164320226, 15658734, null],
    // way 408746620
    [52226, 5031, 44722, 875971685, 2822096098, 9013390, null],
    // way 132600548
    [52259, 7032, 44705, 332211653, 3606798864, 12893614, null],
    // way 32526782
    [52305, 8212, 44643, 4277092961, 1991213162, 13683890, 6447967],
    // way 32517839
    [52306, 9132, 44761, 1880282307, 1504902789, 13615010, null],
    // way 29650662
    [52312, 7450, 44368, 2789257653, 3421684572, 11575688, null],
    // way 32517290
    [53095, 21059, 45359, 2859783545, 3219286083, 14540202, null],
    // way 29740970
    [54304, 7778, 46839, 2241029176, 4072217414, null, 15856622]
    // way 29575544
  ];
  function rgb565(rgb) {
    return Math.round((rgb >> 16) * 31 / 255) << 11 | Math.round((rgb >> 8 & 255) * 63 / 255) << 5 | Math.round((rgb & 255) * 31 / 255);
  }
  function applyBostonColours(reg, world2) {
    if (reg.rx !== 18 || reg.ry !== 10 || reg.nBld !== 75870) return;
    const { b, wall: wall3, roof, real, nBld } = reg;
    if (!real || real.n !== nBld || real.off.length !== nBld + 1 || b?.length !== nBld * 12 || wall3?.length !== nBld || roof?.length !== nBld) return;
    const { dv, base, off: off2 } = real;
    const records = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const fits = new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength);
    const overrides = world2.overrides?.get(regionKey(reg.rx, reg.ry));
    for (const [i, x, y, row, fit, paint, top] of colours) {
      const p = i * 12, start = base + off2[i], end = base + off2[i + 1];
      if (records.getUint16(p, true) !== x || records.getUint16(p + 2, true) !== y || checksum(b.subarray(p, p + 12)) !== row || end <= start || end > fits.length || checksum(fits.subarray(start, end)) !== fit) continue;
      if (world2.isHidden(reg, i) || overrides?.some((e) => e[1] === x && e[2] === y)) continue;
      if (paint !== null && !wall3[i]) wall3[i] = rgb565(paint);
      if (top !== null && !roof[i]) roof[i] = rgb565(top);
    }
  }

  // src/feat.js
  var MAGIC = 827606342;
  var SIGNAL = 0;
  var STOP = 1;
  var GIVEWAY = 2;
  var CROSSING = 3;
  var LEVEL = 4;
  var FLAGPOLE = 11;
  var HYDRANT = 12;
  var BUSSTOP = 13;
  var LAMP = 14;
  var BENCH = 16;
  var BOLLARD = 17;
  var BIKEPARK = 18;
  var BIKESHARE = 19;
  var PART = {
    STOP: 0,
    YIELD: 1,
    SIGNAL: 2,
    SIGNAL_LONG: 3,
    CROSSBUCK: 4,
    HYDRANT: 5,
    BUS: 6,
    SHELTER: 7,
    FLAGPOLE: 8,
    LAMP: 9,
    FLEXPOST: 10,
    LANTERN_BLACK: 11,
    LANTERN_BRONZE: 12,
    LANTERN_GREEN: 13,
    POSTTOP: 14,
    CROOK: 15,
    BENCH: 16,
    BENCH_BARE: 17,
    BENCH_METAL: 18,
    BENCH_METAL_BARE: 19,
    BENCH_STONE: 20,
    BOLLARD: 21,
    BOLLARD_STEEL: 22,
    BIKE_HOOP: 23,
    BIKE_POST: 24,
    DOCK: 25,
    KIOSK: 26,
    SIGNAL_HEAD: 27,
    SIGNAL_ARM: 28,
    SIGNAL_MAST: 29,
    NAME_POST: 30,
    NAME_TOP: 31,
    SPEED: 32,
    PADDLE: 33,
    ONE_WAY: 34,
    NO_ENTRY: 35,
    PED_XING: 36,
    THICK: 37,
    TOWN: 38,
    // the shapes of the signs Mapillary found (mlySigns; terrain.js signGeo): 24 x 30 and 30 x 36 inch rectangles, 24 inch
    // squares, 30 inch diamonds, chevrons, NO PARKING, object markers, WRONG WAY, the school pentagon, ONE WAY on a post
    MS_RECT: 39,
    MS_RECTL: 40,
    MS_SQ: 41,
    MS_DIA: 42,
    MS_CHEV: 43,
    MS_NOPARK: 44,
    MS_OM: 45,
    MS_WW: 46,
    MS_PENT: 47,
    MS_ONE: 48,
    // and the things Mapillary found at the street's edge (mlyObjects): a pedestrian signal, a parking meter, a cabinet
    PED_HEAD: 49,
    METER: 50,
    CABINET: 51,
    // and its street furniture (mlyFurniture): a solar compactor, a litter bin, a banner on its own post and on a lamp,
    // each in four colourings (54 to 57, 58 to 61), the Postal Service's mailbox; and a utility box (mlyObjects)
    BIN: 52,
    BIN_CAN: 53,
    BANNER: 54,
    BANNER_ON: 58,
    MAILBOX: 62,
    PEDESTAL: 63
  };
  function lampPart(sub) {
    const mount = sub & 3, lantern = sub >> 2 & 1, colour = sub >> 3 & 3;
    if (mount === 3) return -1;
    const fancy = lantern || colour;
    if (mount === 1 || mount === 0 && lantern) {
      if (!fancy) return PART.POSTTOP;
      return colour === 2 ? PART.LANTERN_BRONZE : colour === 3 ? PART.LANTERN_GREEN : PART.LANTERN_BLACK;
    }
    return mount === 2 && fancy ? PART.CROOK : PART.LAMP;
  }
  var TOWER = { LATTICE: 0, HFRAME: 1, POLE: 2, LATTICE2: 3 };
  var HANG = [
    [[-7.5, 24], [0, 24], [7.5, 24], [-4.5, 31.2], [4.5, 31.2]],
    [[-4.2, 14.4], [0, 14.4], [4.2, 14.4], [-2.4, 17.6], [2.4, 17.6]],
    [[-1, 10.2], [0, 11.3], [1, 10.2]],
    [[-6.2, 20], [-6.2, 25.6], [-6.2, 31.2], [6.2, 20], [6.2, 25.6], [6.2, 31.2], [0, 36.6]]
  ];
  function parseFeat(e) {
    const dv = new DataView(e.buffer, e.byteOffset, e.byteLength);
    if (dv.getUint32(0, true) !== MAGIC) throw new Error("bad feature file");
    const nP = dv.getUint32(4, true), nAp = dv.getUint32(8, true), nL = dv.getUint32(12, true), nLV = dv.getUint32(16, true);
    const nA2 = dv.getUint32(20, true), nR = dv.getUint32(24, true), nAV = dv.getUint32(28, true);
    let o = 32;
    const f = { nP, nL, nA: nA2 };
    f.px = new Float32Array(nP);
    f.py = new Float32Array(nP);
    f.kind = new Uint8Array(nP);
    f.sub = new Uint8Array(nP);
    f.h = new Float32Array(nP);
    f.napp = new Uint8Array(nP);
    f.first = new Uint32Array(nP);
    for (let i = 0; i < nP; i++, o += 16) {
      f.px[i] = dv.getInt32(o, true) / 10;
      f.py[i] = dv.getInt32(o + 4, true) / 10;
      f.kind[i] = dv.getUint8(o + 8);
      f.sub[i] = dv.getUint8(o + 9);
      f.h[i] = dv.getUint8(o + 10) / 2;
      f.napp[i] = dv.getUint8(o + 11);
      f.first[i] = dv.getUint32(o + 12, true);
    }
    f.apH = new Float32Array(nAp);
    f.apCls = new Uint8Array(nAp);
    f.apFoot = new Uint8Array(nAp);
    f.apOne = new Uint8Array(nAp);
    f.apFace = new Uint8Array(nAp);
    for (let j = 0; j < nAp; j++, o += 4) {
      f.apH[j] = dv.getUint16(o, true) / 65536 * 2 * Math.PI;
      const c2 = dv.getUint8(o + 2);
      f.apCls[j] = c2 & 15;
      f.apFoot[j] = c2 >> 4 & 1;
      f.apOne[j] = c2 >> 5 & 1;
      f.apFace[j] = dv.getUint8(o + 3);
    }
    f.lStart = new Uint32Array(nL);
    f.lCount = new Uint32Array(nL);
    f.lKv = new Float32Array(nL);
    f.lKind = new Uint8Array(nL);
    f.lCab = new Uint8Array(nL);
    for (let i = 0; i < nL; i++, o += 12) {
      f.lStart[i] = dv.getUint32(o, true);
      f.lCount[i] = dv.getUint32(o + 4, true);
      f.lKv[i] = dv.getUint16(o + 8, true) / 10;
      f.lKind[i] = dv.getUint8(o + 10);
      f.lCab[i] = dv.getUint8(o + 11);
    }
    f.lx = new Float32Array(nLV);
    f.ly = new Float32Array(nLV);
    for (let i = 0; i < nLV; i++) f.lx[i] = dv.getInt32(o + i * 4, true) / 10;
    o += nLV * 4;
    for (let i = 0; i < nLV; i++) f.ly[i] = dv.getInt32(o + i * 4, true) / 10;
    o += nLV * 4;
    f.lk = new Uint8Array(e.buffer.slice(e.byteOffset + o, e.byteOffset + o + nLV));
    o += nLV;
    o = o + 3 & ~3;
    f.aRing = new Uint32Array(nA2);
    f.aRings = new Uint16Array(nA2);
    f.aKind = new Uint8Array(nA2);
    f.aSub = new Uint8Array(nA2);
    for (let i = 0; i < nA2; i++, o += 8) {
      f.aRing[i] = dv.getUint32(o, true);
      f.aRings[i] = dv.getUint16(o + 4, true);
      f.aKind[i] = dv.getUint8(o + 6);
      f.aSub[i] = dv.getUint8(o + 7);
    }
    f.rStart = new Uint32Array(nR);
    f.rCount = new Uint32Array(nR);
    f.rOuter = new Uint8Array(nR);
    for (let i = 0; i < nR; i++, o += 12) {
      f.rStart[i] = dv.getUint32(o, true);
      f.rCount[i] = dv.getUint32(o + 4, true);
      f.rOuter[i] = dv.getUint8(o + 8);
    }
    f.ax = new Float32Array(nAV);
    f.ay = new Float32Array(nAV);
    for (let i = 0; i < nAV; i++) f.ax[i] = dv.getInt32(o + i * 4, true) / 10;
    o += nAV * 4;
    for (let i = 0; i < nAV; i++) f.ay[i] = dv.getInt32(o + i * 4, true) / 10;
    o += nAV * 4;
    f.nG = 0;
    f.nB = 0;
    if (o + 16 <= e.byteLength && dv.getUint32(o, true) === 1279869266) {
      const nG = dv.getUint32(o + 4, true), nGV = dv.getUint32(o + 8, true);
      o += 16;
      f.nG = nG;
      f.gStart = new Uint32Array(nG);
      f.gCount = new Uint32Array(nG);
      f.gKind = new Uint8Array(nG);
      f.gLayer = new Int8Array(nG);
      for (let i = 0; i < nG; i++, o += 12) {
        f.gStart[i] = dv.getUint32(o, true);
        f.gCount[i] = dv.getUint32(o + 4, true);
        f.gKind[i] = dv.getUint8(o + 8);
        f.gLayer[i] = dv.getInt8(o + 9);
      }
      f.gx = new Float32Array(nGV);
      f.gy = new Float32Array(nGV);
      for (let i = 0; i < nGV; i++) f.gx[i] = dv.getInt32(o + i * 4, true) / 10;
      o += nGV * 4;
      for (let i = 0; i < nGV; i++) f.gy[i] = dv.getInt32(o + i * 4, true) / 10;
      o += nGV * 4;
    }
    if (o + 16 <= e.byteLength && dv.getUint32(o, true) === 1381122370) {
      const nB2 = dv.getUint32(o + 4, true), nBV = dv.getUint32(o + 8, true);
      o += 16;
      f.nB = nB2;
      f.bStart = new Uint32Array(nB2);
      f.bCount = new Uint32Array(nB2);
      f.bKind = new Uint8Array(nB2);
      f.bSub = new Uint8Array(nB2);
      f.bH = new Float32Array(nB2);
      f.bSeed = new Uint8Array(nB2);
      for (let i = 0; i < nB2; i++, o += 12) {
        f.bStart[i] = dv.getUint32(o, true);
        f.bCount[i] = dv.getUint32(o + 4, true);
        f.bKind[i] = dv.getUint8(o + 8);
        f.bSub[i] = dv.getUint8(o + 9);
        f.bH[i] = dv.getUint8(o + 10) / 10;
        f.bSeed[i] = dv.getUint8(o + 11);
      }
      f.bx = new Float32Array(nBV);
      f.by = new Float32Array(nBV);
      for (let i = 0; i < nBV; i++) f.bx[i] = dv.getInt32(o + i * 4, true) / 10;
      o += nBV * 4;
      for (let i = 0; i < nBV; i++) f.by[i] = dv.getInt32(o + i * 4, true) / 10;
      o += nBV * 4;
    }
    f.nC = 0;
    if (o + 16 <= e.byteLength && dv.getUint32(o, true) === 1396789059) {
      const nC = dv.getUint32(o + 4, true), nCV = dv.getUint32(o + 8, true);
      o += 16;
      f.nC = nC;
      f.cStart = new Uint32Array(nC);
      f.cCount = new Uint32Array(nC);
      f.cKind = new Uint8Array(nC);
      f.cSub = new Uint8Array(nC);
      f.cTop = new Float32Array(nC);
      f.cW = new Float32Array(nC);
      f.cSeed = new Uint8Array(nC);
      for (let i = 0; i < nC; i++, o += 16) {
        f.cStart[i] = dv.getUint32(o, true);
        f.cCount[i] = dv.getUint32(o + 4, true);
        f.cKind[i] = dv.getUint8(o + 8);
        f.cSub[i] = dv.getUint8(o + 9);
        f.cTop[i] = dv.getInt16(o + 10, true) / 10;
        f.cW[i] = dv.getUint16(o + 12, true) / 10;
        f.cSeed[i] = dv.getUint8(o + 14);
      }
      f.cx = new Float32Array(nCV);
      f.cy = new Float32Array(nCV);
      for (let i = 0; i < nCV; i++) f.cx[i] = dv.getInt32(o + i * 4, true) / 10;
      o += nCV * 4;
      for (let i = 0; i < nCV; i++) f.cy[i] = dv.getInt32(o + i * 4, true) / 10;
      o += nCV * 4;
    }
    f.nW = 0;
    if (o + 16 <= e.byteLength && dv.getUint32(o, true) === 1465012801) {
      const nW = dv.getUint32(o + 4, true);
      o += 16;
      f.nW = nW;
      f.wx = new Float32Array(nW);
      f.wy = new Float32Array(nW);
      f.wHd = new Float32Array(nW);
      f.wN = new Uint8Array(nW);
      f.wFl = new Uint8Array(nW);
      f.wCodes = new Uint32Array(nW);
      for (let i = 0; i < nW; i++, o += 16) {
        f.wx[i] = dv.getInt32(o, true) / 10;
        f.wy[i] = dv.getInt32(o + 4, true) / 10;
        f.wHd[i] = dv.getUint16(o + 8, true) / 65536 * 2 * Math.PI;
        f.wN[i] = dv.getUint8(o + 10);
        f.wFl[i] = dv.getUint8(o + 11);
        f.wCodes[i] = dv.getUint32(o + 12, true);
      }
    }
    f.mp = null;
    if (o + 16 <= e.byteLength && dv.getUint32(o, true) === 1280266317) {
      const nP2 = dv.getUint32(o + 4, true), nS = dv.getUint32(o + 8, true);
      o += 16;
      const mp = f.mp = { n: nP2, road: new Uint32Array(nP2), s: new Float32Array(nP2), side: new Int8Array(nP2), carries: new Uint8Array(nP2), next: new Int32Array(nP2), cov: /* @__PURE__ */ new Map() };
      for (let i = 0; i < nP2; i++, o += 16) {
        mp.road[i] = dv.getUint32(o, true);
        mp.s[i] = dv.getFloat32(o + 4, true);
        mp.side[i] = dv.getInt8(o + 8);
        mp.carries[i] = dv.getUint8(o + 9);
        mp.next[i] = dv.getInt32(o + 12, true);
      }
      for (let i = 0; i < nS; i++, o += 12) {
        const r = dv.getUint32(o, true);
        if (!mp.cov.has(r)) mp.cov.set(r, []);
        mp.cov.get(r).push(dv.getFloat32(o + 4, true), dv.getFloat32(o + 8, true));
      }
    }
    f.dt = null;
    if (o + 16 <= e.byteLength && dv.getUint32(o, true) === 1280591172) {
      const nD = dv.getUint32(o + 4, true);
      o += 16;
      const dt = f.dt = { n: nD, x: new Float32Array(nD), y: new Float32Array(nD), k: new Uint8Array(nD), a: new Float32Array(nD) };
      for (let i = 0; i < nD; i++, o += 12) {
        dt.x[i] = dv.getInt32(o, true) / 10;
        dt.y[i] = dv.getInt32(o + 4, true) / 10;
        dt.k[i] = dv.getUint8(o + 8);
        dt.a[i] = dv.getUint16(o + 10, true) / 65536 * 2 * Math.PI;
      }
    }
    f.st = null;
    if (o + 16 <= e.byteLength && dv.getUint32(o, true) === 1279349843) {
      const nS = dv.getUint32(o + 4, true);
      o += 16;
      const st2 = f.st = {
        n: nS,
        x: new Float32Array(nS),
        y: new Float32Array(nS),
        hd: new Float32Array(nS),
        pit: new Float32Array(nS),
        cnt: new Uint8Array(nS),
        fl: new Uint8Array(nS),
        off: new Float32Array(nS),
        len: new Float32Array(nS)
      };
      for (let i = 0; i < nS; i++, o += 16) {
        st2.x[i] = dv.getInt32(o, true) / 10;
        st2.y[i] = dv.getInt32(o + 4, true) / 10;
        st2.hd[i] = dv.getUint16(o + 8, true) / 65536 * 2 * Math.PI;
        st2.pit[i] = dv.getUint16(o + 10, true) / 1e3;
        st2.cnt[i] = dv.getUint8(o + 12);
        st2.fl[i] = dv.getUint8(o + 13);
        st2.off[i] = dv.getUint8(o + 14) / 10;
        st2.len[i] = dv.getUint8(o + 15) / 10;
      }
    }
    f.aBox = new Float32Array(nA2 * 4);
    for (let a = 0; a < nA2; a++) {
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (let r = f.aRing[a], re = r + f.aRings[a]; r < re; r++) for (let v = f.rStart[r], ve = v + f.rCount[r]; v < ve; v++) {
        const x = f.ax[v], y = f.ay[v];
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
      f.aBox[a * 4] = x0;
      f.aBox[a * 4 + 1] = y0;
      f.aBox[a * 4 + 2] = x1;
      f.aBox[a * 4 + 3] = y1;
    }
    return f;
  }
  function hwAt(world2, x, y, zD = null) {
    if (zD !== null) {
      const d2 = world2.nearestDeck(x, y, zD + 0.6);
      return d2 < 14 ? world2._nd.hw : 0;
    }
    const d = world2.nearestRoad(x, y);
    return d < 14 ? world2._nr.hw : 0;
  }
  function deckOwner(world2, mx, my, thing = false) {
    const dd = world2.nearestDeck(mx, my);
    if (dd >= 0.35) return null;
    if (thing && world2._nd.reg.rCls[world2._nd.road] <= 1) return null;
    const z = world2._nd.z, cd = dd + world2._nd.hw;
    const dg = world2.nearestRoad(mx, my), cg = dg + world2._nr.hw;
    if (dg < 1e8 && cg <= cd + 0.5 && !(thing && world2._nr.road >= 0 && world2._nr.reg.rCls[world2._nr.road] <= 1)) return null;
    if (z <= world2.groundH(mx, my, true) + 0.5) return null;
    return z;
  }
  function besideBridge(world2, mx, my) {
    const dd = world2.nearestDeck(mx, my);
    if (!(dd >= 0.35 && dd <= 8) || world2._nd.road < 0 || world2._nd.reg.rCls[world2._nd.road] > 13) return false;
    const z = world2._nd.z;
    if (world2.nearestRoad(mx, my) > 0.5 || world2._nr.road < 0 || world2._nr.reg.rCls[world2._nr.road] > 1) return false;
    return z > world2.groundH(mx, my, true) + 4;
  }
  function surfaceH(world2, x, y, zD) {
    if (zD !== null && world2.nearestDeck(x, y, zD + 0.6) < 0.35) return world2._nd.z + 0.03;
    return world2.groundH(x, y, true);
  }
  function junctionBack(world2, f, i, mx, my, j, zD = null) {
    let w = 0;
    for (let q = f.first[i], e = q + f.napp[i]; q < e; q++) {
      if (q === j || f.apFoot[q]) continue;
      const t = f.apH[q];
      w = Math.max(w, hwAt(world2, mx - Math.cos(t) * 10, my - Math.sin(t) * 10, zD));
    }
    return w;
  }
  function roadCount(f, i) {
    let n = 0;
    for (let q = f.first[i], e = q + f.napp[i]; q < e; q++) if (!f.apFoot[q]) n++;
    return n;
  }
  var FLEX_GAP = 6.096;
  function flexPosts(world2, reg, lx0, ly0, s2, put2) {
    if (!reg || !reg.nRoads) return;
    const px = reg.px, py = reg.py, pz = reg.pz, cum = reg.cum;
    for (let ri = 0; ri < reg.nRoads; ri++) {
      const xs = xsOf(reg, ri);
      if (!xs || xs[1] !== 3 && xs[4] !== 3) continue;
      const a = reg.rStart[ri], b = a + reg.rCount[ri] - 1, hw = reg.rHw[ri], deck = (reg.rFlags[ri] & 2) !== 0;
      let inside2 = false;
      for (let q = a; q <= b && !inside2; q++) if (px[q] > lx0 - 10 && px[q] < lx0 + s2 + 10 && py[q] > ly0 - 10 && py[q] < ly0 + s2 + 10) inside2 = true;
      if (!inside2) continue;
      for (const side of [1, -1]) {
        const t = side > 0 ? xs[1] : xs[4];
        if (t !== 3) continue;
        const bw = (side > 0 ? xs[2] : xs[5]) / 10, buf = (side > 0 ? xs[3] : xs[6]) / 10;
        const off2 = side * (hw - bw - Math.max(buf, 0.4) / 2);
        let q = a;
        for (let k = Math.ceil((cum[a] + 8) / FLEX_GAP); k * FLEX_GAP < cum[b] - 8; k++) {
          const sk = k * FLEX_GAP;
          while (q < b - 1 && cum[q + 1] < sk) q++;
          const L2 = cum[q + 1] - cum[q];
          if (L2 < 0.01) continue;
          const f = (sk - cum[q]) / L2, tx = (px[q + 1] - px[q]) / L2, ty = (py[q + 1] - py[q]) / L2;
          const lx = px[q] + (px[q + 1] - px[q]) * f + ty * off2, ly = py[q] + (py[q + 1] - py[q]) * f - tx * off2;
          let mx = reg.x0 + lx, my = reg.y0 + ly;
          const surv = surveyed(reg, lx, ly);
          if (surv) {
            const kb = kerbsAt(reg, ri, sk - cum[a]);
            if (!kb && surveyPainted(reg, lx, ly)) continue;
            if (kb) {
              const o2 = kb.mid + side * (kb.hw - bw - Math.max(buf, 0.4) / 2);
              mx += ty * (o2 - off2);
              my -= tx * (o2 - off2);
            }
          }
          if (mx < reg.x0 + lx0 || mx >= reg.x0 + lx0 + s2 || my < reg.y0 + ly0 || my >= reg.y0 + ly0 + s2) continue;
          let h;
          if (deck) {
            if (world2.nearestDeck(mx, my, pz[q] + 0.6) > -0.1 || world2._nd.road !== ri || world2._nd.reg !== reg) continue;
            h = world2._nd.z + 0.03;
          } else {
            const e2 = world2.nearestRoad(mx, my);
            if (surv ? e2 < 0 && (world2._nr.road !== ri || world2._nr.reg !== reg) : e2 > -0.1 || world2._nr.road !== ri || world2._nr.reg !== reg) continue;
            h = world2.groundH(mx, my, true);
            if (world2.g.water) continue;
          }
          put2(mx, my, h, Math.atan2(tx, ty));
        }
      }
    }
  }
  function lampOnDeck(world2, mx, my, place) {
    const dd = world2.nearestRoadDeck(mx, my);
    if (dd > 12) return false;
    const nd = world2._nd, R3 = nd.reg, ri = nd.road, hw = nd.hw, side = nd.side, d = nd.d, z = nd.z, tx = nd.tx, ty = nd.ty, sAt = nd.s;
    const gz = world2.groundH(mx, my, true), water = world2.g.water;
    if (!water && z < gz + 2.5) return false;
    const wS = walkW(R3, ri, sAt - R3.cum[R3.rStart[ri]], side), walk = wS >= 1 ? wS : 0;
    if (!water && dd > walk + 0.42 && world2.nearestRoad(mx, my) < 3) return false;
    const par = hw + walk + 0.21;
    let d2 = d;
    if (d < hw + 0.7) d2 = walk ? hw + 0.7 : par;
    else if (d > par + 4.5) return true;
    else if (d > par) d2 = par;
    const sh = side * (d2 - d);
    place(mx + ty * sh, my - tx * sh, z + (walk && d2 > hw ? 0.18 : 0), Math.atan2(side * tx, -side * ty) + Math.PI / 2);
    return true;
  }
  function kerbSide(world2, mx, my, back, o) {
    if (world2.nearestRoad(mx, my) > 30) return false;
    const nr = world2._nr, R3 = nr.reg, ri = nr.road, lat = nr.side * nr.d, tx = nr.tx, ty = nr.ty;
    let left = -nr.hw, right = nr.hw;
    const kb = R3.streets ? kerbsAt(R3, ri, nr.s - R3.cum[R3.rStart[ri]]) : null;
    if (kb) {
      left = kb.left;
      right = kb.right;
    }
    const mid = (left + right) / 2, nl = lat >= mid ? Math.max(lat, right + back) : Math.min(lat, left - back);
    o.x = mx + ty * (nl - lat);
    o.y = my - tx * (nl - lat);
    const tw = mid > nl ? 1 : -1;
    o.yaw = Math.atan2(-tw * tx, tw * ty) + Math.PI / 2;
    return true;
  }
  var ks = { x: 0, y: 0, yaw: 0 };
  var NAMED = (c2) => c2 === 2 || c2 === 4 || c2 === 6 || c2 === 8 || c2 === 10 || c2 === 11 || c2 === 12;
  function nameSigns(world2, reg, lx0, ly0, s2, put2, hyds) {
    if (!reg.nRoads || !reg.gstart) return;
    const px = reg.px, py = reg.py, segR = reg.segR, gw = reg.gw, gs = reg.gstart, gi = reg.gitems;
    const ok = (ri) => NAMED(reg.rCls[ri]) && reg.rName[ri] > 0 && !(reg.rTun && reg.rTun[ri]) && !(reg.rFlags[ri] & 6) && reg.rCount[ri] >= 2;
    const J = [];
    const seen = /* @__PURE__ */ new Set();
    const arm = (ri, q, x, y) => {
      const a = reg.rStart[ri], b = a + reg.rCount[ri] - 1, out = [];
      let dx = px[q + 1] - px[q], dy = py[q + 1] - py[q];
      const l = Math.hypot(dx, dy) || 1;
      dx /= l;
      dy /= l;
      const atA = q === a && Math.hypot(x - px[a], y - py[a]) < 1.2, atB = q + 1 === b && Math.hypot(x - px[b], y - py[b]) < 1.2;
      if (!atB) out.push([dx, dy]);
      if (!atA) out.push([-dx, -dy]);
      return out;
    };
    const segs = [], had = /* @__PURE__ */ new Set();
    const gx0 = clamp2(Math.floor((lx0 - 2 + RM) / RCELL), 0, gw - 1), gx1 = clamp2(Math.floor((lx0 + s2 + 2 + RM) / RCELL), 0, gw - 1);
    const gy0 = clamp2(Math.floor((ly0 - 2 + RM) / RCELL), 0, gw - 1), gy1 = clamp2(Math.floor((ly0 + s2 + 2 + RM) / RCELL), 0, gw - 1);
    for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) {
      const c2 = gy * gw + gx;
      for (let k = gs[c2]; k < gs[c2 + 1]; k++) {
        const q = gi[k];
        if (had.has(q)) continue;
        had.add(q);
        if (!ok(segR[q])) continue;
        const ax2 = px[q], ay = py[q], bx = px[q + 1], by = py[q + 1];
        if (Math.max(ax2, bx) < lx0 - 2 || Math.min(ax2, bx) > lx0 + s2 + 2 || Math.max(ay, by) < ly0 - 2 || Math.min(ay, by) > ly0 + s2 + 2) continue;
        segs.push(q);
      }
    }
    const tryEnd = (x, y, sx, sy, vx, vy) => {
      const l2 = vx * vx + vy * vy, t = l2 > 0 ? clamp2(((x - sx) * vx + (y - sy) * vy) / l2, 0, 1) : 0;
      return Math.hypot(x - sx - vx * t, y - sy - vy * t) < 1;
    };
    for (let i = 0; i < segs.length; i++) {
      const q = segs[i], ri = segR[q];
      const ax2 = px[q], ay = py[q], bx = px[q + 1], by = py[q + 1];
      const x0 = Math.min(ax2, bx) - 1, x1 = Math.max(ax2, bx) + 1, y0 = Math.min(ay, by) - 1, y1 = Math.max(ay, by) + 1;
      for (let j = i + 1; j < segs.length; j++) {
        const pj = segs[j], rj = segR[pj];
        if (rj === ri || reg.rName[rj] === reg.rName[ri]) continue;
        const cx2 = px[pj], cy2 = py[pj], dx2 = px[pj + 1], dy2 = py[pj + 1];
        if (Math.max(cx2, dx2) < x0 || Math.min(cx2, dx2) > x1 || Math.max(cy2, dy2) < y0 || Math.min(cy2, dy2) > y1) continue;
        let ix = NaN, iy = NaN;
        const ex = bx - ax2, ey = by - ay, fx = dx2 - cx2, fy = dy2 - cy2, den = ex * fy - ey * fx;
        if (Math.abs(den) > 1e-9) {
          const t = ((cx2 - ax2) * fy - (cy2 - ay) * fx) / den, u = ((cx2 - ax2) * ey - (cy2 - ay) * ex) / den;
          if (t >= -0.02 && t <= 1.02 && u >= -0.02 && u <= 1.02) {
            ix = ax2 + ex * t;
            iy = ay + ey * t;
          }
        }
        if (isNaN(ix)) {
          for (const [x, y] of [[ax2, ay], [bx, by]]) if (isNaN(ix) && tryEnd(x, y, cx2, cy2, fx, fy)) {
            ix = x;
            iy = y;
          }
          for (const [x, y] of [[cx2, cy2], [dx2, dy2]]) if (isNaN(ix) && tryEnd(x, y, ax2, ay, ex, ey)) {
            ix = x;
            iy = y;
          }
        }
        if (isNaN(ix) || ix < lx0 || ix >= lx0 + s2 || iy < ly0 || iy >= ly0 + s2) continue;
        const key2 = Math.round(ix / 6) + "," + Math.round(iy / 6) + "," + Math.min(reg.rName[ri], reg.rName[rj]) + "," + Math.max(reg.rName[ri], reg.rName[rj]);
        if (seen.has(key2)) continue;
        seen.add(key2);
        J.push([ix, iy, ri, q, rj, pj]);
      }
    }
    const done = [];
    for (const [ix, iy, ri, q, rj, pj] of J) {
      if (done.some(([x, y]) => Math.hypot(x - ix, y - iy) < 12)) continue;
      {
        const ux = px[q + 1] - px[q], uy = py[q + 1] - py[q], vx = px[pj + 1] - px[pj], vy = py[pj + 1] - py[pj];
        if (Math.abs(ux * vx + uy * vy) > 0.85 * Math.hypot(ux, uy) * Math.hypot(vx, vy)) continue;
      }
      done.push([ix, iy]);
      let [A, qa, B, qb] = reg.rCls[ri] >= reg.rCls[rj] ? [ri, q, rj, pj] : [rj, pj, ri, q];
      const armsA = arm(A, qa, ix, iy), armsB = arm(B, qb, ix, iy);
      if (!armsA.length || !armsB.length) continue;
      const hwA = reg.rHw[A], hwB = reg.rHw[B], mx = reg.x0 + ix, my = reg.y0 + iy;
      const h0 = hash2(Math.round(ix * 3), Math.round(iy * 3));
      let placed = false;
      for (const c2 of [0.8, 1.2, 1.6, 2, 2.5, 3, 3.6]) {
        for (let k = 0; k < armsA.length * armsB.length && !placed; k++) {
          const kk = (k + Math.floor(h0 * 4)) % (armsA.length * armsB.length);
          const da = armsA[kk % armsA.length], db = armsB[Math.floor(kk / armsA.length) % armsB.length];
          const sn = Math.max(Math.abs(da[0] * db[1] - da[1] * db[0]), 0.5), a = (hwB + c2) / sn, b = (hwA + c2) / sn;
          const x = mx + da[0] * a + db[0] * b, y = my + da[1] * a + db[1] * b;
          if (pavingEdge(world2, x, y) < 0.6 || world2.nearestRoad(x, y) < 0.6 || world2.sdfAt(x, y) < 2) continue;
          const yA = Math.atan2(da[1], da[0]), yB = Math.atan2(db[1], db[0]);
          if (put2(x, y, yA, PART.NAME_POST, reg.rName[A], 0) === void 0) continue;
          put2(x, y, yB, PART.NAME_TOP, reg.rName[B], 0);
          let low = 0;
          for (const [W, qw] of [[A, qa], [B, qb]]) {
            if (!(reg.rFlags[W] & 1)) continue;
            put2(x, y, Math.atan2(py[qw + 1] - py[qw], px[qw + 1] - px[qw]), PART.ONE_WAY, 0, 0, low);
            low -= 0.37;
          }
          placed = true;
          if (hyds && hash2(Math.round(ix * 7), Math.round(iy * 7)) < 0.45 && world2.coverAt(mx, my, 0) >= 0.3 && !hyds.some(([hx, hy, mapped]) => Math.hypot(hx - ix, hy - iy) < (mapped ? 90 : 70))) {
            const ca = armsA[(kk + 1) % armsA.length], cb = armsB[(Math.floor(kk / armsA.length) + 1) % armsB.length];
            const ox = mx + ca[0] * (hwB + 2.5) / sn + cb[0] * (hwA + 0.5) / sn, oy = my + ca[1] * (hwB + 2.5) / sn + cb[1] * (hwA + 0.5) / sn;
            if (kerbSide(world2, ox, oy, 0.6, ks) && pavingEdge(world2, ks.x, ks.y) > 0.3 && world2.sdfAt(ks.x, ks.y) > 2 && put2(ks.x, ks.y, ks.yaw, PART.HYDRANT, 0, 0) !== void 0)
              hyds.push([ks.x - reg.x0, ks.y - reg.y0, 0]);
          }
        }
        if (placed) break;
      }
    }
  }
  var SPEED_OK = (v) => v >= 20 && v <= 65 && v % 5 === 0;
  function speedSigns(world2, reg, lx0, ly0, s2, put2) {
    if (!reg.nRoads || !reg.gstart || !reg.rMph) return;
    const px = reg.px, py = reg.py, cum = reg.cum, segR = reg.segR, gw = reg.gw, gs = reg.gstart, gi = reg.gitems;
    const road = (c2) => c2 <= 12 && c2 !== 1 && c2 !== 3 && c2 !== 5 && c2 !== 7 && c2 !== 9;
    const cellOf = (x, y) => clamp2(Math.floor((y + RM) / RCELL), 0, gw - 1) * gw + clamp2(Math.floor((x + RM) / RCELL), 0, gw - 1);
    const onFrom = (ri, x, y, dx, dy) => {
      const c2 = cellOf(x, y);
      let best = -1, bs = -1;
      for (let k = gs[c2]; k < gs[c2 + 1]; k++) {
        const q = gi[k], rj = segR[q];
        if (rj === ri || !road(reg.rCls[rj])) continue;
        const a = reg.rStart[rj], b = a + reg.rCount[rj] - 1;
        let ex, ey;
        if (q === a && Math.hypot(px[a] - x, py[a] - y) < 0.5) {
          ex = px[a] - px[a + 1];
          ey = py[a] - py[a + 1];
        } else if (q + 1 === b && Math.hypot(px[b] - x, py[b] - y) < 0.5) {
          ex = px[b] - px[b - 1];
          ey = py[b] - py[b - 1];
        } else continue;
        const l = Math.hypot(ex, ey) || 1, cs = (ex * dx + ey * dy) / l;
        if (cs < 0.77) continue;
        const sc = cs + (reg.rName[rj] === reg.rName[ri] && reg.rName[ri] > 0 ? 1 : 0);
        if (sc > bs) {
          bs = sc;
          best = rj;
        }
      }
      return best;
    };
    const at = (ri, d) => {
      const a = reg.rStart[ri], b = a + reg.rCount[ri] - 1, s0 = cum[a] + d;
      let q = a;
      while (q < b - 1 && cum[q + 1] < s0) q++;
      const l = cum[q + 1] - cum[q] || 1, t = clamp2((s0 - cum[q]) / l, 0, 1);
      return [px[q] + (px[q + 1] - px[q]) * t, py[q] + (py[q + 1] - py[q]) * t, (px[q + 1] - px[q]) / l, (py[q + 1] - py[q]) / l];
    };
    const place = (ri, d, dir, mph) => {
      const [x, y, ux, uy] = at(ri, d), tx = ux * dir, ty = uy * dir;
      if (x < lx0 - 12 || x >= lx0 + s2 + 12 || y < ly0 - 12 || y >= ly0 + s2 + 12) return;
      const hw = paintHw(reg, ri, d);
      for (const c2 of [0.8, 1.2, 1.7, 2.3, 3]) {
        const sx = x + ty * (hw + c2), sy = y - tx * (hw + c2);
        if (sx < lx0 || sx >= lx0 + s2 || sy < ly0 || sy >= ly0 + s2) return;
        const mx = reg.x0 + sx, my = reg.y0 + sy;
        if (pavingEdge(world2, mx, my) < 0.5 || world2.nearestRoad(mx, my) < 0.5 || world2.sdfAt(mx, my) < 2) continue;
        if (put2(mx, my, Math.atan2(-tx, ty), PART.SPEED, mph, 0) !== void 0) return;
      }
    };
    const ways = /* @__PURE__ */ new Set();
    const gx0 = clamp2(Math.floor((lx0 - 40 + RM) / RCELL), 0, gw - 1), gx1 = clamp2(Math.floor((lx0 + s2 + 40 + RM) / RCELL), 0, gw - 1);
    const gy0 = clamp2(Math.floor((ly0 - 40 + RM) / RCELL), 0, gw - 1), gy1 = clamp2(Math.floor((ly0 + s2 + 40 + RM) / RCELL), 0, gw - 1);
    for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) {
      const c2 = gy * gw + gx;
      for (let k = gs[c2]; k < gs[c2 + 1]; k++) ways.add(segR[gi[k]]);
    }
    for (const ri of ways) {
      const mph = reg.rMph[ri];
      if (!SPEED_OK(mph) || !road(reg.rCls[ri]) || reg.rFlags[ri] & 6 || reg.rTun && reg.rTun[ri] || reg.rCount[ri] < 2) continue;
      const a = reg.rStart[ri], b = a + reg.rCount[ri] - 1, L2 = cum[b] - cum[a], one = reg.rFlags[ri] & 1;
      if (L2 < 40) continue;
      for (const dir of one ? [1] : [1, -1]) {
        const [x, y] = dir > 0 ? [px[a], py[a]] : [px[b], py[b]];
        const [dx, dy] = dir > 0 ? [px[a + 1] - px[a], py[a + 1] - py[a]] : [px[b - 1] - px[b], py[b - 1] - py[b]];
        const l = Math.hypot(dx, dy) || 1;
        const d0 = Math.min(30, L2 / 3);
        const [sx0, sy0] = at(ri, dir > 0 ? d0 : L2 - d0);
        if (sx0 >= lx0 - 12 && sx0 < lx0 + s2 + 12 && sy0 >= ly0 - 12 && sy0 < ly0 + s2 + 12) {
          const rj = onFrom(ri, x, y, dx / l, dy / l), from = rj >= 0 ? reg.rMph[rj] : 0;
          if (from && from !== mph) place(ri, dir > 0 ? d0 : L2 - d0, dir, mph);
        }
        for (let k = 1; d0 + 1200 * k < L2 - 300; k++) place(ri, dir > 0 ? d0 + 1200 * k : L2 - d0 - 1200 * k, dir, mph);
      }
    }
  }
  function noEntrySigns(world2, reg, lx0, ly0, s2, put2) {
    if (!reg.nRoads || !reg.gstart) return;
    const px = reg.px, py = reg.py, cum = reg.cum, segR = reg.segR, gw = reg.gw, gs = reg.gstart, gi = reg.gitems;
    const ways = /* @__PURE__ */ new Set();
    const gx0 = clamp2(Math.floor((lx0 - 30 + RM) / RCELL), 0, gw - 1), gx1 = clamp2(Math.floor((lx0 + s2 + 30 + RM) / RCELL), 0, gw - 1);
    const gy0 = clamp2(Math.floor((ly0 - 30 + RM) / RCELL), 0, gw - 1), gy1 = clamp2(Math.floor((ly0 + s2 + 30 + RM) / RCELL), 0, gw - 1);
    for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) {
      const c2 = gy * gw + gx;
      for (let k = gs[c2]; k < gs[c2 + 1]; k++) ways.add(segR[gi[k]]);
    }
    for (const ri of ways) {
      const cl = reg.rCls[ri];
      if (!(reg.rFlags[ri] & 1) || !NAMED(cl) || reg.rFlags[ri] & 6 || reg.rTun && reg.rTun[ri] || reg.rCount[ri] < 2) continue;
      const a = reg.rStart[ri], b = a + reg.rCount[ri] - 1, ex = px[b], ey = py[b];
      if (ex < lx0 - 30 || ex >= lx0 + s2 + 30 || ey < ly0 - 30 || ey >= ly0 + s2 + 30) continue;
      let L2 = 0, dx = 0, dy = 0;
      for (let q = b; q > a && L2 < 1; q--) {
        dx = px[q] - px[q - 1];
        dy = py[q] - py[q - 1];
        L2 = Math.hypot(dx, dy);
      }
      if (L2 < 1) continue;
      dx /= L2;
      dy /= L2;
      const c2 = clamp2(Math.floor((ey + RM) / RCELL), 0, gw - 1) * gw + clamp2(Math.floor((ex + RM) / RCELL), 0, gw - 1);
      let meets = false, goesOn = false;
      for (let k = gs[c2]; k < gs[c2 + 1]; k++) {
        const q = gi[k], rj = segR[q];
        if (rj === ri || reg.rCls[rj] > 13) continue;
        for (const pq of [q, q + 1]) {
          if (Math.hypot(px[pq] - ex, py[pq] - ey) > 0.5) continue;
          meets = true;
          if (reg.rName[rj] === reg.rName[ri] && reg.rName[ri] > 0) goesOn = true;
        }
      }
      if (!meets || goesOn) continue;
      const back = Math.min(7, (cum[b] - cum[a]) * 0.4), hw = paintHw(reg, ri, cum[b] - cum[a] - back);
      for (const side of [1, -1]) {
        for (const c22 of [0.7, 1.2, 1.8]) {
          const x = ex - dx * back + dy * (hw + c22) * side, y = ey - dy * back - dx * (hw + c22) * side;
          if (x < lx0 || x >= lx0 + s2 || y < ly0 || y >= ly0 + s2) break;
          const mx = reg.x0 + x, my = reg.y0 + y;
          if (pavingEdge(world2, mx, my) < 0.4 || world2.sdfAt(mx, my) < 2) continue;
          if (put2(mx, my, Math.atan2(dx, -dy), PART.NO_ENTRY, 0, 0) !== void 0) break;
        }
      }
    }
  }
  var MS = [
    null,
    [PART.NO_ENTRY, 0],
    [PART.MS_ONE, 28],
    [PART.MS_ONE, 29],
    [PART.MS_DIA, 25],
    [PART.SPEED, 0],
    // 1 DO NOT ENTER, 2-3 ONE WAY, 4 crossing, 5 speed
    [PART.MS_NOPARK, 7],
    [PART.MS_RECT, 0],
    // 6 NO PARKING, 7 NO TURN ON RED
    [PART.MS_SQ, 8],
    [PART.MS_SQ, 9],
    [PART.MS_SQ, 10],
    [PART.MS_SQ, 11],
    // 8 no left, 9 no right, 10 no U-turn, 11 NO TURNS
    [PART.MS_RECT, 1],
    [PART.MS_RECT, 65],
    [PART.MS_PENT, 24],
    [PART.MS_RECT, 2],
    // 12-13 keep right, left, 14 school, 15 END SCHOOL ZONE
    [PART.MS_RECT, 3],
    [PART.MS_RECT, 4],
    [PART.MS_RECTL, 5],
    [PART.MS_CHEV, 6],
    [PART.MS_CHEV, 70],
    // 16 DNP, 17 DNBI, 18 LTYG, 19-20 chevrons
    [PART.MS_DIA, 13],
    [PART.MS_DIA, 77],
    [PART.MS_DIA, 14],
    [PART.MS_DIA, 78],
    // 21-22 curve, 23-24 turn (right, left)
    [PART.MS_DIA, 15],
    [PART.MS_DIA, 16],
    [PART.MS_DIA, 17],
    [PART.MS_DIA, 81],
    // 25 stop ahead, 26 signal ahead, 27-28 merge
    [PART.MS_DIA, 18],
    [PART.MS_DIA, 82],
    [PART.MS_DIA, 19],
    [PART.MS_DIA, 83],
    // 29-30 lane ends, 31-32 added lane
    [PART.MS_DIA, 20],
    [PART.MS_DIA, 84],
    [PART.MS_DIA, 21],
    [PART.MS_DIA, 22],
    [PART.MS_DIA, 23],
    // 33-34 side road, 35 crossroad, 36 bicycles, 37 deer
    [PART.MS_WW, 26],
    [PART.MS_OM, 27],
    [PART.MS_SQ, 12]
  ];
  var MSIG = null;
  function setMlySigns(buf) {
    MSIG = null;
    if (!buf || buf.byteLength < 8) return;
    const dv = new DataView(buf);
    if (dv.getUint32(0, true) !== 826757965) return;
    const n = dv.getUint32(4, true), cells = /* @__PURE__ */ new Map();
    const X = new Int32Array(buf, 8, n), Y = new Int32Array(buf, 8 + 4 * n, n), K = new Uint8Array(buf, 8 + 8 * n, n), V2 = new Uint8Array(buf, 8 + 9 * n, n);
    for (let i = 0; i < n; i++) {
      const k = Math.floor(Y[i] / 2e3) * 4096 + Math.floor(X[i] / 2e3);
      let L2 = cells.get(k);
      if (!L2) cells.set(k, L2 = []);
      L2.push(i);
    }
    MSIG = { X, Y, K, V: V2, cells };
  }
  function oneWayNear(world2, mx, my, r, o) {
    const reg = world2.regionAt(mx, my);
    if (!reg || !reg.nRoads || !reg.gstart) return false;
    const c2 = world2.cellOf(reg, mx, my);
    if (c2 < 0) return false;
    const lx = mx - reg.x0, ly = my - reg.y0, px = reg.px, py = reg.py, gi = reg.gitems;
    let best = r;
    for (let q = reg.gstart[c2]; q < reg.gstart[c2 + 1]; q++) {
      const pi = gi[q], ri = reg.segR[pi];
      if (!(reg.rFlags[ri] & 1) || reg.rFlags[ri] & 6 || reg.rCls[ri] === 13) continue;
      const ax2 = px[pi], ay = py[pi], dx = px[pi + 1] - ax2, dy = py[pi + 1] - ay, l2 = dx * dx + dy * dy;
      if (!(l2 > 0)) continue;
      const t = clamp2(((lx - ax2) * dx + (ly - ay) * dy) / l2, 0, 1), e = Math.hypot(lx - ax2 - dx * t, ly - ay - dy * t) - reg.rHw[ri];
      if (e < best) {
        best = e;
        const l = Math.sqrt(l2);
        o.tx = dx / l;
        o.ty = dy / l;
      }
    }
    return best < r;
  }
  var _ow = { tx: 0, ty: 0 };
  function mlySigns(world2, f, reg, mx0, my0, s2, put2, ruled) {
    if (!MSIG) return;
    const { X, Y, K, V: V2, cells } = MSIG, placed = [], xs = [];
    if (f && f.nP) for (let i = 0; i < f.nP; i++) {
      if (f.kind[i] !== CROSSING) continue;
      const x = reg.x0 + f.px[i], y = reg.y0 + f.py[i];
      if (x > mx0 - 30 && x < mx0 + s2 + 30 && y > my0 - 30 && y < my0 + s2 + 30) xs.push(x, y);
    }
    for (let gy = Math.floor(my0 / 200); gy <= Math.floor((my0 + s2) / 200); gy++)
      for (let gx = Math.floor(mx0 / 200); gx <= Math.floor((mx0 + s2) / 200); gx++) {
        for (const i of cells.get(gy * 4096 + gx) || []) {
          const x = X[i] / 10, y = Y[i] / 10, k = K[i], def = MS[k];
          if (!def || x < mx0 || x >= mx0 + s2 || y < my0 || y >= my0 + s2) continue;
          if (!(world2.nearestRoad(x, y) < 10)) continue;
          const nr = world2._nr, R3 = nr.reg, ri = nr.road;
          if (R3.rCls[ri] === 13) continue;
          const one = R3.rFlags[ri] & 1, sd = nr.side, d0 = nr.d, hw = nr.hw;
          let part2 = def[0], code = def[1], tx = nr.tx, ty = nr.ty, yaw;
          const ix = x - sd * (d0 - 0.3 * hw) * ty, iy = y + sd * (d0 - 0.3 * hw) * tx;
          if (!one && nr.side < 0) {
            tx = -tx;
            ty = -ty;
          }
          if (k === 1) {
            if (!oneWayNear(world2, x, y, 12, _ow)) continue;
            yaw = Math.atan2(_ow.tx, -_ow.ty);
          } else if ((k === 2 || k === 3) && one) {
            yaw = Math.atan2(ty, tx);
            code = 28;
          } else yaw = Math.atan2(-tx, ty);
          if (k === 4) {
            for (let j = 0; j < xs.length; j += 2) if (Math.hypot(xs[j] - x, xs[j + 1] - y) < 15) {
              part2 = PART.PED_XING;
              code = 0;
              break;
            }
          }
          if (k === 5) code = V2[i];
          const want = k === 1 ? PART.NO_ENTRY : k === 4 ? PART.PED_XING : k === 5 ? PART.SPEED : -1, dup = k === 5 ? 40 : 20;
          let had = false;
          for (let j = 0; j < ruled.length && !had; j += 4) {
            const p = ruled[j + 2];
            if (!(p === want || (k === 2 || k === 3) && (p === PART.ONE_WAY || p === PART.MS_ONE) || k === 4 && p === PART.MS_DIA)) continue;
            if (k === 5 && ruled[j + 3] !== code) continue;
            had = Math.hypot(ruled[j] - x, ruled[j + 1] - y) < dup;
          }
          if (had) continue;
          if (!kerbSide(world2, ix, iy, 0.6, ks)) continue;
          let qx = ks.x, qy = ks.y, lift = 0, post3 = -1;
          for (let j = 0; j < placed.length; j += 3) if (Math.hypot(placed[j] - qx, placed[j + 1] - qy) < 1.2) {
            post3 = j;
            break;
          }
          if (post3 >= 0) {
            const nOn = placed[post3 + 2];
            if (nOn >= 3 || part2 === PART.SPEED || part2 === PART.PED_XING || part2 === PART.NO_ENTRY) continue;
            qx = placed[post3] + 0.02 * nOn;
            qy = placed[post3 + 1];
            lift = nOn === 1 ? 0.82 : -0.62;
          } else if (!(world2.nearestRoad(qx, qy) > 0.2)) continue;
          if (put2(qx, qy, yaw, part2, code, 0, lift) === void 0) continue;
          if (post3 >= 0) placed[post3 + 2]++;
          else placed.push(qx, qy, 1);
        }
      }
  }
  var MOBJ = null;
  function setMlyObjects(buf) {
    MOBJ = null;
    if (!buf || buf.byteLength < 8) return;
    const dv = new DataView(buf);
    if (dv.getUint32(0, true) !== 826429261) return;
    const n = dv.getUint32(4, true), cells = /* @__PURE__ */ new Map();
    const X = new Int32Array(buf, 8, n), Y = new Int32Array(buf, 8 + 4 * n, n), K = new Uint8Array(buf, 8 + 8 * n, n);
    for (let i = 0; i < n; i++) {
      const k = Math.floor(Y[i] / 2e3) * 4096 + Math.floor(X[i] / 2e3);
      let L2 = cells.get(k);
      if (!L2) cells.set(k, L2 = []);
      L2.push(i);
    }
    MOBJ = { X, Y, K, cells };
  }
  function mlyObjects(world2, reg, f, mx0, my0, s2, put2) {
    if (!MOBJ) return;
    const { X, Y, K, cells } = MOBJ, placed = [];
    const sigs = [], hasCab = /* @__PURE__ */ new Set();
    if (f && f.nP) for (let i = 0; i < f.nP; i++) {
      if (f.kind[i] !== SIGNAL) continue;
      const x = reg.x0 + f.px[i], y = reg.y0 + f.py[i];
      if (x > mx0 - 40 && x < mx0 + s2 + 40 && y > my0 - 40 && y < my0 + s2 + 40) sigs.push(x, y);
    }
    const cabinet = (x, y) => {
      let best = -1, bd = 30;
      for (let j = 0; j < sigs.length; j += 2) {
        const d = Math.hypot(sigs[j] - x, sigs[j + 1] - y);
        if (d < bd) {
          bd = d;
          best = j;
        }
      }
      if (best < 0 || hasCab.has(best)) return false;
      hasCab.add(best);
      return true;
    };
    for (let gy = Math.floor(my0 / 200); gy <= Math.floor((my0 + s2) / 200); gy++)
      for (let gx = Math.floor(mx0 / 200); gx <= Math.floor((mx0 + s2) / 200); gx++) {
        for (const i of cells.get(gy * 4096 + gx) || []) {
          const x = X[i] / 10, y = Y[i] / 10, k = K[i];
          if (x < mx0 || x >= mx0 + s2 || y < my0 || y >= my0 + s2) continue;
          if (!(world2.nearestRoad(x, y) < (k === 1 ? 8 : k === 2 ? 6 : 10))) continue;
          const nr = world2._nr;
          if (nr.reg.rCls[nr.road] === 13) continue;
          let ok;
          if (k === 3) ok = kerbSide(world2, x, y, 1, ks);
          else {
            const sd = nr.side, d = nr.d - 0.3 * nr.hw;
            ok = kerbSide(world2, x - sd * d * nr.ty, y + sd * d * nr.tx, k === 1 ? 0.5 : 0.45, ks);
          }
          if (!ok || !(world2.nearestRoad(ks.x, ks.y) > 0.2)) continue;
          let near = false;
          for (let j = 0; j < placed.length && !near; j += 2) near = Math.hypot(placed[j] - ks.x, placed[j + 1] - ks.y) < 0.9;
          if (near) continue;
          const part2 = k === 1 ? PART.PED_HEAD : k === 2 ? PART.METER : PART.PEDESTAL;
          if (put2(ks.x, ks.y, k === 2 ? ks.yaw + Math.PI : ks.yaw, part2 === PART.PEDESTAL && cabinet(x, y) ? PART.CABINET : part2, k === 1 ? 31 : 0, 0) !== void 0) placed.push(ks.x, ks.y);
        }
      }
  }
  var MFU = null;
  function setMlyFurniture(buf, towns) {
    MFU = null;
    if (!buf || buf.byteLength < 8) return;
    const dv = new DataView(buf);
    if (dv.getUint32(0, true) !== 844449357) return;
    const n = dv.getUint32(4, true), cells = /* @__PURE__ */ new Map();
    const X = new Int32Array(buf, 8, n), Y = new Int32Array(buf, 8 + 4 * n, n), T = new Uint16Array(buf, 8 + 8 * n, n);
    const K = new Uint8Array(buf, 8 + 10 * n, n);
    for (let i = 0; i < n; i++) {
      const k = Math.floor(Y[i] / 2e3) * 4096 + Math.floor(X[i] / 2e3);
      let L2 = cells.get(k);
      if (!L2) cells.set(k, L2 = []);
      L2.push(i);
    }
    const solar = /* @__PURE__ */ new Set();
    if (towns) towns.forEach((t, i) => {
      if (/^(boston|cambridge|somerville)$/i.test(t.n || "")) solar.add(i + 1);
    });
    MFU = { X, Y, T, K, cells, solar };
  }
  var LAMP_TOP = { 9: 8.6, 11: 4.82, 12: 4.82, 13: 4.82, 14: 4.4, 15: 5.38 };
  var SHOPS = new Uint8Array(16);
  for (const c2 of [7, 10, 11, 13]) SHOPS[c2] = 1;
  function mlyFurniture(world2, reg, f, mx0, my0, s2, put2) {
    if (!MFU) return;
    const { X, Y, T, K, cells, solar } = MFU, placed = [];
    let shops = null;
    const shopNear = (x, y) => {
      if (!shops) {
        shops = [];
        if (reg.nBld) for (let cj = Math.floor((my0 - 40 - reg.y0) / 368); cj <= Math.floor((my0 + s2 + 40 - reg.y0) / 368); cj++)
          for (let ci = Math.floor((mx0 - 40 - reg.x0) / 368); ci <= Math.floor((mx0 + s2 + 40 - reg.x0) / 368); ci++) {
            const d = cellBuildings(reg, ci, cj);
            if (d) {
              for (let k = 0; k < d.length; k += 16) if (SHOPS[d[k + 6]] && d[k] > mx0 - 70 && d[k] < mx0 + s2 + 70 && d[k + 1] > my0 - 70 && d[k + 1] < my0 + s2 + 70) shops.push(d[k], d[k + 1], Math.max(d[k + 2], d[k + 3]) / 2);
            }
          }
      }
      for (let j = 0; j < shops.length; j += 3) if (Math.hypot(shops[j] - x, shops[j + 1] - y) < 30 + shops[j + 2]) return true;
      return false;
    };
    const mapped = (kind, x, y, r, sub) => {
      if (!f || !f.nP) return -1;
      for (let i = 0; i < f.nP; i++) if (f.kind[i] === kind && (sub === void 0 || f.sub[i] === sub) && Math.hypot(reg.x0 + f.px[i] - x, reg.y0 + f.py[i] - y) < r) return i;
      return -1;
    };
    const rowOf = (i, x, y, sd, tx, ty) => {
      let n = 0;
      for (let gy = Math.floor((Y[i] - 250) / 2e3); gy <= Math.floor((Y[i] + 250) / 2e3); gy++)
        for (let gx = Math.floor((X[i] - 250) / 2e3); gx <= Math.floor((X[i] + 250) / 2e3); gx++)
          for (const j of cells.get(gy * 4096 + gx) || []) {
            if (j === i || K[j] !== 3) continue;
            const dx = X[j] / 10 - x, dy = Y[j] / 10 - y, al = dx * tx + dy * ty, ac = (dx * ty - dy * tx) * sd;
            if (Math.abs(al) < 25 && ac > -4 && ac < 8) n++;
          }
      return n;
    };
    for (let gy = Math.floor(my0 / 200); gy <= Math.floor((my0 + s2) / 200); gy++)
      for (let gx = Math.floor(mx0 / 200); gx <= Math.floor((mx0 + s2) / 200); gx++) {
        for (const i of cells.get(gy * 4096 + gx) || []) {
          const x = X[i] / 10, y = Y[i] / 10, k = K[i];
          if (x < mx0 || x >= mx0 + s2 || y < my0 || y >= my0 + s2) continue;
          if (!(world2.nearestRoad(x, y) < 12)) continue;
          const nr = world2._nr;
          if (nr.reg.rCls[nr.road] === 13) continue;
          const sd = nr.side, d0 = nr.d, hw = nr.hw, tx = nr.tx, ty = nr.ty;
          if ((k === 3 || k === 5) && !shopNear(x, y)) continue;
          if (k === 3 && rowOf(i, x, y, sd, tx, ty) >= 2) continue;
          if (k === 5 && world2.sidewalkAt && world2.sidewalkAt(x, y) === 0) continue;
          if (k === 1 && (mapped(BENCH, x, y, 3) >= 0 || mapped(BUSSTOP, x, y, 6, 1) >= 0)) continue;
          if (k === 2 && (mapped(BIKEPARK, x, y, 8) >= 0 || mapped(BIKESHARE, x, y, 8) >= 0)) continue;
          let part2 = -1, lift = 0, ok;
          if (k === 4) {
            const li = mapped(LAMP, x, y, 3);
            const lp = li >= 0 ? lampPart(f.sub[li]) : -1;
            if (lp >= 0) {
              const lx = reg.x0 + f.px[li], ly = reg.y0 + f.py[li];
              if (world2.nearestDeck(lx, ly) < 4 || !kerbSide(world2, lx, ly, 0.7, ks)) continue;
              const lh = (f.h[li] > 0 ? clamp2(f.h[li] / LAMP_TOP[lp], 0.6, 1.6) : 1) * LAMP_TOP[lp];
              part2 = PART.BANNER_ON;
              lift = clamp2(lh - 0.45, 4.3, 5.6) - 4.95;
            } else {
              ok = kerbSide(world2, x - sd * (d0 - 0.3 * hw) * ty, y + sd * (d0 - 0.3 * hw) * tx, 0.45, ks);
              if (!ok) continue;
              part2 = PART.BANNER;
            }
            part2 += Math.floor(hash2(T[i], 41) * 4);
          } else if (k === 2) {
            if (!kerbSide(world2, x - sd * (d0 - 0.3 * hw) * ty, y + sd * (d0 - 0.3 * hw) * tx, 0.6, ks)) continue;
          } else if (!kerbSide(world2, x, y, k === 1 ? 0.6 : 0.5, ks)) continue;
          if (!(world2.nearestRoad(ks.x, ks.y) > 0.2)) continue;
          let near = false;
          for (let j = 0; j < placed.length && !near; j += 2) near = Math.hypot(placed[j] - ks.x, placed[j + 1] - ks.y) < 0.8;
          if (near) continue;
          let ok2 = false;
          if (k === 1) ok2 = put2(ks.x, ks.y, ks.yaw, world2.coreAt(ks.x, ks.y) >= 0.6 ? PART.BENCH_METAL : PART.BENCH, 0, 0) !== void 0;
          else if (k === 2) {
            for (const o of [-0.45, 0.45]) ok2 = put2(ks.x + tx * o, ks.y + ty * o, ks.yaw, PART.BIKE_HOOP, 0, 0) !== void 0 || ok2;
          } else if (k === 3) ok2 = put2(ks.x, ks.y, ks.yaw + Math.PI, solar.has(T[i]) ? PART.BIN : PART.BIN_CAN, 0, 0) !== void 0;
          else if (k === 4) ok2 = put2(ks.x, ks.y, ks.yaw, part2, 0, 0, lift) !== void 0;
          else ok2 = put2(ks.x, ks.y, ks.yaw + Math.PI, PART.MAILBOX, 0, 0) !== void 0;
          if (ok2) placed.push(ks.x, ks.y);
        }
      }
  }
  var TOWNX = null;
  function setTownLines(j) {
    TOWNX = /* @__PURE__ */ new Map();
    if (!j || !j.x) return;
    const inc = j.inc || [], S = 200;
    for (const c2 of j.x) {
      const k = Math.floor(c2[1] / S) * 4096 + Math.floor(c2[0] / S);
      let L2 = TOWNX.get(k);
      if (!L2) TOWNX.set(k, L2 = []);
      L2.push([c2[0], c2[1], c2[2], c2[3], c2[4], c2[5], c2[6], inc[c2[4] - 1] || 0, inc[c2[5] - 1] || 0]);
    }
  }
  function townSigns(world2, mx0, my0, s2, put2) {
    if (!TOWNX) return;
    for (let gy = Math.floor(my0 / 200) - 1; gy <= Math.floor((my0 + s2) / 200) + 1; gy++)
      for (let gx = Math.floor(mx0 / 200) - 1; gx <= Math.floor((mx0 + s2) / 200) + 1; gx++) {
        for (const [x, y, ux, uy, from, to, cls, yFrom, yTo] of TOWNX.get(gy * 4096 + gx) || []) {
          if (cls === 11 && hash2(Math.round(x), Math.round(y)) > 0.4) continue;
          if (!(world2.nearestRoad(x, y) < 0)) continue;
          const hw = world2._nr.hw, one = world2._nr.reg.rFlags[world2._nr.road] & 1;
          for (const d of one ? [1] : [1, -1]) {
            const tx = ux * d, ty = uy * d;
            if (!kerbSide(world2, x + ty * (hw + 1), y - tx * (hw + 1), 0.8, ks)) continue;
            if (ks.x < mx0 || ks.x >= mx0 + s2 || ks.y < my0 || ks.y >= my0 + s2) continue;
            put2(ks.x, ks.y, Math.atan2(-tx, ty), PART.TOWN, d > 0 ? to : from, d > 0 ? yTo : yFrom);
          }
        }
      }
  }
  function thickSigns(world2, reg, lx0, ly0, s2, put2) {
    if (!reg.nRoads || !reg.nBld || !reg.gstart || !reg.b) return;
    const px = reg.px, py = reg.py, segR = reg.segR, gw = reg.gw, gs = reg.gstart, gi = reg.gitems, b = reg.b;
    const cellOf = (x, y) => clamp2(Math.floor((y + RM) / RCELL), 0, gw - 1) * gw + clamp2(Math.floor((x + RM) / RCELL), 0, gw - 1);
    const OK = (c2) => c2 === 4 || c2 === 6 || c2 === 8 || c2 === 10;
    const ways = /* @__PURE__ */ new Set();
    for (let cj = Math.floor((ly0 + RM) / RCELL); cj <= Math.floor((ly0 + s2 + RM) / RCELL); cj++)
      for (let ci = Math.floor((lx0 + RM) / RCELL); ci <= Math.floor((lx0 + s2 + RM) / RCELL); ci++) {
        if (ci < 0 || cj < 0 || ci >= gw || cj >= gw) continue;
        const c2 = cj * gw + ci;
        for (let k = gs[c2]; k < gs[c2 + 1]; k++) {
          const rj = segR[gi[k]];
          if (OK(reg.rCls[rj]) && !(reg.rFlags[rj] & 6)) ways.add(rj);
        }
      }
    if (!ways.size) return;
    const cz = RS2 / reg.cells, G = 40, gx0 = lx0 - 1e3, gy0 = ly0 - 1e3, gn = Math.ceil((s2 + 2e3) / G) + 1;
    const grid = /* @__PURE__ */ new Map(), BX = [], BY = [];
    for (let cj = Math.max(0, Math.floor(gy0 / cz)); cj <= Math.min(reg.cells - 1, Math.floor((ly0 + s2 + 1e3) / cz)); cj++)
      for (let ci = Math.max(0, Math.floor(gx0 / cz)); ci <= Math.min(reg.cells - 1, Math.floor((lx0 + s2 + 1e3) / cz)); ci++) {
        const c2 = cj * reg.cells + ci, a = reg.bCell[c2], n = reg.bCell[c2 + 1] - a;
        for (let i = 0; i < n; i++) {
          const o = (a + i) * BREC, w = b[o + 4] / 16, d = b[o + 5] / 16;
          if (w * w * d * d < 70) break;
          const x = (b[o] | b[o + 1] << 8) * 0.2, y = (b[o + 2] | b[o + 3] << 8) * 0.2;
          const kx = Math.floor((x - gx0) / G), ky = Math.floor((y - gy0) / G);
          if (kx < 0 || ky < 0 || kx >= gn || ky >= gn) continue;
          const key2 = ky * gn + kx;
          let L2 = grid.get(key2);
          if (!L2) grid.set(key2, L2 = []);
          L2.push(BX.length);
          BX.push(x);
          BY.push(y);
        }
      }
    const next = (W, x, y, dx, dy) => {
      const c2 = cellOf(x, y);
      let best = null, bc = 0.82;
      for (let k = gs[c2]; k < gs[c2 + 1]; k++) {
        const q = gi[k], rj = segR[q];
        if (rj === W || !OK(reg.rCls[rj]) || reg.rName[rj] !== reg.rName[W]) continue;
        const a = reg.rStart[rj], e = a + reg.rCount[rj] - 1;
        let fwd;
        if (q === a && Math.hypot(px[a] - x, py[a] - y) < 0.5) fwd = true;
        else if (q + 1 === e && Math.hypot(px[e] - x, py[e] - y) < 0.5) fwd = false;
        else continue;
        const ex = fwd ? px[a + 1] - px[a] : px[e - 1] - px[e], ey = fwd ? py[a + 1] - py[a] : py[e - 1] - py[e];
        const cs = (ex * dx + ey * dy) / (Math.hypot(ex, ey) || 1);
        if (cs > bc) {
          bc = cs;
          best = [rj, fwd];
        }
      }
      return best;
    };
    const beyond = (W, atEnd, max) => {
      const X = [], Y = [], seen = /* @__PURE__ */ new Set([W]);
      let cur = W, end = atEnd, len = 0;
      for (let hop = 0; hop < 40 && len < max; hop++) {
        const a = reg.rStart[cur], e = a + reg.rCount[cur] - 1, k = end ? e : a, k2 = end ? e - 1 : a + 1;
        const dl = Math.hypot(px[k] - px[k2], py[k] - py[k2]) || 1;
        const nx = next(cur, px[k], py[k], (px[k] - px[k2]) / dl, (py[k] - py[k2]) / dl);
        if (!nx || seen.has(nx[0])) break;
        const [rj, fwd] = nx, ra = reg.rStart[rj], m = reg.rCount[rj];
        seen.add(rj);
        let lx = px[k], ly = py[k];
        for (let i = 1; i < m && len < max; i++) {
          const q = fwd ? ra + i : ra + m - 1 - i;
          len += Math.hypot(px[q] - lx, py[q] - ly);
          lx = px[q];
          ly = py[q];
          X.push(lx);
          Y.push(ly);
        }
        cur = rj;
        end = fwd;
      }
      return [X, Y];
    };
    const inReg = (x, y) => x > 20 && y > 20 && x < RS2 - 20 && y < RS2 - 20;
    for (const W of ways) {
      const a = reg.rStart[W], m = reg.rCount[W];
      if (m < 2) continue;
      const [BXs, BYs] = beyond(W, false, 440), [FX, FY] = beyond(W, true, 440);
      const X = [], Y = [];
      for (let i = BXs.length - 1; i >= 0; i--) {
        X.push(BXs[i]);
        Y.push(BYs[i]);
      }
      const iW0 = X.length;
      for (let i = 0; i < m; i++) {
        X.push(px[a + i]);
        Y.push(py[a + i]);
      }
      const iW1 = X.length - 1;
      for (let i = 0; i < FX.length; i++) {
        X.push(FX[i]);
        Y.push(FY[i]);
      }
      const n = X.length, S = new Float64Array(n);
      for (let i = 1; i < n; i++) S[i] = S[i - 1] + Math.hypot(X[i] - X[i - 1], Y[i] - Y[i - 1]);
      const sW0 = S[iW0], sW1 = S[iW1], sEnd = S[n - 1];
      if (sW1 - sW0 < 1) continue;
      const near = /* @__PURE__ */ new Map();
      for (let i = 0; i + 1 < n; i++) {
        const x0 = X[i], y0 = Y[i], dx = X[i + 1] - x0, dy = Y[i + 1] - y0, l2 = dx * dx + dy * dy;
        if (!(l2 > 1e-6)) continue;
        const k0x = Math.floor((Math.min(x0, x0 + dx) - 45 - gx0) / G), k1x = Math.floor((Math.max(x0, x0 + dx) + 45 - gx0) / G);
        const k0y = Math.floor((Math.min(y0, y0 + dy) - 45 - gy0) / G), k1y = Math.floor((Math.max(y0, y0 + dy) + 45 - gy0) / G);
        for (let ky = Math.max(0, k0y); ky <= Math.min(gn - 1, k1y); ky++)
          for (let kx = Math.max(0, k0x); kx <= Math.min(gn - 1, k1x); kx++) {
            const L2 = grid.get(ky * gn + kx);
            if (!L2) continue;
            for (const j of L2) {
              const t = clamp2(((BX[j] - x0) * dx + (BY[j] - y0) * dy) / l2, 0, 1);
              const dd = Math.hypot(x0 + dx * t - BX[j], y0 + dy * t - BY[j]);
              if (dd > 45) continue;
              const o = near.get(j);
              if (!o || dd < o[0]) near.set(j, [dd, S[i] + Math.sqrt(l2) * t]);
            }
          }
      }
      const A = Float64Array.from([...near.values()].map((v) => v[1])).sort();
      if (A.length < 8) continue;
      const cnt = (lo, hi) => {
        let i0 = 0, i1 = A.length;
        while (i0 < i1) {
          const h = i0 + i1 >> 1;
          if (A[h] < lo) i0 = h + 1;
          else i1 = h;
        }
        let j0 = i0, j1 = A.length;
        while (j0 < j1) {
          const h = j0 + j1 >> 1;
          if (A[h] < hi) j0 = h + 1;
          else j1 = h;
        }
        return j0 - i0;
      };
      const at = (sv) => {
        let i = 0;
        while (i < n - 2 && S[i + 1] < sv) i++;
        const l = S[i + 1] - S[i] || 1, t = clamp2((sv - S[i]) / l, 0, 1);
        return [X[i] + (X[i + 1] - X[i]) * t, Y[i] + (Y[i + 1] - Y[i]) * t, (X[i + 1] - X[i]) / l, (Y[i + 1] - Y[i]) / l];
      };
      const one = reg.rFlags[W] & 1, hw = reg.rHw[W];
      const full = (i, dir) => i >= 0 && i < A.length && (dir > 0 ? cnt(A[i], A[i] + 402) : cnt(A[i] - 402, A[i] + 1e-3)) >= 8;
      for (const dir of one ? [1] : [1, -1]) {
        for (let i = 0; i < A.length; i++) {
          const b0 = A[i], sg = b0 - 25 * dir;
          if (sg < sW0 || sg > sW1) continue;
          if (dir > 0 ? b0 - 427 < 0 || b0 + 402 > sEnd : b0 - 402 < 0 || b0 + 427 > sEnd) continue;
          if (!full(i, dir) || full(i - dir, dir)) continue;
          if (dir > 0 ? cnt(b0 - 427, b0 - 25) > 3 : cnt(b0 + 25 + 1e-3, b0 + 427) > 3) continue;
          const P2 = at(sg), E0 = at(b0 - 427 * dir), E1 = at(b0 + 402 * dir);
          if (!inReg(P2[0], P2[1]) || !inReg(E0[0], E0[1]) || !inReg(E1[0], E1[1])) continue;
          if (P2[0] < lx0 || P2[0] >= lx0 + s2 || P2[1] < ly0 || P2[1] >= ly0 + s2) continue;
          if (hash2(Math.round(P2[0] / 5) + 17, Math.round(P2[1] / 5) * 3 + dir) > 0.67) continue;
          const tx = P2[2] * dir, ty = P2[3] * dir;
          if (!kerbSide(world2, reg.x0 + P2[0] + ty * (hw + 1.2), reg.y0 + P2[1] - tx * (hw + 1.2), 0.7, ks)) continue;
          put2(ks.x, ks.y, Math.atan2(-tx, ty), PART.THICK, 0, 0);
        }
      }
    }
  }
  function exitSigns(world2, reg, lx0, ly0, s2, put2) {
    if (!reg.nRoads || !reg.gstart) return;
    const px = reg.px, py = reg.py, cum = reg.cum, segR = reg.segR, gw = reg.gw, gs = reg.gstart, gi = reg.gitems;
    const cellOf = (x, y) => clamp2(Math.floor((y + RM) / RCELL), 0, gw - 1) * gw + clamp2(Math.floor((x + RM) / RCELL), 0, gw - 1);
    const LINK = (c2) => c2 === 1 || c2 === 3, MAIN = (c2) => c2 === 0 || c2 === 2;
    const endsAt = (x, y, not) => {
      const c2 = cellOf(x, y), out = [];
      for (let k = gs[c2]; k < gs[c2 + 1]; k++) {
        const q = gi[k], rj = segR[q];
        if (rj === not) continue;
        const a = reg.rStart[rj], b = a + reg.rCount[rj] - 1;
        if (q === a && Math.hypot(px[a] - x, py[a] - y) < 0.5) out.push([rj, true]);
        if (q + 1 === b && Math.hypot(px[b] - x, py[b] - y) < 0.5) out.push([rj, false]);
      }
      return out;
    };
    const crossing = (x, y) => {
      const c2 = cellOf(x, y);
      for (let k = gs[c2]; k < gs[c2 + 1]; k++) {
        const q = gi[k], cl = reg.rCls[segR[q]];
        if (cl < 4 || cl > 12) continue;
        if (Math.hypot(px[q] - x, py[q] - y) < 0.5 || Math.hypot(px[q + 1] - x, py[q + 1] - y) < 0.5) return true;
      }
      return false;
    };
    const back = (M2, q, d) => {
      let ri = M2, k = q, left = d;
      for (let hop = 0; hop < 40; hop++) {
        const a = reg.rStart[ri];
        while (k > a) {
          const l = cum[k] - cum[k - 1];
          if (crossing(px[k], py[k])) return null;
          if (l >= left) {
            const t = 1 - left / (l || 1), tx = (px[k] - px[k - 1]) / (l || 1), ty = (py[k] - py[k - 1]) / (l || 1);
            return [px[k - 1] + (px[k] - px[k - 1]) * t, py[k - 1] + (py[k] - py[k - 1]) * t, tx, ty, ri, cum[k - 1] + l * t - cum[a]];
          }
          left -= l;
          k--;
        }
        if (crossing(px[a], py[a])) return null;
        const dx = px[a + 1] - px[a], dy = py[a + 1] - py[a], dl = Math.hypot(dx, dy) || 1;
        let best = -1, bc = 0.87;
        for (const [rj, first] of endsAt(px[a], py[a], ri)) {
          if (first || !MAIN(reg.rCls[rj]) || !(reg.rFlags[rj] & 1)) continue;
          const b = reg.rStart[rj] + reg.rCount[rj] - 1, ex = px[b] - px[b - 1], ey = py[b] - py[b - 1];
          const cs = (ex * dx + ey * dy) / ((Math.hypot(ex, ey) || 1) * dl) + (reg.rName[rj] === reg.rName[ri] ? 1 : 0);
          if (cs > bc) {
            bc = cs;
            best = rj;
          }
        }
        if (best < 0) return null;
        ri = best;
        k = reg.rStart[ri] + reg.rCount[ri] - 1;
      }
      return null;
    };
    const placed = [];
    const stand = (gx, gy, yaw, name, gore, ex, ey) => {
      if (placed.some(([x, y]) => Math.hypot(x - gx, y - gy) < 40)) return;
      placed.push([gx, gy]);
      const ox = clamp2(Math.round((reg.x0 + ex - gx) / 8), -1024, 1023), oy = clamp2(Math.round((reg.y0 + ey - gy) / 8), -1024, 1023);
      put2(gx, gy, yaw, name, gore + 2 * (ox + 1024 + 2048 * (oy + 1024)));
    };
    const face = (tx, ty) => Math.atan2(-tx, ty);
    const level = (rx, ry, gx, gy) => {
      if (!(world2.nearestRoad(reg.x0 + rx, reg.y0 + ry) < 0)) return false;
      const zr = world2._nr.z, h = world2.groundH(gx, gy, true);
      return !world2.g.water && !(world2.g.deck > -1e8) && Math.abs(h - zr) < 2;
    };
    for (let L2 = 0; L2 < reg.nRoads; L2++) {
      if (!LINK(reg.rCls[L2]) || reg.rTun && reg.rTun[L2] || reg.rCount[L2] < 2) continue;
      const a = reg.rStart[L2], x0 = px[a], y0 = py[a];
      if (x0 < lx0 - 450 || x0 > lx0 + s2 + 450 || y0 < ly0 - 450 || y0 > ly0 + s2 + 450) continue;
      const c2 = cellOf(x0, y0);
      let M2 = -1, qM = -1, pre = 0, onSeg = -1;
      for (let k = gs[c2]; k < gs[c2 + 1]; k++) {
        const q = gi[k], rj = segR[q];
        if (rj === L2 || !MAIN(reg.rCls[rj])) continue;
        if (Math.hypot(px[q + 1] - x0, py[q + 1] - y0) < 0.5) {
          M2 = rj;
          qM = q + 1;
          pre = 0;
          break;
        }
        if (M2 < 0 && Math.hypot(px[q] - x0, py[q] - y0) < 0.5) {
          M2 = rj;
          qM = q;
          pre = 0;
        }
        if (M2 < 0 && onSeg < 0) {
          const dx = px[q + 1] - px[q], dy = py[q + 1] - py[q], l2 = dx * dx + dy * dy || 1, t = ((x0 - px[q]) * dx + (y0 - py[q]) * dy) / l2;
          if (t > 0 && t < 1 && Math.hypot(px[q] + dx * t - x0, py[q] + dy * t - y0) < 0.6) onSeg = q;
        }
      }
      if (M2 < 0 && onSeg >= 0) {
        M2 = segR[onSeg];
        qM = onSeg;
        pre = Math.hypot(x0 - px[onSeg], y0 - py[onSeg]);
      }
      if (M2 < 0 || !(reg.rFlags[M2] & 1) || reg.rFlags[M2] & 4) continue;
      const ma = reg.rStart[M2], mb = ma + reg.rCount[M2] - 1, ra = reg.rStart[L2], rb = ra + reg.rCount[L2] - 1;
      let k0 = qM;
      while (k0 > ma && Math.hypot(x0 - px[k0], y0 - py[k0]) < 30) k0--;
      let k1 = qM;
      if (Math.hypot(x0 - px[k0], y0 - py[k0]) < 5) while (k1 < mb && Math.hypot(px[k1] - x0, py[k1] - y0) < 30) k1++;
      const bx = k1 > qM ? px[k1] : x0, by = k1 > qM ? py[k1] : y0, fx0 = k1 > qM ? x0 : px[k0], fy0 = k1 > qM ? y0 : py[k0];
      const ml = Math.hypot(bx - fx0, by - fy0) || 1, mx = (bx - fx0) / ml, my = (by - fy0) / ml;
      let r1 = ra + 1;
      while (r1 < rb && Math.hypot(px[r1] - x0, py[r1] - y0) < 30) r1++;
      const ll = Math.hypot(px[r1] - x0, py[r1] - y0) || 1, lx = (px[r1] - x0) / ll, ly = (py[r1] - y0) / ll;
      if (mx * lx + my * ly < 0.6 || mx * ly - my * lx > 0) continue;
      let W = L2, dest = -1, ex = 0, ey = 0;
      const ramp = [L2];
      for (let hop = 0; hop < 6 && dest < 0; hop++) {
        const b = reg.rStart[W] + reg.rCount[W] - 1;
        ex = px[b];
        ey = py[b];
        const nx = endsAt(ex, ey, W).filter(([rj]) => reg.rCls[rj] <= 12);
        const road = nx.find(([rj]) => !LINK(reg.rCls[rj]) && !MAIN(reg.rCls[rj]) && reg.rName[rj] > 0) || nx.find(([rj]) => !LINK(reg.rCls[rj]) && reg.rName[rj] > 0);
        if (road) {
          dest = road[0];
          break;
        }
        const on = nx.find(([rj, first]) => first && LINK(reg.rCls[rj]));
        if (!on) break;
        W = on[0];
        ramp.push(W);
      }
      if (dest < 0 || reg.rName[dest] === reg.rName[M2]) continue;
      const A = back(M2, qM, 400 - pre);
      if (!A) continue;
      {
        const [ax2, ay, tx, ty, ri, sAl] = A, hw = paintHw(reg, ri, sAl);
        for (const o of [4, 5.5, 7, 9]) {
          const sx = ax2 + ty * (hw + o), sy = ay - tx * (hw + o);
          if (sx < lx0 - 20 || sx >= lx0 + s2 + 20 || sy < ly0 - 20 || sy >= ly0 + s2 + 20) break;
          const gx = reg.x0 + sx, gy = reg.y0 + sy;
          if (world2.nearestRoad(gx, gy) > 2.5 && world2.sdfAt(gx, gy) > 3) {
            if (sx >= lx0 && sx < lx0 + s2 && sy >= ly0 && sy < ly0 + s2 && level(ax2, ay, gx, gy)) stand(gx, gy, face(tx, ty), reg.rName[dest], 0, ex, ey);
            break;
          }
        }
      }
      let gone = 0;
      for (const R3 of ramp) {
        const ra2 = reg.rStart[R3], n = reg.rCount[R3];
        for (let k = ra2; k < ra2 + n - 1 && gone >= 0; k++) {
          const l = cum[k + 1] - cum[k] || 1, tx = (px[k + 1] - px[k]) / l, ty = (py[k + 1] - py[k]) / l;
          for (let u = 0; u < l && gone >= 0; u += 8) {
            if ((gone += 8) < 30) continue;
            if (gone > 320) {
              gone = -1;
              break;
            }
            const hw = paintHw(reg, R3, cum[k] + u - cum[ra2]), rx = px[k] + tx * u, ry = py[k] + ty * u;
            const sx = rx - ty * (hw + 3.4), sy = ry + tx * (hw + 3.4), gx = reg.x0 + sx, gy = reg.y0 + sy;
            if (world2.nearestRoad(gx, gy) < 3 || world2.sdfAt(gx, gy) < 3) continue;
            if (sx >= lx0 && sx < lx0 + s2 && sy >= ly0 && sy < ly0 + s2 && level(rx, ry, gx, gy) && level(x0, y0, gx, gy)) {
              const fx = tx + mx, fy = ty + my, fl = Math.hypot(fx, fy) || 1;
              stand(gx, gy, face(fx / fl, fy / fl), reg.rName[dest], 1, ex, ey);
            }
            gone = -1;
          }
        }
        if (gone < 0) break;
      }
    }
  }
  function boardItems(world2, reg, mx0, my0, s2, cx, cy, cz) {
    const out = [], p32 = new Float64Array(3);
    if (!reg || !reg.nRoads) return new Float32Array(0);
    const lx0 = mx0 - reg.x0, ly0 = my0 - reg.y0, GAP = 180;
    const B = [];
    if (reg.nBld) {
      const cs = 368;
      for (let cj = Math.floor((my0 - 110 - reg.y0) / cs); cj <= Math.floor((my0 + s2 + 110 - reg.y0) / cs); cj++)
        for (let ci = Math.floor((mx0 - 110 - reg.x0) / cs); ci <= Math.floor((mx0 + s2 + 110 - reg.x0) / cs); ci++) {
          const d = cellBuildings(reg, ci, cj);
          if (!d) continue;
          for (let k = 0; k < d.length; k += 16) {
            if (d[k] < mx0 - 110 || d[k] > mx0 + s2 + 110 || d[k + 1] < my0 - 110 || d[k + 1] > my0 + s2 + 110) continue;
            B.push([d[k], d[k + 1], d[k + 2] / 2 + 3, d[k + 3] / 2 + 3, Math.cos(d[k + 4]), Math.sin(d[k + 4])]);
          }
        }
    }
    const inBuilding = (x, y) => {
      for (const [bx, by, hw, hd, c2, sn] of B) {
        const dx = x - bx, dy = y - by;
        if (Math.abs(dx) > 60 || Math.abs(dy) > 60) continue;
        if (Math.abs(dx * c2 + dy * sn) <= hw && Math.abs(-dx * sn + dy * c2) <= hd) return true;
      }
      return false;
    };
    const cum = reg.cum, px = reg.px, py = reg.py, cand = [], M2 = 70;
    for (let ri = 0; ri < reg.nRoads; ri++) {
      const cls = reg.rCls[ri];
      if (cls !== 0 && cls !== 2 && cls !== 4 || reg.rFlags[ri] & 4 || cls === 4 && reg.rFlags[ri] & 2 || reg.rTun && reg.rTun[ri] || reg.rCount[ri] < 2) continue;
      const a = reg.rStart[ri], b = a + reg.rCount[ri] - 1;
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (let q = a; q <= b; q++) {
        if (px[q] < x0) x0 = px[q];
        if (px[q] > x1) x1 = px[q];
        if (py[q] < y0) y0 = py[q];
        if (py[q] > y1) y1 = py[q];
      }
      if (x1 < lx0 - 60 - M2 || x0 > lx0 + s2 + 60 + M2 || y1 < ly0 - 60 - M2 || y0 > ly0 + s2 + 60 + M2) continue;
      const one = reg.rFlags[ri] & 1, hw = reg.rHw[ri], big = cls !== 4;
      for (let k = Math.ceil(cum[a] / GAP); k * GAP <= cum[b] - 20; k++) {
        const sk = k * GAP;
        if (sk < cum[a] + 20) continue;
        let q = a;
        while (q < b - 1 && cum[q + 1] < sk) q++;
        const l = cum[q + 1] - cum[q] || 1, t = clamp2((sk - cum[q]) / l, 0, 1);
        const gx = Math.round((reg.x0 + px[q] + (px[q + 1] - px[q]) * t) / 10), gy = Math.round((reg.y0 + py[q] + (py[q + 1] - py[q]) * t) / 10);
        const h12 = hash2(gx * 7 + 3, gy * 5 + cls + 17), h2 = hash2(gx * 13 + 1, gy * 3 + 29), h3 = hash2(gx * 5 + 11, gy + 41);
        const ux = (px[q + 1] - px[q]) / l, uy = (py[q + 1] - py[q]) / l, dir = one || h2 < 0.5 ? 1 : -1, tx = ux * dir, ty = uy * dir;
        const ox = px[q] + (px[q + 1] - px[q]) * t + ty * hw, oy = py[q] + (py[q + 1] - py[q]) * t - tx * hw;
        if (ox < lx0 - 40 - M2 || ox >= lx0 + s2 + 40 + M2 || oy < ly0 - 40 - M2 || oy >= ly0 + s2 + 40 + M2) continue;
        const dev = world2.coverAt(reg.x0 + ox, reg.y0 + oy, 0);
        if (dev < 0.25) continue;
        const pk = big ? 0.02 + 0.33 * clamp2((dev - 0.35) / 0.45, 0, 1) : 0.12 * clamp2((dev - 0.5) / 0.35, 0, 1);
        if (h12 > pk) continue;
        const ca = 0.906, sa = 0.423;
        const nx = -ca * tx - sa * ty, ny = -ca * ty + sa * tx;
        const ex = -ny, ey = nx, hwF = big ? 7.3 : 3.5;
        for (const back of big ? [13 + 17 * h3, 9, 6.5] : [5 + 7 * h3, 4]) {
          const x = ox + ty * back, y = oy - tx * back;
          if (x < lx0 - M2 || x >= lx0 + s2 + M2 || y < ly0 - M2 || y >= ly0 + s2 + M2) continue;
          const mx = reg.x0 + x, my = reg.y0 + y;
          let clear = world2.nearestRoad(mx, my) > (big ? 5 : 3) && world2.sdfAt(mx, my) > 4 && !inBuilding(mx, my);
          for (const sgn of [-1, 1]) if (clear && (world2.nearestRoad(mx + ex * hwF * sgn, my + ey * hwF * sgn) < 1.5 || world2.sdfAt(mx + ex * hwF * sgn, my + ey * hwF * sgn) < 2)) clear = false;
          if (!clear) continue;
          const h = world2.groundH(mx, my, true);
          if (world2.g.water || world2.g.deck > -1e8 && world2.g.deck < h + 16) continue;
          cand.push([mx, my, h, Math.atan2(nx, -ny), big ? 0 : 1, Math.floor(hash2(gx * 3 + 5, gy * 11 + 7) * N_ADS) % N_ADS, h12, x, y]);
          break;
        }
      }
    }
    for (const [mx, my, h, yaw, kind, ad, draw, x, y] of cand) {
      if (x < lx0 || x >= lx0 + s2 || y < ly0 || y >= ly0 + s2) continue;
      if (cand.some((o) => o[6] < draw && Math.hypot(o[0] - mx, o[1] - my) < 60 && Math.cos(o[3] - yaw) > 0.8)) continue;
      cyl(mx, my, h, p32);
      out.push(p32[0] - cx, p32[1] - cy, p32[2] - cz, yaw, kind, ad, 0);
    }
    exitSigns(world2, reg, lx0, ly0, s2, (mx, my, yaw, name, code) => {
      const h = world2.groundH(mx, my, true);
      if (world2.g.water || world2.g.deck > -1e8 && world2.g.deck < h + 8) return;
      cyl(mx, my, h, p32);
      out.push(p32[0] - cx, p32[1] - cy, p32[2] - cz, yaw, 2, name, code);
    });
    return new Float32Array(out);
  }
  function signItems(world2, reg, mx0, my0, s2, cx, cy, cz) {
    const f = reg.feat;
    const out = [], p32 = new Float64Array(3);
    const lx0 = mx0 - reg.x0, ly0 = my0 - reg.y0;
    flexPosts(world2, reg, lx0, ly0, s2, (mx, my, h, yaw) => {
      cyl(mx, my, h, p32);
      out.push(p32[0] - cx, p32[1] - cy, p32[2] - cz, yaw, PART.FLEXPOST, 0, 0);
    });
    let zD = null;
    let hNode = 0;
    const put2 = (mx, my, yaw, part2, phase, arm, lift) => {
      let h;
      if (zD !== null) {
        if (world2.nearestDeck(mx, my, zD + 0.6) > 1.2) return;
        h = world2._nd.z + 0.86;
      } else {
        h = world2.groundH(mx, my, true);
        if (world2.g.water) return;
        if (world2.g.deck > -1e8 && world2.g.deck < h + 8 && world2.g.deck > h + 0.5) return;
        if (h < hNode - 2.5) return;
      }
      cyl(mx, my, h + (lift || 0), p32);
      out.push(p32[0] - cx, p32[1] - cy, p32[2] - cz, yaw, part2, phase, arm);
      if (part2 === PART.NO_ENTRY || part2 === PART.ONE_WAY || part2 === PART.MS_ONE || part2 === PART.PED_XING || part2 === PART.SPEED) ruled.push(mx, my, part2, phase);
      return h + (lift || 0);
    };
    const ruled = [];
    zD = null;
    hNode = -1e9;
    const sigs = [], hyds = [], xsigns = [];
    if (f && f.nP) for (let i = 0; i < f.nP; i++) {
      if (f.px[i] < lx0 - 100 || f.px[i] > lx0 + s2 + 100 || f.py[i] < ly0 - 100 || f.py[i] > ly0 + s2 + 100) continue;
      if (f.kind[i] === SIGNAL) sigs.push([f.px[i], f.py[i]]);
      else if (f.kind[i] === HYDRANT) hyds.push([f.px[i], f.py[i], 1]);
    }
    nameSigns(world2, reg, lx0, ly0, s2, put2, hyds);
    speedSigns(world2, reg, lx0, ly0, s2, put2);
    noEntrySigns(world2, reg, lx0, ly0, s2, put2);
    thickSigns(world2, reg, lx0, ly0, s2, put2);
    townSigns(world2, mx0, my0, s2, put2);
    if (!f || !f.nP) {
      mlySigns(world2, f, reg, mx0, my0, s2, put2, ruled);
      mlyObjects(world2, reg, f, mx0, my0, s2, put2);
      mlyFurniture(world2, reg, f, mx0, my0, s2, put2);
      return new Float32Array(out);
    }
    for (let i = 0; i < f.nP; i++) {
      const x = f.px[i], y = f.py[i];
      if (x < lx0 || x >= lx0 + s2 || y < ly0 || y >= ly0 + s2) continue;
      const k = f.kind[i], mx = reg.x0 + x, my = reg.y0 + y;
      zD = deckOwner(world2, mx, my, true);
      if (zD === null && k !== LAMP && besideBridge(world2, mx, my)) continue;
      hNode = world2.groundH(mx, my, true);
      if (k === SIGNAL || k === STOP || k === GIVEWAY || k === LEVEL) {
        const nroad = roadCount(f, i), junction = nroad >= 3;
        const cyc = hash2(i * 7 + 3, reg.x0 * 0.013 + reg.y0 * 7e-3);
        for (let j = f.first[i], e = j + f.napp[i]; j < e; j++) {
          if (f.apFoot[j] || !f.apFace[j]) continue;
          const t = f.apH[j], dx = Math.cos(t), dy = Math.sin(t);
          const hw = hwAt(world2, mx - dx * 10, my - dy * 10, zD) || 4;
          let back = junction ? junctionBack(world2, f, i, mx, my, j, zD) + (k === SIGNAL ? 2.6 : 1.6) : 0;
          if (k === LEVEL) back = 4.5;
          const side = hw + (k === SIGNAL ? 1 : 0.7);
          const ox = mx - dx * back + dy * side, oy = my - dy * back - dx * side;
          if (k === SIGNAL) {
            const tm = (t % Math.PI + Math.PI) % Math.PI;
            const phase = (cyc + (tm > Math.PI / 4 && tm < 3 * Math.PI / 4 ? 0.5 : 0)) % 1;
            const C2 = zD === null ? approachLanes(world2, mx - dx * (back + 1), my - dy * (back + 1), dx, dy) : null;
            if (C2 && C2.length) {
              const n = put2(ox, oy, t - Math.PI / 2, PART.SIGNAL_MAST, phase, 0);
              if (n === void 0) continue;
              const hm = n, far = Math.min(...C2) - 0.4, reach2 = Math.min(20, side - far);
              const bx = mx - dx * back, by = my - dy * back;
              out.push(out[out.length - 7], out[out.length - 6], out[out.length - 5], t - Math.PI / 2, PART.SIGNAL_ARM, phase, reach2);
              for (const c2 of C2) {
                if (side - c2 > 20) continue;
                cyl(bx + dy * c2, by - dx * c2, hm, p32);
                out.push(p32[0] - cx, p32[1] - cy, p32[2] - cz, t - Math.PI / 2, PART.SIGNAL_HEAD, phase, 0);
              }
              continue;
            }
            const reach = f.apOne[j] ? 2 * hw : hw;
            put2(ox, oy, t - Math.PI / 2, reach > 7.5 ? PART.SIGNAL_LONG : PART.SIGNAL, phase, reach);
          } else put2(ox, oy, t - Math.PI / 2, k === STOP ? PART.STOP : k === GIVEWAY ? PART.YIELD : PART.CROSSBUCK, 0, 0);
        }
      } else if (k === CROSSING) {
        if (zD !== null || !f.sub[i]) continue;
        if (!(world2.nearestRoad(mx, my) < 1.5)) continue;
        const nr = world2._nr, rg = nr.reg, cl = rg.rCls[nr.road], one = rg.rFlags[nr.road] & 1, hwX = nr.hw;
        if (cl < 4 || cl > 11 || hwX < 2.6) continue;
        if (sigs.some(([sx, sy]) => Math.abs(sx - x) < 35 && Math.abs(sy - y) < 35 && Math.hypot(sx - x, sy - y) < 35)) continue;
        let t = null;
        for (let j = f.first[i], e = j + f.napp[i]; j < e; j++) if (!f.apFoot[j]) {
          t = f.apH[j];
          break;
        }
        if (t === null) continue;
        const dx = Math.cos(t), dy = Math.sin(t), dev = world2.coverAt(mx, my, 0);
        const near = (px, py, yaw, part2) => xsigns.some(([qx, qy, qy2, qp]) => qp === part2 && Math.hypot(qx - px, qy - py) < 12 && Math.cos(qy2 - yaw) > 0.8);
        if (!one && hwX <= 6.5 && dev >= 0.45 && hash2(i * 5 + 1, 77) <= 0.55) {
          const off2 = hash2(i, 13) < 0.5 ? -2.6 : 2.6, yaw = Math.atan2(dx, -dy);
          if (!near(mx + dx * off2, my + dy * off2, yaw, PART.PADDLE) && !near(mx + dx * off2, my + dy * off2, yaw + Math.PI, PART.PADDLE)) {
            put2(mx + dx * off2, my + dy * off2, yaw, PART.PADDLE, 0, 0);
            xsigns.push([mx + dx * off2, my + dy * off2, yaw, PART.PADDLE]);
          }
        }
        if (roadCount(f, i) <= 2 && hash2(i * 3 + 7, 91) < 0.67) {
          for (const dir of one ? [1] : [1, -1]) {
            const ax2 = dx * dir, ay = dy * dir;
            const ox = mx - ax2 * 1 + ay * (hwX + 1), oy = my - ay * 1 - ax2 * (hwX + 1);
            if (!kerbSide(world2, ox, oy, 0.6, ks) || near(ks.x, ks.y, Math.atan2(-ax2, ay), PART.PED_XING)) continue;
            put2(ks.x, ks.y, Math.atan2(-ax2, ay), PART.PED_XING, 0, 0);
            xsigns.push([ks.x, ks.y, Math.atan2(-ax2, ay), PART.PED_XING]);
          }
        }
      } else if (k === HYDRANT) {
        if (zD === null && kerbSide(world2, mx, my, 0.6, ks)) put2(ks.x, ks.y, ks.yaw, PART.HYDRANT, 0, 0);
        else put2(mx, my, hash2(i, 5) * 6.28, PART.HYDRANT, 0, 0);
      } else if (k === BUSSTOP || k === LAMP) {
        const part2 = k === LAMP ? lampPart(f.sub[i]) : f.sub[i] ? PART.SHELTER : PART.BUS;
        if (part2 < 0) continue;
        const ht = k === LAMP ? f.h[i] : 0;
        if (k === LAMP && lampOnDeck(world2, mx, my, (x2, y2, h, yaw) => {
          cyl(x2, y2, h, p32);
          out.push(p32[0] - cx, p32[1] - cy, p32[2] - cz, yaw, part2, 0, ht);
        })) continue;
        if (!kerbSide(world2, mx, my, k === BUSSTOP ? 1.3 : 0.7, ks)) {
          put2(mx, my, hash2(i, 3) * 6.28, part2, 0, ht);
          continue;
        }
        put2(ks.x, ks.y, ks.yaw, part2, 0, ht);
      } else if (k === FLAGPOLE) {
        put2(mx, my, hash2(i, 9) * 6.28, PART.FLAGPOLE, f.h[i] || 0, 0);
      } else if (k === BENCH) {
        const sb = f.sub[i], back = sb & 1, mat = sb >> 1 & 3;
        const part2 = mat === 2 ? PART.BENCH_STONE : mat === 1 ? back ? PART.BENCH_METAL : PART.BENCH_METAL_BARE : back ? PART.BENCH : PART.BENCH_BARE;
        if (sb & 8) put2(mx, my, (sb >> 4 & 15) * Math.PI / 8 + Math.PI / 2, part2, 0, 0);
        else if (zD === null && world2.nearestRoad(mx, my) < 12 && kerbSide(world2, mx, my, 0.6, ks)) put2(ks.x, ks.y, ks.yaw, part2, 0, 0);
        else put2(mx, my, hash2(i, 7) * 6.28, part2, 0, 0);
      } else if (k === BIKEPARK || k === BIKESHARE) {
        const t = f.sub[i], cap2 = Math.round(f.h[i] * 2), share = k === BIKESHARE;
        if (!share && t === 3) continue;
        const n = share ? clamp2(cap2 || 15, 4, 40) : t === 2 ? clamp2(cap2 || 2, 1, 12) : clamp2(Math.ceil((cap2 || 4) / 2), 1, 12);
        const gap = share ? 0.75 : t === 2 ? 1.2 : 0.9, part2 = share ? PART.DOCK : t === 2 ? PART.BIKE_POST : PART.BIKE_HOOP;
        let x2 = mx, y2 = my, yaw = hash2(i, 13) * 6.28, tx = Math.cos(yaw), ty = Math.sin(yaw);
        if (zD === null && world2.nearestRoad(mx, my) < 15 && kerbSide(world2, mx, my, share ? -100 : 0.6, ks)) {
          x2 = ks.x;
          y2 = ks.y;
          yaw = ks.yaw;
          tx = world2._nr.tx;
          ty = world2._nr.ty;
        }
        for (let j = 0; j < n; j++) {
          const o = (j - (n - 1) / 2) * gap;
          put2(x2 + tx * o, y2 + ty * o, yaw, part2, 0, 0);
        }
        if (share) {
          const o = ((n - 1) / 2 + 1.1) * gap;
          put2(x2 + tx * o, y2 + ty * o, yaw, PART.KIOSK, 0, 0);
        }
      } else if (k === BOLLARD) {
        const t = f.sub[i];
        put2(mx, my, hash2(i, 11) * 6.28, t === 3 ? PART.FLEXPOST : t ? PART.BOLLARD_STEEL : PART.BOLLARD, 0, 0);
      }
    }
    zD = null;
    hNode = -1e9;
    mlySigns(world2, f, reg, mx0, my0, s2, put2, ruled);
    mlyObjects(world2, reg, f, mx0, my0, s2, put2);
    mlyFurniture(world2, reg, f, mx0, my0, s2, put2);
    return new Float32Array(out);
  }
  function surveyed(reg, lx, ly) {
    const st2 = reg.streets;
    if (!st2) return false;
    const cx = Math.floor(lx / st2.covCell), cy = Math.floor(ly / st2.covCell);
    return cx >= 0 && cy >= 0 && cx < st2.covW && cy < st2.covW && (st2.cov[cy * st2.rowB + (cx >> 3)] >> (cx & 7) & 1) === 1;
  }
  function surveyPainted(reg, lx, ly) {
    const st2 = reg.streets;
    if (!st2) return false;
    const cx = Math.floor(lx / st2.covCell), cy = Math.floor(ly / st2.covCell);
    const bm = st2.paint || st2.cov;
    return cx >= 0 && cy >= 0 && cx < st2.covW && cy < st2.covW && (bm[cy * st2.rowB + (cx >> 3)] >> (cx & 7) & 1) === 1;
  }
  function paintTris(world2, reg, mx0, my0, s2, cx, cy, cz) {
    const f = reg.feat || NOFEAT;
    if (!MMK && !f.nP && !f.nW && !f.dt) return new Float32Array(0);
    const out = [], p32 = new Float64Array(3), u3 = new Float64Array(3);
    const lx0 = mx0 - reg.x0, ly0 = my0 - reg.y0;
    const WHITE2 = [0.78, 0.78, 0.74];
    let zD = null;
    let hNode = 0;
    const quad5 = (ox, oy, dx, dy, a0, a1, c0, c1, col, lift = 0.03) => {
      const n = Math.max(1, Math.ceil((c1 - c0) / 2));
      const P2 = [];
      for (let q = 0; q <= n; q++) {
        const c2 = c0 + (c1 - c0) * q / n;
        for (const a of [a0, a1]) {
          const x = ox + dx * a + dy * c2, y = oy + dy * a - dx * c2;
          const h = surfaceH(world2, x, y, zD);
          cyl(x, y, h + lift, p32);
          cyl(x, y, h + lift + 1, u3);
          P2.push([p32[0] - cx, p32[1] - cy, p32[2] - cz, u3[0] - p32[0], u3[1] - p32[1], u3[2] - p32[2], h > (zD === null ? hNode - 2.5 : zD - 1.2)]);
        }
      }
      const v = (p) => out.push(p[0], p[1], p[2], p[3], p[4], p[5], col[0], col[1], col[2]);
      for (let q = 0; q < n; q++) {
        const A = P2[q * 2], B = P2[q * 2 + 1], C2 = P2[q * 2 + 2], D2 = P2[q * 2 + 3];
        if (!(A[6] && B[6] && C2[6] && D2[6])) continue;
        v(A);
        v(D2);
        v(B);
        v(A);
        v(C2);
        v(D2);
      }
    };
    const tri4 = (P1, P2, P3, col) => {
      const V2 = [];
      for (const [x, y] of [P1, P2, P3]) {
        const h = surfaceH(world2, x, y, zD);
        cyl(x, y, h + 0.03, p32);
        cyl(x, y, h + 1.03, u3);
        V2.push([p32[0] - cx, p32[1] - cy, p32[2] - cz, u3[0] - p32[0], u3[1] - p32[1], u3[2] - p32[2], h > (zD === null ? hNode - 2.5 : zD - 1.2)]);
      }
      if (!(V2[0][6] && V2[1][6] && V2[2][6])) return;
      const v = (p) => out.push(p[0], p[1], p[2], p[3], p[4], p[5], col[0], col[1], col[2]);
      const ccw = (P2[0] - P1[0]) * (P3[1] - P1[1]) - (P2[1] - P1[1]) * (P3[0] - P1[0]) > 0;
      if (ccw) {
        v(V2[0]);
        v(V2[1]);
        v(V2[2]);
      } else {
        v(V2[0]);
        v(V2[2]);
        v(V2[1]);
      }
    };
    for (let i = 0; i < f.nP; i++) {
      const x = f.px[i], y = f.py[i];
      if (x < lx0 || x >= lx0 + s2 || y < ly0 || y >= ly0 + s2) continue;
      if (surveyPainted(reg, x, y)) continue;
      const k = f.kind[i], mx = reg.x0 + x, my = reg.y0 + y;
      zD = deckOwner(world2, mx, my, true);
      if (zD === null && besideBridge(world2, mx, my)) continue;
      hNode = world2.groundH(mx, my, true);
      if (k === CROSSING) {
        let hw;
        if (zD !== null) {
          world2.nearestDeck(mx, my, zD + 0.6);
          hw = world2._nd.hw;
        } else {
          const d = world2.nearestRoad(mx, my);
          if (d > 2.5) continue;
          hw = world2._nr.hw;
        }
        if (hw < 2.2) continue;
        let t = null;
        for (let j = f.first[i], e = j + f.napp[i]; j < e; j++) if (!f.apFoot[j]) {
          t = f.apH[j];
          break;
        }
        if (t === null) continue;
        const dx = Math.cos(t), dy = Math.sin(t);
        world2.groundH(mx, my, true);
        if (zD === null && world2.g.water) continue;
        const sub = f.sub[i], lines = sub === 3 || sub === 5 || sub === 4, bars = sub === 2 || sub === 1 || sub === 7;
        if (lines || sub === 1 || sub === 7) {
          for (const a of [-1.65, 1.35]) {
            if (sub !== 4) {
              quad5(mx, my, dx, dy, a, a + 0.3, -hw, hw, WHITE2);
              continue;
            }
            for (let c2 = -hw; c2 < hw - 0.2; c2 += 1.2) quad5(mx, my, dx, dy, a, a + 0.3, c2, Math.min(c2 + 0.6, hw), WHITE2);
          }
        }
        if (bars) {
          const nb = Math.max(2, Math.floor((2 * hw - 0.3) / 1.2));
          const c0 = -nb * 0.6 + 0.3, a0 = sub === 2 ? -1.5 : -1.3, a1 = sub === 2 ? 1.5 : 1.3;
          for (let b = 0; b < nb; b++) quad5(mx, my, dx, dy, a0, a1, c0 + b * 1.2 - 0.3, c0 + b * 1.2 + 0.3, WHITE2);
        }
      } else if (k === STOP || k === SIGNAL) {
        const junction = roadCount(f, i) >= 3;
        for (let j = f.first[i], e = j + f.napp[i]; j < e; j++) {
          if (f.apFoot[j] || !f.apFace[j]) continue;
          const t = f.apH[j], dx = Math.cos(t), dy = Math.sin(t);
          const hw = hwAt(world2, mx - dx * 10, my - dy * 10, zD);
          if (hw < 2.5) continue;
          const back = (junction ? junctionBack(world2, f, i, mx, my, j, zD) + (k === SIGNAL ? 2.6 : 1.6) : 0) + 0.6;
          quad5(mx, my, dx, dy, -back - 0.45, -back, f.apOne[j] ? -hw + 0.3 : innerEdge(world2, mx - dx * (back + 0.2), my - dy * (back + 0.2), dx, dy, zD) + 0.15, hw - 0.3, WHITE2);
        }
      }
    }
    if (f.nW) laneArrows(world2, reg, f, lx0, ly0, s2, quad5, tri4, (h) => {
      hNode = h;
      zD = null;
    }, WHITE2);
    zD = null;
    mlyMarkings(world2, reg, f, lx0, ly0, s2, quad5, tri4, (h) => {
      hNode = h;
      zD = null;
    }, WHITE2);
    const dt = f.dt;
    if (dt) {
      const COVER = [0.075, 0.07, 0.065];
      zD = null;
      for (let i = 0; i < dt.n; i++) {
        const x = dt.x[i], y = dt.y[i];
        if (x < lx0 || x >= lx0 + s2 || y < ly0 || y >= ly0 + s2) continue;
        const kind = dt.k[i];
        if (kind === 1 && surveyPainted(reg, x, y)) continue;
        let mx = reg.x0 + x, my = reg.y0 + y, dx = Math.cos(dt.a[i]), dy = Math.sin(dt.a[i]);
        if (world2._near(mx, my, false, world2._nr, 1e9, false, 13) < 4 && Math.abs(world2._nr.tx * dx + world2._nr.ty * dy) > 0.87) {
          const nr = world2._nr, R3 = nr.reg, ri = nr.road, sR = nr.s - R3.cum[R3.rStart[ri]];
          const kb = kerbsAt(R3, ri, sR), phw = kb ? 0 : paintHw(R3, ri, sR);
          const left = kb ? kb.left : -phw, right = kb ? kb.right : phw, lat = nr.side * nr.d;
          const nl = kind === 1 ? lat >= (left + right) / 2 ? right - 0.35 : left + 0.35 : right - left > 1.2 ? clamp2(lat, left + 0.5, right - 0.5) : (left + right) / 2;
          dx = nr.tx;
          dy = nr.ty;
          mx += dy * (nl - lat);
          my -= dx * (nl - lat);
          if (kind === 1 && world2._near(mx, my, false, world2._nr, 1e9, false, 13) < -0.3 && (world2._nr.road !== ri || world2._nr.reg !== R3) && Math.abs(world2._nr.tx * dx + world2._nr.ty * dy) < 0.87) continue;
        }
        hNode = world2.groundH(mx, my, true);
        if (world2.g.water) continue;
        if (kind === 1) {
          grate(quad5, mx, my, dx, dy);
          continue;
        }
        const h0 = surfaceH(world2, mx, my, zD), gx = (surfaceH(world2, mx + 0.35, my, zD) - h0) / 0.35, gy = (surfaceH(world2, mx, my + 0.35, zD) - h0) / 0.35;
        const V2 = [];
        for (let q = 0; q <= 8; q++) {
          const px = q === 8 ? mx : mx + 0.35 * Math.cos(q * Math.PI / 4), py = q === 8 ? my : my + 0.35 * Math.sin(q * Math.PI / 4);
          const h = h0 + gx * (px - mx) + gy * (py - my);
          cyl(px, py, h + 0.045, p32);
          cyl(px, py, h + 1.045, u3);
          V2.push([p32[0] - cx, p32[1] - cy, p32[2] - cz, u3[0] - p32[0], u3[1] - p32[1], u3[2] - p32[2]]);
        }
        const v = (P2) => out.push(P2[0], P2[1], P2[2], P2[3], P2[4], P2[5], COVER[0], COVER[1], COVER[2]);
        for (let q = 0; q < 8; q++) {
          v(V2[8]);
          v(V2[q]);
          v(V2[(q + 1) % 8]);
        }
      }
    }
    ruleDrains(world2, reg, f, lx0, ly0, s2, quad5, cx, cy, cz, out, p32, u3, (h) => {
      hNode = h;
      zD = null;
    });
    return new Float32Array(out);
  }
  var G_FRAME = [0.052, 0.049, 0.046];
  var G_HOLE = [7e-3, 7e-3, 7e-3];
  var G_BAR = [0.046, 0.044, 0.042];
  function grate(quad5, mx, my, tx, ty) {
    quad5(mx, my, tx, ty, -0.45, 0.45, -0.3, 0.3, G_FRAME, 0.045);
    quad5(mx, my, tx, ty, -0.39, 0.39, -0.24, 0.24, G_HOLE, 0.048);
    for (let b = 0; b < 7; b++) {
      const a = -0.33 + b * 0.11;
      quad5(mx, my, tx, ty, a - 0.024, a + 0.024, -0.24, 0.24, G_BAR, 0.051);
    }
  }
  function ruleDrains(world2, reg, f, lx0, ly0, s2, quad5, cx, cy, cz, out, p32, u3, setH) {
    if (!reg.nRoads || !reg.gstart) return;
    const COVER = [0.075, 0.07, 0.065];
    const px = reg.px, py = reg.py, cum = reg.cum, gw = reg.gw, gs = reg.gstart, gi = reg.gitems, segR = reg.segR;
    const cov = f && f.mp && f.mp.cov;
    const shot = (ri, sv) => {
      const iv = cov && cov.get(ri);
      if (!iv) return false;
      for (let i = 0; i < iv.length; i += 2) if (sv >= iv[i] && sv <= iv[i + 1]) return true;
      return false;
    };
    const ways = /* @__PURE__ */ new Set();
    for (let cj = Math.floor((ly0 + RM) / RCELL); cj <= Math.floor((ly0 + s2 + RM) / RCELL); cj++)
      for (let ci = Math.floor((lx0 + RM) / RCELL); ci <= Math.floor((lx0 + s2 + RM) / RCELL); ci++) {
        if (ci < 0 || cj < 0 || ci >= gw || cj >= gw) continue;
        const c2 = cj * gw + ci;
        for (let k = gs[c2]; k < gs[c2 + 1]; k++) ways.add(segR[gi[k]]);
      }
    const at = (ri, sv) => {
      let k = reg.rStart[ri];
      const e = k + reg.rCount[ri] - 1;
      while (k < e - 1 && cum[k + 1] < sv) k++;
      const l = cum[k + 1] - cum[k] || 1, t = clamp2((sv - cum[k]) / l, 0, 1);
      return [px[k] + (px[k + 1] - px[k]) * t, py[k] + (py[k + 1] - py[k]) * t, (px[k + 1] - px[k]) / l, (py[k + 1] - py[k]) / l];
    };
    const inTile = (x, y) => x >= lx0 && x < lx0 + s2 && y >= ly0 && y < ly0 + s2;
    for (const ri of ways) {
      const cls = reg.rCls[ri];
      if (cls < 4 || cls > 11 || cls === 5 || cls === 7 || cls === 9 || reg.rFlags[ri] & 6) continue;
      const q0 = reg.rStart[ri], sA = cum[q0], sB = cum[q0 + reg.rCount[ri] - 1], hw = reg.rHw[ri], nm = reg.rName[ri];
      if (sB - sA < 16 || hw < 2.5) continue;
      for (let k = Math.ceil((sA - 15) / 88); k * 88 - 15 <= sB; k++) {
        const sv = k * 88 + 30 * (hash2(k, nm * 3 + 1) - 0.5);
        if (sv < sA + 6 || sv > sB - 6 || shot(ri, sv)) continue;
        const [x, y, tx, ty] = at(ri, sv), lat = (hash2(k * 7 + 2, nm) - 0.5) * Math.min(2.4, 2 * (hw - 1.2));
        const lx = x + ty * lat, ly = y - tx * lat;
        if (!inTile(lx, ly)) continue;
        const mx = reg.x0 + lx, my = reg.y0 + ly;
        if (world2.coverAt(mx, my, 0) < 0.3) continue;
        if (world2.nearestRoad(mx, my) > -0.6 || world2._nr.reg !== reg || world2._nr.road !== ri) continue;
        const h0 = world2.groundH(mx, my, true);
        if (world2.g.water || world2.g.deck > -1e8) continue;
        setH(h0);
        const sh = (x2, y2) => surfaceH(world2, x2, y2, null);
        const hm = sh(mx, my), gx = (sh(mx + 0.35, my) - hm) / 0.35, gy = (sh(mx, my + 0.35) - hm) / 0.35;
        const V2 = [];
        for (let q = 0; q <= 8; q++) {
          const qx = q === 8 ? mx : mx + 0.35 * Math.cos(q * Math.PI / 4), qy = q === 8 ? my : my + 0.35 * Math.sin(q * Math.PI / 4);
          const h = hm + gx * (qx - mx) + gy * (qy - my);
          cyl(qx, qy, h + 0.045, p32);
          cyl(qx, qy, h + 1.045, u3);
          V2.push([p32[0] - cx, p32[1] - cy, p32[2] - cz, u3[0] - p32[0], u3[1] - p32[1], u3[2] - p32[2]]);
        }
        const v = (P2) => out.push(P2[0], P2[1], P2[2], P2[3], P2[4], P2[5], COVER[0], COVER[1], COVER[2]);
        for (let q = 0; q < 8; q++) {
          v(V2[8]);
          v(V2[q]);
          v(V2[(q + 1) % 8]);
        }
      }
      const L2 = sB - sA, nIn = Math.max(0, Math.floor((L2 - 14) / 85));
      const spots = [sA + 7, sB - 7];
      for (let j = 1; j <= nIn; j++) spots.push(sA + 7 + (L2 - 14) * j / (nIn + 1));
      for (let j = 0; j < spots.length; j++) {
        const sv = spots[j];
        if (shot(ri, sv)) continue;
        const [x, y, tx, ty] = at(ri, sv), pw = paintHw(reg, ri, sv - sA);
        for (const side of [1, -1]) {
          if (hash2(j * 5 + (side > 0 ? 1 : 3), nm * 7 + 5) < 0.12) continue;
          const lat = side * (pw - 0.35), lx = x + ty * lat, ly = y - tx * lat;
          if (!inTile(lx, ly) || surveyPainted(reg, lx, ly)) continue;
          const mx = reg.x0 + lx, my = reg.y0 + ly;
          if (sidewalkAt(world2, reg.x0 + x + ty * side * (pw + 0.3), reg.y0 + y - tx * side * (pw + 0.3)) < 0) continue;
          if (world2.nearestRoad(mx, my) > -0.1 || world2._nr.reg !== reg || world2._nr.road !== ri) continue;
          const h0 = world2.groundH(mx, my, true);
          if (world2.g.water || world2.g.deck > -1e8) continue;
          setH(h0);
          grate(quad5, mx, my, tx, ty);
        }
      }
    }
  }
  function junctionMarks(reg, mx0, my0, s2) {
    const f = reg && reg.feat, cw = [], sig = [];
    if (!f || !f.nP) return { cw, sig };
    for (let i = 0; i < f.nP; i++) {
      const k = f.kind[i];
      if (k !== CROSSING && k !== SIGNAL) continue;
      const x = reg.x0 + f.px[i], y = reg.y0 + f.py[i];
      if (x < mx0 - 40 || x > mx0 + s2 + 40 || y < my0 - 40 || y > my0 + s2 + 40) continue;
      if (k === SIGNAL) {
        sig.push(x, y);
        continue;
      }
      if (surveyPainted(reg, f.px[i], f.py[i])) continue;
      for (let j = f.first[i], e = j + f.napp[i]; j < e; j++) if (!f.apFoot[j]) {
        cw.push(x, y, Math.cos(f.apH[j]), Math.sin(f.apH[j]));
        break;
      }
    }
    return { cw, sig };
  }
  function approachLanes(world2, x, y, dx, dy) {
    if (world2.nearestRoad(x, y) > 0.5) return null;
    const o = world2._nr, sg = o.tx * dx + o.ty * dy;
    if (Math.abs(sg) < 0.7) return null;
    const G = lanesAt(o.reg, o.road, o.s - o.reg.cum[o.reg.rStart[o.road]], _lg);
    if (G.style !== 1 && G.style !== 2) return null;
    if (G.style === 2 && sg < 0) return null;
    const n = Math.min(6, Math.max(1, Math.round(G.style === 2 ? G.nF : sg > 0 ? G.nF : G.nB))), le = G.style === 2 ? G.le : sg > 0 ? G.cR : -G.cL;
    const out = [];
    for (let l = 0; l < n; l++) out.push(le + G.w * (l + 0.5));
    return out;
  }
  function innerEdge(world2, x, y, dx, dy, zD) {
    let o;
    if (zD !== null) {
      world2.nearestDeck(x, y, zD + 0.6);
      o = world2._nd;
    } else {
      world2.nearestRoad(x, y);
      o = world2._nr;
    }
    if (!o.reg || o.road < 0 || o.d > o.hw + 1) return 0;
    const G = lanesAt(o.reg, o.road, o.s - o.reg.cum[o.reg.rStart[o.road]], _lg);
    if (G.style !== 1) return 0;
    return o.tx * dx + o.ty * dy >= 0 ? G.cR : -G.cL;
  }
  var NOFEAT = { nP: 0, nW: 0, nB: 0, nG: 0 };
  var MMK = null;
  function setMlyMarkings(buf) {
    MMK = null;
    if (!buf || buf.byteLength < 8) return;
    const dv = new DataView(buf);
    if (dv.getUint32(0, true) !== 827018573) return;
    const n = dv.getUint32(4, true), cells = /* @__PURE__ */ new Map();
    const X = new Int32Array(buf, 8, n), Y = new Int32Array(buf, 8 + 4 * n, n), K = new Uint8Array(buf, 8 + 8 * n, n);
    for (let i = 0; i < n; i++) {
      const k = Math.floor(Y[i] / 2e3) * 4096 + Math.floor(X[i] / 2e3);
      let L2 = cells.get(k);
      if (!L2) cells.set(k, L2 = []);
      L2.push(i);
    }
    MMK = { X, Y, K, cells };
  }
  var BIKE = (() => {
    const g = [], S = (u0, v0, u1, v1) => g.push(["s", (v0 + 0.4) * 1.9, u0, (v1 + 0.4) * 1.9, u1, 0.1]);
    for (const cu of [-0.5, 0.5]) for (let q = 0; q < 9; q++) {
      const a0 = q * Math.PI * 2 / 9, a1 = (q + 1) * Math.PI * 2 / 9;
      S(cu + 0.34 * Math.cos(a0), 0.34 * Math.sin(a0), cu + 0.34 * Math.cos(a1), 0.34 * Math.sin(a1));
    }
    const RA = [-0.5, 0], BB = [-0.04, 0.02], SE = [-0.2, 0.52], HD = [0.36, 0.5], FA = [0.5, 0];
    for (const [p, q] of [[RA, BB], [RA, SE], [BB, SE], [SE, HD], [BB, HD], [HD, FA], [[-0.32, 0.56], [-0.1, 0.56]], [[0.28, 0.62], [0.46, 0.6]], [HD, [0.34, 0.62]]]) S(p[0], p[1], q[0], q[1]);
    return g;
  })();
  var SHARROW = [["s", 2.25, -0.45, 2.7, 0, 0.18], ["s", 2.7, 0, 2.25, 0.45, 0.18], ["s", 2.85, -0.45, 3.3, 0, 0.18], ["s", 3.3, 0, 2.85, 0.45, 0.18]];
  var BIKE_ARROW = [["s", 2.25, 0, 3, 0, 0.12], ["h", 3, 0, 1, 0, 0.6, 0.26]];
  var FONT = {
    S: [[1, 0.78, 0.88, 1, 0.12, 1, 0, 0.88, 0, 0.62, 0.12, 0.5, 0.88, 0.5, 1, 0.38, 1, 0.12, 0.88, 0, 0.12, 0, 0, 0.22]],
    T: [[0, 1, 1, 1], [0.5, 1, 0.5, 0]],
    O: [[0.14, 0, 0.86, 0, 1, 0.14, 1, 0.86, 0.86, 1, 0.14, 1, 0, 0.86, 0, 0.14, 0.14, 0]],
    P: [[0, 0, 0, 1, 0.86, 1, 1, 0.88, 1, 0.62, 0.86, 0.5, 0, 0.5]],
    B: [[0, 0, 0, 1, 0.8, 1, 0.94, 0.88, 0.94, 0.62, 0.8, 0.52, 0, 0.52], [0.8, 0.52, 1, 0.4, 1, 0.12, 0.86, 0, 0, 0]],
    U: [[0, 1, 0, 0.14, 0.14, 0, 0.86, 0, 1, 0.14, 1, 1]],
    L: [[0, 1, 0, 0, 1, 0]],
    W: [[0, 1, 0.22, 0, 0.5, 0.62, 0.78, 0, 1, 1]],
    C: [[1, 0.86, 0.86, 1, 0.14, 1, 0, 0.86, 0, 0.14, 0.14, 0, 0.86, 0, 1, 0.14]],
    H: [[0, 0, 0, 1], [1, 0, 1, 1], [0, 0.5, 1, 0.5]]
  };
  var WORDS = { 12: "STOP", 13: "BUS", 14: "SLOW", 15: "SCHOOL" };
  function wordGlyph(word, width) {
    const n = word.length, gap = 0.12, wl = Math.min(0.62, (width - (n - 1) * gap) / n), tot = n * wl + (n - 1) * gap, g = [];
    for (let i = 0; i < n; i++) for (const line of FONT[word[i]] || []) for (let j = 0; j + 3 < line.length; j += 2)
      g.push(["s", line[j + 1] * 2.4, -tot / 2 + i * (wl + gap) + line[j] * wl, line[j + 3] * 2.4, -tot / 2 + i * (wl + gap) + line[j + 2] * wl, 0.13]);
    return g;
  }
  var _lgM = {};
  function mlyMarkings(world2, reg, f, lx0, ly0, s2, quad5, tri4, ground, col) {
    if (!MMK) return;
    const { X, Y, K, cells } = MMK, mx0 = reg.x0 + lx0, my0 = reg.y0 + ly0;
    const xs = [], ss = [];
    for (let i = 0; i < (f.nP || 0); i++) {
      const k = f.kind[i], x = reg.x0 + f.px[i], y = reg.y0 + f.py[i];
      if (x < mx0 - 40 || x > mx0 + s2 + 40 || y < my0 - 40 || y > my0 + s2 + 40) continue;
      if (k === CROSSING) xs.push(x, y);
      else if (k === STOP || k === SIGNAL) ss.push(x, y);
    }
    const near = (L2, x, y, r) => {
      for (let j = 0; j < L2.length; j += 2) if (Math.hypot(L2[j] - x, L2[j + 1] - y) < r) return true;
      return false;
    };
    const done = [], R_DUP = [0, 8, 6, 6, 25, 10];
    const dup = (x, y, tx, ty, grp) => {
      for (let j = 0; j < done.length; j += 5) {
        const g = done[j + 4];
        const r = g === grp ? R_DUP[grp] : grp >= 3 && g >= 3 ? 5 : 0;
        if (r && (grp <= 2 || done[j + 2] * tx + done[j + 3] * ty > 0.7) && Math.hypot(done[j] - x, done[j + 1] - y) < r) return true;
      }
      done.push(x, y, tx, ty, grp);
      return false;
    };
    const draw = (g, ox, oy, tx, ty, ts, k) => {
      const rx = ty, ry = -tx, at = (a, c2) => [ox + tx * a + rx * (ts + c2 * k), oy + ty * a + ry * (ts + c2 * k)];
      for (const e of g) {
        if (e[0] === "s") {
          const A = at(e[1], e[2]), B = at(e[3], e[4]), L2 = Math.hypot(B[0] - A[0], B[1] - A[1]), w = e[5] || 0.15;
          if (L2 < 1e-3) continue;
          const dx = (B[0] - A[0]) / L2, dy = (B[1] - A[1]) / L2;
          quad5(A[0] - dx * w / 2, A[1] - dy * w / 2, dx, dy, 0, L2 + w, -w / 2, w / 2, col);
        } else {
          const [, a, c2, da, dc, len, hb] = e;
          tri4(at(a + dc * hb, c2 - da * hb), at(a - dc * hb, c2 + da * hb), at(a + da * len, c2 + dc * len), col);
        }
      }
    };
    for (let gy = Math.floor(my0 / 200); gy <= Math.floor((my0 + s2) / 200); gy++)
      for (let gx = Math.floor(mx0 / 200); gx <= Math.floor((mx0 + s2) / 200); gx++) {
        for (const i of cells.get(gy * 4096 + gx) || []) {
          const x = X[i] / 10, y = Y[i] / 10, kind = K[i];
          if (x < mx0 || x >= mx0 + s2 || y < my0 || y >= my0 + s2) continue;
          if (surveyPainted(reg, x - reg.x0, y - reg.y0)) continue;
          if (!(world2.nearestRoad(x, y) < 0.5)) continue;
          const nr = world2._nr, R3 = nr.reg, ri = nr.road;
          if (R3.rCls[ri] >= 13 || R3.rFlags[ri] & 6) continue;
          const sR = nr.s - R3.cum[R3.rStart[ri]], hw = paintHw(R3, ri, sR), lat = nr.side * nr.d, ntx = nr.tx, nty = nr.ty;
          const fx = x - lat * nty, fy = y + lat * ntx;
          if (deckOwner(world2, x, y, true) !== null || besideBridge(world2, x, y)) continue;
          const h0 = world2.groundH(x, y, true);
          ground(h0);
          if (world2.g.water) continue;
          if (kind <= 2 && onOtherWay(R3, x - R3.x0, y - R3.y0, h0, ri)) continue;
          if (kind === 1 || kind === 16) {
            if (near(xs, x, y, 12) || hw < 2.2 || dup(fx, fy, 0, 0, 1)) continue;
            if (kind === 16) {
              for (const a of [-1.5, 1.2]) quad5(fx, fy, ntx, nty, a, a + 0.3, -hw + 0.15, hw - 0.15, col);
              continue;
            }
            const nb = Math.max(2, Math.floor((2 * hw - 0.3) / 1.2)), c0 = -nb * 0.6 + 0.3;
            for (let b = 0; b < nb; b++) quad5(fx, fy, ntx, nty, -1.5, 1.5, c0 + b * 1.2 - 0.3, c0 + b * 1.2 + 0.3, col);
            continue;
          }
          const G = lanesAt(R3, ri, sR, _lgM), one = G.style === 2 || R3.rFlags[ri] & 1;
          const sg = one || G.style !== 1 ? one ? 1 : lat >= 0 ? 1 : -1 : lat >= G.y ? 1 : -1;
          const tx = ntx * sg, ty = nty * sg, off2 = lat * sg;
          let le, nd;
          if (G.style === 1) {
            le = sg > 0 ? G.cR : -G.cL;
            nd = sg > 0 ? G.nF : G.nB;
          } else if (G.style === 2) {
            le = G.le;
            nd = G.nF;
          } else {
            le = one ? -hw + 0.3 : 0;
            nd = 1;
          }
          const lw = G.style === 1 || G.style === 2 ? G.w : one ? 2 * hw - 0.6 : hw - 0.3;
          if (kind === 2) {
            if (near(ss, x, y, 30) || hw < 2.5 || dup(fx, fy, tx, ty, 2)) continue;
            const c1 = hw - 0.3, c0 = one ? -hw + 0.3 : G.style === 1 ? le + 0.15 : 0.15;
            if (c1 - c0 > 1.5) quad5(fx, fy, tx, ty, -0.225, 0.225, c0, c1, col);
            continue;
          }
          if (!(nd >= 1) || !(lw >= 2.2)) continue;
          const l = clamp2(Math.floor((off2 - le) / lw), 0, nd - 1), ts = le + lw * (l + 0.5);
          if (kind >= 3 && kind <= 10) {
            if (G.style !== 1 && G.style !== 2) continue;
            let mapped = false;
            for (let w = 0; w < (f.nW || 0) && !mapped; w++) {
              const ux = Math.cos(f.wHd[w]), uy = Math.sin(f.wHd[w]), vx = x - reg.x0 - f.wx[w], vy = y - reg.y0 - f.wy[w], along2 = vx * ux + vy * uy;
              mapped = ux * tx + uy * ty > 0.8 && along2 > -40 && along2 < 5 && Math.abs(vx * uy - vy * ux) < 12;
            }
            if (mapped || dup(x, y, tx, ty, 3)) continue;
            const g = GLYPH[[0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8][kind]];
            draw(g, fx - tx * 1.4, fy - ty * 1.4, tx, ty, ts, Math.min(1, lw / 3.2));
            continue;
          }
          if (kind === 11) {
            if (dup(x, y, tx, ty, 4)) continue;
            const xsr = xsOf(R3, ri), b = xsr ? sg > 0 ? bikeByte(xsr[1], xsr[2], xsr[3]) : bikeByte(xsr[4], xsr[5], xsr[6]) : 0, zone = bikeZone(b);
            const c2 = zone > 0 ? hw - Math.min(zone, 1.8) / 2 - 0.1 : ts;
            draw(zone > 0 ? BIKE.concat(BIKE_ARROW) : BIKE.concat(SHARROW), fx - tx * 1, fy - ty * 1, tx, ty, c2, 1);
            continue;
          }
          if (WORDS[kind] && !dup(x, y, tx, ty, 5)) draw(wordGlyph(WORDS[kind], Math.min(lw, 3.6) - 0.5), fx - tx * 1.2, fy - ty * 1.2, tx, ty, ts, 1);
        }
      }
  }
  var ARROW = {
    through: [["s", 0, 0, 1.65, 0], ["h", 1.65, 0, 1, 0, 1.1, 0.42]],
    left: [["s", 0, 0, 1.25, 0], ["s", 1.25, 0, 1.75, -0.5], ["h", 1.75, -0.5, 0.7071, -0.7071, 0.75, 0.38]],
    thl: [["s", 0, 0, 1.65, 0], ["h", 1.65, 0, 1, 0, 1.1, 0.42], ["s", 0.75, 0, 1.2, -0.45], ["h", 1.2, -0.45, 0.7071, -0.7071, 0.65, 0.33]],
    lr: [["s", 0, 0, 1.05, 0], ["s", 1.05, 0, 1.55, -0.5], ["h", 1.55, -0.5, 0.7071, -0.7071, 0.7, 0.35], ["s", 1.05, 0, 1.55, 0.5], ["h", 1.55, 0.5, 0.7071, 0.7071, 0.7, 0.35]],
    all: [["s", 0, 0, 1.65, 0], ["h", 1.65, 0, 1, 0, 1.1, 0.42], ["s", 0.7, 0, 1.15, -0.45], ["h", 1.15, -0.45, 0.7071, -0.7071, 0.6, 0.3], ["s", 0.7, 0, 1.15, 0.45], ["h", 1.15, 0.45, 0.7071, 0.7071, 0.6, 0.3]],
    uturn: [["s", 0.9, 0, 1.75, 0], ["s", 1.75, 0, 2.1, -0.15], ["s", 2.1, -0.15, 2.2, -0.45], ["s", 2.2, -0.45, 2.1, -0.75], ["s", 2.1, -0.75, 1.75, -0.9], ["s", 1.75, -0.9, 1.25, -0.9], ["h", 1.25, -0.9, -1, 0, 0.75, 0.33]]
  };
  var mirror = (g) => g.map((e) => e[0] === "s" ? ["s", e[1], -e[2], e[3], -e[4]] : ["h", e[1], -e[2], e[3], -e[4], e[5], e[6]]);
  var GLYPH = [null, ARROW.through, ARROW.left, mirror(ARROW.left), ARROW.thl, mirror(ARROW.thl), ARROW.lr, ARROW.all, ARROW.uturn, ARROW.left];
  var arrowStats = { deck: 0, off: 0, angle: 0, style: 0, box: 0, short: 0, narrow: 0, count: 0, drawn: 0, arrows: 0, last: null };
  var _lg = {};
  function laneArrows(world2, reg, f, lx0, ly0, s2, quad5, tri4, ground, col) {
    const near = [];
    for (let q = 0; q < (f.nP || 0); q++) {
      const k = f.kind[q], x = f.px[q], y = f.py[q];
      if ((k === CROSSING || k === SIGNAL || k === STOP) && x > lx0 - 45 && x < lx0 + s2 + 45 && y > ly0 - 45 && y < ly0 + s2 + 45) near.push(q);
    }
    for (let i = 0; i < f.nW; i++) {
      const ax2 = f.wx[i], ay = f.wy[i];
      if (ax2 < lx0 || ax2 >= lx0 + s2 || ay < ly0 || ay >= ly0 + s2) continue;
      const mx = reg.x0 + ax2, my = reg.y0 + ay, ux = Math.cos(f.wHd[i]), uy = Math.sin(f.wHd[i]), n = f.wN[i], codes = f.wCodes[i];
      if (deckOwner(world2, mx - ux * 15, my - uy * 15, true) !== null) {
        arrowStats.deck++;
        continue;
      }
      if (world2.nearestRoad(mx - ux * 15, my - uy * 15) > 0.5) {
        arrowStats.off++;
        continue;
      }
      const ri = world2._nr.road, rr = world2._nr.reg, hw = world2._nr.hw;
      if (Math.abs(world2._nr.tx * ux + world2._nr.ty * uy) < 0.8) {
        arrowStats.angle++;
        continue;
      }
      const style = roadKind(rr, ri) & 3;
      if (style !== 1 && style !== 2) {
        arrowStats.style++;
        continue;
      }
      let b0 = -1;
      for (let b = 0; b <= 40; b += 0.5) {
        const x = mx - ux * b, y = my - uy * b;
        if (!onOtherWay(rr, x - rr.x0, y - rr.y0, world2.groundH(x, y, true), ri)) {
          b0 = b;
          break;
        }
      }
      if (b0 < 0) {
        arrowStats.box++;
        continue;
      }
      let painted = b0 + 1.7;
      for (const q of near) {
        const vx = mx - (reg.x0 + f.px[q]), vy = my - (reg.y0 + f.py[q]), along2 = vx * ux + vy * uy, lat = Math.abs(vx * uy - vy * ux);
        if (along2 < -2 || along2 > 40 || lat > hw + 3) continue;
        const k2 = f.kind[q];
        if (k2 === CROSSING) painted = Math.max(painted, along2 + 2);
        else if (along2 < 3) painted = Math.max(painted, b0 + 3.7);
        else painted = Math.max(painted, along2 + 1);
      }
      const tip = painted + 3.5, tail = tip + 2.75;
      const on = (b) => world2.nearestRoad(mx - ux * b, my - uy * b) <= 0.5 && (world2._nr.road === ri || Math.abs(world2._nr.tx * ux + world2._nr.ty * uy) > 0.9);
      if (!on(tail + 3)) {
        arrowStats.short++;
        continue;
      }
      if (!on(tail)) {
        arrowStats.short++;
        continue;
      }
      const sg = world2._nr.tx * ux + world2._nr.ty * uy >= 0 ? 1 : -1, tx = world2._nr.tx * sg, ty = world2._nr.ty * sg;
      const px = mx - ux * tail, py = my - uy * tail, sd = world2._nr.side * world2._nr.d;
      const ox = px - sd * world2._nr.ty, oy = py + sd * world2._nr.tx;
      const G = lanesAt(world2._nr.reg, world2._nr.road, world2._nr.s - world2._nr.reg.cum[world2._nr.reg.rStart[world2._nr.road]], _lg);
      if (G.style !== 1 && G.style !== 2) {
        arrowStats.style++;
        continue;
      }
      if (G.style === 2 && sg < 0) {
        arrowStats.angle++;
        continue;
      }
      const nd = G.style === 2 ? G.nF : sg > 0 ? G.nF : G.nB, le = G.style === 2 ? G.le : sg > 0 ? G.cR : -G.cL;
      let lw = G.w;
      if (Math.abs(nd - n) > 0.25) {
        arrowStats.count++;
        lw = nd * G.w / n;
      }
      if (lw < 2.2) {
        arrowStats.narrow++;
        continue;
      }
      arrowStats.drawn++;
      const k = Math.min(1, lw / 3.2);
      arrowStats.last = [ox, oy, tx, ty];
      ground(world2.groundH(ox + tx * 1.4, oy + ty * 1.4, true));
      for (let l = 0; l < n; l++) {
        const g = GLYPH[codes >>> 4 * l & 15];
        if (!g) continue;
        arrowStats.arrows++;
        const ts = le + lw * (l + 0.5), rx = ty, ry = -tx;
        const at = (a, c2) => [ox + tx * a + rx * (ts + c2 * k), oy + ty * a + ry * (ts + c2 * k)];
        for (const e of g) {
          if (e[0] === "s") {
            const A = at(e[1], e[2]), B = at(e[3], e[4]), L2 = Math.hypot(B[0] - A[0], B[1] - A[1]);
            if (L2 < 1e-3) continue;
            const dx = (B[0] - A[0]) / L2, dy = (B[1] - A[1]) / L2;
            quad5(A[0] - dx * 0.075, A[1] - dy * 0.075, dx, dy, 0, L2 + 0.15, -0.075, 0.075, col);
          } else {
            const [, a, c2, da, dc, len, hb] = e;
            tri4(at(a + dc * hb, c2 - da * hb), at(a - dc * hb, c2 + da * hb), at(a + da * len, c2 + dc * len), col);
          }
        }
      }
    }
  }
  function towerKind(f, l, v) {
    const vk = f.lk[v], kv = f.lKv[l];
    if (f.lKind[l] === 1) return TOWER.POLE;
    if (vk === 1) return f.lCab[l] >= 6 ? TOWER.LATTICE2 : kv >= 100 || kv === 0 ? TOWER.LATTICE : TOWER.HFRAME;
    if (vk === 2) return kv >= 60 ? TOWER.HFRAME : TOWER.POLE;
    return kv >= 100 ? f.lCab[l] >= 6 ? TOWER.LATTICE2 : TOWER.LATTICE : kv >= 60 ? TOWER.HFRAME : TOWER.POLE;
  }
  function across(f, l, v) {
    const a = f.lStart[l], e = a + f.lCount[l] - 1;
    const p = Math.max(a, v - 1), n = Math.min(e, v + 1);
    let dx = f.lx[n] - f.lx[p], dy = f.ly[n] - f.ly[p];
    const L2 = Math.hypot(dx, dy) || 1;
    dx /= L2;
    dy /= L2;
    return [dy, -dx];
  }
  function powerItems(world2, reg, mx0, my0, s2, cx, cy, cz) {
    const f = reg.feat;
    if (!f || !f.nL) return new Float32Array(0);
    const out = [], p32 = new Float64Array(3);
    for (let l = 0; l < f.nL; l++) {
      const a = f.lStart[l], e = a + f.lCount[l];
      for (let v = a; v < e; v++) {
        const mx = reg.x0 + f.lx[v], my = reg.y0 + f.ly[v];
        if (mx < mx0 || mx >= mx0 + s2 || my < my0 || my >= my0 + s2) continue;
        if (f.lk[v] === 3) continue;
        const h = world2.groundH(mx, my, true);
        if (world2.g.water && f.lk[v] === 0) continue;
        const [ax2, ay] = across(f, l, v);
        cyl(mx, my, h, p32);
        out.push(p32[0] - cx, p32[1] - cy, p32[2] - cz, Math.atan2(ay, ax2), towerKind(f, l, v));
      }
    }
    return new Float32Array(out);
  }
  function powerWires(world2, reg, mx0, my0, s2, cx, cy, cz) {
    const f = reg.feat;
    if (!f || !f.nL) return new Float32Array(0);
    const out = [], p32 = new Float64Array(3);
    for (let l = 0; l < f.nL; l++) {
      const a = f.lStart[l], e = a + f.lCount[l];
      for (let v = a; v < e - 1; v++) {
        const mx = reg.x0 + f.lx[v], my = reg.y0 + f.ly[v];
        if (mx < mx0 || mx >= mx0 + s2 || my < my0 || my >= my0 + s2) continue;
        const nx = reg.x0 + f.lx[v + 1], ny = reg.y0 + f.ly[v + 1];
        const span = Math.hypot(nx - mx, ny - my);
        if (span < 1 || span > 1500) continue;
        const kA = towerKind(f, l, v), kB = towerKind(f, l, v + 1);
        const hA = world2.groundH(mx, my, true), hB = world2.groundH(nx, ny, true);
        const [aax, aay] = across(f, l, v), [bax, bay] = across(f, l, v + 1);
        const HA = HANG[kA], HB = HANG[kB];
        const lowA = f.lk[v] === 3 ? 0.55 : 1, lowB = f.lk[v + 1] === 3 ? 0.55 : 1;
        const nw = Math.min(HA.length, HB.length);
        const sag = clamp2(span * span * 11e-5, 0.25, 16);
        const segs = span > 260 ? 12 : span > 90 ? 8 : 5;
        for (let w = 0; w < nw; w++) {
          const [cA, uA] = HA[w], [cB, uB] = HB[w];
          let x0 = 0, y0 = 0, z0 = 0;
          for (let q = 0; q <= segs; q++) {
            const u = q / segs;
            const x = mx + (nx - mx) * u + (aax * cA * (1 - u) + bax * cB * u), y = my + (ny - my) * u + (aay * cA * (1 - u) + bay * cB * u);
            const z = (hA + uA * lowA) * (1 - u) + (hB + uB * lowB) * u - 4 * sag * u * (1 - u);
            cyl(x, y, z, p32);
            const X = p32[0] - cx, Y = p32[1] - cy, Z = p32[2] - cz;
            if (q > 0) out.push(x0, y0, z0, X, Y, Z);
            x0 = X;
            y0 = Y;
            z0 = Z;
          }
        }
      }
    }
    return new Float32Array(out);
  }
  var A_PITCH = 0;
  var A_TRACK = 1;
  var A_POOL = 2;
  var A_GOLF = 4;
  var A_PLAYGROUND = 5;
  var A_SPACE = 6;
  var S_BASEBALL = 1;
  var S_SOCCER = 2;
  var S_FOOTBALL = 3;
  var S_TENNIS = 4;
  var S_BASKETBALL = 5;
  var S_RUNNING = 6;
  var S_PICKLEBALL = 8;
  var S_VOLLEYBALL = 9;
  var S_GOLF = 10;
  var S_SKATE = 11;
  var S_HOCKEY = 13;
  var LC_GROUND = { TURF: 20, ARTIFICIAL: 21, COURT: 22, ASPHALT: 23, CLAY: 24, TRACK: 25, POOL: 26, GREEN: 27, FAIRWAY: 28, ROUGH: 29, PLAY: 30, INFIELD: 31 };
  function areaCode(kind, sub) {
    const sp = sub & 15, sf = sub >> 4, G = LC_GROUND;
    if (kind === A_PITCH || kind === A_TRACK) {
      const court = kind === A_PITCH && (sp === S_TENNIS || sp === S_PICKLEBALL);
      if (sf === 1) return G.TURF;
      if (sf === 2) return G.ARTIFICIAL;
      if (sf === 3) return court ? G.COURT : G.ASPHALT;
      if (sf === 4) return G.COURT;
      if (sf === 5) return kind === A_TRACK ? 14 : G.CLAY;
      if (sf === 6) return 13;
      if (sf === 7) return 14;
      if (sf === 8) return G.TRACK;
      if (kind === A_TRACK) return sp === 0 ? G.TRACK : 14;
      if (court) return G.COURT;
      if (sp === S_BASKETBALL || sp === S_SKATE || sp === S_HOCKEY) return G.ASPHALT;
      if (sp === S_VOLLEYBALL) return 13;
      if (sp === S_GOLF) return G.GREEN;
      if (sp === S_RUNNING) return G.TRACK;
      return G.TURF;
    }
    if (kind === A_POOL) return G.POOL;
    if (kind === A_GOLF) return [0, G.GREEN, G.FAIRWAY, 13, G.FAIRWAY, G.ROUGH, 15, G.FAIRWAY][sub] || 0;
    if (kind === A_PLAYGROUND) return G.PLAY;
    return 0;
  }
  function paintAreas(reg, lc, lcN, mx0, my0, s2) {
    const f = reg && reg.feat;
    if (!f || !f.nA) return [lc, lcN];
    const lx0 = mx0 - reg.x0, ly0 = my0 - reg.y0;
    const list = [];
    for (let a = 0; a < f.nA; a++) {
      const b = a * 4;
      if (f.aBox[b + 2] < lx0 || f.aBox[b] > lx0 + s2 || f.aBox[b + 3] < ly0 || f.aBox[b + 1] > ly0 + s2) continue;
      const code = areaCode(f.aKind[a], f.aSub[a]);
      if (code) list.push([(f.aBox[b + 2] - f.aBox[b]) * (f.aBox[b + 3] - f.aBox[b + 1]), a, code, f.aKind[a] === A_PITCH && (f.aSub[a] & 15) === S_BASEBALL]);
    }
    if (!list.length) return [lc, lcN];
    list.sort((p, q) => q[0] - p[0]);
    if (!lc) {
      lcN = Math.min(368, Math.round(s2));
      lc = new Uint8Array(lcN * lcN);
    }
    const px = s2 / lcN, xs = [];
    for (const [, a, code, ball] of list) {
      const soft = code === LC_GROUND.TURF;
      const b = a * 4;
      const j0 = Math.max(0, Math.floor((f.aBox[b + 1] - ly0) / px)), j1 = Math.min(lcN - 1, Math.floor((f.aBox[b + 3] - ly0) / px));
      for (let j = j0; j <= j1; j++) {
        const y = ly0 + (j + 0.5) * px;
        xs.length = 0;
        for (let r = f.aRing[a], re = r + f.aRings[a]; r < re; r++) {
          const v0 = f.rStart[r], n = f.rCount[r];
          for (let k = 0; k < n; k++) {
            const p = v0 + k, q = v0 + (k + 1) % n;
            const ya = f.ay[p], yb = f.ay[q];
            if (ya > y === yb > y) continue;
            xs.push(f.ax[p] + (y - ya) / (yb - ya) * (f.ax[q] - f.ax[p]));
          }
        }
        if (xs.length < 2) continue;
        xs.sort((p, q) => p - q);
        for (let k = 0; k + 1 < xs.length; k += 2) {
          const i0 = Math.max(0, Math.ceil((xs[k] - lx0) / px - 0.5)), i1 = Math.min(lcN - 1, Math.floor((xs[k + 1] - lx0) / px - 0.5));
          if (!soft) {
            for (let i = i0; i <= i1; i++) lc[j * lcN + i] = code;
            continue;
          }
          for (let i = i0; i <= i1; i++) {
            const c2 = lc[j * lcN + i];
            lc[j * lcN + i] = c2 === 14 ? ball ? LC_GROUND.INFIELD : 14 : c2 === 1 ? 1 : code;
          }
        }
      }
    }
    return [lc, lcN];
  }
  function obb(f, a) {
    const r = f.aRing[a], v0 = f.rStart[r], n = f.rCount[r];
    if (n < 3) return null;
    const P2 = [];
    for (let k = 0; k < n; k++) P2.push([f.ax[v0 + k], f.ay[v0 + k]]);
    P2.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    const cr = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
    const lo = [], hi = [];
    for (const p of P2) {
      while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop();
      lo.push(p);
    }
    for (let k = P2.length - 1; k >= 0; k--) {
      const p = P2[k];
      while (hi.length >= 2 && cr(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop();
      hi.push(p);
    }
    const H = lo.slice(0, -1).concat(hi.slice(0, -1));
    if (H.length < 3) return null;
    let best = null;
    for (let k = 0; k < H.length; k++) {
      const p = H[k], q = H[(k + 1) % H.length];
      let ux2 = q[0] - p[0], uy2 = q[1] - p[1];
      const l = Math.hypot(ux2, uy2);
      if (l < 1e-6) continue;
      ux2 /= l;
      uy2 /= l;
      let a02 = 1e9, a12 = -1e9, b02 = 1e9, b12 = -1e9;
      for (const h of H) {
        const s2 = h[0] * ux2 + h[1] * uy2, t = -h[0] * uy2 + h[1] * ux2;
        a02 = Math.min(a02, s2);
        a12 = Math.max(a12, s2);
        b02 = Math.min(b02, t);
        b12 = Math.max(b12, t);
      }
      const area = (a12 - a02) * (b12 - b02);
      if (!best || area < best[0]) best = [area, ux2, uy2, a02, a12, b02, b12];
    }
    if (!best) return null;
    let [, ux, uy, a0, a1, b0, b1] = best;
    const sa = (a0 + a1) / 2, sb = (b0 + b1) / 2;
    const cx = sa * ux - sb * uy, cy = sa * uy + sb * ux;
    let L2 = a1 - a0, W = b1 - b0;
    if (W > L2) {
      [L2, W] = [W, L2];
      [ux, uy] = [-uy, ux];
    }
    return [cx, cy, ux, uy, L2, W];
  }
  function groundPaint(world2, reg, mx0, my0, s2, cx, cy, cz) {
    const f = reg.feat;
    if (!f || !f.nA && !f.st) return new Float32Array(0);
    const out = [], p32 = new Float64Array(3), u3 = new Float64Array(3), WHITE2 = [0.78, 0.78, 0.74];
    const lx0 = mx0 - reg.x0, ly0 = my0 - reg.y0;
    const vtx5 = (x, y) => {
      const h = world2.groundH(x, y, true);
      cyl(x, y, h + 0.03, p32);
      cyl(x, y, h + 1.03, u3);
      return [p32[0] - cx, p32[1] - cy, p32[2] - cz, u3[0] - p32[0], u3[1] - p32[1], u3[2] - p32[2]];
    };
    const push = (p, col) => out.push(p[0], p[1], p[2], p[3], p[4], p[5], col[0], col[1], col[2]);
    const strip = (x0, y0, x1, y1, w, col = WHITE2) => {
      const L2 = Math.hypot(x1 - x0, y1 - y0);
      if (L2 < 0.05) return;
      const ux = (x1 - x0) / L2, uy = (y1 - y0) / L2, nx = -uy * w / 2, ny = ux * w / 2;
      const n = Math.max(1, Math.ceil(L2 / 2));
      let A = vtx5(x0 - nx, y0 - ny), B = vtx5(x0 + nx, y0 + ny);
      for (let k = 1; k <= n; k++) {
        const t = k / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
        const C2 = vtx5(x - nx, y - ny), D2 = vtx5(x + nx, y + ny);
        push(A, col);
        push(C2, col);
        push(D2, col);
        push(A, col);
        push(D2, col);
        push(B, col);
        A = C2;
        B = D2;
      }
    };
    for (let a = 0; a < f.nA; a++) {
      const kind = f.aKind[a], sp = f.aSub[a] & 15;
      const field = kind === A_PITCH && (sp === S_TENNIS || sp === S_PICKLEBALL || sp === S_SOCCER || sp === S_FOOTBALL || sp === S_BASKETBALL);
      if (!field && kind !== A_SPACE) continue;
      const b = a * 4;
      if (f.aBox[b + 2] < lx0 || f.aBox[b] > lx0 + s2 || f.aBox[b + 3] < ly0 || f.aBox[b + 1] > ly0 + s2) continue;
      if (f.aBox[b + 2] - f.aBox[b] > 250 || f.aBox[b + 3] - f.aBox[b + 1] > 250) continue;
      if (kind === A_SPACE && surveyPainted(reg, (f.aBox[b] + f.aBox[b + 2]) / 2, (f.aBox[b + 1] + f.aBox[b + 3]) / 2)) continue;
      const o = obb(f, a);
      if (!o) continue;
      const [ocx, ocy, ux, uy, L2, W] = o;
      if (ocx < lx0 || ocx >= lx0 + s2 || ocy < ly0 || ocy >= ly0 + s2) continue;
      const X = reg.x0 + ocx, Y = reg.y0 + ocy, vx = -uy, vy = ux;
      const at = (p, q) => [X + ux * p + vx * q, Y + uy * p + vy * q];
      const seg = (p0, q0, p1, q1, w) => {
        const A = at(p0, q0), B = at(p1, q1);
        strip(A[0], A[1], B[0], B[1], w);
      };
      const rect = (p0, q0, p1, q1, w) => {
        seg(p0, q0, p1, q0, w);
        seg(p1, q0, p1, q1, w);
        seg(p1, q1, p0, q1, w);
        seg(p0, q1, p0, q0, w);
      };
      const arc = (pc, qc, r, t0, t1, w) => {
        const n = Math.max(6, Math.ceil(Math.abs(t1 - t0) * r / 1.5));
        for (let k = 0; k < n; k++) {
          const ta = t0 + (t1 - t0) * k / n, tb = t0 + (t1 - t0) * (k + 1) / n;
          seg(pc + r * Math.cos(ta), qc + r * Math.sin(ta), pc + r * Math.cos(tb), qc + r * Math.sin(tb), w);
        }
      };
      if (kind === A_SPACE) {
        if (L2 > 9 || W > 5 || L2 < 3.5) continue;
        seg(-L2 / 2, -W / 2, L2 / 2, -W / 2, 0.1);
        seg(-L2 / 2, W / 2, L2 / 2, W / 2, 0.1);
        continue;
      }
      if (sp === S_TENNIS || sp === S_PICKLEBALL) {
        const tn = sp === S_TENNIS, cl = tn ? 23.77 : 13.41, cw = tn ? 10.97 : 6.1, pitchL = tn ? 34 : 18.3, pitchW = tn ? 16.8 : 9.1;
        const fit = (A, B) => {
          const nl = Math.max(1, Math.round(A / pitchL)), nw = Math.max(1, Math.round(B / pitchW));
          return [nl, nw, Math.abs(A / nl - pitchL) / pitchL + Math.abs(B / nw - pitchW) / pitchW + 0.05 * (nl - 1)];
        };
        const fa = fit(L2, W), fb = fit(W, L2), turn = fb[2] < fa[2];
        const AL = turn ? W : L2, AW = turn ? L2 : W, nL = turn ? fb[0] : fa[0], nW = turn ? fb[1] : fa[1];
        const sl = AL / nL, sw = AW / nW, k = Math.min(1, (sl - 0.4) / cl, (sw - 0.4) / cw);
        if (k < 0.6) continue;
        const hl = cl * k / 2, hw = cw * k / 2;
        const seg0 = seg;
        const sg = turn ? (p0, q0, p1, q1, w) => seg0(q0, p0, q1, p1, w) : seg0;
        const rc = (p0, q0, p1, q1, w) => {
          sg(p0, q0, p1, q0, w);
          sg(p1, q0, p1, q1, w);
          sg(p1, q1, p0, q1, w);
          sg(p0, q1, p0, q0, w);
        };
        for (let i = 0; i < nL; i++) for (let j = 0; j < nW; j++) {
          const pc = -AL / 2 + (i + 0.5) * sl, qc = -AW / 2 + (j + 0.5) * sw;
          const seg2 = sg;
          rc(pc - hl, qc - hw, pc + hl, qc + hw, 0.07);
          if (tn) {
            const hs = 8.23 * k / 2, sv = 6.4 * k;
            seg2(pc - hl, qc - hs, pc + hl, qc - hs, 0.05);
            seg2(pc - hl, qc + hs, pc + hl, qc + hs, 0.05);
            seg2(pc - sv, qc - hs, pc - sv, qc + hs, 0.05);
            seg2(pc + sv, qc - hs, pc + sv, qc + hs, 0.05);
            seg2(pc - sv, qc, pc + sv, qc, 0.05);
            seg2(pc - hl, qc, pc - hl + 0.1, qc, 0.05);
            seg2(pc + hl - 0.1, qc, pc + hl, qc, 0.05);
          } else {
            const kz = 2.13 * k;
            seg2(pc - kz, qc - hw, pc - kz, qc + hw, 0.05);
            seg2(pc + kz, qc - hw, pc + kz, qc + hw, 0.05);
            seg2(pc - hl, qc, pc - kz, qc, 0.05);
            seg2(pc + kz, qc, pc + hl, qc, 0.05);
          }
        }
      } else if (sp === S_BASKETBALL) {
        const full = L2 > 19;
        const k = Math.min(1, (L2 - 0.6) / (full ? 28.65 : 14.3), (W - 0.6) / 15.24);
        if (k < 0.45) continue;
        const hl = (full ? 28.65 : 14.3) * k / 2, hw = 15.24 * k / 2;
        rect(-hl, -hw, hl, hw, 0.05);
        const ends = full ? [-1, 1] : [-1];
        if (full) {
          seg(0, -hw, 0, hw, 0.05);
          arc(0, 0, 1.83 * k, 0, 2 * Math.PI, 0.05);
        } else seg(hl, -hw, hl, hw, 0.05);
        for (const e of ends) {
          const base = e * hl, inw = -e;
          const key2 = 5.79 * k, kw = 4.88 * k / 2;
          seg(base, -kw, base + inw * key2, -kw, 0.05);
          seg(base, kw, base + inw * key2, kw, 0.05);
          seg(base + inw * key2, -kw, base + inw * key2, kw, 0.05);
          arc(base + inw * key2, 0, 1.83 * k, inw > 0 ? -Math.PI / 2 : Math.PI / 2, inw > 0 ? Math.PI / 2 : 3 * Math.PI / 2, 0.05);
          const hoop = base + inw * 1.6 * k, r3 = Math.min(7.24 * k, hw - 0.3), qs = Math.min(6.7 * k, hw - 0.3);
          const tc = Math.asin(Math.min(1, qs / r3)), pend = hoop + inw * r3 * Math.cos(tc);
          seg(base, -qs, pend, -qs, 0.05);
          seg(base, qs, pend, qs, 0.05);
          if (inw > 0) arc(hoop, 0, r3, -tc, tc, 0.05);
          else arc(hoop, 0, r3, Math.PI - tc, Math.PI + tc, 0.05);
        }
      } else if (sp === S_SOCCER) {
        const k = Math.min(1, L2 / 105, W / 68), hl = L2 / 2 - 0.5, hw = W / 2 - 0.5;
        if (L2 < 30) continue;
        rect(-hl, -hw, hl, hw, 0.12);
        seg(0, -hw, 0, hw, 0.12);
        arc(0, 0, 9.15 * k, 0, 2 * Math.PI, 0.12);
        for (const e of [-1, 1]) {
          const g = e * hl, inw = -e, pa = 16.5 * k, pw = Math.min(hw, 20.16 * k), ga = 5.5 * k, gw = Math.min(hw, 9.16 * k);
          seg(g + inw * pa, -pw, g + inw * pa, pw, 0.12);
          seg(g, -pw, g + inw * pa, -pw, 0.12);
          seg(g, pw, g + inw * pa, pw, 0.12);
          seg(g + inw * ga, -gw, g + inw * ga, gw, 0.12);
          seg(g, -gw, g + inw * ga, -gw, 0.12);
          seg(g, gw, g + inw * ga, gw, 0.12);
          const spot = g + inw * 11 * k, r = 9.15 * k, t = Math.acos(Math.min(1, (pa - 11 * k) / r));
          if (inw > 0) arc(spot, 0, r, -t, t, 0.12);
          else arc(spot, 0, r, Math.PI - t, Math.PI + t, 0.12);
          seg(spot - 0.11, 0, spot + 0.11, 0, 0.22);
        }
      } else if (sp === S_FOOTBALL) {
        if (L2 < 60) continue;
        const k = Math.min(1, (L2 - 1) / 109.73), hl = 109.73 * k / 2, hw = Math.min(W / 2 - 0.5, 24.38);
        rect(-hl, -hw, hl, hw, 0.12);
        const gl = 45.72 * k;
        for (let yd = -50; yd <= 50; yd += 5) seg(yd / 50 * gl, -hw, yd / 50 * gl, hw, 0.12);
        for (let yd = -49; yd <= 49; yd++) {
          if (yd % 5 === 0) continue;
          const p = yd / 50 * gl;
          for (const q of [-hw + 0.6, -8.13 * k, 8.13 * k, hw - 0.6]) seg(p, q - 0.3, p, q + 0.3, 0.1);
        }
      }
    }
    const st2 = f.st;
    if (st2) {
      const PAINT = [0.72, 0.72, 0.68];
      for (let i = 0; i < st2.n; i++) {
        const ux = Math.cos(st2.hd[i]), uy = Math.sin(st2.hd[i]), sd = st2.fl[i] & 1 ? 1 : -1, n = st2.cnt[i], pit = st2.pit[i];
        const nx = sd * uy, ny = -sd * ux, ml = pit * n / 2, mxl = st2.x[i] + ux * ml + nx * (st2.off[i] + 2), myl = st2.y[i] + uy * ml + ny * (st2.off[i] + 2);
        if (mxl < lx0 || mxl >= lx0 + s2 || myl < ly0 || myl >= ly0 + s2 || surveyPainted(reg, mxl, myl)) continue;
        const a60 = (st2.fl[i] & 2) !== 0, dx = a60 ? 0.5 * ux + 0.866 * nx : nx, dy = a60 ? 0.5 * uy + 0.866 * ny : ny, L2 = st2.len[i];
        for (let k = 0; k <= n; k++) {
          const bx = reg.x0 + st2.x[i] + ux * pit * k + nx * st2.off[i], by = reg.y0 + st2.y[i] + uy * pit * k + ny * st2.off[i];
          strip(bx, by, bx + dx * L2, by + dy * L2, 0.1, PAINT);
        }
      }
    }
    return new Float32Array(out);
  }
  var RAIL_STEP = 2;
  var C_BEAM = [0.4, 0.42, 0.42];
  var C_POST = [0.28, 0.29, 0.3];
  var C_BLOCK = [0.12, 0.09, 0.065];
  var C_CONC = [0.34, 0.33, 0.31];
  var C_TUBE = [0.4, 0.43, 0.45];
  var HEX = [0, 1, 2, 3, 4, 5].map((k) => [-0.15 + 0.075 * Math.cos(k * Math.PI / 3), 0.92 + 0.075 * Math.sin(k * Math.PI / 3)]);
  var RAIL = [
    {
      // 0: a steel W-beam guard rail on the ground
      polys: [{ pts: [[0, 0.48], [0.083, 0.54], [0.02, 0.635], [0.083, 0.73], [0, 0.79]], col: C_BEAM }],
      out: 0.3,
      gap: 1.905,
      posts: [{ a: [-0.35, -0.2], b: [-0.05, 0.74], hl: 0.075, col: C_POST }, { a: [-0.2, 0], b: [0.46, 0.8], hl: 0.075, col: C_BLOCK }]
    },
    {
      // 1: a New Jersey concrete barrier
      polys: [{ pts: [[-0.61, 0], [0, 0], [0, 0.076], [-0.178, 0.33], [-0.228, 0.81], [-0.382, 0.81], [-0.432, 0.33], [-0.61, 0.076]], col: C_CONC, cap: true }],
      out: 0.05,
      gap: 0,
      posts: []
    },
    {
      // 2: on a bridge, along the kerb: a concrete curb and a steel rail on posts over it
      polys: [{ pts: [[-0.3, 0], [0, 0], [0, 0.48], [-0.3, 0.48]], col: C_CONC, cap: true }, { pts: HEX, col: C_TUBE }],
      out: 0,
      gap: 2.4,
      posts: [{ a: [-0.19, -0.11], b: [0.48, 0.92], hl: 0.04, col: C_TUBE }]
    },
    {
      // 3: down a median, a W-beam on each face of the posts, with blockouts behind each, on the run's line
      polys: [
        { pts: [[0.275, 0.48], [0.358, 0.54], [0.295, 0.635], [0.358, 0.73], [0.275, 0.79]], col: C_BEAM },
        { pts: [[-0.275, 0.79], [-0.358, 0.73], [-0.295, 0.635], [-0.358, 0.54], [-0.275, 0.48]], col: C_BEAM }
      ],
      out: 0,
      gap: 1.905,
      posts: [
        { a: [-0.075, 0.075], b: [-0.05, 0.74], hl: 0.075, col: C_POST },
        { a: [0.075, 0.275], b: [0.46, 0.8], hl: 0.075, col: C_BLOCK },
        { a: [-0.275, -0.075], b: [0.46, 0.8], hl: 0.075, col: C_BLOCK }
      ]
    },
    {
      // 4: down a median, the New Jersey barrier on the run's line
      polys: [{ pts: [[-0.305, 0], [0.305, 0], [0.305, 0.076], [0.127, 0.33], [0.077, 0.81], [-0.077, 0.81], [-0.127, 0.33], [-0.305, 0.076]], col: C_CONC, cap: true }],
      out: 0,
      gap: 0,
      posts: []
    }
  ];
  function railPoint(world2, mx, my, layer, kind, o) {
    o.look = -1;
    o.rdx = 0;
    o.rdy = 0;
    o.x = mx;
    o.y = my;
    o.drop = 0;
    if (kind >= 2) {
      const z = world2.groundH(mx, my, true);
      if (world2.g.water) return o;
      let lo = z, hi = z;
      if (world2.nearestRoad(mx, my) < 12) {
        const nr = world2._nr, zA = nr.z, rA = nr.road, gA = nr.reg, ux = nr.side * nr.ty, uy = -nr.side * nr.tx;
        if (world2.nearestRoad(mx + ux * 0.7, my + uy * 0.7) < 6 && (world2._nr.road !== rA || world2._nr.reg !== gA)) {
          const zB = world2._nr.z;
          lo = Math.min(lo, zB);
          hi = Math.max(hi, zB);
        }
        const hA = world2.groundH(mx - ux * 0.7, my - uy * 0.7, true), hB = world2.groundH(mx + ux * 0.7, my + uy * 0.7, true);
        lo = Math.min(lo, zA, hA, hB);
        hi = Math.max(hi, zA, hA, hB);
      }
      o.z = hi;
      o.drop = hi - lo + 0.05;
      o.look = kind + 1;
      return o;
    }
    if (layer < 0 && world2.nearestTunnel(mx, my) < 3) return o;
    const dd = world2.nearestDeck(mx, my);
    if (dd < 8) {
      const nd = world2._nd, R3 = nd.reg, ri = nd.road, hw = nd.hw, side = nd.side, lat = side * nd.d, z = nd.z, tx = nd.tx, ty = nd.ty, sAt = nd.s;
      const gz = world2.groundH(mx, my, true), high = world2.g.water || z > gz + 2;
      let onDeck = high && layer >= 1;
      if (high && !onDeck && dd < 2.5) onDeck = world2.nearestRoad(mx, my) > 8;
      if (onDeck) {
        if (R3.rCls[ri] >= 14) return o;
        const wS = walkW(R3, ri, sAt - R3.cum[R3.rStart[ri]], side);
        o.z = z;
        if (Math.abs(lat) < hw - 1) {
          o.look = kind;
          return o;
        }
        if (wS < 1) return o;
        const sh = side * hw - lat;
        o.x = mx + ty * sh;
        o.y = my - tx * sh;
        o.rdx = -side * ty;
        o.rdy = side * tx;
        o.look = kind === 1 ? 1 : 2;
        return o;
      }
    }
    const look = kind === 1 ? 1 : 0, e = world2.nearestRoad(mx, my);
    if (e < 15) {
      const nr = world2._nr, R3 = nr.reg, ri = nr.road, lat = nr.side * nr.d, tx = nr.tx, ty = nr.ty;
      const pw = paintHw(R3, ri, nr.s - R3.cum[R3.rStart[ri]]);
      let left = -pw, right = pw;
      const kb = R3.streets ? kerbsAt(R3, ri, nr.s - R3.cum[R3.rStart[ri]]) : null;
      if (kb) {
        left = kb.left;
        right = kb.right;
      }
      const mid = (left + right) / 2, half2 = (right - left) / 2, out = RAIL[look].out;
      let nl = lat;
      if (Math.abs(lat - mid) >= half2 - 1.5) {
        if (lat >= mid && lat < right + out) nl = right + out;
        else if (lat < mid && lat > left - out) nl = left - out;
      }
      if (nl !== lat) {
        o.x = mx + ty * (nl - lat);
        o.y = my - tx * (nl - lat);
        if (world2.nearestRoad(o.x, o.y) < -0.05 && (world2._nr.road !== ri || world2._nr.reg !== R3)) {
          o.x = mx;
          o.y = my;
          nl = lat;
        }
      }
      const tw = mid > nl ? 1 : -1;
      o.rdx = tw * ty;
      o.rdy = -tw * tx;
    }
    o.z = world2.groundH(o.x, o.y, true);
    if (world2.g.water) return o;
    o.look = look;
    return o;
  }
  function railTris(world2, reg, mx0, my0, s2, cx, cy, cz, lc) {
    const f = reg.feat;
    if (!lc && (!f || !f.nG && !f.nB)) return new Float32Array(0);
    const out = [], WIN = 40;
    const lx0 = mx0 - reg.x0, ly0 = my0 - reg.y0;
    const A = new Float64Array(3), Bq = new Float64Array(3), tmp2 = { x: 0, y: 0, z: 0, look: -1, rdx: 0, rdy: 0, drop: 0 };
    const at = (x, y, z, r) => {
      cyl(x, y, z, A);
      r[0] = A[0] - cx;
      r[1] = A[1] - cy;
      r[2] = A[2] - cz;
      return r;
    };
    const dir = (x, y, z, dx, dy, dz, r) => {
      cyl(x, y, z, A);
      cyl(x + dx, y + dy, z + dz, Bq);
      const ex = Bq[0] - A[0], ey = Bq[1] - A[1], ez = Bq[2] - A[2], l = Math.hypot(ex, ey, ez) || 1;
      r[0] = ex / l;
      r[1] = ey / l;
      r[2] = ez / l;
      return r;
    };
    const push = (p, n, col) => out.push(p[0], p[1], p[2], n[0], n[1], n[2], col[0], col[1], col[2]);
    const quad5 = (P0, P1, P2, P3, n0, n1, col) => {
      const ux = P1[0] - P0[0], uy = P1[1] - P0[1], uz = P1[2] - P0[2], wx = P2[0] - P0[0], wy = P2[1] - P0[1], wz = P2[2] - P0[2];
      const fx = uy * wz - uz * wy, fy = uz * wx - ux * wz, fz = ux * wy - uy * wx;
      if (fx * (n0[0] + n1[0]) + fy * (n0[1] + n1[1]) + fz * (n0[2] + n1[2]) >= 0) {
        push(P0, n0, col);
        push(P1, n0, col);
        push(P2, n1, col);
        push(P0, n0, col);
        push(P2, n1, col);
        push(P3, n1, col);
      } else {
        push(P0, n0, col);
        push(P2, n1, col);
        push(P1, n0, col);
        push(P0, n0, col);
        push(P3, n1, col);
        push(P2, n1, col);
      }
    };
    const tri4 = (P0, P1, P2, n, col) => {
      const ux = P1[0] - P0[0], uy = P1[1] - P0[1], uz = P1[2] - P0[2], wx = P2[0] - P0[0], wy = P2[1] - P0[1], wz = P2[2] - P0[2];
      if ((uy * wz - uz * wy) * n[0] + (uz * wx - ux * wz) * n[1] + (ux * wy - uy * wx) * n[2] >= 0) {
        push(P0, n, col);
        push(P1, n, col);
        push(P2, n, col);
      } else {
        push(P0, n, col);
        push(P2, n, col);
        push(P1, n, col);
      }
    };
    for (let g = 0; f && g < f.nG; g++) {
      const a0 = f.gStart[g], n = f.gCount[g], layer = f.gLayer[g], kind = f.gKind[g];
      if (n < 2) continue;
      let bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
      for (let v = a0; v < a0 + n; v++) {
        const x = f.gx[v], y = f.gy[v];
        if (x < bx0) bx0 = x;
        if (x > bx1) bx1 = x;
        if (y < by0) by0 = y;
        if (y > by1) by1 = y;
      }
      if (bx1 < lx0 - WIN || bx0 > lx0 + s2 + WIN || by1 < ly0 - WIN || by0 > ly0 + s2 + WIN) continue;
      const cum = new Float64Array(n);
      for (let v = 1; v < n; v++) cum[v] = cum[v - 1] + Math.hypot(f.gx[a0 + v] - f.gx[a0 + v - 1], f.gy[a0 + v] - f.gy[a0 + v - 1]);
      const L2 = cum[n - 1];
      if (L2 < 1) continue;
      const K = Math.ceil(L2 / RAIL_STEP - 1e-6);
      const P2 = /* @__PURE__ */ new Map();
      for (let v = 0; v < n - 1; v++) {
        const xa = f.gx[a0 + v], ya = f.gy[a0 + v], xb = f.gx[a0 + v + 1], yb = f.gy[a0 + v + 1];
        if (Math.max(xa, xb) < lx0 - WIN || Math.min(xa, xb) > lx0 + s2 + WIN || Math.max(ya, yb) < ly0 - WIN || Math.min(ya, yb) > ly0 + s2 + WIN) continue;
        const sl = cum[v + 1] - cum[v];
        for (let k = Math.ceil(cum[v] / RAIL_STEP - 1e-9); k <= K; k++) {
          const sk = Math.min(k * RAIL_STEP, L2);
          if (sk > cum[v + 1] + 1e-9) break;
          if (P2.has(k)) continue;
          const t = sl > 1e-9 ? (sk - cum[v]) / sl : 0, ox = xa + (xb - xa) * t, oy = ya + (yb - ya) * t;
          if (ox < lx0 - WIN || ox > lx0 + s2 + WIN || oy < ly0 - WIN || oy > ly0 + s2 + WIN) continue;
          railPoint(world2, reg.x0 + ox, reg.y0 + oy, layer, kind, tmp2);
          P2.set(k, [ox, oy, tmp2.x, tmp2.y, tmp2.z, tmp2.look, tmp2.rdx, tmp2.rdy, sk, tmp2.drop]);
        }
      }
      if (P2.size < 2) continue;
      const F = /* @__PURE__ */ new Map();
      for (const [k, p] of P2) {
        if (p[5] < 0) continue;
        const pa = P2.get(k - 1), pb = P2.get(k + 1);
        const qa = pa && pa[5] >= 0 ? pa : p, qb = pb && pb[5] >= 0 ? pb : p;
        let tx = qb[2] - qa[2], ty = qb[3] - qa[3], tl = Math.hypot(tx, ty);
        if (tl < 0.05) {
          const oa = pa || p, ob = pb || p;
          tx = ob[0] - oa[0];
          ty = ob[1] - oa[1];
          tl = Math.hypot(tx, ty);
        }
        if (tl < 1e-6) continue;
        tx /= tl;
        ty /= tl;
        let vote = 0;
        for (let j = k - 10; j <= k + 10; j++) {
          const q = P2.get(j);
          if (q && (q[6] || q[7])) vote += q[6] * ty - q[7] * tx >= 0 ? 1 : -1;
        }
        const sg = vote >= 0 ? 1 : -1, ax2 = sg * ty, ay = -sg * tx;
        F.set(k, { B: at(p[2], p[3], p[4], [0, 0, 0]), U: dir(p[2], p[3], p[4], 0, 0, 1, [0, 0, 0]), Ac: dir(p[2], p[3], p[4], ax2, ay, 0, [0, 0, 0]), T: dir(p[2], p[3], p[4], tx, ty, 0, [0, 0, 0]), look: p[5], drop: p[9] || 0 });
      }
      const pt = (Fr, a, b, r) => {
        if (b === 0 && Fr.drop) b = -Fr.drop;
        r[0] = Fr.B[0] + Fr.Ac[0] * a + Fr.U[0] * b;
        r[1] = Fr.B[1] + Fr.Ac[1] * a + Fr.U[1] * b;
        r[2] = Fr.B[2] + Fr.Ac[2] * a + Fr.U[2] * b;
        return r;
      };
      const nrm = (Fr, na, nb, r) => {
        r[0] = Fr.Ac[0] * na + Fr.U[0] * nb;
        r[1] = Fr.Ac[1] * na + Fr.U[1] * nb;
        r[2] = Fr.Ac[2] * na + Fr.U[2] * nb;
        const l = Math.hypot(r[0], r[1], r[2]) || 1;
        r[0] /= l;
        r[1] /= l;
        r[2] /= l;
        return r;
      };
      const inTile = (p) => p[0] >= lx0 && p[0] < lx0 + s2 && p[1] >= ly0 && p[1] < ly0 + s2;
      const drawn = (k) => {
        const A_ = F.get(k), B_ = F.get(k + 1);
        return !!A_ && !!B_ && A_.look === B_.look;
      };
      const P0 = [0, 0, 0], P1 = [0, 0, 0], P22 = [0, 0, 0], P3 = [0, 0, 0], N0 = [0, 0, 0], N1 = [0, 0, 0];
      for (const [k, Fa] of F) {
        if (!drawn(k)) continue;
        const Fb = F.get(k + 1), pa = P2.get(k), pb = P2.get(k + 1), R3 = RAIL[Fa.look];
        if (inTile([(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2])) {
          for (const poly of R3.polys) {
            const Q = poly.pts;
            for (let i = 0; i < Q.length; i++) {
              const [qa, qb] = Q[i], [ra, rb] = Q[(i + 1) % Q.length];
              if (qb === 0 && rb === 0) continue;
              const na = rb - qb, nb = -(ra - qa);
              pt(Fa, qa, qb, P0);
              pt(Fa, ra, rb, P1);
              pt(Fb, ra, rb, P22);
              pt(Fb, qa, qb, P3);
              quad5(P0, P1, P22, P3, nrm(Fa, na, nb, N0), nrm(Fb, na, nb, N1), poly.col);
            }
          }
          if (R3.gap) {
            const s0 = pa[8], s1 = pb[8];
            for (let m = Math.ceil(s0 / R3.gap - 1e-9); m * R3.gap < s1 - 1e-9; m++) {
              const t = (m * R3.gap - s0) / (s1 - s0);
              const B = [Fa.B[0] + (Fb.B[0] - Fa.B[0]) * t, Fa.B[1] + (Fb.B[1] - Fa.B[1]) * t, Fa.B[2] + (Fb.B[2] - Fa.B[2]) * t];
              const Fr = { B, U: Fa.U, Ac: Fa.Ac, T: Fa.T }, drop = Fa.drop + (Fb.drop - Fa.drop) * t;
              for (const ps of R3.posts) {
                const c2 = (ia, ib, it, r) => {
                  pt(Fr, ps.a[ia], ib === 0 && ps.b[0] < 0 ? ps.b[0] - drop : ps.b[ib], r);
                  const h = it ? ps.hl : -ps.hl;
                  r[0] += Fr.T[0] * h;
                  r[1] += Fr.T[1] * h;
                  r[2] += Fr.T[2] * h;
                  return r;
                };
                const nA2 = Fa.Ac, nU = Fa.U, nT = Fa.T, mA = [-nA2[0], -nA2[1], -nA2[2]], mT = [-nT[0], -nT[1], -nT[2]];
                quad5(c2(1, 0, 0, P0), c2(1, 1, 0, P1), c2(1, 1, 1, P22), c2(1, 0, 1, P3), nA2, nA2, ps.col);
                quad5(c2(0, 0, 0, P0), c2(0, 1, 0, P1), c2(0, 1, 1, P22), c2(0, 0, 1, P3), mA, mA, ps.col);
                quad5(c2(0, 0, 1, P0), c2(1, 0, 1, P1), c2(1, 1, 1, P22), c2(0, 1, 1, P3), nT, nT, ps.col);
                quad5(c2(0, 0, 0, P0), c2(1, 0, 0, P1), c2(1, 1, 0, P22), c2(0, 1, 0, P3), mT, mT, ps.col);
                quad5(c2(0, 1, 0, P0), c2(1, 1, 0, P1), c2(1, 1, 1, P22), c2(0, 1, 1, P3), nU, nU, ps.col);
              }
            }
          }
        }
        for (const [Fe, pe, sgn, other] of [[Fa, pa, -1, k - 1], [Fb, pb, 1, k + 1]]) {
          if (!inTile(pe)) continue;
          if (sgn < 0 ? drawn(other) : drawn(k + 1)) continue;
          const nT = [Fe.T[0] * sgn, Fe.T[1] * sgn, Fe.T[2] * sgn];
          for (const poly of R3.polys) {
            if (!poly.cap) continue;
            const Q = poly.pts;
            pt(Fe, Q[0][0], Q[0][1], P0);
            for (let i = 1; i + 1 < Q.length; i++) tri4(P0, pt(Fe, Q[i][0], Q[i][1], P1), pt(Fe, Q[i + 1][0], Q[i + 1][1], P22), nT, poly.col);
          }
        }
      }
    }
    if (f && f.nB) barrierTris(world2, reg, f, lx0, ly0, s2, at, dir, out);
    if (lc) {
      const sw = stoneWalls(world2, reg, lx0, ly0, s2, lc);
      if (sw) barrierTris(world2, reg, sw, lx0, ly0, s2, at, dir, out);
    }
    return new Float32Array(out);
  }
  var WALL_OK = new Uint8Array(18);
  for (const c2 of [2, 3, 4, 5, 6, 7, 8, 9, 10, 16, 17]) WALL_OK[c2] = 1;
  function stoneWalls(world2, reg, lx0, ly0, s2, lc) {
    if (!reg.nRoads || !reg.gstart) return null;
    const px = reg.px, py = reg.py, gw = reg.gw, M2 = 14, seen = /* @__PURE__ */ new Set(), runs = [];
    const fb = reg.feat, mapped = [];
    if (fb && fb.nB) for (let g = 0; g < fb.nB; g++) for (let v2 = fb.bStart[g]; v2 + 1 < fb.bStart[g] + fb.bCount[g]; v2++) {
      const ax2 = fb.bx[v2], ay = fb.by[v2], bx = fb.bx[v2 + 1], by = fb.by[v2 + 1];
      if (Math.max(ax2, bx) < lx0 - M2 - 4 || Math.min(ax2, bx) > lx0 + s2 + M2 + 4 || Math.max(ay, by) < ly0 - M2 - 4 || Math.min(ay, by) > ly0 + s2 + M2 + 4) continue;
      mapped.push(ax2, ay, bx, by);
    }
    const nearMapped = (x, y) => {
      for (let i = 0; i < mapped.length; i += 4) {
        const ax2 = mapped[i], ay = mapped[i + 1], dx = mapped[i + 2] - ax2, dy = mapped[i + 3] - ay, l2 = dx * dx + dy * dy;
        const t = l2 > 0 ? clamp2(((x - ax2) * dx + (y - ay) * dy) / l2, 0, 1) : 0;
        if (Math.hypot(x - ax2 - dx * t, y - ay - dy * t) < 4) return true;
      }
      return false;
    };
    const gx0 = clamp2(Math.floor((lx0 - M2 + RM) / RCELL), 0, gw - 1), gx1 = clamp2(Math.floor((lx0 + s2 + M2 + RM) / RCELL), 0, gw - 1);
    const gy0 = clamp2(Math.floor((ly0 - M2 + RM) / RCELL), 0, gw - 1), gy1 = clamp2(Math.floor((ly0 + s2 + M2 + RM) / RCELL), 0, gw - 1);
    for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) {
      const c2 = gy * gw + gx;
      for (let k = reg.gstart[c2]; k < reg.gstart[c2 + 1]; k++) {
        const ri = reg.segR[reg.gitems[k]];
        if (seen.has(ri)) continue;
        seen.add(ri);
        const cls = reg.rCls[ri], hw = reg.rHw[ri];
        if (!(cls === 4 || cls === 6 || cls === 8 || cls === 10 || cls === 11) || reg.rFlags[ri] & 6 || hw < 2.2) continue;
        const a = reg.rStart[ri], n = reg.rCount[ri], base = reg.cum[a];
        for (const side of [1, -1]) {
          let run = null, sl = 0;
          const flush = () => {
            if (run && run.length >= 6) runs.push(run);
            run = null;
          };
          for (let q = a; q + 1 < a + n; q++) {
            const ax2 = px[q], ay = py[q], dx = px[q + 1] - ax2, dy = py[q + 1] - ay, L2 = Math.hypot(dx, dy);
            if (!(L2 > 1e-6)) continue;
            const tx = dx / L2, ty = dy / L2;
            for (let t = (3 - (reg.cum[q] - base) % 3) % 3; t < L2; t += 3) {
              sl = reg.cum[q] - base + t;
              const cx = ax2 + tx * t, cy = ay + ty * t;
              if (cx < lx0 - M2 || cx > lx0 + s2 + M2 || cy < ly0 - M2 || cy > ly0 + s2 + M2) {
                flush();
                continue;
              }
              const st2 = Math.floor(sl / 140), want = hash2(st2 * 2 + (side > 0 ? 1 : 0), ri * 13 + 7) < 0.4;
              if (!want) {
                flush();
                continue;
              }
              const off2 = hw + 1.4 + 1.2 * hash2(st2 * 3 + 1, ri + 5), nx = ty * side, ny = -tx * side;
              const wx = cx + nx * off2, wy = cy + ny * off2, mx = reg.x0 + wx, my = reg.y0 + wy;
              const c0 = lc(mx, my), c1 = lc(mx + nx * 4, my + ny * 4);
              let ok = c0 >= 0 && c1 >= 0 && WALL_OK[c0] && WALL_OK[c1] && !nearMapped(wx, wy);
              if (ok) {
                const dv = world2.coverBilinear(mx, my, 0);
                ok = dv < (cls === 11 || c0 === 2 || c1 === 2 ? 0.25 : 0.35) && world2.coreAt(mx, my) < 0.2;
              }
              if (ok) ok = world2.nearestRoad(mx, my) > 1 && lc(mx - nx * 1, my - ny * 1) !== 1;
              if (!ok) {
                flush();
                continue;
              }
              if (!run) run = [];
              run.push(wx, wy);
            }
          }
          flush();
        }
      }
    }
    if (!runs.length) return null;
    let nv = 0;
    for (const r of runs) nv += r.length / 2;
    const f = {
      nB: runs.length,
      bStart: new Int32Array(runs.length),
      bCount: new Int32Array(runs.length),
      bx: new Float64Array(nv),
      by: new Float64Array(nv),
      bKind: new Uint8Array(runs.length),
      bSub: new Uint8Array(runs.length).fill(1),
      bH: new Float32Array(runs.length),
      bSeed: new Uint8Array(runs.length)
    };
    let v = 0;
    runs.forEach((r, g) => {
      f.bStart[g] = v;
      f.bCount[g] = r.length / 2;
      for (let i = 0; i < r.length; i += 2) {
        f.bx[v] = r[i];
        f.by[v] = r[i + 1];
        v++;
      }
      f.bH[g] = 0.75 + 0.35 * hash2(Math.round(r[0]), Math.round(r[1]));
      f.bSeed[g] = Math.floor(hash2(Math.round(r[1]), Math.round(r[0])) * 256);
    });
    return f;
  }
  var BT = { FIELD: 1, ASHLAR: 2, BRICK: 3, CONC: 4, NOISE: 5, CHAIN: 6, BOARD: 7, PICKET: 8, BARS: 9, HEDGE: 10 };
  var B_STEP = [1.5, 3, 1];
  var FENCE2 = [
    { gap: 3.05, pw: 0.03, top: 0.05, col: [0.3, 0.31, 0.32], back: 0 },
    { gap: 2.44, pw: 0.045, top: 0.08, col: [0.15, 0.11, 0.08], back: 0.063 },
    { gap: 1.83, pw: 0.064, top: 0.1, col: [0.62, 0.62, 0.6], back: 0 },
    { gap: 2.44, pw: 0.045, top: 0.08, col: [0.62, 0.62, 0.59], back: 0.075 },
    { gap: 3.05, pw: 0.07, top: 0.08, col: [0.21, 0.19, 0.16], back: 0 },
    { gap: 2.44, pw: 0.025, top: 0.06, col: null, back: 0 },
    { gap: 3.66, pw: 0.04, top: 0, col: [0.16, 0.13, 0.1], back: 0 },
    { gap: 2.44, pw: 0.04, top: 0.05, col: [0.25, 0.26, 0.27], back: 0.06 }
  ];
  var BARS_COL = [[0.025, 0.025, 0.028], [0.025, 0.05, 0.03], [0.3, 0.31, 0.32]];
  var C_GALV = [0.3, 0.31, 0.32];
  var C_WOOD = [0.21, 0.19, 0.16];
  var C_WHITE = [0.62, 0.62, 0.59];
  var C_WIRE = [0.2, 0.21, 0.22];
  function bnoise(u, per, seed) {
    const x = u / per, i = Math.floor(x), t = x - i, w = t * t * (3 - 2 * t);
    return hash2(i, seed) * (1 - w) + hash2(i + 1, seed) * w;
  }
  var capped = (w, cw, ch, h) => [[w, -0.4], [w, h - ch], [cw, h - ch], [cw, h], [-cw, h], [-cw, h - ch], [-w, h - ch], [-w, -0.4]];
  function barProfile(kind, sub, h, seed, s2) {
    const r = (k) => hash2(Math.round(s2 * 4) + k * 101, seed) - 0.5;
    if (kind === 2) {
      const w2 = 0.85 + 0.3 * bnoise(s2, 2.2, seed + 3), hh = h * (0.88 + 0.24 * bnoise(s2, 2.6, seed));
      return [
        [0.5 * w2, -0.2],
        [0.53 * w2, 0.36 * hh],
        [0.5 * w2 * (1 + 0.16 * r(1)), 0.76 * hh],
        [0.34 * w2, 0.95 * hh * (1 + 0.12 * r(2))],
        [0.02 * w2, hh * (1 + 0.12 * r(3))],
        [-0.33 * w2, 0.95 * hh * (1 + 0.12 * r(4))],
        [-0.5 * w2 * (1 + 0.16 * r(5)), 0.76 * hh],
        [-0.53 * w2, 0.36 * hh],
        [-0.5 * w2, -0.2]
      ];
    }
    if (sub <= 1) {
      const old = sub === 1, j = old ? 0.36 : 0.24;
      const w2 = (old ? 1.05 : 0.8) * (0.86 + 0.28 * bnoise(s2, 4, seed + 7));
      const hh = h * (old ? 0.62 + 0.62 * bnoise(s2, 3, seed) : 0.84 + 0.32 * bnoise(s2, 3.5, seed));
      return [
        [0.5 * w2, -0.4],
        [0.47 * w2, 0.45 * hh],
        [0.36 * w2, 0.86 * hh * (1 + j * r(1))],
        [0.14 * w2, hh * (1 + j * r(2))],
        [-0.12 * w2, 0.98 * hh * (1 + j * r(3))],
        [-0.35 * w2, 0.88 * hh * (1 + j * r(4))],
        [-0.46 * w2, 0.47 * hh],
        [-0.5 * w2, -0.4]
      ];
    }
    if (sub === 2) return capped(0.28, 0.31, 0.1, h);
    if (sub === 3) return capped(0.15, 0.18, 0.08, h);
    const w = sub === 4 ? 0.125 : 0.15;
    return [[w, -0.4], [w, h], [-w, h], [-w, -0.4]];
  }
  function barLook(kind, sub, seed) {
    if (kind === 2) return [BT.HEDGE, seed % 3];
    if (sub <= 1) return [BT.FIELD, sub === 1 ? 4 + (seed & 1) : seed & 3];
    if (sub === 2) return [BT.ASHLAR, seed % 3];
    if (sub === 3) return [BT.BRICK, seed % 3];
    if (sub === 4) return [BT.CONC, 0];
    return [BT.NOISE, seed & 1];
  }
  function barPoint(world2, mx, my, o) {
    o.ok = false;
    if (world2.nearestRoad(mx, my) < -0.2) return o;
    if (world2.nearestDeck(mx, my) < 1) return o;
    o.z = world2.groundH(mx, my, true);
    if (world2.g.water) return o;
    o.ok = true;
    return o;
  }
  function barSamples(f, g) {
    const a0 = f.bStart[g], n = f.bCount[g], kind = f.bKind[g];
    const cum = new Float64Array(n);
    for (let v = 1; v < n; v++) cum[v] = cum[v - 1] + Math.hypot(f.bx[a0 + v] - f.bx[a0 + v - 1], f.by[a0 + v] - f.by[a0 + v - 1]);
    const L2 = cum[n - 1];
    if (L2 < 0.5) return null;
    const step = B_STEP[kind], S = [], SV = [];
    for (let v = 0; v < n; v++) {
      S.push(cum[v]);
      SV.push(v);
      if (v < n - 1) for (let k = Math.ceil((cum[v] + 0.3 * step) / step); k * step < cum[v + 1] - 0.3 * step; k++) {
        S.push(k * step);
        SV.push(v);
      }
    }
    const ns = S.length, PX = new Float64Array(ns), PY = new Float64Array(ns);
    for (let i = 0; i < ns; i++) {
      const v = SV[i], sl = (v < n - 1 ? cum[v + 1] : cum[v]) - cum[v], t = sl > 1e-9 ? (S[i] - cum[v]) / sl : 0;
      const xa = f.bx[a0 + v], ya = f.by[a0 + v], xb = v < n - 1 ? f.bx[a0 + v + 1] : xa, yb = v < n - 1 ? f.by[a0 + v + 1] : ya;
      PX[i] = xa + (xb - xa) * t;
      PY[i] = ya + (yb - ya) * t;
    }
    return { cum, L: L2, S, PX, PY };
  }
  var WALL_HALF = [0.4, 0.53, 0.31, 0.18, 0.125, 0.15];
  function barrierStretches(world2, reg, x0, y0, x1, y1, cb) {
    const f = reg.feat;
    if (!f || !f.nB) return;
    const lx0 = x0 - reg.x0, ly0 = y0 - reg.y0, lx1 = x1 - reg.x0, ly1 = y1 - reg.y0, tmp2 = { ok: false, z: 0 };
    for (let g = 0; g < f.nB; g++) {
      const a0 = f.bStart[g], n = f.bCount[g];
      if (n < 2) continue;
      let bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
      for (let v = a0; v < a0 + n; v++) {
        const x = f.bx[v], y = f.by[v];
        if (x < bx0) bx0 = x;
        if (x > bx1) bx1 = x;
        if (y < by0) by0 = y;
        if (y > by1) by1 = y;
      }
      if (bx1 < lx0 - 4 || bx0 > lx1 + 4 || by1 < ly0 - 4 || by0 > ly1 + 4) continue;
      const sm = barSamples(f, g);
      if (!sm) continue;
      const { PX, PY } = sm, ns = PX.length, kind = f.bKind[g];
      const half2 = kind === 0 ? WALL_HALF[f.bSub[g]] || 0.2 : kind === 2 ? 0.5 : 0.05;
      let prev = false;
      for (let i = 0; i < ns; i++) {
        const near = PX[i] > lx0 - 4 && PX[i] < lx1 + 4 && PY[i] > ly0 - 4 && PY[i] < ly1 + 4;
        const ok = near && barPoint(world2, reg.x0 + PX[i], reg.y0 + PY[i], tmp2).ok;
        if (ok && prev) {
          const mx = (PX[i - 1] + PX[i]) / 2, my = (PY[i - 1] + PY[i]) / 2;
          if (mx >= lx0 && mx < lx1 && my >= ly0 && my < ly1) cb(reg.x0 + PX[i - 1], reg.y0 + PY[i - 1], reg.x0 + PX[i], reg.y0 + PY[i], half2);
        }
        prev = ok;
      }
    }
  }
  function barrierTris(world2, reg, f, lx0, ly0, s2, at, dir, out) {
    const WIN = 12;
    const pushC = (p, n, c2) => out.push(p[0], p[1], p[2], n[0], n[1], n[2], c2[0], c2[1], c2[2]);
    const quadC = (P0, P1, P2, P3, n0, n1, c0, c1, c2, c3) => {
      const ux = P1[0] - P0[0], uy = P1[1] - P0[1], uz = P1[2] - P0[2], wx = P2[0] - P0[0], wy = P2[1] - P0[1], wz = P2[2] - P0[2];
      const fx = uy * wz - uz * wy, fy = uz * wx - ux * wz, fz = ux * wy - uy * wx;
      if (fx * (n0[0] + n1[0]) + fy * (n0[1] + n1[1]) + fz * (n0[2] + n1[2]) >= 0) {
        pushC(P0, n0, c0);
        pushC(P1, n0, c1);
        pushC(P2, n1, c2);
        pushC(P0, n0, c0);
        pushC(P2, n1, c2);
        pushC(P3, n1, c3);
      } else {
        pushC(P0, n0, c0);
        pushC(P2, n1, c2);
        pushC(P1, n0, c1);
        pushC(P0, n0, c0);
        pushC(P3, n1, c3);
        pushC(P2, n1, c2);
      }
    };
    const pt = (Fr, a, b) => [Fr.B[0] + Fr.Ac[0] * a * Fr.k + Fr.U[0] * b, Fr.B[1] + Fr.Ac[1] * a * Fr.k + Fr.U[1] * b, Fr.B[2] + Fr.Ac[2] * a * Fr.k + Fr.U[2] * b];
    const nrm = (Fr, na, nb) => {
      const x = Fr.Ac[0] * na + Fr.U[0] * nb, y = Fr.Ac[1] * na + Fr.U[1] * nb, z = Fr.Ac[2] * na + Fr.U[2] * nb, l = Math.hypot(x, y, z) || 1;
      return [x / l, y / l, z / l];
    };
    const neg = (v) => [-v[0], -v[1], -v[2]];
    const pc = (T, P2, u, v) => [-(64 * T + P2 + 0.5), u, v];
    const inTile = (x, y) => x >= lx0 && x < lx0 + s2 && y >= ly0 && y < ly0 + s2;
    const frame2 = (x, y, z, tx, ty, k) => ({ B: at(x, y, z, [0, 0, 0]), U: dir(x, y, z, 0, 0, 1, [0, 0, 0]), Ac: dir(x, y, z, -ty, tx, 0, [0, 0, 0]), T: dir(x, y, z, tx, ty, 0, [0, 0, 0]), k });
    const longBox = (Fa, Fb, a0, a1, b0, b1, col) => {
      quadC(pt(Fa, a0, b1), pt(Fa, a1, b1), pt(Fb, a1, b1), pt(Fb, a0, b1), Fa.U, Fb.U, col, col, col, col);
      quadC(pt(Fa, a0, b0), pt(Fa, a1, b0), pt(Fb, a1, b0), pt(Fb, a0, b0), neg(Fa.U), neg(Fb.U), col, col, col, col);
      quadC(pt(Fa, a1, b0), pt(Fa, a1, b1), pt(Fb, a1, b1), pt(Fb, a1, b0), Fa.Ac, Fb.Ac, col, col, col, col);
      quadC(pt(Fa, a0, b0), pt(Fa, a0, b1), pt(Fb, a0, b1), pt(Fb, a0, b0), neg(Fa.Ac), neg(Fb.Ac), col, col, col, col);
    };
    const panel = (Fa, Fb, sa, sb, b0, b1, T, P2) => {
      const c0 = pc(T, P2, sa, b0), c1 = pc(T, P2, sa, b1), c2 = pc(T, P2, sb, b1), c3 = pc(T, P2, sb, b0);
      const A0 = pt(Fa, 0, b0), A1 = pt(Fa, 0, b1), B1 = pt(Fb, 0, b1), B0 = pt(Fb, 0, b0);
      quadC(A0, A1, B1, B0, Fa.Ac, Fb.Ac, c0, c1, c2, c3);
      quadC(A0, A1, B1, B0, neg(Fa.Ac), neg(Fb.Ac), c0, c1, c2, c3);
    };
    const tmp2 = { ok: false, z: 0 };
    for (let g = 0; g < f.nB; g++) {
      const a0 = f.bStart[g], n = f.bCount[g], kind = f.bKind[g], sub = f.bSub[g], h = f.bH[g], seed = f.bSeed[g];
      if (n < 2) continue;
      let bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
      for (let v = a0; v < a0 + n; v++) {
        const x = f.bx[v], y = f.by[v];
        if (x < bx0) bx0 = x;
        if (x > bx1) bx1 = x;
        if (y < by0) by0 = y;
        if (y > by1) by1 = y;
      }
      if (bx1 < lx0 - WIN || bx0 > lx0 + s2 + WIN || by1 < ly0 - WIN || by0 > ly0 + s2 + WIN) continue;
      const sm = barSamples(f, g);
      if (!sm) continue;
      const { cum, L: L2, S, PX, PY } = sm, ns = S.length;
      const F = new Array(ns).fill(null);
      for (let i = 0; i < ns; i++) {
        const x = PX[i], y = PY[i];
        if (x < lx0 - WIN || x > lx0 + s2 + WIN || y < ly0 - WIN || y > ly0 + s2 + WIN) continue;
        barPoint(world2, reg.x0 + x, reg.y0 + y, tmp2);
        if (!tmp2.ok) continue;
        const ia = Math.max(0, i - 1), ib = Math.min(ns - 1, i + 1);
        let tx = PX[ib] - PX[ia], ty = PY[ib] - PY[ia], tl = Math.hypot(tx, ty);
        if (tl < 1e-6) continue;
        tx /= tl;
        ty /= tl;
        let k = 1;
        if (i > 0 && i < ns - 1) {
          const dx = PX[i + 1] - x, dy = PY[i + 1] - y, dl = Math.hypot(dx, dy);
          if (dl > 1e-6) k = 1 / Math.max(0.6, (tx * dx + ty * dy) / dl);
        }
        F[i] = frame2(reg.x0 + x, reg.y0 + y, tmp2.z, tx, ty, k);
      }
      if (kind !== 1) {
        const [T, P2] = barLook(kind, sub, seed), smooth = kind === 2;
        const Q = new Array(ns).fill(null), V2 = new Array(ns).fill(null), NQ = new Array(ns).fill(null);
        const prof = (i) => {
          if (Q[i]) return;
          const q = barProfile(kind, sub, h, seed, S[i]), vv = [0], nn = [];
          for (let j = 1; j < q.length; j++) vv.push(vv[j - 1] + Math.hypot(q[j][0] - q[j - 1][0], q[j][1] - q[j - 1][1]));
          for (let j = 0; j + 1 < q.length; j++) {
            const na = q[j + 1][1] - q[j][1], nb = -(q[j + 1][0] - q[j][0]), l = Math.hypot(na, nb) || 1;
            nn.push([na / l, nb / l]);
          }
          Q[i] = q;
          V2[i] = vv;
          NQ[i] = nn;
        };
        const nAt = (i, j, e) => {
          const nn = NQ[i], m = nn.length;
          if (!smooth) return nn[e ? j - 1 : j];
          const a = nn[Math.max(0, j - 1)], b = nn[Math.min(m - 1, j)];
          return [a[0] + b[0], a[1] + b[1]];
        };
        for (let i = 0; i + 1 < ns; i++) {
          const Fa = F[i], Fb = F[i + 1];
          if (!Fa || !Fb) continue;
          if (inTile((PX[i] + PX[i + 1]) / 2, (PY[i] + PY[i + 1]) / 2)) {
            prof(i);
            prof(i + 1);
            const qa = Q[i], qb = Q[i + 1], va = V2[i], vb = V2[i + 1];
            for (let j = 0; j + 1 < qa.length; j++) {
              const n0a = nAt(i, j, 0), n1a = nAt(i, j + 1, 1), n0b = nAt(i + 1, j, 0), n1b = nAt(i + 1, j + 1, 1);
              if (smooth) {
                const A0 = pt(Fa, qa[j][0], qa[j][1]), A1 = pt(Fa, qa[j + 1][0], qa[j + 1][1]), B1 = pt(Fb, qb[j + 1][0], qb[j + 1][1]), B0 = pt(Fb, qb[j][0], qb[j][1]);
                const NA0 = nrm(Fa, n0a[0], n0a[1]), NA1 = nrm(Fa, n1a[0], n1a[1]), NB1 = nrm(Fb, n1b[0], n1b[1]), NB0 = nrm(Fb, n0b[0], n0b[1]);
                const cA0 = pc(T, P2, S[i], va[j]), cA1 = pc(T, P2, S[i], va[j + 1]), cB1 = pc(T, P2, S[i + 1], vb[j + 1]), cB0 = pc(T, P2, S[i + 1], vb[j]);
                const ux = A1[0] - A0[0], uy = A1[1] - A0[1], uz = A1[2] - A0[2], wx = B1[0] - A0[0], wy = B1[1] - A0[1], wz = B1[2] - A0[2];
                const fx = uy * wz - uz * wy, fy = uz * wx - ux * wz, fz = ux * wy - uy * wx;
                if (fx * (NA0[0] + NB1[0]) + fy * (NA0[1] + NB1[1]) + fz * (NA0[2] + NB1[2]) >= 0) {
                  pushC(A0, NA0, cA0);
                  pushC(A1, NA1, cA1);
                  pushC(B1, NB1, cB1);
                  pushC(A0, NA0, cA0);
                  pushC(B1, NB1, cB1);
                  pushC(B0, NB0, cB0);
                } else {
                  pushC(A0, NA0, cA0);
                  pushC(B1, NB1, cB1);
                  pushC(A1, NA1, cA1);
                  pushC(A0, NA0, cA0);
                  pushC(B0, NB0, cB0);
                  pushC(B1, NB1, cB1);
                }
              } else {
                quadC(
                  pt(Fa, qa[j][0], qa[j][1]),
                  pt(Fa, qa[j + 1][0], qa[j + 1][1]),
                  pt(Fb, qb[j + 1][0], qb[j + 1][1]),
                  pt(Fb, qb[j][0], qb[j][1]),
                  nrm(Fa, n0a[0], n0a[1]),
                  nrm(Fb, n0b[0], n0b[1]),
                  pc(T, P2, S[i], va[j]),
                  pc(T, P2, S[i], va[j + 1]),
                  pc(T, P2, S[i + 1], vb[j + 1]),
                  pc(T, P2, S[i + 1], vb[j])
                );
              }
            }
          }
        }
        for (let i = 0; i < ns; i++) {
          const Fe = F[i];
          if (!Fe || !inTile(PX[i], PY[i])) continue;
          for (const sg of [-1, 1]) {
            const j = i + sg;
            const open = j >= 0 && j < ns && F[j];
            if (open) continue;
            const other = i - sg;
            if (other < 0 || other >= ns || !F[other]) continue;
            prof(i);
            const q = Q[i], m = q.length;
            let ca = 0, cb = 0;
            for (const p of q) {
              ca += p[0];
              cb += p[1];
            }
            ca /= m;
            cb /= m;
            const nT = sg > 0 ? Fe.T : neg(Fe.T), C2 = pt(Fe, ca, cb), cC = pc(T, P2, S[i] + ca, cb + 0.4);
            for (let jj = 0; jj < m; jj++) {
              const p0 = q[jj], p1 = q[(jj + 1) % m];
              const A = pt(Fe, p0[0], p0[1]), B = pt(Fe, p1[0], p1[1]), cA = pc(T, P2, S[i] + p0[0], p0[1] + 0.4), cB = pc(T, P2, S[i] + p1[0], p1[1] + 0.4);
              const ux = A[0] - C2[0], uy = A[1] - C2[1], uz = A[2] - C2[2], wx = B[0] - C2[0], wy = B[1] - C2[1], wz = B[2] - C2[2];
              if ((uy * wz - uz * wy) * nT[0] + (uz * wx - ux * wz) * nT[1] + (ux * wy - uy * wx) * nT[2] >= 0) {
                pushC(C2, nT, cC);
                pushC(A, nT, cA);
                pushC(B, nT, cB);
              } else {
                pushC(C2, nT, cC);
                pushC(B, nT, cB);
                pushC(A, nT, cA);
              }
            }
          }
        }
        continue;
      }
      const fd = FENCE2[sub] || FENCE2[0];
      const bcol = BARS_COL[seed < 200 ? 0 : seed < 230 ? 1 : 2];
      const chainP = seed < 230 ? 0 : seed < 245 ? 1 : 2;
      const boardP = sub === 2 ? 3 : sub === 7 ? 4 : seed % 3;
      for (let i = 0; i + 1 < ns; i++) {
        const Fa = F[i], Fb = F[i + 1];
        if (!Fa || !Fb || !inTile((PX[i] + PX[i + 1]) / 2, (PY[i] + PY[i + 1]) / 2)) continue;
        const sa = S[i], sb = S[i + 1];
        if (sub === 0) {
          panel(Fa, Fb, sa, sb, 0.03, h, BT.CHAIN, chainP);
          longBox(Fa, Fb, -0.021, 0.021, h - 0.021, h + 0.021, C_GALV);
        } else if (sub === 1 || sub === 2 || sub === 7) {
          const t = 0.018, c0 = pc(BT.BOARD, boardP, sa, -0.08), c1 = pc(BT.BOARD, boardP, sa, h), c2 = pc(BT.BOARD, boardP, sb, h), c3 = pc(BT.BOARD, boardP, sb, -0.08);
          quadC(pt(Fa, t, -0.08), pt(Fa, t, h), pt(Fb, t, h), pt(Fb, t, -0.08), Fa.Ac, Fb.Ac, c0, c1, c2, c3);
          quadC(pt(Fa, -t, -0.08), pt(Fa, -t, h), pt(Fb, -t, h), pt(Fb, -t, -0.08), neg(Fa.Ac), neg(Fb.Ac), c0, c1, c2, c3);
          const ct = pc(BT.BOARD, boardP, sa, h), cu = pc(BT.BOARD, boardP, sb, h);
          quadC(pt(Fa, -t, h), pt(Fa, t, h), pt(Fb, t, h), pt(Fb, -t, h), Fa.U, Fb.U, ct, ct, cu, cu);
        } else if (sub === 3) {
          panel(Fa, Fb, sa, sb, 0.06, h, BT.PICKET, Math.max(1, Math.min(63, Math.round(h / 0.05))));
          longBox(Fa, Fb, -0.06, -0.022, 0.22, 0.29, C_WHITE);
          longBox(Fa, Fb, -0.06, -0.022, h - 0.25, h - 0.18, C_WHITE);
        } else if (sub === 4) {
          const nr = h <= 1 ? [0.45, 0.88] : [0.3, 0.6, 0.9];
          for (const c2 of nr) longBox(Fa, Fb, -0.05, 0.05, c2 * h - 0.045, c2 * h + 0.045, C_WOOD);
        } else if (sub === 5) {
          panel(Fa, Fb, sa, sb, 0.1, h - 0.035, BT.BARS, seed < 200 ? 0 : seed < 230 ? 1 : 2);
          longBox(Fa, Fb, -0.02, 0.02, h - 0.035, h, bcol);
          longBox(Fa, Fb, -0.02, 0.02, 0.07, 0.1, bcol);
        } else {
          for (const c2 of [0.45, 0.7, 0.95]) longBox(Fa, Fb, -6e-3, 6e-3, c2 * h - 6e-3, c2 * h + 6e-3, C_WIRE);
        }
      }
      const posts = [];
      for (let v = 0; v < n; v++) {
        let corner = v === 0 || v === n - 1;
        if (!corner) {
          const ax2 = f.bx[a0 + v] - f.bx[a0 + v - 1], ay = f.by[a0 + v] - f.by[a0 + v - 1], bx = f.bx[a0 + v + 1] - f.bx[a0 + v], by = f.by[a0 + v + 1] - f.by[a0 + v];
          const la = Math.hypot(ax2, ay), lb = Math.hypot(bx, by);
          corner = la > 1e-6 && lb > 1e-6 && (ax2 * bx + ay * by) / (la * lb) < 0.966;
        }
        if (corner) posts.push(cum[v]);
      }
      const gap = fd.gap;
      for (let m = 1; m * gap < L2 - 0.4 * gap; m++) {
        const sp = m * gap;
        let near = false;
        for (const q of posts) if (Math.abs(q - sp) < 0.4 * gap) {
          near = true;
          break;
        }
        if (!near) posts.push(sp);
      }
      const pcol = fd.col || bcol, pw = fd.pw, ptop = h + fd.top, pa = -fd.back;
      for (const sp of posts) {
        let v = 0;
        while (v < n - 2 && cum[v + 1] < sp) v++;
        const sl = cum[v + 1] - cum[v], t = sl > 1e-9 ? Math.min(1, Math.max(0, (sp - cum[v]) / sl)) : 0;
        const x = f.bx[a0 + v] + (f.bx[a0 + v + 1] - f.bx[a0 + v]) * t, y = f.by[a0 + v] + (f.by[a0 + v + 1] - f.by[a0 + v]) * t;
        if (!inTile(x, y)) continue;
        barPoint(world2, reg.x0 + x, reg.y0 + y, tmp2);
        if (!tmp2.ok) continue;
        const tx = (f.bx[a0 + v + 1] - f.bx[a0 + v]) / (sl || 1), ty = (f.by[a0 + v + 1] - f.by[a0 + v]) / (sl || 1);
        const Fr = frame2(reg.x0 + x, reg.y0 + y, tmp2.z, tx, ty, 1);
        const c2 = (aa, bb, tt) => {
          const p = pt(Fr, pa + aa, bb);
          p[0] += Fr.T[0] * tt;
          p[1] += Fr.T[1] * tt;
          p[2] += Fr.T[2] * tt;
          return p;
        };
        const mA = neg(Fr.Ac), mT = neg(Fr.T);
        quadC(c2(pw, -0.3, -pw), c2(pw, ptop, -pw), c2(pw, ptop, pw), c2(pw, -0.3, pw), Fr.Ac, Fr.Ac, pcol, pcol, pcol, pcol);
        quadC(c2(-pw, -0.3, -pw), c2(-pw, ptop, -pw), c2(-pw, ptop, pw), c2(-pw, -0.3, pw), mA, mA, pcol, pcol, pcol, pcol);
        quadC(c2(-pw, -0.3, pw), c2(pw, -0.3, pw), c2(pw, ptop, pw), c2(-pw, ptop, pw), Fr.T, Fr.T, pcol, pcol, pcol, pcol);
        quadC(c2(-pw, -0.3, -pw), c2(pw, -0.3, -pw), c2(pw, ptop, -pw), c2(-pw, ptop, -pw), mT, mT, pcol, pcol, pcol, pcol);
        quadC(c2(-pw, ptop, -pw), c2(pw, ptop, -pw), c2(pw, ptop, pw), c2(-pw, ptop, pw), Fr.U, Fr.U, pcol, pcol, pcol, pcol);
      }
    }
  }

  // src/islands.js
  var KERB_H = 0.15;
  var APRON_H = 0.06;
  var TOP_W = 0.15;
  var BANK_W = 1;
  var STEP = 1.5;
  var COL = {
    kerb: [0.25, 0.245, 0.24],
    conc: [0.27, 0.262, 0.248],
    apron: [0.3, 0.276, 0.255],
    grass: [0.075, 0.14, 0.035],
    paint: [0.78, 0.78, 0.74]
  };
  var ISL = [];
  var YLD = [];
  function setRoundabouts(j) {
    ISL = [];
    YLD = [];
    for (const r of j && j.isl || []) {
      const P2 = [[r[3], r[4]]];
      let x = Math.round(r[3] * 100), y = Math.round(r[4] * 100);
      for (let i = 5; i + 1 < r.length && typeof r[i] === "number"; i += 2) {
        x += r[i];
        y += r[i + 1];
        P2.push([x / 100, y / 100]);
      }
      const last = r[r.length - 1];
      let col = last && typeof last === "object" && !Array.isArray(last) && last.c ? last.c : null;
      if (col) {
        const m = (col[0] + col[1] + col[2]) / 3;
        col = col.map((v) => m * Math.min(1.18, Math.max(0.85, v / m)));
      }
      if (P2.length < 3) continue;
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, cx = 0, cy = 0;
      for (const [px, py] of P2) {
        x0 = Math.min(x0, px);
        x1 = Math.max(x1, px);
        y0 = Math.min(y0, py);
        y1 = Math.max(y1, py);
        cx += px;
        cy += py;
      }
      const Pd = clean(r[0] !== 2 ? hullIfRound(P2) : P2, 0.5);
      ISL.push({ kind: r[0], apron: r[1] / 10, surf: r[2], col, P: Pd, box: [x0, y0, x1, y1], cx: cx / P2.length, cy: cy / P2.length });
    }
    for (const y of j && j.yld || []) YLD.push(y);
  }
  function inIsland(x, y) {
    for (const I of ISL) {
      if (x < I.box[0] || x > I.box[2] || y < I.box[1] || y > I.box[3]) continue;
      let c2 = false;
      const P2 = I.P;
      for (let i = 0, j = P2.length - 1; i < P2.length; j = i++) {
        const [xi, yi] = P2[i], [xj, yj] = P2[j];
        if (yi > y !== yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c2 = !c2;
      }
      if (c2) return true;
    }
    return false;
  }
  var polyArea2 = (P2) => {
    let s2 = 0;
    for (let i = 0, j = P2.length - 1; i < P2.length; j = i++) s2 += (P2[j][0] - P2[i][0]) * (P2[j][1] + P2[i][1]);
    return s2 / 2;
  };
  function clean(P2, d) {
    const out = [P2[0]];
    for (let i = 1; i < P2.length; i++) {
      const q = out[out.length - 1];
      if (Math.hypot(P2[i][0] - q[0], P2[i][1] - q[1]) >= d) out.push(P2[i]);
    }
    while (out.length > 3 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < d) out.pop();
    return out.length >= 3 ? out : P2;
  }
  function convex(P2) {
    for (let i = 0; i < P2.length; i++) {
      const a = P2[i], b = P2[(i + 1) % P2.length], c2 = P2[(i + 2) % P2.length];
      if ((b[0] - a[0]) * (c2[1] - b[1]) - (b[1] - a[1]) * (c2[0] - b[0]) < -1e-9) return false;
    }
    return true;
  }
  function hullIfRound(P2) {
    const Q = P2.map((p) => p.slice()).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = [];
    for (const p of Q) {
      while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop();
      lo.push(p);
    }
    for (let i = Q.length - 1; i >= 0; i--) {
      const p = Q[i];
      while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop();
      up.push(p);
    }
    const H = lo.slice(0, -1).concat(up.slice(0, -1));
    return H.length >= 3 && polyArea2(H) <= polyArea2(P2) * 1.04 ? H : P2;
  }
  function inset(P2, d) {
    const n = P2.length, out = [];
    for (let i = 0; i < n; i++) {
      const a = P2[(i + n - 1) % n], b = P2[i], c2 = P2[(i + 1) % n];
      let ux = b[0] - a[0], uy = b[1] - a[1], vx = c2[0] - b[0], vy = c2[1] - b[1];
      const ul = Math.hypot(ux, uy) || 1, vl = Math.hypot(vx, vy) || 1;
      ux /= ul;
      uy /= ul;
      vx /= vl;
      vy /= vl;
      let nx = -uy - vy, ny = ux + vx;
      const nl = Math.hypot(nx, ny);
      if (nl < 1e-6) {
        nx = -uy;
        ny = ux;
      } else {
        nx /= nl;
        ny /= nl;
      }
      const cosh = Math.max(0.5, nx * -uy + ny * ux);
      out.push([b[0] + nx * d / cosh, b[1] + ny * d / cosh]);
    }
    return out;
  }
  function earcut(P2) {
    const idx = P2.map((_, i) => i), tris = [];
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const inTri = (p, a, b, c2) => cross(a, b, p) >= 0 && cross(b, c2, p) >= 0 && cross(c2, a, p) >= 0;
    let guard = 0;
    while (idx.length > 3 && guard++ < 1e4) {
      let cut = false;
      for (let k = 0; k < idx.length; k++) {
        const i0 = idx[(k + idx.length - 1) % idx.length], i1 = idx[k], i2 = idx[(k + 1) % idx.length];
        const a = P2[i0], b = P2[i1], c2 = P2[i2];
        if (cross(a, b, c2) <= 1e-9) continue;
        let ok = true;
        for (const j of idx) {
          if (j === i0 || j === i1 || j === i2) continue;
          if (inTri(P2[j], a, b, c2)) {
            ok = false;
            break;
          }
        }
        if (!ok) continue;
        tris.push([i0, i1, i2]);
        idx.splice(k, 1);
        cut = true;
        break;
      }
      if (!cut) break;
    }
    if (idx.length === 3) tris.push([idx[0], idx[1], idx[2]]);
    return tris;
  }
  function islandTris(world2, mx0, my0, s2, cx, cy, cz, lc) {
    if (!ISL.length && !YLD.length) return new Float32Array(0);
    const out = [], p32 = new Float64Array(3), u3 = new Float64Array(3), A3 = new Float64Array(3);
    const hc = /* @__PURE__ */ new Map();
    const ground = (x, y) => {
      const key2 = Math.round(x * 20) * 1e7 + Math.round(y * 20);
      let h = hc.get(key2);
      if (h === void 0) {
        h = world2.groundH(x, y, true);
        hc.set(key2, h);
      }
      return h;
    };
    const inTile = (x, y) => x >= mx0 && x < mx0 + s2 && y >= my0 && y < my0 + s2;
    const tri4 = (a, b, c2, col, want) => {
      const P2 = [a, b, c2].map(([x, y, h]) => {
        cyl(x, y, h, p32);
        return [p32[0] - cx, p32[1] - cy, p32[2] - cz];
      });
      let nx, ny, nz;
      if (want) [nx, ny, nz] = want;
      else {
        const [x, y, h] = a;
        cyl(x, y, h, p32);
        cyl(x, y, h + 1, u3);
        nx = u3[0] - p32[0];
        ny = u3[1] - p32[1];
        nz = u3[2] - p32[2];
      }
      const e1 = [P2[1][0] - P2[0][0], P2[1][1] - P2[0][1], P2[1][2] - P2[0][2]], e2 = [P2[2][0] - P2[0][0], P2[2][1] - P2[0][1], P2[2][2] - P2[0][2]];
      const fx = e1[1] * e2[2] - e1[2] * e2[1], fy = e1[2] * e2[0] - e1[0] * e2[2], fz = e1[0] * e2[1] - e1[1] * e2[0];
      const order = fx * nx + fy * ny + fz * nz >= 0 ? [0, 1, 2] : [0, 2, 1];
      for (const i of order) out.push(P2[i][0], P2[i][1], P2[i][2], nx, ny, nz, col[0], col[1], col[2]);
    };
    const flat2 = (a, b, c2, col, h, depth2 = 0) => {
      const lab = Math.hypot(a[0] - b[0], a[1] - b[1]), lbc = Math.hypot(b[0] - c2[0], b[1] - c2[1]), lca = Math.hypot(c2[0] - a[0], c2[1] - a[1]);
      const l = Math.max(lab, lbc, lca);
      if (l > 3 && depth2 < 12) {
        const m = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
        if (l === lab) {
          const ab = m(a, b);
          flat2(a, ab, c2, col, h, depth2 + 1);
          flat2(ab, b, c2, col, h, depth2 + 1);
        } else if (l === lbc) {
          const bc = m(b, c2);
          flat2(a, b, bc, col, h, depth2 + 1);
          flat2(a, bc, c2, col, h, depth2 + 1);
        } else {
          const ca = m(c2, a);
          flat2(a, b, ca, col, h, depth2 + 1);
          flat2(ca, b, c2, col, h, depth2 + 1);
        }
        return;
      }
      tri4([a[0], a[1], h(a[0], a[1])], [b[0], b[1], h(b[0], b[1])], [c2[0], c2[1], h(c2[0], c2[1])], col);
    };
    const band = (a0, a1, b0, b1, ha, hb, col) => {
      const A0 = [a0[0], a0[1], ground(a0[0], a0[1]) + ha], A1 = [a1[0], a1[1], ground(a1[0], a1[1]) + ha];
      const B0 = [b0[0], b0[1], ground(b0[0], b0[1]) + hb], B1 = [b1[0], b1[1], ground(b1[0], b1[1]) + hb];
      tri4(A0, A1, B1, col);
      tri4(A0, B1, B0, col);
    };
    const face = (a, b, h0, h12, col) => {
      const L2 = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L2 < 0.01) return;
      const wx = (b[1] - a[1]) / L2, wy = -(b[0] - a[0]) / L2;
      const g0 = ground(a[0], a[1]), g1 = ground(b[0], b[1]);
      cyl((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (g0 + g1) / 2, p32);
      cyl((a[0] + b[0]) / 2 + wx, (a[1] + b[1]) / 2 + wy, (g0 + g1) / 2, A3);
      const want = [A3[0] - p32[0], A3[1] - p32[1], A3[2] - p32[2]];
      tri4([a[0], a[1], g0 + h12], [b[0], b[1], g1 + h0], [b[0], b[1], g1 + h12], col, want);
      tri4([a[0], a[1], g0 + h12], [a[0], a[1], g0 + h0], [b[0], b[1], g1 + h0], col, want);
    };
    const lerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    for (const I of ISL) {
      if (I.box[2] < mx0 - 1 || I.box[0] > mx0 + s2 + 1 || I.box[3] < my0 - 1 || I.box[1] > my0 + s2 + 1) continue;
      const P2 = I.P, n = P2.length;
      if (I.kind === 1 && I.grassTop === void 0 && lc) {
        let nP = 0, nK = 0;
        for (let q = 0; q < 24; q++) {
          const t = (q + 0.5) / 24, a = P2[Math.floor(t * n)], f = 0.25 + 0.5 * (q * 7 % 24) / 24;
          const v = lc(I.cx + (a[0] - I.cx) * f, I.cy + (a[1] - I.cy) * f);
          if (v < 0) continue;
          nK++;
          if (v === 1 || v === 14) nP++;
        }
        if (nK >= 12) I.grassTop = nP >= nK / 2;
      }
      const flatTop = I.kind !== 1 || I.grassTop === true;
      const base = I.kind === 1 && I.apron > 0 ? APRON_H : 0;
      const Q = I.kind === 1 && I.apron > 0 ? inset(P2, I.apron) : P2;
      const T1 = inset(Q, TOP_W), T2 = I.kind === 1 ? inset(Q, TOP_W + BANK_W) : null;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const L2 = Math.hypot(P2[j][0] - P2[i][0], P2[j][1] - P2[i][1]), m = Math.max(1, Math.ceil(L2 / STEP));
        for (let k = 0; k < m; k++) {
          const t0 = k / m, t1 = (k + 1) / m;
          const a = lerp(P2[i], P2[j], t0), b = lerp(P2[i], P2[j], t1);
          if (!inTile((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) continue;
          const qa = lerp(Q[i], Q[j], t0), qb = lerp(Q[i], Q[j], t1);
          if (base > 0) {
            face(a, b, -0.03, base, COL.kerb);
            band(a, b, qa, qb, base, base, I.col || COL.apron);
            face(qa, qb, base, base + KERB_H, COL.kerb);
          } else face(a, b, -0.03, KERB_H, COL.kerb);
          const top = base + KERB_H;
          const ta = lerp(T1[i], T1[j], t0), tb = lerp(T1[i], T1[j], t1);
          band(qa, qb, ta, tb, top, top, COL.kerb);
          if (T2 && !flatTop) {
            const ua = lerp(T2[i], T2[j], t0), ub = lerp(T2[i], T2[j], t1);
            band(ta, tb, ua, ub, top, -0.05, COL.grass);
          }
        }
      }
      if (flatTop && inTile(I.cx, I.cy)) {
        const col = I.kind !== 1 && I.surf ? I.col || COL.conc : COL.grass;
        const h = (x, y) => ground(x, y) + base + KERB_H;
        let tris = convex(T1) ? null : earcut(T1);
        if (!tris || tris.length < T1.length - 2) {
          let mx = 0, my = 0;
          for (const p of T1) {
            mx += p[0];
            my += p[1];
          }
          const M2 = [mx / T1.length, my / T1.length];
          for (let i = 0; i < T1.length; i++) flat2(M2, T1[i], T1[(i + 1) % T1.length], col, h);
        } else for (const [i0, i1, i2] of tris) flat2(T1[i0], T1[i1], T1[i2], col, h);
      }
    }
    for (const [x, y, ux, uy, from, to] of YLD) {
      if (!inTile(x, y)) continue;
      const zD = deckOwner(world2, x, y);
      if (zD === null) {
        world2.groundH(x, y, true);
        if (world2.g.water) continue;
      }
      const h = (px, py) => surfaceH(world2, px, py, zD) + 0.017;
      const nx = uy, ny = -ux, B = 0.5, G = 0.25, Hh = 0.75;
      const k = Math.max(1, Math.floor((to - from + G) / (B + G)));
      const t0 = (from + to) / 2 - (k * (B + G) - G) / 2;
      for (let q = 0; q < k; q++) {
        const ta = t0 + q * (B + G), tb = ta + B, tm = (ta + tb) / 2;
        const a = [x + nx * ta, y + ny * ta], b = [x + nx * tb, y + ny * tb], c2 = [x + nx * tm - ux * Hh, y + ny * tm - uy * Hh];
        tri4([a[0], a[1], h(a[0], a[1])], [b[0], b[1], h(b[0], b[1])], [c2[0], c2[1], h(c2[0], c2[1])], COL.paint);
      }
    }
    return new Float32Array(out);
  }

  // src/kerbs.js
  var CURB = 0.15;
  var KERB_W = 0.17;
  var BACK = 1;
  var R2 = 1;
  var RC = 4;
  var CROSSING2 = 3;
  var COL2 = {
    kerb: [0.25, 0.245, 0.24],
    walk: [0.27, 0.262, 0.248],
    grass: [0.075, 0.14, 0.035],
    face: [0.235, 0.23, 0.226],
    asph: [0.118, 0.115, 0.112]
  };
  function walkConc(world2, x, y) {
    const t1 = Math.min(1, Math.max(0, (world2.coreAt(x, y) - 0.5) / 0.2)), t2 = Math.min(1, Math.max(0, (world2.coverBilinear(x, y, 0) - 0.86) / 0.06));
    return Math.max(t1 * t1 * (3 - 2 * t1), t2 * t2 * (3 - 2 * t2));
  }
  var _pe = {};
  function pavingEdge(world2, x, y) {
    return info(world2, x, y, _pe).ue;
  }
  function sidewalkAt(world2, x, y) {
    const o = info(world2, x, y, _pe);
    return !o.k ? -1 : o.w1 > KERB_W + 0.01 ? 1 : 0;
  }
  function walkBack(world2, x, y) {
    const o = info(world2, x, y, _pe);
    return o.k ? o.w1 : 0;
  }
  var _cx = {};
  function info(world2, x, y, o) {
    o.ue = 56;
    o.k = 0;
    o.w0 = 1.25;
    o.w1 = 2.8;
    o.s = 0;
    o.ri = -1;
    const e = world2.nearestRoad(x, y);
    if (!(e < 14)) return o;
    const nr = world2._nr, rg = nr.reg, ri = nr.road;
    o.s = nr.s;
    o.ri = ri + (rg.rx * 64 + rg.ry) * 1e6;
    if (rg.rCls[ri] >= 14 || rg.rFlags[ri] & 6) return o;
    const pw = paintHw(rg, ri, nr.s - rg.cum[rg.rStart[ri]]);
    const kd = roadKind(rg, ri), style = kd & 3;
    let ue = nr.d - pw;
    if (style === 1 || style === 2) {
      ue = Math.abs(nr.u - (nr.d - nr.hw)) < 1e-4 ? nr.d - pw : Math.min(nr.u, nr.d - pw);
      const cxr = e < 8 ? world2.crossingAt(x, y, _cx) : null;
      if (cxr && cxr.e > -12) {
        const r = Math.min(9, Math.max(4, 3 + 0.5 * Math.min(pw, cxr.hw))), a0 = nr.d - pw, b0 = -cxr.e;
        const ru = Math.max(r, Math.min(a0, b0)) - Math.hypot(Math.max(r - a0, 0), Math.max(r - b0, 0));
        if (ru < ue) ue = ru;
      }
    }
    o.ue = ue;
    if (pw < 2.4) return o;
    const S = sidesOf(rg, ri), k6 = kd >> 6 & 1;
    let kerb = k6, wft = 0;
    if (S) {
      kerb = S[2] >> (nr.side > 0 ? 0 : 1) & 1;
      wft = Math.min(nr.side > 0 ? S[0] : S[1], 31);
    }
    const cov = world2.coverAt(x, y, 0);
    if (!S && cov < 0.15) return o;
    o.k = kerb;
    const urban = smoothstep(0.62, 0.8, cov);
    o.w0 = 1.25 + (0.17 - 1.25) * urban;
    const walk = S ? wft > 0 : k6 === 1;
    o.w1 = !walk ? KERB_W : S ? o.w0 + wft * 0.3048 : 2.8 + 0.6 * urban;
    if (!walk) o.w0 = KERB_W;
    return o;
  }
  var kerbDebug = { V: null };
  function kerbTris(world2, mx0, my0, s2, cx, cy, cz, lc) {
    const reg = world2.regionAt(mx0 + s2 / 2, my0 + s2 / 2);
    if (!reg || !reg.nRoads) return new Float32Array(0);
    const NC = Math.round(s2 / RC) + 1, co = { ue: 0, k: 0, w0: 0, w1: 0 };
    const cue = new Float32Array(NC * NC), ck = new Uint8Array(NC * NC), cw = new Float32Array(NC * NC);
    let any = false;
    for (let j = 0; j < NC; j++) for (let i = 0; i < NC; i++) {
      info(world2, mx0 + i * RC, my0 + j * RC, co);
      cue[j * NC + i] = co.ue;
      ck[j * NC + i] = co.k;
      cw[j * NC + i] = co.w1;
      if (co.k) any = true;
    }
    if (!any) return new Float32Array(0);
    const N = Math.round(s2 / R2) + 1, F = Math.round(RC / R2);
    const active = new Uint8Array((NC - 1) * (NC - 1));
    for (let j = 0; j < NC - 1; j++) for (let i = 0; i < NC - 1; i++) {
      let k = 0, lo = 1e9, hi = -1e9, wmax = 0;
      for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const q = (j + b) * NC + i + a;
        k |= ck[q];
        lo = Math.min(lo, cue[q]);
        hi = Math.max(hi, cue[q]);
        wmax = Math.max(wmax, cw[q]);
      }
      if (k && lo < wmax + BACK + RC && hi > -RC) active[j * (NC - 1) + i] = 1;
    }
    const V2 = /* @__PURE__ */ new Map();
    kerbDebug.V = V2;
    const vert = (i, j) => {
      const key2 = j * N + i;
      let v = V2.get(key2);
      if (v) return v;
      const x = mx0 + i * R2, y = my0 + j * R2;
      info(world2, x, y, co);
      v = { x, y, ue: co.ue, k: co.k, w0: co.w0, w1: co.w1, i, j, drive: -1, veg: -1, s: co.s, ri: co.ri };
      if (reg.streets && streetsCovered(reg.streets, x - reg.x0, y - reg.y0)) v.k = 0;
      else if (v.k && v.ue > -2 && v.ue < 6 && inIsland(x, y)) v.k = 0;
      V2.set(key2, v);
      return v;
    };
    const X = [];
    const f = reg.feat;
    if (f) for (let q = 0; q < f.nP; q++) {
      if (f.kind[q] !== CROSSING2) continue;
      const x = reg.x0 + f.px[q], y = reg.y0 + f.py[q];
      if (x < mx0 - 25 || x > mx0 + s2 + 25 || y < my0 - 25 || y > my0 + s2 + 25) continue;
      let t = null;
      for (let a = f.first[q], e = a + f.napp[q]; a < e; a++) if (!f.apFoot[a]) {
        t = f.apH[a];
        break;
      }
      if (t !== null) X.push([x, y, Math.cos(t), Math.sin(t)]);
    }
    const B = [];
    if (reg.nBld) {
      const cs = 368;
      for (let cj = Math.floor((my0 - 10 - reg.y0) / cs); cj <= Math.floor((my0 + s2 + 10 - reg.y0) / cs); cj++)
        for (let ci = Math.floor((mx0 - 10 - reg.x0) / cs); ci <= Math.floor((mx0 + s2 + 10 - reg.x0) / cs); ci++) {
          const d = cellBuildings(reg, ci, cj);
          if (!d) continue;
          for (let k = 0; k < d.length; k += 16) {
            if (d[k] < mx0 - 30 || d[k] > mx0 + s2 + 30 || d[k + 1] < my0 - 30 || d[k + 1] > my0 + s2 + 30) continue;
            B.push([d[k], d[k + 1], d[k + 2] / 2 + 0.5, d[k + 3] / 2 + 0.5, Math.cos(d[k + 4]), Math.sin(d[k + 4])]);
          }
        }
    }
    const inBuilding = (x, y) => {
      for (const [bx, by, hw, hd, c2, sn] of B) {
        const dx = x - bx, dy = y - by;
        if (Math.abs(dx) > 40 || Math.abs(dy) > 40) continue;
        if (Math.abs(dx * c2 + dy * sn) <= hw && Math.abs(-dx * sn + dy * c2) <= hd) return true;
      }
      return false;
    };
    const rise = (v, x, y, ue) => {
      let r = 1;
      for (const [px, py, dx, dy] of X) {
        const ax2 = x - px, ay = y - py;
        if (Math.abs(ax2) > 30 || Math.abs(ay) > 30) continue;
        const along2 = Math.abs(ax2 * dx + ay * dy);
        if (along2 >= 2.45) continue;
        r = Math.min(r, Math.max(along2 < 1.65 ? 0 : smoothstep(1.65, 2.45, along2), smoothstep(0, 1.8, ue)));
      }
      if (v.drive > 0) r = Math.min(r, smoothstep(0, Math.max(v.w0, 1.2), ue));
      return r;
    };
    const out = [], p32 = new Float64Array(3), u3 = new Float64Array(3), A3 = new Float64Array(3);
    const hc = /* @__PURE__ */ new Map();
    const ground = (x, y) => {
      const key2 = Math.round(x * 20) * 1e7 + Math.round(y * 20);
      let h = hc.get(key2);
      if (h === void 0) {
        h = world2.groundH(x, y, true);
        hc.set(key2, h);
      }
      return h;
    };
    const tri4 = (a, b, c2, col, want, wk) => {
      const P2 = [a, b, c2].map(([x, y, h]) => {
        cyl(x, y, h, p32);
        return [p32[0] - cx, p32[1] - cy, p32[2] - cz];
      });
      let nx, ny, nz;
      if (want) [nx, ny, nz] = want;
      else {
        const [x, y, h] = a;
        cyl(x, y, h, p32);
        cyl(x, y, h + 1, u3);
        nx = u3[0] - p32[0];
        ny = u3[1] - p32[1];
        nz = u3[2] - p32[2];
      }
      const e1 = [P2[1][0] - P2[0][0], P2[1][1] - P2[0][1], P2[1][2] - P2[0][2]], e2 = [P2[2][0] - P2[0][0], P2[2][1] - P2[0][1], P2[2][2] - P2[0][2]];
      const fx = e1[1] * e2[2] - e1[2] * e2[1], fy = e1[2] * e2[0] - e1[0] * e2[2], fz = e1[0] * e2[1] - e1[1] * e2[0];
      const order = fx * nx + fy * ny + fz * nz >= 0 ? [0, 1, 2] : [0, 2, 1];
      const per = Array.isArray(col[0]);
      for (const i of order) {
        const c3 = per ? col[i] : col, w = wk[i];
        out.push(P2[i][0], P2[i][1], P2[i][2], nx, ny, nz, c3[0], c3[1], c3[2], w[0], w[1], w[2], w[3]);
      }
    };
    const away = (v) => {
      const n = (vi, vj) => V2.get(vj * N + vi);
      const l = n(v.i - 1, v.j) || v, r = n(v.i + 1, v.j) || v, d = n(v.i, v.j - 1) || v, u = n(v.i, v.j + 1) || v;
      const gx = r.ue - l.ue, gy = u.ue - d.ue, gl = Math.hypot(gx, gy);
      return gl < 1e-3 ? null : [gx / gl, gy / gl];
    };
    const vegAt = (v) => {
      if (v.veg >= 0) return v.veg;
      v.veg = 0;
      if (!lc || v.w0 <= KERB_W + 0.05) return 0;
      const g = away(v);
      if (!g) return 0;
      const t = (KERB_W + v.w0) / 2 - v.ue, c2 = lc(v.x + g[0] * t, v.y + g[1] * t);
      v.veg = c2 >= 2 && c2 !== 14 && c2 !== 15 ? 1 : 0;
      return v.veg;
    };
    const driveAt = (v) => {
      if (v.drive >= 0) return v.drive;
      v.drive = 0;
      if (!lc || v.ue < -0.5 || v.ue > v.w1 + BACK) return 0;
      const g = away(v);
      if (!g) return 0;
      const [gx, gy] = g;
      for (const back of [1, 2.5, 6]) {
        const t2 = v.w1 - v.ue + back, x = v.x + gx * t2, y = v.y + gy * t2;
        if (lc(x, y) !== 1 || inBuilding(x, y)) return 0;
      }
      const t = v.w1 - v.ue + 1.75;
      let sides = 0;
      for (const o of [-5, 5]) if (lc(v.x + gx * t - gy * o, v.y + gy * t + gx * o) === 1) sides++;
      if (sides === 2) return 0;
      v.drive = 1;
      return 1;
    };
    const gOf = (v, k) => k === 0 ? v.ue : k === 1 ? v.ue - KERB_W : k === 2 ? v.ue - v.w0 : v.ue - v.w1;
    const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, ue: a.ue + (b.ue - a.ue) * t, w0: a.w0 + (b.w0 - a.w0) * t, w1: a.w1 + (b.w1 - a.w1) * t, veg: a.veg + (b.veg - a.veg) * t, s: a.s + (b.s - a.s) * t });
    const half2 = (Q, k, above) => {
      const R22 = [];
      for (let i = 0; i < Q.length; i++) {
        const a = Q[i], b = Q[(i + 1) % Q.length], ga = gOf(a, k), gb2 = gOf(b, k), ia = above ? ga >= 0 : ga <= 0, ib = above ? gb2 >= 0 : gb2 <= 0;
        if (ia) R22.push(a);
        if (ia !== ib) R22.push(lerp(a, b, ga / (ga - gb2)));
      }
      return R22;
    };
    const clip2 = (P2, lo, hi) => {
      const Q = half2(P2, lo, true);
      return Q.length < 3 ? Q : half2(Q, hi, false);
    };
    const faceAt = (P2, k, vv, toward) => {
      const Z = [];
      for (let i = 0; i < 3; i++) {
        const p = P2[i], q = P2[(i + 1) % 3], gp = gOf(p, k), gq = gOf(q, k);
        if (gp < 0 !== gq < 0) Z.push(lerp(p, q, gp / (gp - gq)));
      }
      if (Z.length !== 2) return;
      const [s0, s1] = Z;
      const h0 = CURB * rise(vv, s0.x, s0.y, s0.ue), h12 = CURB * rise(vv, s1.x, s1.y, s1.ue);
      if (h0 < 5e-3 && h12 < 5e-3) return;
      const [a, b, c2] = P2, ga = gOf(a, k), gb2 = gOf(b, k), gc = gOf(c2, k);
      const gx = (gb2 - ga) * (c2.y - a.y) - (gc - ga) * (b.y - a.y), gy = (gc - ga) * (b.x - a.x) - (gb2 - ga) * (c2.x - a.x);
      const sgn = ((b.x - a.x) * (c2.y - a.y) - (b.y - a.y) * (c2.x - a.x) > 0 ? 1 : -1) * (toward ? -1 : 1);
      const gl = Math.hypot(gx, gy) || 1, wx = sgn * gx / gl, wy = sgn * gy / gl;
      const g0 = ground(s0.x, s0.y), g1 = ground(s1.x, s1.y);
      cyl((s0.x + s1.x) / 2, (s0.y + s1.y) / 2, (g0 + g1) / 2, p32);
      cyl((s0.x + s1.x) / 2 + wx, (s0.y + s1.y) / 2 + wy, (g0 + g1) / 2, A3);
      const want = [A3[0] - p32[0], A3[1] - p32[1], A3[2] - p32[2]];
      const band = toward ? 3 : 4, ss = vv.sOK ? [s0.s, s1.s] : [-1e4, -1e4];
      const W0 = [ss[0], h0, 1, band], W0b = [ss[0], 0, 1, band], W1 = [ss[1], h12, 1, band], W1b = [ss[1], 0, 1, band];
      tri4([s0.x, s0.y, g0 + h0], [s1.x, s1.y, g1 - 0.03], [s1.x, s1.y, g1 + h12], COL2.face, want, [W0, W1b, W1]);
      tri4([s0.x, s0.y, g0 + h0], [s0.x, s0.y, g0 - 0.03], [s1.x, s1.y, g1 - 0.03], COL2.face, want, [W0, W0b, W1b]);
    };
    const triangle = (a, b, c2) => {
      const own = [a, b, c2].reduce((p, q) => q.ue < p.ue ? q : p);
      if (!own.k) return;
      if (gOf(a, 3) > 0 && gOf(b, 3) > 0 && gOf(c2, 3) > 0) return;
      if (a.ue < 0 && b.ue < 0 && c2.ue < 0) return;
      for (const p of [a, b, c2]) {
        if (p.k) driveAt(p);
        vegAt(p);
      }
      const vv = { w0: own.w0, w1: own.w1, drive: [a, b, c2].some((p) => p.drive === 1) ? 1 : 0, sOK: a.ri >= 0 && a.ri === b.ri && b.ri === c2.ri };
      const P2 = [a, b, c2];
      const wc = walkConc(world2, own.x, own.y), walk = [0, 1, 2].map((k) => COL2.asph[k] + (COL2.walk[k] - COL2.asph[k]) * wc);
      for (const [lo, hi, col0] of [[0, 1, COL2.kerb], [1, 2, "strip"], [2, 3, walk]]) {
        const Q = clip2(P2, lo, hi);
        if (Q.length < 3) continue;
        const H = Q.map((q) => [q.x, q.y, ground(q.x, q.y) + CURB * rise(vv, q.x, q.y, q.ue)]);
        const C2 = col0 === "strip" ? Q.map((q) => {
          const f2 = smoothstep(0.25, 0.75, Math.max(0, Math.min(1, q.veg)));
          return [0, 1, 2].map((k) => walk[k] + (COL2.grass[k] - walk[k]) * f2);
        }) : null;
        const Wk = Q.map((q) => [vv.sOK ? q.s : -1e4, lo === 0 ? q.ue : lo === 1 ? q.ue - KERB_W : q.ue - q.w0, lo === 2 ? q.w1 - q.w0 : 1, lo]);
        for (let i = 1; i + 1 < H.length; i++) tri4(H[0], H[i], H[i + 1], C2 ? [C2[0], C2[i], C2[i + 1]] : col0, void 0, [Wk[0], Wk[i], Wk[i + 1]]);
      }
      faceAt(P2, 0, vv, true);
      faceAt(P2, 3, vv, false);
    };
    for (let cj = 0; cj < NC - 1; cj++) for (let ci = 0; ci < NC - 1; ci++) {
      if (!active[cj * (NC - 1) + ci]) continue;
      for (let b = 0; b < F; b++) for (let a = 0; a < F; a++) {
        const i = ci * F + a, j = cj * F + b;
        if (i >= N - 1 || j >= N - 1) continue;
        const v00 = vert(i, j), v10 = vert(i + 1, j), v01 = vert(i, j + 1), v11 = vert(i + 1, j + 1);
        triangle(v00, v10, v11);
        triangle(v00, v11, v01);
      }
    }
    return new Float32Array(out);
  }

  // src/street.js
  var POLE_GAP = 42;
  var SLOT = 6.4;
  var WIRES = [[-1.05, 8.66, 0.75], [0, 10.12, 0.7], [1.05, 8.66, 0.75], [-0.2, 7.35, 0.85], [0.16, 6.4, 0.95], [0.1, 5.85, 1.05]];
  var DROP_CLS = /* @__PURE__ */ new Set([CLS.HOUSE, CLS.CAPE, CLS.RANCH, CLS.TRIPLE, CLS.ROW, CLS.MULTI]);
  var P = { x: 0, y: 0, z: 0, tx: 1, ty: 0 };
  function roadBoxes(reg) {
    if (reg.rBox) return reg.rBox;
    const b = reg.rBox = new Float32Array(reg.nRoads * 4);
    for (let i = 0; i < reg.nRoads; i++) {
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (let q = reg.rStart[i], e = q + reg.rCount[i]; q < e; q++) {
        const x = reg.px[q], y = reg.py[q];
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
      b[i * 4] = x0;
      b[i * 4 + 1] = y0;
      b[i * 4 + 2] = x1;
      b[i * 4 + 3] = y1;
    }
    return b;
  }
  function pointAt(reg, ri, s2) {
    const cum = reg.cum, px = reg.px, py = reg.py;
    let lo = reg.rStart[ri], hi = lo + reg.rCount[ri] - 1;
    while (hi - lo > 1) {
      const mid = lo + hi >> 1;
      if (cum[mid] <= s2) lo = mid;
      else hi = mid;
    }
    const len = cum[hi] - cum[lo], t = len > 0 ? clamp2((s2 - cum[lo]) / len, 0, 1) : 0;
    const dx = px[hi] - px[lo], dy = py[hi] - py[lo], l2 = Math.hypot(dx, dy) || 1;
    P.x = px[lo] + dx * t;
    P.y = py[lo] + dy * t;
    P.z = reg.pz[lo] + (reg.pz[hi] - reg.pz[lo]) * t;
    P.tx = dx / l2;
    P.ty = dy / l2;
    return P;
  }
  var poleSide = (reg, ri) => reg.rName[ri] & 1 ? 1 : -1;
  var _lgP = {};
  var _shP = { r: 0, l: 0, b: 0 };
  function parkSides(reg, ri) {
    const cls = reg.rCls[ri], hw = reg.rHw[ri], fl = reg.rFlags[ri];
    if (!(cls >= 10 && cls <= 12 || cls === 4 || cls === 6 || cls === 8) || hw < 3.4 || fl & 14) return 0;
    let bits = (fl & 1 ? hw >= 3.5 : hw >= 4) ? 3 : poleSide(reg, ri) < 0 ? 1 : 2;
    const N = laneCounts(reg), st2 = N[ri * 4];
    if (st2 === 1 || st2 === 2) {
      const sh = shoulderOf(reg, ri, hw, _shP);
      const G = laneGeom(st2, N[ri * 4 + 1], N[ri * 4 + 2], N[ri * 4 + 3], hw, 0, 0, _lgP, sh.r, sh.l);
      const rR = st2 === 2 ? hw - (G.le + N[ri * 4 + 1] * G.w) : hw - (G.cR + N[ri * 4 + 1] * G.w);
      const rL = st2 === 2 ? hw + G.le : hw + (G.cL - N[ri * 4 + 2] * G.w);
      if (rR < 2) bits &= 2;
      if (rL < 2) bits &= 1;
    } else if (cls === 4) bits = 0;
    return bits;
  }
  var HOMES = [1.3, 1, 1, 3, 0, 0, 6, 2, 0.5, 1, 1, 8, 0, 2, 1.5, 2.5];
  var homesOf = (cls, area) => cls === 6 || cls === 11 ? Math.min(HOMES[cls] * area / 400, 14) : HOMES[cls] || 0;
  var parkShare = (D2, dev, cls) => {
    const p = D2 >= 34 ? 0.95 : D2 >= 18 ? 0.45 + 0.5 * (D2 - 18) / 16 : D2 >= 9 ? 0.06 + 0.39 * (D2 - 9) / 9 : 6e-3 * D2;
    return p * smoothstep(0.15, 0.5, dev) * (cls === 4 || cls === 6 || cls === 8 ? 0.85 : 1);
  };
  var CROSSING3 = 3;
  var HYDRANT2 = 12;
  var BUSSTOP2 = 13;
  var polesOn = (reg, ri) => {
    const c2 = reg.rCls[ri], f = reg.rFlags[ri];
    return c2 >= 4 && c2 < 14 && c2 !== 5 && c2 !== 7 && c2 !== 9 && !(f & 6);
  };
  function photographed(reg, ri, s2) {
    const mp = reg.feat && reg.feat.mp, iv = mp && mp.cov.get(ri);
    if (!iv) return false;
    for (let i = 0; i < iv.length; i += 2) if (s2 >= iv[i] && s2 <= iv[i + 1]) return true;
    return false;
  }
  function poleAt(world2, reg, ri, k, out) {
    return poleAtS(world2, reg, ri, k * POLE_GAP, poleSide(reg, ri), out);
  }
  function poleAtS(world2, reg, ri, s2, side, out) {
    const s0 = reg.cum[reg.rStart[ri]], s1 = reg.cum[reg.rStart[ri] + reg.rCount[ri] - 1];
    if (s2 < s0 + 4 || s2 > s1 - 4) return false;
    const p = pointAt(reg, ri, s2), off2 = (reg.rHw[ri] + 0.9) * side;
    out.mx = reg.x0 + p.x + p.ty * off2;
    out.my = reg.y0 + p.y - p.tx * off2;
    out.yaw = Math.atan2(-p.tx, p.ty) + (side < 0 ? Math.PI : 0);
    out.tx = p.tx;
    out.ty = p.ty;
    if (world2.sdfAt(out.mx, out.my) < 3) return false;
    if (world2.nearestRoad(out.mx, out.my) < 0.3) return false;
    out.h = world2.groundH(out.mx, out.my, true);
    if (world2.g.deck > -1e8 && world2.g.deck < out.h + 12) return false;
    return !world2.g.water;
  }
  function streetItems(world2, reg, kind, mx0, my0, s2, cx, cy, cz, lc) {
    const out = [];
    if (!reg || !reg.nRoads) return new Float32Array(0);
    const box2 = roadBoxes(reg), p32 = new Float64Array(3);
    const lx0 = mx0 - reg.x0, ly0 = my0 - reg.y0, pad = 60;
    const A = { mx: 0, my: 0, h: 0, yaw: 0, tx: 0, ty: 0 }, B = { mx: 0, my: 0, h: 0, yaw: 0, tx: 0, ty: 0 };
    const inTile = (mx, my) => mx >= mx0 && mx < mx0 + s2 && my >= my0 && my < my0 + s2;
    let H = null;
    const homes = () => {
      if (H) return H;
      H = [];
      if (!reg.nBld) return H;
      const cs = 368;
      for (let cj = Math.floor((my0 - 50 - reg.y0) / cs); cj <= Math.floor((my0 + s2 + 50 - reg.y0) / cs); cj++)
        for (let ci = Math.floor((mx0 - 50 - reg.x0) / cs); ci <= Math.floor((mx0 + s2 + 50 - reg.x0) / cs); ci++) {
          const d = cellBuildings(reg, ci, cj);
          if (!d) continue;
          for (let k = 0; k < d.length; k += 16) {
            if (d[k] < mx0 - 50 || d[k] > mx0 + s2 + 50 || d[k + 1] < my0 - 50 || d[k + 1] > my0 + s2 + 50) continue;
            if (!DROP_CLS.has(d[k + 6]) || d[k + 2] * d[k + 3] > 450) continue;
            H.push([d[k], d[k + 1], d[k + 2] / 2, d[k + 3] / 2, Math.cos(d[k + 4]), Math.sin(d[k + 4]), d[k + 5]]);
          }
        }
      return H;
    };
    let PN = null;
    const parkNear = () => {
      if (PN) return PN;
      const Bd = [], X = [];
      if (reg.nBld) {
        const cs = 368;
        for (let cj = Math.floor((my0 - 60 - reg.y0) / cs); cj <= Math.floor((my0 + s2 + 60 - reg.y0) / cs); cj++)
          for (let ci = Math.floor((mx0 - 60 - reg.x0) / cs); ci <= Math.floor((mx0 + s2 + 60 - reg.x0) / cs); ci++) {
            const d = cellBuildings(reg, ci, cj);
            if (!d) continue;
            for (let k = 0; k < d.length; k += 16) {
              if (d[k] < mx0 - 60 || d[k] > mx0 + s2 + 60 || d[k + 1] < my0 - 60 || d[k + 1] > my0 + s2 + 60 || d[k + 2] * d[k + 3] < 50) continue;
              Bd.push([d[k], d[k + 1], d[k + 2] / 2 + 0.3, d[k + 3] / 2 + 0.3, Math.cos(d[k + 4]), Math.sin(d[k + 4]), homesOf(d[k + 6], d[k + 2] * d[k + 3])]);
            }
          }
      }
      const f = reg.feat;
      if (f && f.nP) for (let i = 0; i < f.nP; i++) {
        const k = f.kind[i];
        if (k !== CROSSING3 && k !== HYDRANT2 && k !== BUSSTOP2) continue;
        const x = reg.x0 + f.px[i], y = reg.y0 + f.py[i];
        if (x < mx0 - 20 || x > mx0 + s2 + 20 || y < my0 - 20 || y > my0 + s2 + 20) continue;
        X.push([x, y, k === BUSSTOP2 ? 12 : k === HYDRANT2 ? 3.5 : 7]);
      }
      const inBld = (x, y) => {
        for (const [bx, by, hw, hd, c2, sn] of Bd) {
          const dx = x - bx, dy = y - by;
          if (Math.abs(dx) > 40 || Math.abs(dy) > 40) continue;
          if (Math.abs(dx * c2 + dy * sn) <= hw && Math.abs(-dx * sn + dy * c2) <= hd) return true;
        }
        return false;
      };
      PN = {
        count: (x, y) => {
          let n = 0;
          for (const b of Bd) if (Math.abs(b[0] - x) < 55 && Math.abs(b[1] - y) < 55 && Math.hypot(b[0] - x, b[1] - y) < 55) n += b[6];
          return n;
        },
        clear: (x, y) => X.some(([qx, qy, r]) => Math.abs(qx - x) < r && Math.abs(qy - y) < r && Math.hypot(qx - x, qy - y) < r),
        drive: (ex, ey, nx, ny, tx, ty) => {
          if (!lc) return false;
          const sw = sidewalkAt(world2, ex + nx * 0.3, ey + ny * 0.3), w1 = sw > 0 ? 3 : sw === 0 ? 0.17 : 0;
          for (const a of [0, -1.8, 1.8]) {
            let paved = 0;
            for (const back of [1, 2.5, 6]) {
              const t2 = w1 + back, x = ex + nx * t2 + tx * a, y = ey + ny * t2 + ty * a;
              if (lc(x, y) === 1 && !inBld(x, y)) paved++;
            }
            if (paved < 3) continue;
            const t = w1 + 1.75;
            let sides = 0;
            for (const o of [-5, 5]) if (lc(ex + nx * t + tx * (a + o), ey + ny * t + ty * (a + o)) === 1) sides++;
            if (sides < 2) return true;
          }
          return false;
        }
      };
      return PN;
    };
    for (let ri = 0; ri < reg.nRoads; ri++) {
      if (box2[ri * 4] > lx0 + s2 + pad || box2[ri * 4 + 2] < lx0 - pad || box2[ri * 4 + 1] > ly0 + s2 + pad || box2[ri * 4 + 3] < ly0 - pad) continue;
      const q0 = reg.rStart[ri], sA = reg.cum[q0], sB = reg.cum[q0 + reg.rCount[ri] - 1], hw = reg.rHw[ri], cls = reg.rCls[ri];
      if (kind === "poles" || kind === "wires") {
        if (!polesOn(reg, ri)) continue;
        for (let k = Math.ceil(sA / POLE_GAP); k * POLE_GAP <= sB; k++) {
          if (photographed(reg, ri, k * POLE_GAP)) continue;
          if (!poleAt(world2, reg, ri, k, A) || !inTile(A.mx, A.my) || cityPoles(reg, A.mx, A.my)) continue;
          if (kind === "poles") {
            cyl(A.mx, A.my, A.h, p32);
            out.push(p32[0] - cx, p32[1] - cy, p32[2] - cz, A.yaw, hash2(k * 7 + 3, reg.rName[ri] + 11));
          } else if (drops(world2, reg, ri, k * POLE_GAP, A, homes(), cx, cy, cz, p32, out), !photographed(reg, ri, (k + 1) * POLE_GAP) && poleAt(world2, reg, ri, k + 1, B) && !cityPoles(reg, B.mx, B.my)) {
            const span = Math.hypot(B.mx - A.mx, B.my - A.my);
            if (span > POLE_GAP * 1.6) continue;
            let clear = true;
            for (let j = 1; j < 6 && clear; j++) {
              world2.groundH(A.mx + (B.mx - A.mx) * j / 6, A.my + (B.my - A.my) * j / 6, true);
              if (world2.g.deck > -1e8 && world2.g.deck < A.h + 12) clear = false;
            }
            if (!clear) continue;
            for (const [lat, hgt, sag] of WIRES) {
              let px0 = 0, py0 = 0, pz0 = 0;
              for (let j = 0; j <= 6; j++) {
                const u = j / 6, lx = lat, mx = A.mx + (B.mx - A.mx) * u + (A.ty + (B.ty - A.ty) * u) * lx, my = A.my + (B.my - A.my) * u - (A.tx + (B.tx - A.tx) * u) * lx;
                cyl(mx, my, A.h + (B.h - A.h) * u + hgt - 4 * sag * u * (1 - u), p32);
                if (j > 0) out.push(px0, py0, pz0, p32[0] - cx, p32[1] - cy, p32[2] - cz);
                px0 = p32[0] - cx;
                py0 = p32[1] - cy;
                pz0 = p32[2] - cz;
              }
            }
          }
        }
      } else if (kind === "cars") {
        const sides = parkSides(reg, ri);
        if (!sides) continue;
        const near = parkNear();
        for (const side of [1, -1]) {
          if (!(sides & (side > 0 ? 1 : 2))) continue;
          for (let k = Math.ceil((sA + 11) / SLOT); k * SLOT <= sB - 11; k++) {
            const p = pointAt(reg, ri, k * SLOT), off2 = (hw - 0.55) * side;
            const mx = reg.x0 + p.x + p.ty * off2, my = reg.y0 + p.y - p.tx * off2;
            if (!inTile(mx, my)) continue;
            const dev = world2.coverBilinear(mx, my, 0);
            const want = parkShare(near.count(mx, my), dev, cls);
            if (hash2(k * 3 + (side > 0 ? 1 : 4), reg.rName[ri] * 5 + (side > 0 ? 7 : 2)) > want) continue;
            const tx = p.tx, ty = p.ty, pz = p.z;
            const far = (hw + 5) * side;
            if (world2.nearestRoad(reg.x0 + p.x + ty * far, reg.y0 + p.y - tx * far) < 2.5) continue;
            if (near.clear(mx, my)) continue;
            const pw = paintHw(reg, ri, k * SLOT - sA), ex = reg.x0 + p.x + ty * pw * side, ey = reg.y0 + p.y - tx * pw * side;
            if (near.drive(ex, ey, ty * side, -tx * side, tx, ty)) continue;
            const h = world2.groundH(mx, my, true);
            if (world2.g.water) continue;
            cyl(mx, my, h + 0.02, p32);
            out.push(p32[0] - cx, p32[1] - cy, p32[2] - cz, Math.atan2(-tx * side, ty * side), hash2(k + (side > 0 ? 31 : 57), reg.rName[ri] + k * 13));
          }
        }
      }
    }
    const st2 = kind === "cars" && reg.feat && reg.feat.st;
    if (st2) {
      const cells = /* @__PURE__ */ new Map(), cell2 = (ci, cj) => {
        const k = cj * 4096 + ci;
        if (!cells.has(k)) cells.set(k, cellBuildings(reg, ci, cj));
        return cells.get(k);
      };
      for (let i = 0; i < st2.n; i++) {
        const ux = Math.cos(st2.hd[i]), uy = Math.sin(st2.hd[i]), sd = st2.fl[i] & 1 ? 1 : -1, n = st2.cnt[i], pit = st2.pit[i];
        const nx = sd * uy, ny = -sd * ux, ml = pit * n / 2, L2 = st2.len[i];
        const mxl = reg.x0 + st2.x[i] + ux * ml + nx * (st2.off[i] + 2), myl = reg.y0 + st2.y[i] + uy * ml + ny * (st2.off[i] + 2);
        if (!inTile(mxl, myl) || L2 < 4.2 || pit < 2.2 || surveyPainted(reg, mxl - reg.x0, myl - reg.y0)) continue;
        const a60 = (st2.fl[i] & 2) !== 0, dx = a60 ? 0.5 * ux + 0.866 * nx : nx, dy = a60 ? 0.5 * uy + 0.866 * ny : ny;
        let homeA = 0, busyA = 0;
        if (reg.nBld) for (let cj = Math.floor((myl - 70 - reg.y0) / 368); cj <= Math.floor((myl + 70 - reg.y0) / 368); cj++)
          for (let ci = Math.floor((mxl - 70 - reg.x0) / 368); ci <= Math.floor((mxl + 70 - reg.x0) / 368); ci++) {
            const d = cell2(ci, cj);
            if (d) for (let k = 0; k < d.length; k += 16) {
              if (Math.hypot(d[k] - mxl, d[k + 1] - myl) > 70) continue;
              const a = d[k + 2] * d[k + 3] * Math.max(1, d[k + 9]), c2 = d[k + 6];
              if (c2 <= CLS.TRIPLE || c2 === CLS.APART || c2 === CLS.ROW || c2 === CLS.MULTI) homeA += a;
              else if (c2 !== CLS.GARAGE && c2 !== CLS.BARN && c2 !== CLS.CANOPY) busyA += a;
            }
          }
        const byDay = busyA >= homeA, full = clamp2(0.55 + 0.4 * world2.coreAt(mxl, myl), 0.55, 0.95);
        for (let k = 0; k < n; k++) {
          if (hash2(i * 131 + k * 7 + 3, reg.rx * 97 + reg.ry * 13) > full) continue;
          const bx = reg.x0 + st2.x[i] + ux * pit * (k + 0.5) + nx * st2.off[i], by = reg.y0 + st2.y[i] + uy * pit * (k + 0.5) + ny * st2.off[i];
          const mx = bx + dx * L2 / 2, my = by + dy * L2 / 2;
          const h = world2.groundH(mx, my, true);
          if (world2.g.water) continue;
          const hsh = hash2(i * 17 + k * 29 + 5, reg.rx * 31 + reg.ry * 7 + 11), out1 = hash2(i + k * 3, 23) < 0.15 ? -1 : 1;
          cyl(mx, my, h + 0.02, p32);
          out.push(p32[0] - cx, p32[1] - cy, p32[2] - cz, Math.atan2(-dx * out1, dy * out1), byDay ? hsh + 10 : hsh);
        }
      }
    }
    const mp = reg.feat && reg.feat.mp;
    if (mp && mp.n && (kind === "poles" || kind === "wires")) {
      if (!mp.tile) {
        mp.tile = new Int32Array(mp.n);
        const TSm2 = RS2 / 64;
        for (let i = 0; i < mp.n; i++) {
          const ri = mp.road[i];
          if (ri >= reg.nRoads) {
            mp.tile[i] = -1;
            continue;
          }
          const p = pointAt(reg, ri, mp.s[i]), off2 = (reg.rHw[ri] + 0.9) * mp.side[i];
          const x = p.x + p.ty * off2, y = p.y - p.tx * off2;
          mp.tile[i] = x < 0 || y < 0 || x >= RS2 || y >= RS2 ? -1 : Math.floor(y / TSm2) * 64 + Math.floor(x / TSm2);
        }
      }
      const TSm = RS2 / 64, tk = Math.round(ly0 / TSm) * 64 + Math.round(lx0 / TSm);
      for (let i = 0; i < mp.n; i++) {
        if (mp.tile[i] !== tk) continue;
        if (!poleAtS(world2, reg, mp.road[i], mp.s[i], mp.side[i], A) || cityPoles(reg, A.mx, A.my)) continue;
        if (kind === "poles") {
          cyl(A.mx, A.my, A.h, p32);
          out.push(p32[0] - cx, p32[1] - cy, p32[2] - cz, A.yaw, mp.carries[i] === 1 ? 0.3 : mp.carries[i] === 2 ? 0.05 : 0.9);
        } else {
          drops(world2, reg, mp.road[i], mp.s[i], A, homes(), cx, cy, cz, p32, out);
          const j = mp.next[i];
          if (j >= 0 && j < mp.n && poleAtS(world2, reg, mp.road[j], mp.s[j], mp.side[j], B) && !cityPoles(reg, B.mx, B.my)) wireSpan(world2, A, B, cx, cy, cz, p32, out);
        }
      }
    }
    const cp = reg.streets && reg.streets.poles;
    if (cp && (kind === "poles" || kind === "wires")) {
      const TS2 = RS2 / 64, ti = Math.round(lx0 / TS2), tj = Math.round(ly0 / TS2);
      const at = (p, o) => {
        o.mx = reg.x0 + p.x;
        o.my = reg.y0 + p.y;
        o.tx = p.tx;
        o.ty = p.ty;
        o.yaw = Math.atan2(-p.tx, p.ty) + (p.side < 0 ? Math.PI : 0);
        o.h = world2.groundH(o.mx, o.my, true);
        if (world2.g.water || world2.g.deck > -1e8 && world2.g.deck < o.h + 12) return false;
        return true;
      };
      for (const i of cp.byTile.get(tj * 64 + ti) || []) {
        const p = cp.list[i];
        if (!at(p, A) || !inTile(A.mx, A.my)) continue;
        if (kind === "poles") {
          cyl(A.mx, A.my, A.h, p32);
          out.push(p32[0] - cx, p32[1] - cy, p32[2] - cz, A.yaw, p.carries === 1 ? 0.3 : p.carries === 2 ? 0.05 : 0.9);
        } else if (p.next >= 0 && at(cp.list[p.next], B)) {
          wireSpan(world2, A, B, cx, cy, cz, p32, out);
        }
      }
    }
    return new Float32Array(out);
  }
  function drops(world2, reg, ri, sP, A, H, cx, cy, cz, p32, out) {
    if (!H.length) return;
    const p = pointAt(reg, ri, sP), rx = reg.x0 + p.x, ry = reg.y0 + p.y, tx = p.tx, ty = p.ty, hw = reg.rHw[ri];
    for (const [bx, by, bw, bd, c2, sn, wallH] of H) {
      const dx = bx - rx, dy = by - ry;
      if (Math.abs(dx) > 60 || Math.abs(dy) > 60) continue;
      const along2 = dx * tx + dy * ty, across2 = Math.abs(dx * ty - dy * tx);
      if (Math.abs(along2) > POLE_GAP / 2 || across2 < hw + 3 || across2 > hw + 45) continue;
      const ax2 = A.mx - bx, ay = A.my - by, u = ax2 * c2 + ay * sn, v = -ax2 * sn + ay * c2;
      const cu = u < 0 ? -bw : bw, cv = v < 0 ? -bd : bd;
      const qx = bx + cu * c2 - cv * sn, qy = by + cu * sn + cv * c2;
      const L2 = Math.hypot(qx - A.mx, qy - A.my);
      if (L2 < 6 || L2 > 40) continue;
      const e = world2.nearestRoad(bx, by), nr = world2._nr;
      if (!(e < 60) || nr.road !== ri && nr.reg === reg && reg.rCls[nr.road] < 13) continue;
      const hq = world2.groundH(qx, qy, true) + clamp2(wallH - 0.6, 2.8, 5.4), ha = A.h + 7.05, sag = 0.25 + 0.022 * L2;
      let px0 = 0, py0 = 0, pz0 = 0;
      for (let j = 0; j <= 5; j++) {
        const t = j / 5;
        cyl(A.mx + (qx - A.mx) * t, A.my + (qy - A.my) * t, ha + (hq - ha) * t - 4 * sag * t * (1 - t), p32);
        if (j > 0) out.push(px0, py0, pz0, p32[0] - cx, p32[1] - cy, p32[2] - cz);
        px0 = p32[0] - cx;
        py0 = p32[1] - cy;
        pz0 = p32[2] - cz;
      }
    }
  }
  function wireSpan(world2, A, B, cx, cy, cz, p32, out) {
    for (let j = 1; j < 6; j++) {
      world2.groundH(A.mx + (B.mx - A.mx) * j / 6, A.my + (B.my - A.my) * j / 6, true);
      if (world2.g.deck > -1e8 && world2.g.deck < A.h + 12) return;
    }
    for (const [lat, hgt, sag] of WIRES) {
      let px0 = 0, py0 = 0, pz0 = 0;
      for (let j = 0; j <= 6; j++) {
        const u = j / 6, mx = A.mx + (B.mx - A.mx) * u + (A.ty + (B.ty - A.ty) * u) * lat, my = A.my + (B.my - A.my) * u - (A.tx + (B.tx - A.tx) * u) * lat;
        cyl(mx, my, A.h + (B.h - A.h) * u + hgt - 4 * sag * u * (1 - u), p32);
        if (j > 0) out.push(px0, py0, pz0, p32[0] - cx, p32[1] - cy, p32[2] - cz);
        px0 = p32[0] - cx;
        py0 = p32[1] - cy;
        pz0 = p32[2] - cz;
      }
    }
  }
  function cityPoles(reg, mx, my) {
    const st2 = reg.streets;
    return !!(st2 && st2.poles && streetsPainted(st2, mx - reg.x0, my - reg.y0));
  }

  // src/spans.js
  var D = { SLAB: 1, GIRDER: 2, DECK_TRUSS: 3, TRUSS: 4, DECK_ARCH: 5, ARCH: 6, SUSPENSION: 7, STAYED: 8, LIFT: 9, BASCULE: 10, SWING: 11, FRAME: 12 };
  var STEEL = (mat) => mat === 2 || mat === 6;
  var UNDER_CLEAR = 4.5;
  var _e1 = [0, 0, 0];
  var _e2 = [0, 0, 0];
  function beam2(M2, a, b, w, h, up) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L2 = Math.hypot(dx, dy, dz);
    if (L2 < 0.05) return;
    const d0 = dx / L2, d1 = dy / L2, d2 = dz / L2;
    let x = d1 * up[2] - d2 * up[1], y = d2 * up[0] - d0 * up[2], z = d0 * up[1] - d1 * up[0];
    let l = Math.hypot(x, y, z);
    if (l < 0.15) {
      x = 0;
      y = -d2;
      z = d1;
      l = Math.hypot(x, y, z);
      if (l < 0.15) {
        x = d2;
        y = 0;
        z = -d0;
        l = Math.hypot(x, y, z);
      }
    }
    _e1[0] = x / l;
    _e1[1] = y / l;
    _e1[2] = z / l;
    _e2[0] = _e1[1] * d2 - _e1[2] * d1;
    _e2[1] = _e1[2] * d0 - _e1[0] * d2;
    _e2[2] = _e1[0] * d1 - _e1[1] * d0;
    const side = (s1, s2, n) => {
      const c2 = (p, t1, t2) => M2.v(
        p[0] + _e1[0] * w * t1 + _e2[0] * h * t2,
        p[1] + _e1[1] * w * t1 + _e2[1] * h * t2,
        p[2] + _e1[2] * w * t1 + _e2[2] * h * t2,
        n[0],
        n[1],
        n[2],
        p === a ? 0 : L2,
        (t1 + t2) * 0.5 + 0.5
      );
      let i0, i1, i2, i3;
      if (s1 !== 0) {
        i0 = c2(a, s1, -1);
        i1 = c2(b, s1, -1);
        i2 = c2(b, s1, 1);
        i3 = c2(a, s1, 1);
      } else {
        i0 = c2(a, -1, s2);
        i1 = c2(b, -1, s2);
        i2 = c2(b, 1, s2);
        i3 = c2(a, 1, s2);
      }
      M2.quad(i0, i1, i2, i3);
    };
    side(1, 0, _e1);
    side(-1, 0, [-_e1[0], -_e1[1], -_e1[2]]);
    side(0, 1, _e2);
    side(0, -1, [-_e2[0], -_e2[1], -_e2[2]]);
  }
  function along(reg, ri, s2, out) {
    const a = reg.rStart[ri], n = reg.rCount[ri], cum = reg.cum, base = cum[a];
    let lo = a, hi = a + n - 1;
    const t = base + s2;
    if (t <= cum[lo]) hi = lo + 1;
    else if (t >= cum[hi]) lo = hi - 1;
    else while (hi - lo > 1) {
      const mid = lo + hi >> 1;
      if (cum[mid] <= t) lo = mid;
      else hi = mid;
    }
    const L2 = Math.max(cum[hi] - cum[lo], 1e-6), f = clamp2((t - cum[lo]) / L2, 0, 1);
    const px = reg.px, py = reg.py, pz = reg.pz;
    const dx = px[hi] - px[lo], dy = py[hi] - py[lo], dl = Math.hypot(dx, dy) || 1;
    out[0] = reg.x0 + px[lo] + dx * f;
    out[1] = reg.y0 + py[lo] + dy * f;
    out[2] = pz[lo] + (pz[hi] - pz[lo]) * f;
    out[3] = dx / dl;
    out[4] = dy / dl;
    return out;
  }
  function spanLayout(len, rec, rim0, rim1, panel, PL) {
    const spans2 = rec[3] || 1, longest = (rec[4] || 0) / 10;
    let cuts2;
    if (PL) {
      cuts2 = [0];
      for (let k = 0; k < PL.length; k += 3) {
        const s2 = PL[k] / 10;
        if (s2 > cuts2[cuts2.length - 1] + 2 && s2 < len - 2) cuts2.push(s2);
      }
      cuts2.push(len);
    } else if (rim0 && rim1 && spans2 > 1) {
      const n = Math.max(1, Math.min(spans2, Math.round(len / Math.max(longest * 0.6, 12))));
      cuts2 = Array.from({ length: n + 1 }, (_, k) => len * k / n);
    } else cuts2 = [0, len];
    return cuts2.slice(0, -1).map((c2, k) => {
      const L2 = cuts2[k + 1] - c2;
      return [c2, cuts2[k + 1], Math.max(2, Math.round(L2 / panel))];
    });
  }
  function wayStructure(M2, P2, world2, reg, ri, rec, segs, setM, cls, PW, DT, bm = beam2) {
    const des = rec[1], mat = rec[2];
    const a0 = reg.rStart[ri], n = reg.rCount[ri], len = reg.cum[a0 + n - 1] - reg.cum[a0];
    if (len < 4) return;
    const hw = reg.rHw[ri], en = reg.rEnd[ri], rim0 = (en & 1) > 0, rim1 = (en & 2) > 0;
    const mine = (s2) => segs.some(([u, v]) => s2 >= u - 1e-6 && s2 < v);
    const g = [0, 0, 0, 0, 0], q = [0, 0, 0];
    const at = (s2, o, y) => {
      along(reg, ri, clamp2(s2, 0, len), g);
      const r = P2(g[0] + g[4] * o, g[1] - g[3] * o, g[2] + y);
      return [r[0], r[1], r[2]];
    };
    const upAt = (s2) => {
      const p0 = at(s2, 0, 0), p1 = at(s2, 0, 10);
      q[0] = (p1[0] - p0[0]) / 10;
      q[1] = (p1[1] - p0[1]) / 10;
      q[2] = (p1[2] - p0[2]) / 10;
      return q;
    };
    const longest = clamp2((rec[4] || 0) / 10 || len, 8, 400);
    const rail = cls >= 14;
    if (des === D.GIRDER || des === D.FRAME || des === D.SLAB && STEEL(mat)) {
      const gd = STEEL(mat) ? clamp2(longest / 20, 0.8, 3.2) : clamp2(longest / 18, 0.7, 2.8);
      setM(STEEL(mat) ? MAT.METAL : MAT.CONCRETE);
      const step = 6;
      for (let s2 = 0; s2 < len; s2 += step) {
        if (!mine(s2)) continue;
        const s1 = Math.min(s2 + step, len), up = upAt((s2 + s1) / 2);
        for (const side of [-1, 1]) {
          const o = side * (hw + PW - 0.25);
          let d = gd;
          for (const sm of [s2, (s2 + s1) / 2, s1]) {
            along(reg, ri, clamp2(sm, 0, len), g);
            const X = g[0] + g[4] * o, Y = g[1] - g[3] * o, top = g[2] - DT;
            let floor = world2.groundH(X, Y, true);
            if (world2.nearestDeck(X, Y, top - 1) < 0.5) floor = Math.max(floor, world2._nd.z);
            d = Math.min(d, top - floor - UNDER_CLEAR);
          }
          if (d < 0.25) continue;
          bm(M2, at(s2, o, -DT - d / 2), at(s1, o, -DT - d / 2), 0.22, d / 2, up);
        }
      }
      return;
    }
    if (des === D.TRUSS || des === D.DECK_TRUSS || des === D.SWING) {
      const deck = des === D.DECK_TRUSS;
      const H = deck ? clamp2(longest * 0.12, 3.5, 14) : clamp2(longest * 0.14, 5, 16);
      const P0 = clamp2(H * 0.85, 4, 8.5);
      const off2 = deck ? hw * 0.8 : hw + PW + 0.4;
      const y0 = deck ? -DT : -0.25, y1 = deck ? -DT - H : H;
      const cw = rail ? 0.32 : 0.28, ch = rail ? 0.42 : 0.36;
      setM(MAT.METAL);
      for (const [S0, S1, np] of spanLayout(len, rec, rim0, rim1, P0, piersOf(reg, ri))) {
        const pl = (S1 - S0) / np, pt = (j) => S0 + j * pl;
        const end0 = S0 > 0.5 || rim0, end1 = S1 < len - 0.5 || rim1;
        for (let j = 0; j < np; j++) {
          const s2 = pt(j), sN = pt(j + 1);
          if (!mine(s2)) continue;
          const up = upAt((s2 + sN) / 2);
          for (const side of [-1, 1]) {
            const o = side * off2;
            bm(M2, at(s2, o, y0), at(sN, o, y0), cw, ch, up);
            const first = j === 0 && end0, last = j === np - 1 && end1;
            if (first) bm(M2, at(s2, o, y0), at(sN, o, y1), cw, ch, up);
            else if (last) bm(M2, at(s2, o, y1), at(sN, o, y0), cw, ch, up);
            else bm(M2, at(s2, o, y1), at(sN, o, y1), cw, ch, up);
            if (j > 0) bm(M2, at(s2, o, y0), at(s2, o, y1), cw * 0.7, ch * 0.7, up);
            if (!first && !last) {
              if (s2 + pl / 2 < (S0 + S1) / 2) bm(M2, at(s2, o, y1), at(sN, o, y0), cw * 0.6, ch * 0.6, up);
              else bm(M2, at(s2, o, y0), at(sN, o, y1), cw * 0.6, ch * 0.6, up);
            }
          }
          if (j > 0) bm(M2, at(s2, -off2, y1), at(s2, off2, y1), 0.18, 0.25, up);
          if (!deck && j === 0 && end0) bm(M2, at(sN, -off2, y1 - 1), at(sN, off2, y1 - 1), 0.22, 0.45, up);
          if (!deck && j === np - 1 && end1) bm(M2, at(s2, -off2, y1 - 1), at(s2, off2, y1 - 1), 0.22, 0.45, up);
        }
      }
      return;
    }
    if (des === D.DECK_ARCH) {
      const stone = mat === 5;
      setM(MAT.CONCRETE);
      for (const [S0, S1] of spanLayout(len, rec, rim0, rim1, 6, piersOf(reg, ri))) {
        const L2 = S1 - S0, mid = (S0 + S1) / 2;
        along(reg, ri, mid, g);
        const ground = world2.groundH(g[0], g[1], false);
        const clear = g[2] - DT - ground;
        if (clear < 3 || L2 < 6) continue;
        const f = Math.min(clamp2(L2 * 0.28, 2, 30), clear - 0.5);
        const N = clamp2(Math.round(L2 / 4), 6, 24);
        const yAt = (u) => -DT - 0.3 - f * (2 * (u - mid) / L2) ** 2;
        for (let k = 0; k < N; k++) {
          const u0 = S0 + L2 * k / N, u1 = S0 + L2 * (k + 1) / N;
          if (!mine(u0)) continue;
          const up = upAt((u0 + u1) / 2);
          if (stone) {
            const w2 = hw + PW;
            bm(M2, at(u0, 0, yAt(u0) - 0.5), at(u1, 0, yAt(u1) - 0.5), w2, 0.5, up);
            for (const side of [-1, 1]) {
              const ym0 = (yAt(u0) - DT) / 2, ym1 = (yAt(u1) - DT) / 2;
              const hh = Math.max(0.2, (-DT - yAt((u0 + u1) / 2)) / 2);
              bm(M2, at(u0, side * (w2 - 0.3), ym0), at(u1, side * (w2 - 0.3), ym1), 0.3, hh, up);
            }
          } else {
            for (const side of [-1, 1]) {
              const o = side * hw * 0.7;
              bm(M2, at(u0, o, yAt(u0)), at(u1, o, yAt(u1)), 0.45, 0.55, up);
              if (k > 0 && yAt(u0) < -DT - 1) bm(M2, at(u0, o, yAt(u0)), at(u0, o, -DT), 0.3, 0.3, up);
            }
          }
        }
      }
    }
  }
  function wayZ(reg, ri, X, Y, out) {
    const a = reg.rStart[ri], n = reg.rCount[ri], px = reg.px, py = reg.py, pz = reg.pz;
    const x = X - reg.x0, y = Y - reg.y0;
    let best = 1e18;
    for (let q = a; q < a + n - 1; q++) {
      const dx = px[q + 1] - px[q], dy = py[q + 1] - py[q], L2 = dx * dx + dy * dy || 1e-9;
      const f = clamp2(((x - px[q]) * dx + (y - py[q]) * dy) / L2, 0, 1), ex = px[q] + dx * f - x, ey = py[q] + dy * f - y, d2 = ex * ex + ey * ey;
      if (d2 < best) {
        best = d2;
        out[0] = pz[q] + (pz[q + 1] - pz[q]) * f;
      }
    }
    out[1] = Math.sqrt(best);
    return out;
  }
  var _wz = [0, 0];
  function bigStructure(M2, P2, world2, st2, setM, PW, reg, bm = beam2) {
    const des = st2[0], Ls = clamp2(st2[3] / 10, 12, 400), W = Math.max(st2[6] / 10, 7), cx = st2[7] / 10, cy = st2[8] / 10;
    let tx = st2[9] / 1e3, ty = st2[10] / 1e3;
    const tl = Math.hypot(tx, ty) || 1;
    tx /= tl;
    ty /= tl;
    const nx = ty, ny = -tx;
    const ri = reg && st2[11] >= 0 && st2[11] < reg.nRoads && reg.rEnd[st2[11]] ? st2[11] : -1;
    const z0 = ri >= 0 ? wayZ(reg, ri, cx, cy, _wz)[0] : world2.nearestDeck(cx, cy) < 30 ? world2._nd.z : world2.groundH(cx, cy, true);
    const zAt = ri >= 0 ? (s2) => {
      wayZ(reg, ri, cx + tx * s2, cy + ty * s2, _wz);
      return _wz[1] < Math.max(30, W) ? _wz[0] : z0;
    } : (s2) => {
      const x = cx + tx * s2, y = cy + ty * s2;
      return world2.nearestDeck(x, y) < 12 ? world2._nd.z : z0;
    };
    const at = (s2, o, y, z) => {
      const r = P2(cx + tx * s2 + nx * o, cy + ty * s2 + ny * o, (z === void 0 ? zAt(s2) : z) + y);
      return [r[0], r[1], r[2]];
    };
    const up = (() => {
      const a = at(0, 0, 0, z0), b = at(0, 0, 10, z0);
      return [(b[0] - a[0]) / 10, (b[1] - a[1]) / 10, (b[2] - a[2]) / 10];
    })();
    const hw = W / 2;
    setM(MAT.METAL);
    if (des === D.ARCH) {
      const f = clamp2(Ls * 0.22, 8, 48), N = clamp2(Math.round(Ls / 6), 10, 40), off2 = hw + 0.6;
      const yR = (s2) => f * (1 - (2 * s2 / Ls) ** 2) - 3;
      const depth2 = clamp2(Ls * 0.012, 0.8, 2.6);
      for (let k = 0; k < N; k++) {
        const s0 = -Ls / 2 + Ls * k / N, s1 = -Ls / 2 + Ls * (k + 1) / N;
        for (const side of [-1, 1]) {
          const o = side * off2;
          bm(M2, at(s0, o, yR(s0)), at(s1, o, yR(s1)), 0.55, depth2, up);
          if (k > 0 && yR(s0) > 1.5) bm(M2, at(s0, o, yR(s0)), at(s0, o, 0), 0.08, 0.08, up);
        }
        if (k % 2 === 0 && yR(s0) > 6.5) bm(M2, at(s0, -off2, yR(s0) + depth2 * 0.5), at(s0, off2, yR(s0) + depth2 * 0.5), 0.25, 0.4, up);
      }
      return;
    }
    if (des === D.STAYED) {
      const Ht = clamp2(Ls * 0.28, 25, 75), fork = Ht * 0.62, legs = hw + 1.2;
      for (const st0 of [-Ls / 2, Ls / 2]) {
        const zt = zAt(st0);
        for (const side of [-1, 1]) bm(M2, at(st0, side * legs, -8, zt), at(st0, side * 1.6, fork, zt), 1.1, 1.4, up);
        bm(M2, at(st0, 0, fork - 2, zt), at(st0, 0, Ht, zt), 1.4, 1.6, up);
        bm(M2, at(st0, -legs * 0.8, -0.5, zt), at(st0, legs * 0.8, -0.5, zt), 0.8, 0.9, up);
        const toward = st0 < 0 ? 1 : -1, back = Math.min(Ls * 0.45, 140);
        const nC = clamp2(Math.round((Ls / 2 - 12) / 9), 4, 16);
        for (let k = 1; k <= nC; k++) {
          const yk = fork + 2 + (Ht - fork - 4) * (k / nC);
          for (const dir of [toward, -toward]) {
            const reach = dir === toward ? 12 + (Ls / 2 - 14) * (k / nC) : 12 + (back - 14) * (k / nC);
            const sd = st0 + dir * reach;
            for (const side of [-1, 1]) bm(M2, at(st0, 0, yk, zt), at(sd, side * (hw - 0.6), 0.6), 0.09, 0.09, up);
          }
        }
      }
      return;
    }
    if (des === D.SUSPENSION) {
      const Ht = clamp2(Ls * 0.16 + 6, 10, 60), sag = Ht * 0.85, off2 = hw + 0.4;
      for (const st0 of [-Ls / 2, Ls / 2]) for (const side of [-1, 1]) bm(M2, at(st0, side * off2, -2), at(st0, side * off2, Ht), 0.7, 0.7, up);
      for (const st0 of [-Ls / 2, Ls / 2]) bm(M2, at(st0, -off2, Ht - 1), at(st0, off2, Ht - 1), 0.5, 0.6, up);
      const N = clamp2(Math.round(Ls / 5), 8, 60), yC = (s2) => Ht - sag * (1 - (2 * s2 / Ls) ** 2);
      for (let k = 0; k < N; k++) {
        const s0 = -Ls / 2 + Ls * k / N, s1 = -Ls / 2 + Ls * (k + 1) / N;
        for (const side of [-1, 1]) {
          const o = side * off2;
          bm(M2, at(s0, o, yC(s0)), at(s1, o, yC(s1)), 0.18, 0.18, up);
          if (k > 0) bm(M2, at(s0, o, yC(s0)), at(s0, o, 0.8), 0.04, 0.04, up);
        }
      }
      return;
    }
    if (des === D.LIFT) {
      const Hl = clamp2(Ls * 0.33, 25, 55), off2 = hw + 1;
      for (const st0 of [-Ls / 2, Ls / 2]) {
        const zt = zAt(st0);
        for (const ds of [-1.8, 1.8]) for (const side of [-1, 1]) bm(M2, at(st0 + ds, side * off2, -6, zt), at(st0 + ds, side * off2, Hl, zt), 0.6, 0.6, up);
        for (const yb of [Hl * 0.35, Hl * 0.7]) for (const side of [-1, 1]) bm(M2, at(st0 - 1.8, side * off2, yb, zt), at(st0 + 1.8, side * off2, yb, zt), 0.3, 0.3, up);
        setM(MAT.CONCRETE);
        bm(M2, at(st0, -off2 - 0.8, Hl + 1.6, zt), at(st0, off2 + 0.8, Hl + 1.6, zt), 2.4, 1.6, up);
        bm(M2, at(st0, -off2 + 1, Hl * 0.78, zt), at(st0, off2 - 1, Hl * 0.78, zt), 1.4, 1.8, up);
        setM(MAT.METAL);
      }
      const H = 6, N = clamp2(Math.round(Ls / 7), 6, 30);
      for (let k = 0; k < N; k++) {
        const s0 = -Ls / 2 + Ls * k / N, s1 = -Ls / 2 + Ls * (k + 1) / N;
        for (const side of [-1, 1]) {
          const o = side * (hw + 0.3);
          bm(M2, at(s0, o, H), at(s1, o, H), 0.25, 0.3, up);
          bm(M2, at(s0, o, 0), at(s0, o, H), 0.2, 0.2, up);
          bm(M2, at(s0, o, k % 2 ? H : 0), at(s1, o, k % 2 ? 0 : H), 0.15, 0.15, up);
        }
      }
      return;
    }
    if (des === D.BASCULE) {
      setM(MAT.CONCRETE);
      const s0 = Ls / 2 + 4, o = hw + 3.2;
      bm(M2, at(s0, o, -0.5), at(s0, o, 4.2), 2.2, 2.6, up);
      setM(MAT.ROOF || MAT.CONCRETE);
      bm(M2, at(s0, o, 4.2), at(s0, o, 4.8), 2.6, 3, up);
    }
  }

  // src/tunnels.js
  var SHELL = 0.6;
  var KERB = 0.22;
  var STEP2 = 1.5;
  function onTube(reg, lx, ly, z, ri, walls = 1) {
    return !isNaN(floorAt(reg, lx, ly, z, ri, walls));
  }
  function floorAt(reg, lx, ly, z, ri, walls = 1) {
    const gw = reg.gw, cx = Math.floor((lx + RM) / RCELL), cy = Math.floor((ly + RM) / RCELL);
    if (cx < 0 || cy < 0 || cx >= gw || cy >= gw) return NaN;
    const c2 = cy * gw + cx, e = reg.gstart[c2 + 1], px = reg.px, py = reg.py, pz = reg.pz, items = reg.gitems, segR = reg.segR, rHw = reg.rHw, rTun = reg.rTun;
    for (let q = reg.gstart[c2]; q < e; q++) {
      const pi = items[q], rj = segR[pi];
      if (rj === ri || !rTun[rj]) continue;
      const ax2 = px[pi], ay = py[pi], dx = px[pi + 1] - ax2, dy = py[pi + 1] - ay, l2 = dx * dx + dy * dy;
      if (l2 < 1e-6) continue;
      const ux = lx - ax2, uy = ly - ay, t = clamp2((ux * dx + uy * dy) / l2, 0, 1), ex = ux - dx * t, ey = uy - dy * t, w = rHw[rj] + walls * (WALL_GAP - 0.05);
      if (ex * ex + ey * ey >= w * w) continue;
      const zf = pz[pi] + (pz[pi + 1] - pz[pi]) * t;
      if (Math.abs(zf - z) < 1.6) return zf;
    }
    return NaN;
  }
  function inRoad(reg, lx, ly, z0, z1, ri) {
    const gw = reg.gw, cx = Math.floor((lx + RM) / RCELL), cy = Math.floor((ly + RM) / RCELL);
    if (cx < 0 || cy < 0 || cx >= gw || cy >= gw) return false;
    const c2 = cy * gw + cx, e = reg.gstart[c2 + 1], px = reg.px, py = reg.py, pz = reg.pz, items = reg.gitems, segR = reg.segR;
    for (let k = reg.gstart[c2]; k < e; k++) {
      const pi = items[k], rj = segR[pi];
      if (rj === ri || reg.rCls[rj] > 15) continue;
      const ax2 = px[pi], ay = py[pi], dx = px[pi + 1] - ax2, dy = py[pi + 1] - ay, l2 = dx * dx + dy * dy;
      if (l2 < 1e-6) continue;
      const t = clamp2(((lx - ax2) * dx + (ly - ay) * dy) / l2, 0, 1), ex = lx - ax2 - dx * t, ey = ly - ay - dy * t;
      const w = reg.rHw[rj] + (reg.rTun[rj] ? WALL_GAP : 0);
      if (ex * ex + ey * ey >= w * w) continue;
      const z = pz[pi] + (pz[pi + 1] - pz[pi]) * t;
      if (z < z1 - 1 && z + TUN_H > z0 + 0.5) return true;
    }
    return false;
  }
  function tunnelInfo(reg) {
    if (reg.tunInfo) return reg.tunInfo;
    const nR = reg.nRoads, end = new Uint8Array(nR), d = new Float32Array(reg.px.length).fill(1e9);
    const px = reg.px, py = reg.py, pz = reg.pz, cum = reg.cum, rTun = reg.rTun, rHw = reg.rHw;
    const gw = reg.gw;
    const onKind = (lx, ly, z, ri, wantTun) => {
      const cx = Math.floor((lx + RM) / RCELL), cy = Math.floor((ly + RM) / RCELL);
      if (cx < 0 || cy < 0 || cx >= gw || cy >= gw) return null;
      const c2 = cy * gw + cx, e = reg.gstart[c2 + 1];
      let best = null, bd = 1e9;
      for (let q = reg.gstart[c2]; q < e; q++) {
        const pi = reg.gitems[q], rj = reg.segR[pi];
        if (rj === ri || reg.rCls[rj] >= 14 || !!rTun[rj] !== wantTun) continue;
        const ax2 = px[pi], ay = py[pi], dx = px[pi + 1] - ax2, dy = py[pi + 1] - ay, l2 = dx * dx + dy * dy;
        if (l2 < 1e-6) continue;
        const t = clamp2(((lx - ax2) * dx + (ly - ay) * dy) / l2, 0, 1), ex = lx - ax2 - dx * t, ey = ly - ay - dy * t, dd = Math.hypot(ex, ey);
        if (dd > rHw[rj] + 0.3 || Math.abs(pz[pi] + (pz[pi + 1] - pz[pi]) * t - z) > 1.2 || dd >= bd) continue;
        bd = dd;
        best = [pi, t];
      }
      return best;
    };
    const joins = [];
    for (let ri = 0; ri < nR; ri++) {
      if (!rTun[ri]) continue;
      const a = reg.rStart[ri], b = a + reg.rCount[ri] - 1;
      for (const [q, bit] of [[a, 1], [b, 2]]) {
        if (onKind(px[q], py[q], pz[q], ri, false)) {
          end[ri] |= bit;
          d[q] = 0;
          continue;
        }
        const j = onKind(px[q], py[q], pz[q], ri, true);
        if (j) joins.push(q, j[0], j[1]);
      }
    }
    for (let it = 0; it < 12; it++) {
      let moved = false;
      for (let ri = 0; ri < nR; ri++) {
        if (!rTun[ri]) continue;
        const a = reg.rStart[ri], b = a + reg.rCount[ri] - 1;
        for (let q = a; q < b; q++) {
          const v = d[q] + cum[q + 1] - cum[q];
          if (v < d[q + 1] - 0.01) {
            d[q + 1] = v;
            moved = true;
          }
        }
        for (let q = b; q > a; q--) {
          const v = d[q] + cum[q] - cum[q - 1];
          if (v < d[q - 1] - 0.01) {
            d[q - 1] = v;
            moved = true;
          }
        }
      }
      for (let k = 0; k < joins.length; k += 3) {
        const q = joins[k], s0 = joins[k + 1], t = joins[k + 2], len = cum[s0 + 1] - cum[s0];
        const at = Math.min(d[s0] + t * len, d[s0 + 1] + (1 - t) * len);
        if (at < d[q] - 0.01) {
          d[q] = at;
          moved = true;
        }
        if (d[q] + t * len < d[s0] - 0.01) {
          d[s0] = d[q] + t * len;
          moved = true;
        }
        if (d[q] + (1 - t) * len < d[s0 + 1] - 0.01) {
          d[s0 + 1] = d[q] + (1 - t) * len;
          moved = true;
        }
      }
      if (!moved) break;
    }
    return reg.tunInfo = { end, d };
  }
  function index(reg, s2) {
    if (reg.tunIdx && reg.tunIdxS === s2) return reg.tunIdx;
    const m = reg.tunIdx = /* @__PURE__ */ new Map();
    reg.tunIdxS = s2;
    for (let ri = 0; ri < reg.nRoads; ri++) {
      if (!reg.rTun[ri]) continue;
      const a = reg.rStart[ri], n = reg.rCount[ri];
      for (let q = a; q < a + n - 1; q++) {
        const key2 = Math.floor((reg.y0 + (reg.py[q] + reg.py[q + 1]) / 2) / s2) * 65536 + Math.floor((reg.x0 + (reg.px[q] + reg.px[q + 1]) / 2) / s2);
        let l = m.get(key2);
        if (!l) m.set(key2, l = []);
        l.push(q);
      }
    }
    return m;
  }
  function addTunnels(M2, world2, reg, ix, iy, s2, P2) {
    if (!reg || !reg.nTun) return 0;
    const list = index(reg, s2).get(iy * 65536 + ix);
    if (!list) return 0;
    const info2 = tunnelInfo(reg), D2 = info2.d;
    const px = reg.px, py = reg.py, pz = reg.pz, segR = reg.segR;
    const cross = (ri, q, out) => {
      const a = reg.rStart[ri], b = a + reg.rCount[ri] - 1;
      let tx = 0, ty = 0;
      if (q > a) {
        const dx = px[q] - px[q - 1], dy = py[q] - py[q - 1], l2 = Math.hypot(dx, dy) || 1;
        tx += dx / l2;
        ty += dy / l2;
      }
      if (q < b) {
        const dx = px[q + 1] - px[q], dy = py[q + 1] - py[q], l2 = Math.hypot(dx, dy) || 1;
        tx += dx / l2;
        ty += dy / l2;
      }
      const l = Math.hypot(tx, ty) || 1;
      tx /= l;
      ty /= l;
      let k = 1;
      if (q > a && q < b) {
        const dx = px[q + 1] - px[q], dy = py[q + 1] - py[q], l2 = Math.hypot(dx, dy) || 1;
        k = 1 / Math.max(0.75, (tx * dx + ty * dy) / l2);
      }
      out[0] = ty * k;
      out[1] = -tx * k;
    };
    const n0 = [0, 0], n1 = [0, 0];
    let count = 0;
    for (const q of list) {
      const ri = segR[q], hw = reg.rHw[ri], Wl = hw + WALL_GAP, Wo = Wl + SHELL, cls = reg.rCls[ri];
      const zo = -6e-3 * Math.min(cls, 13) - 2e-3 * (ri & 1);
      const ax2 = reg.x0 + px[q], ay = reg.y0 + py[q], bx = reg.x0 + px[q + 1], by = reg.y0 + py[q + 1], az2 = pz[q] + zo, bz = pz[q + 1] + zo;
      const len = Math.hypot(bx - ax2, by - ay);
      if (len < 0.05) continue;
      const tx = (bx - ax2) / len, ty = (by - ay) / len;
      cross(ri, q, n0);
      cross(ri, q + 1, n1);
      const dA = Math.min(D2[q], 999), dB = Math.min(D2[q + 1], 999);
      const mid = P2((ax2 + bx) / 2, (ay + by) / 2, (az2 + bz) / 2);
      M2.C[0] = mid[0];
      M2.C[1] = mid[1];
      M2.C[2] = mid[2];
      const seed = ri * 37 + 11 & 255;
      const setM = (m) => {
        M2.M[0] = m;
        M2.M[1] = 0;
        M2.M[2] = cls;
        M2.M[3] = seed;
      };
      const strip = (f0, f1, o0, y0, o1, y1, nl, nu, tv0, tv1) => {
        const cxA = n0[0] + (n1[0] - n0[0]) * f0, cyA = n0[1] + (n1[1] - n0[1]) * f0, cxB = n0[0] + (n1[0] - n0[0]) * f1, cyB = n0[1] + (n1[1] - n0[1]) * f1;
        const xA = ax2 + (bx - ax2) * f0, yA = ay + (by - ay) * f0, zA = az2 + (bz - az2) * f0, xB = ax2 + (bx - ax2) * f1, yB = ay + (by - ay) * f1, zB = az2 + (bz - az2) * f1;
        const uA = dA + (dB - dA) * f0, uB = dA + (dB - dA) * f1;
        let t = P2(xA + cxA * o0, yA + cyA * o0, zA + y0);
        const i0 = M2.v(t[0], t[1], t[2], cxA * nl, nu, -cyA * nl, uA, tv0);
        t = P2(xA + cxA * o1, yA + cyA * o1, zA + y1);
        const i1 = M2.v(t[0], t[1], t[2], cxA * nl, nu, -cyA * nl, uA, tv1);
        t = P2(xB + cxB * o1, yB + cyB * o1, zB + y1);
        const i2 = M2.v(t[0], t[1], t[2], cxB * nl, nu, -cyB * nl, uB, tv1);
        t = P2(xB + cxB * o0, yB + cyB * o0, zB + y0);
        const i3 = M2.v(t[0], t[1], t[2], cxB * nl, nu, -cyB * nl, uB, tv0);
        M2.quad(i0, i1, i2, i3);
      };
      const n = Math.max(1, Math.ceil(len / STEP2)), cov = { [-1]: new Uint8Array(n), [1]: new Uint8Array(n) };
      const open = (sg) => {
        const out = [];
        let start = -1;
        for (let k = 0; k < n; k++) {
          const f = (k + 0.5) / n, cx = n0[0] + (n1[0] - n0[0]) * f, cy = n0[1] + (n1[1] - n0[1]) * f, o = sg * (Wl + 0.3);
          const covered = onTube(reg, px[q] + (px[q + 1] - px[q]) * f + cx * o, py[q] + (py[q + 1] - py[q]) * f + cy * o, az2 + (bz - az2) * f, ri);
          cov[sg][k] = covered ? 1 : 0;
          if (!covered && start < 0) start = k;
          if ((covered || k === n - 1) && start >= 0) {
            out.push(start / n, covered ? k / n : 1);
            start = -1;
          }
        }
        return out;
      };
      const runL = open(-1), runR = open(1);
      setM(MAT.TUNROAD);
      M2.W[0] = hw;
      M2.W[1] = roadKind(reg, ri);
      M2.W[2] = (runL.length ? 0 : 1) + (runR.length ? 0 : 2);
      M2.W[3] = -1;
      strip(0, 1, -hw, 0, hw, 0, 0, 1, -hw, hw);
      setM(MAT.TUNWALL);
      M2.W[1] = Wl;
      M2.W[2] = 0;
      M2.W[3] = -1;
      for (const [sg, runs] of [[-1, runL], [1, runR]]) {
        for (let i = 0; i < runs.length; i += 2) {
          const f0 = runs[i], f1 = runs[i + 1];
          M2.W[0] = 0;
          strip(f0, f1, sg * hw, 0, sg * hw, KERB, -sg, 0, 0, KERB);
          strip(f0, f1, sg * hw, KERB, sg * Wl, KERB, 0, 1, hw, Wl);
          M2.W[0] = 1;
          strip(f0, f1, sg * Wl, KERB, sg * Wl, TUN_H, -sg, 0, KERB, TUN_H);
        }
      }
      M2.W[0] = 0;
      for (const sg of [-1, 1]) {
        for (let k = 0; k < n; k++) {
          if (!cov[sg][k]) continue;
          const f = (k + 0.5) / n, cx = n0[0] + (n1[0] - n0[0]) * f, cy = n0[1] + (n1[1] - n0[1]) * f;
          const lx = px[q] + (px[q + 1] - px[q]) * f, ly = py[q] + (py[q + 1] - py[q]) * f, z = az2 + (bz - az2) * f;
          let o = hw, zn = NaN;
          while (o < Wl && isNaN(zn = floorAt(reg, lx + cx * sg * (o + 0.125), ly + cy * sg * (o + 0.125), z, ri, 0))) o += 0.25;
          const oe = Math.min(Wl, o + 0.05);
          if (oe - hw > 0.1) strip(k / n, (k + 1) / n, sg * hw, 0, sg * oe, 0, 0, 1, hw, oe);
          if (zn < z - 0.03) strip(k / n, (k + 1) / n, sg * Math.min(Wl, o), zn - z, sg * Math.min(Wl, o), 0, sg, 0, zn - z, 0);
        }
      }
      M2.W[0] = 2;
      strip(0, 1, -Wl, TUN_H, Wl, TUN_H, 0, -1, -Wl, Wl);
      {
        setM(MAT.CONCRETE);
        M2.W[0] = 0;
        M2.W[1] = 0;
        M2.W[2] = 0;
        M2.W[3] = -1;
        for (const [sg, runs] of [[-1, runL], [1, runR]]) {
          for (let i = 0; i < runs.length; i += 2) strip(runs[i], runs[i + 1], sg * Wo, -0.8, sg * Wo, TUN_H + SHELL, sg, 0, -0.8, TUN_H + SHELL);
        }
        strip(0, 1, -Wo, TUN_H + SHELL, Wo, TUN_H + SHELL, 0, 1, -Wo, Wo);
      }
      const en = info2.end[ri], a0 = reg.rStart[ri], b0 = a0 + reg.rCount[ri] - 1;
      for (const [atEnd, X, Y, Z, nn, dir] of [[q === a0 && en & 1, ax2, ay, az2, n0, -1], [q + 1 === b0 && en & 2, bx, by, bz, n1, 1]]) {
        if (!atEnd) continue;
        setM(MAT.CONCRETE);
        const base = P2(X, Y, 0);
        M2.ox = base[0];
        M2.oy = base[1];
        M2.oz = base[2];
        M2.ux = tx * dir;
        M2.uz = -ty * dir;
        M2.vx = nn[0];
        M2.vz = -nn[1];
        const u0 = -0.9, u1 = 0.25, top = Z + TUN_H + SHELL + 1.2, wide = Wo + 1.6;
        for (const sv of [1, -1]) {
          let out = Wl;
          for (let v = Wl + 0.1; v < wide; v += 0.2) {
            let hit = false;
            for (const u of [u0, u1]) {
              const lx = X - reg.x0 + tx * dir * u + nn[0] * sv * v, ly = Y - reg.y0 + ty * dir * u + nn[1] * sv * v;
              if (inRoad(reg, lx, ly, Z - 0.8, top, ri)) {
                hit = true;
                break;
              }
            }
            if (hit) break;
            out = Math.min(wide, v + 0.1);
          }
          if (out - Wl >= 0.3) M2.box(u0, u1, Z - 0.8, top, sv > 0 ? Wl : -out, sv > 0 ? out : -Wl, 63);
        }
        M2.box(u0, u1, Z + TUN_H, top, -Wl, Wl, 1 | 2 | 4 | 8);
        M2.ox = 0;
        M2.oy = 0;
        M2.oz = 0;
        M2.ux = 1;
        M2.uz = 0;
        M2.vx = 0;
        M2.vz = 1;
      }
      count++;
    }
    return count;
  }

  // src/stations.js
  var TILE = RS2 / 32;
  var GC = 64;
  var COPPER3 = [134, 188, 162, 255];
  var COPPER_ROOF = [104, 150, 128, 255];
  var STEEL_ROOF = [84, 86, 88, 255];
  var TACTILE = [222, 182, 38, 255];
  var GLASS_TINT = [96, 150, 140, 255];
  var GLASS_ROOF = [168, 170, 166, 255];
  var st = { tiles: /* @__PURE__ */ new Map(), grid: /* @__PURE__ */ new Map() };
  function setStations(doc) {
    st.tiles = /* @__PURE__ */ new Map();
    st.grid = /* @__PURE__ */ new Map();
    if (!doc) return;
    const add = (it, ring2) => {
      let cx = 0, cy = 0, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const q of ring2) {
        cx += q[0];
        cy += q[1];
        x0 = Math.min(x0, q[0]);
        x1 = Math.max(x1, q[0]);
        y0 = Math.min(y0, q[1]);
        y1 = Math.max(y1, q[1]);
      }
      cx /= ring2.length;
      cy /= ring2.length;
      it.cx = cx;
      it.cy = cy;
      it.bb = [x0, y0, x1, y1];
      const key2 = Math.floor(cy / TILE) * 65536 + Math.floor(cx / TILE);
      let l = st.tiles.get(key2);
      if (!l) st.tiles.set(key2, l = []);
      l.push(it);
      return it;
    };
    for (const p of doc.p || []) {
      const it = add({ k: "plat", p: p.p, e: p.e, f: p.f, c: p.c, m: p.m || 0 }, p.p);
      if (p.f & 1) {
        for (let gx = Math.floor(it.bb[0] / GC); gx <= Math.floor(it.bb[2] / GC); gx++) for (let gy = Math.floor(it.bb[1] / GC); gy <= Math.floor(it.bb[3] / GC); gy++) {
          const k = gy * 65536 + gx;
          let l = st.grid.get(k);
          if (!l) st.grid.set(k, l = []);
          l.push(it);
        }
      }
    }
    for (const g of doc.x || []) add({ k: g.k, p: g.p, b: g.b, t: g.t }, g.p);
  }
  function stationsIn(ix, iy) {
    return st.tiles.get(iy * 65536 + ix) || null;
  }
  function inRing2(ring2, x, y) {
    let c2 = false;
    for (let i = 0, j = ring2.length - 1; i < ring2.length; j = i++) {
      const xi = ring2[i][0], yi = ring2[i][1], xj = ring2[j][0], yj = ring2[j][1];
      if (yi > y !== yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c2 = !c2;
    }
    return c2;
  }
  function onPlatform(x, y, z) {
    const l = st.grid.get(Math.floor(y / GC) * 65536 + Math.floor(x / GC));
    if (!l) return false;
    for (const it of l) {
      if (x < it.bb[0] - 0.1 || x > it.bb[2] + 0.1 || y < it.bb[1] - 0.1 || y > it.bb[3] + 0.1) continue;
      if (Math.abs(it.p[0][2] - z) > 3) continue;
      if (inRing2(it.p, x, y)) return true;
      for (let i = 0; i < it.p.length; i++) {
        if (!it.e[i]) continue;
        const a = it.p[i], b = it.p[(i + 1) % it.p.length], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
        if (L2 < 0.01) continue;
        const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L2));
        if (Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y) < 0.8) return true;
      }
    }
    return false;
  }
  function V(M2, P2, x, y, h, nx, ny, up, tu, tv) {
    const t = P2(x, y, h);
    return M2.v(t[0], t[1], t[2], nx, up, -ny, tu, tv);
  }
  function flat(M2, P2, ring2, hs, up) {
    const x0 = ring2[0][0], y0 = ring2[0][1], L2 = [];
    for (const q of ring2) L2.push(q[0] - x0, q[1] - y0, 0);
    const ids = ring2.map((q, i) => V(M2, P2, q[0], q[1], hs[i], 0, 0, up, q[0] - x0, q[1] - y0));
    ears(L2, (a, b, c2) => M2.tri(ids[a], ids[b], ids[c2]));
  }
  function wall2(M2, P2, xa, ya, xb, yb, ba, ta, bb, tb, nx, ny, u0, u1, v0) {
    const i0 = V(M2, P2, xa, ya, ba, nx, ny, 0, u0, ba - v0), i1 = V(M2, P2, xb, yb, bb, nx, ny, 0, u1, bb - v0);
    const i2 = V(M2, P2, xb, yb, tb, nx, ny, 0, u1, tb - v0), i3 = V(M2, P2, xa, ya, ta, nx, ny, 0, u0, ta - v0);
    M2.quad(i0, i1, i2, i3);
  }
  function post(M2, P2, x, y, h0, h12, r, ux, uy) {
    const c2 = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + (ux * a - uy * b) * r, y + (uy * a + ux * b) * r]);
    for (let i = 0; i < 4; i++) {
      const A = c2[i], B = c2[(i + 1) % 4], dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy) || 1;
      wall2(M2, P2, A[0], A[1], B[0], B[1], h0, h12, h0, h12, dy / l, -dx / l, 0, l, h0);
    }
    flat(M2, P2, c2, [h12, h12, h12, h12], 1);
  }
  function column(M2, P2, x, y, h0, h12, r) {
    const c2 = [];
    for (let i = 0; i < 8; i++) {
      const a = (i + 0.5) * Math.PI / 4;
      c2.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
    }
    for (let i = 0; i < 8; i++) {
      const A = c2[i], B = c2[(i + 1) % 8], mx = (A[0] + B[0]) / 2 - x, my = (A[1] + B[1]) / 2 - y, ml = Math.hypot(mx, my) || 1;
      wall2(M2, P2, A[0], A[1], B[0], B[1], h0, h12, h0, h12, mx / ml, my / ml, i * 0.35, (i + 1) * 0.35, h0);
    }
  }
  var edgeOf = (ring2, i) => {
    const a = ring2[i], b = ring2[(i + 1) % ring2.length], dx = b[0] - a[0], dy = b[1] - a[1], L2 = Math.hypot(dx, dy);
    return { a, b, dx, dy, L: L2, nx: L2 > 0 ? dy / L2 : 0, ny: L2 > 0 ? -dx / L2 : 0 };
  };
  function platform(world2, M2, it, P2) {
    const ring2 = it.p, n = ring2.length, elev = (it.f & 1) !== 0;
    let cz = 0;
    for (const q of ring2) cz += q[2];
    cz /= n;
    const c0 = P2(it.cx, it.cy, cz);
    M2.C[0] = c0[0];
    M2.C[1] = c0[1];
    M2.C[2] = c0[2];
    const set = (mat, clad = 0, cls = 7) => {
      M2.M[0] = mat;
      M2.M[1] = clad;
      M2.M[2] = cls;
      M2.M[3] = 211;
    };
    const plain = () => {
      M2.W[0] = 0;
      M2.W[1] = 0;
      M2.W[2] = 0;
      M2.W[3] = -1;
      M2.K[0] = M2.K[1] = M2.K[2] = M2.K[3] = 0;
      M2.J[0] = M2.J[1] = M2.J[2] = M2.J[3] = 0;
      M2.T[0] = M2.T[1] = M2.T[2] = M2.T[3] = 0;
    };
    plain();
    const tops = ring2.map((q) => q[2]);
    set(MAT.CONCRETE);
    flat(M2, P2, ring2, tops, 1);
    const bot = [];
    for (let i = 0; i < n; i++) {
      const g = world2.groundH(ring2[i][0], ring2[i][1]);
      bot.push(elev ? tops[i] - 0.9 : Math.min(g - 0.3, tops[i] - 0.15));
    }
    for (let i = 0; i < n; i++) {
      const E = edgeOf(ring2, i), j = (i + 1) % n;
      if (E.L < 0.05) continue;
      wall2(M2, P2, E.a[0], E.a[1], E.b[0], E.b[1], bot[i], tops[i], bot[j], tops[j], E.nx, E.ny, 0, E.L, bot[i]);
    }
    if (elev) flat(M2, P2, ring2, bot, -1);
    M2.K[0] = TACTILE[0];
    M2.K[1] = TACTILE[1];
    M2.K[2] = TACTILE[2];
    M2.K[3] = 255;
    set(MAT.FLATROOF);
    for (let i = 0; i < n; i++) {
      if (!it.e[i]) continue;
      const E = edgeOf(ring2, i), j = (i + 1) % n;
      if (E.L < 0.5) continue;
      const ix = -E.nx * 0.61, iy = -E.ny * 0.61, ha = tops[i] + 0.012, hb = tops[j] + 0.012;
      flat(M2, P2, [[E.a[0], E.a[1]], [E.b[0], E.b[1]], [E.b[0] + ix, E.b[1] + iy], [E.a[0] + ix, E.a[1] + iy]], [ha, hb, hb, ha], 1);
    }
    plain();
    const back = [];
    for (let i = 0; i < n; i++) if (!it.e[i] && edgeOf(ring2, i).L >= 0.5) back.push(i);
    if (elev) {
      set(MAT.METAL, 0, 14);
      for (const i of back) {
        const E = edgeOf(ring2, i), j = (i + 1) % n;
        for (let s2 = 2; s2 < E.L - 1; s2 += 9) {
          const f = s2 / E.L, x = E.a[0] + E.dx * f - E.nx * 0.5, y = E.a[1] + E.dy * f - E.ny * 0.5;
          const h = bot[i] + (bot[j] - bot[i]) * f, g = world2.groundH(x, y);
          if (h - g > 2.2) post(M2, P2, x, y, g - 0.2, h, 0.22, E.dx / E.L, E.dy / E.L);
        }
      }
    }
    const copper = it.m === 1;
    if (it.f & 2) {
      const ch = it.c > 2.2 ? it.c : 3.4;
      const under2 = tops.map((t) => t + ch), over = tops.map((t) => t + ch + 0.35);
      set(MAT.CONCRETE);
      flat(M2, P2, ring2, under2, -1);
      const R3 = copper ? COPPER_ROOF : STEEL_ROOF;
      M2.K[0] = R3[0];
      M2.K[1] = R3[1];
      M2.K[2] = R3[2];
      M2.K[3] = 255;
      set(MAT.FLATROOF);
      flat(M2, P2, ring2, over, 1);
      for (let i = 0; i < n; i++) {
        const E = edgeOf(ring2, i), j = (i + 1) % n;
        if (E.L < 0.05) continue;
        wall2(M2, P2, E.a[0], E.a[1], E.b[0], E.b[1], under2[i], over[i], under2[j], over[j], E.nx, E.ny, 0, E.L, under2[i]);
      }
      plain();
      if (it.f & 8) {
        M2.J[0] = COPPER3[0];
        M2.J[1] = COPPER3[1];
        M2.J[2] = COPPER3[2];
        M2.J[3] = 255;
        set(MAT.WALL, 4, 7);
        for (const i of back) {
          const E = edgeOf(ring2, i), j = (i + 1) % n;
          M2.W[0] = E.L;
          M2.W[1] = ch;
          M2.W[2] = 1;
          M2.W[3] = -1;
          wall2(M2, P2, E.a[0], E.a[1], E.b[0], E.b[1], tops[i], under2[i], tops[j], under2[j], E.nx, E.ny, 0, E.L, tops[i]);
        }
        plain();
      } else {
        set(MAT.METAL, 0, 7);
        if (back.length) {
          for (const i of back) {
            const E = edgeOf(ring2, i), j = (i + 1) % n;
            for (let s2 = 1.5; s2 < E.L - 0.5; s2 += 8) {
              const f = s2 / E.L, x = E.a[0] + E.dx * f - E.nx * 0.45, y = E.a[1] + E.dy * f - E.ny * 0.45, h = tops[i] + (tops[j] - tops[i]) * f;
              post(M2, P2, x, y, h, h + ch, 0.1, E.dx / E.L, E.dy / E.L);
            }
          }
        } else spine(ring2, (x, y, ux, uy, h) => post(M2, P2, x, y, h, h + ch, 0.1, ux, uy), 8);
      }
    } else if (it.f & 4) {
      spine(ring2, (x, y, ux, uy, h) => shelter(M2, P2, x, y, ux, uy, h), 1e9);
    }
    if (elev && !(it.f & 8)) {
      set(MAT.RAIL, 255, 7);
      for (const i of back) {
        const E = edgeOf(ring2, i), j = (i + 1) % n;
        const xa = E.a[0] - E.nx * 0.05, ya = E.a[1] - E.ny * 0.05, xb = E.b[0] - E.nx * 0.05, yb = E.b[1] - E.ny * 0.05;
        const i0 = V(M2, P2, xa, ya, tops[i], E.nx, E.ny, 0, 0, 0), i1 = V(M2, P2, xb, yb, tops[j], E.nx, E.ny, 0, E.L, 0);
        const i2 = V(M2, P2, xb, yb, tops[j] + 1.07, E.nx, E.ny, 0, E.L, 1), i3 = V(M2, P2, xa, ya, tops[i] + 1.07, E.nx, E.ny, 0, 0, 1);
        M2.quad(i0, i1, i2, i3);
      }
    }
    plain();
  }
  function spine(ring2, fn, step) {
    let best = null;
    for (let i = 0; i < ring2.length; i++) {
      const E = edgeOf(ring2, i);
      if (!best || E.L > best.L) best = E;
    }
    if (!best || best.L < 1) return;
    const ux = best.dx / best.L, uy = best.dy / best.L;
    let cx = 0, cy = 0, cz = 0, lo = Infinity, hi = -Infinity;
    for (const q of ring2) {
      cx += q[0];
      cy += q[1];
      cz += q[2];
    }
    cx /= ring2.length;
    cy /= ring2.length;
    cz /= ring2.length;
    for (const q of ring2) {
      const s2 = (q[0] - cx) * ux + (q[1] - cy) * uy;
      lo = Math.min(lo, s2);
      hi = Math.max(hi, s2);
    }
    if (step > 1e8) {
      fn(cx, cy, ux, uy, cz);
      return;
    }
    for (let s2 = lo + 1.5; s2 < hi - 1; s2 += step) {
      const x = cx + ux * s2, y = cy + uy * s2;
      if (!inRing2(ring2, x, y)) continue;
      let h = cz, d = Infinity;
      for (const q of ring2) {
        const e = Math.hypot(q[0] - x, q[1] - y);
        if (e < d) {
          d = e;
          h = q[2];
        }
      }
      fn(x, y, ux, uy, h);
    }
  }
  function shelter(M2, P2, x, y, ux, uy, h) {
    const a = 2, b = 0.75, H = 2.4;
    const c2 = [[-a, -b], [a, -b], [a, b], [-a, b]].map(([s2, t]) => [x + ux * s2 - uy * t, y + uy * s2 + ux * t]);
    M2.M[0] = MAT.CARGLASS;
    M2.M[1] = 0;
    M2.M[2] = 7;
    M2.M[3] = 211;
    for (let i = 0; i < 3; i++) {
      const A = c2[i], B = c2[(i + 1) % 4], dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy) || 1;
      wall2(M2, P2, A[0], A[1], B[0], B[1], h + 0.1, h + H, h + 0.1, h + H, dy / l, -dx / l, 0, l, h);
    }
    M2.M[0] = MAT.METAL;
    flat(M2, P2, c2.map(([px, py]) => [px + 0, py + 0]), [h + H, h + H, h + H, h + H], -1);
    flat(M2, P2, c2, [h + H + 0.12, h + H + 0.12, h + H + 0.12, h + H + 0.12], 1);
  }
  function glassPiece(world2, M2, it, P2) {
    const ring2 = it.p, n = ring2.length;
    let base = it.b;
    const gs = ring2.map((q) => world2.groundH(q[0], q[1]));
    const raised = base !== null && base !== void 0;
    if (!raised) base = Math.min(...gs) - 0.3;
    const top = it.t;
    if (top - base < 1) return;
    const c0 = P2(it.cx, it.cy, (base + top) / 2);
    M2.C[0] = c0[0];
    M2.C[1] = c0[1];
    M2.C[2] = c0[2];
    M2.K[0] = M2.K[1] = M2.K[2] = M2.K[3] = 0;
    M2.T[0] = M2.T[1] = M2.T[2] = M2.T[3] = 0;
    M2.J[0] = GLASS_TINT[0];
    M2.J[1] = GLASS_TINT[1];
    M2.J[2] = GLASS_TINT[2];
    M2.J[3] = 255;
    M2.M[0] = MAT.WALL;
    M2.M[1] = 7;
    M2.M[2] = 11;
    M2.M[3] = 177;
    const storeys = 1;
    for (let i = 0; i < n; i++) {
      const E = edgeOf(ring2, i);
      if (E.L < 0.05) continue;
      M2.W[0] = E.L;
      M2.W[1] = top - base;
      M2.W[2] = storeys;
      M2.W[3] = -1;
      wall2(M2, P2, E.a[0], E.a[1], E.b[0], E.b[1], base, top, base, top, E.nx, E.ny, 0, E.L, base);
    }
    M2.J[0] = M2.J[1] = M2.J[2] = M2.J[3] = 0;
    M2.W[0] = 0;
    M2.W[1] = 0;
    M2.W[2] = 0;
    M2.W[3] = -1;
    M2.K[0] = GLASS_ROOF[0];
    M2.K[1] = GLASS_ROOF[1];
    M2.K[2] = GLASS_ROOF[2];
    M2.K[3] = 255;
    M2.M[0] = MAT.FLATROOF;
    M2.M[1] = 0;
    M2.M[2] = 10;
    flat(M2, P2, ring2, ring2.map(() => top), 1);
    M2.K[0] = M2.K[1] = M2.K[2] = M2.K[3] = 0;
    if (raised) {
      M2.M[0] = MAT.CONCRETE;
      flat(M2, P2, ring2, ring2.map(() => base), -1);
      M2.M[0] = MAT.METAL;
      M2.M[2] = 10;
      let next = 4.5;
      for (let i = 0; i < n; i++) {
        const E = edgeOf(ring2, i);
        let s2 = next;
        for (; s2 < E.L; s2 += 9) {
          const f = s2 / E.L, x = E.a[0] + E.dx * f - E.nx * 1, y = E.a[1] + E.dy * f - E.ny * 1;
          if (!inRing2(ring2, x, y)) continue;
          const g = world2.groundH(x, y);
          if (base - g > 2.4) column(M2, P2, x, y, g - 0.2, base, 0.45);
        }
        next = s2 - E.L;
      }
    }
  }
  function addStations(world2, M2, items, P2) {
    let k = 0;
    for (const it of items) {
      if (it.k === "plat") platform(world2, M2, it, P2);
      else if (it.k === "glass") glassPiece(world2, M2, it, P2);
      else continue;
      k++;
    }
    return k;
  }

  // src/coast.js
  function tideHalf(mx, my) {
    const E = mx + 2e4, N = wrapY(my) + 774400;
    if (N < 82e4 || E < 268e3 && N < 842e3) return 0.55;
    if (E > 318e3) return 1;
    return 1.4;
  }
  var _n = [0, 0, 0];
  function vtx(M2, P2, x, y, h, n, tu, tv) {
    const q = P2(x, y, h);
    return M2.v(q[0], q[1], q[2], n[0], n[2], -n[1], tu, tv);
  }
  function quad(M2, P2, a, b, c2, d, hx, hy, hz) {
    const ux = c2[0] - a[0], uy = c2[1] - a[1], uz = c2[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) return;
    if (nx * hx + ny * hy + nz * hz < 0) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    _n[0] = nx / l;
    _n[1] = ny / l;
    _n[2] = nz / l;
    M2.quad(
      vtx(M2, P2, a[0], a[1], a[2], _n, a[3], a[4]),
      vtx(M2, P2, b[0], b[1], b[2], _n, b[3], b[4]),
      vtx(M2, P2, c2[0], c2[1], c2[2], _n, c2[3], c2[4]),
      vtx(M2, P2, d[0], d[1], d[2], _n, d[3], d[4])
    );
  }
  function tri(M2, P2, a, b, c2, hx, hy, hz) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c2[0] - a[0], vy = c2[1] - a[1], vz = c2[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) return;
    if (nx * hx + ny * hy + nz * hz < 0) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    _n[0] = nx / l;
    _n[1] = ny / l;
    _n[2] = nz / l;
    M2.tri(vtx(M2, P2, a[0], a[1], a[2], _n, a[3], a[4]), vtx(M2, P2, b[0], b[1], b[2], _n, b[3], b[4]), vtx(M2, P2, c2[0], c2[1], c2[2], _n, c2[3], c2[4]));
  }
  function post2(M2, P2, x, y, ux, uy, ha, hc, h0, h12) {
    const vx = -uy, vy = ux;
    const c2 = (sa, sc) => [x + ux * ha * sa + vx * hc * sc, y + uy * ha * sa + vy * hc * sc];
    const k = [c2(-1, -1), c2(1, -1), c2(1, 1), c2(-1, 1)];
    for (let i = 0; i < 4; i++) {
      const A = k[i], B = k[i + 1 & 3], nx = (A[0] + B[0]) / 2 - x, ny = (A[1] + B[1]) / 2 - y;
      quad(M2, P2, [A[0], A[1], h0, i, h0], [B[0], B[1], h0, i + 1, h0], [B[0], B[1], h12, i + 1, h12], [A[0], A[1], h12, i, h12], nx, ny, 0);
    }
    quad(M2, P2, [k[0][0], k[0][1], h12, 0, 0], [k[1][0], k[1][1], h12, 1, 0], [k[2][0], k[2][1], h12, 1, 1], [k[3][0], k[3][1], h12, 0, 1], 0, 0, 1);
  }
  function setMat(M2, mat, seed, lev, half2, size) {
    M2.M[0] = mat;
    M2.M[1] = 0;
    M2.M[2] = 0;
    M2.M[3] = seed & 255;
    M2.W[0] = lev;
    M2.W[1] = half2;
    M2.W[2] = size;
    M2.W[3] = 0;
    M2.K[0] = M2.K[1] = M2.K[2] = M2.K[3] = 0;
  }
  function centre(M2, P2, x, y, h) {
    const q = P2(x, y, h);
    M2.C[0] = q[0];
    M2.C[1] = q[1];
    M2.C[2] = q[2];
  }
  var _u = [0, false, 0];
  function under(world2, x, y) {
    const h = world2.groundH(x, y, true);
    _u[0] = h;
    _u[1] = world2.g.water;
    _u[2] = world2.levelAt(x, y);
    return _u;
  }
  function seaPieces(world2, W, i) {
    const ax2 = W.X[i], ay = W.Y[i], bx = W.X[i + 1], by = W.Y[i + 1], len = Math.hypot(bx - ax2, by - ay);
    const n = Math.max(2, Math.ceil(len / 1.5)), out = [];
    let k0 = -1;
    for (let k = 0; k <= n + 1; k++) {
      const ok = k <= n && world2.nearestRoad(ax2 + (bx - ax2) * k / n, ay + (by - ay) * k / n) >= 0.3;
      if (ok && k0 < 0) k0 = k;
      if (!ok && k0 >= 0) {
        const t0 = k0 === 0 ? 0 : (k0 - 0.5) / n, t1 = k - 1 === n ? 1 : (k - 0.5) / n;
        if ((t1 - t0) * len > 0.5) out.push([t0, t1]);
        k0 = -1;
      }
    }
    return out;
  }
  var WTH = [0.6, 0.9, 0.45, 0.3, 0.25, 0.6];
  var WFACE = [MAT.SEACONC, MAT.SEASTONE, MAT.BRICK, MAT.TIMBER, MAT.SHEETPILE, MAT.ARMOR];
  var WTOP = [MAT.SEACONC, MAT.SEASTONE, MAT.BRICK, MAT.TIMBER, MAT.SEACONC, MAT.ARMOR];
  var nA = [0, 0];
  var nB = [0, 0];
  function seaWallSegment(M2, world2, W, i, P2, wallNormal2, t0 = 0, t1 = 1) {
    const wi = W.Wi[i], a0 = W.ws[wi * 5], c0 = W.ws[wi * 5 + 1], sw = W.ws[wi * 5 + 2] || 1, mat = W.ws[wi * 5 + 3], jn0 = W.ws[wi * 5 + 4];
    const kind = W.kind[wi];
    const X0 = W.X[i], Y0 = W.Y[i], X1 = W.X[i + 1], Y1 = W.Y[i + 1], len0 = Math.hypot(X1 - X0, Y1 - Y0);
    if (len0 < 0.05) return false;
    const nA0 = [0, 0], nB0 = [0, 0];
    wallNormal2(W, i, a0, c0, sw, nA0);
    wallNormal2(W, i + 1, a0, c0, sw, nB0);
    const xA = X0 + (X1 - X0) * t0, yA = Y0 + (Y1 - Y0) * t0, xB = X0 + (X1 - X0) * t1, yB = Y0 + (Y1 - Y0) * t1, len = len0 * (t1 - t0);
    if (len < 0.05) return false;
    nA[0] = nA0[0] + (nB0[0] - nA0[0]) * t0;
    nA[1] = nA0[1] + (nB0[1] - nA0[1]) * t0;
    nB[0] = nA0[0] + (nB0[0] - nA0[0]) * t1;
    nB[1] = nA0[1] + (nB0[1] - nA0[1]) * t1;
    const ux = (xB - xA) / len, uy = (yB - yA) / len;
    const a = t0 > 0 ? i : a0, c2 = t1 < 1 ? i + 2 - a : c0 - (a - a0), jn = (t0 > 0 ? 0 : jn0 & 1) | (t1 < 1 ? 0 : jn0 & 2);
    let s0 = 0;
    for (let k = a0; k < i; k++) s0 += Math.hypot(W.X[k + 1] - W.X[k], W.Y[k + 1] - W.Y[k]);
    s0 += len0 * t0;
    const s1 = s0 + len, seed = wi * 37 + 11 & 255;
    const xm = (xA + xB) / 2, ym = (yA + yB) / 2, lev = world2.levelAt(xm, ym), half2 = tideHalf(xm, ym);
    const bot = (x, y, n, f) => {
      const u = under(world2, x - n[0] * 1.2, y - n[1] * 1.2);
      return u[1] ? Math.min(f, u[2]) - 1.4 : Math.min(f, u[0]) - 0.5;
    };
    const fA = W.F[i] + (W.F[i + 1] - W.F[i]) * t0, tA = W.T[i] + (W.T[i + 1] - W.T[i]) * t0, fB = W.F[i] + (W.F[i + 1] - W.F[i]) * t1, tB = W.T[i] + (W.T[i + 1] - W.T[i]) * t1;
    const bA = bot(xA, yA, nA, fA), bB = bot(xB, yB, nB, fB);
    const mA = Math.hypot(nA[0], nA[1]) || 1, mB = Math.hypot(nB[0], nB[1]) || 1;
    const fx = -(nA[0] / mA + nB[0] / mB) / 2, fy = -(nA[1] / mA + nB[1] / mB) / 2;
    centre(M2, P2, xm, ym, (tA + tB) / 2);
    const at = (x, y, n, e, h, u, v) => [x + n[0] * e, y + n[1] * e, h, u, v];
    if (kind === 1) {
      const e0 = -0.12, e1 = e0 + WTH[mat], cap2 = Math.max(W.cap ? W.cap[wi] : 0.3, 0.05), cA = tA + cap2, cB = tB + cap2;
      setMat(M2, WFACE[mat], seed, lev, half2, 1);
      quad(M2, P2, at(xA, yA, nA, e0, bA, s0, bA), at(xB, yB, nB, e0, bB, s1, bB), at(xB, yB, nB, e0, cB, s1, cB), at(xA, yA, nA, e0, cA, s0, cA), fx, fy, 0);
      setMat(M2, WTOP[mat], seed, lev, half2, 1);
      quad(M2, P2, at(xA, yA, nA, e0, cA, s0, 0), at(xB, yB, nB, e0, cB, s1, 0), at(xB, yB, nB, e1, cB, s1, e1 - e0), at(xA, yA, nA, e1, cA, s0, e1 - e0), 0, 0, 1);
      quad(M2, P2, at(xA, yA, nA, e1, cA, s0, cA), at(xB, yB, nB, e1, cB, s1, cB), at(xB, yB, nB, e1, tB - 0.6, s1, tB - 0.6), at(xA, yA, nA, e1, tA - 0.6, s0, tA - 0.6), -fx, -fy, 0);
      const endCap = (x, y, n, b, cc, t, dir) => quad(M2, P2, at(x, y, n, e0, b, 0, b), at(x, y, n, e1, Math.min(t - 0.6, b + 1), e1 - e0, b), at(x, y, n, e1, cc, e1 - e0, cc), at(x, y, n, e0, cc, 0, cc), ux * dir, uy * dir, 0);
      setMat(M2, WFACE[mat], seed, lev, half2, 1);
      if (i === a && !(jn & 1)) endCap(xA, yA, nA, bA, cA, tA, -1);
      if (i + 1 === a + c2 - 1 && !(jn & 2)) endCap(xB, yB, nB, bB, cB, tB, 1);
      if (mat === 3) {
        setMat(M2, MAT.PILE, seed, lev, half2, 1);
        for (let k = Math.ceil(s0 / 2.4); k * 2.4 < s1; k++) {
          const t = (k * 2.4 - s0) / len, x = xA + (xB - xA) * t, y = yA + (yB - yA) * t, n0 = nA[0] + (nB[0] - nA[0]) * t, n1 = nA[1] + (nB[1] - nA[1]) * t;
          post2(M2, P2, x + n0 * (e0 - 0.1), y + n1 * (e0 - 0.1), ux, uy, 0.15, 0.15, bA + (bB - bA) * t, tA + (tB - tA) * t + cap2 + 0.25);
        }
      }
      return true;
    }
    setMat(M2, MAT.ARMOR, seed, lev, half2, 1);
    const step = 1.5, ts = [0];
    for (let k = Math.ceil(s0 / step + 1e-6); k * step < s1 - 0.3; k++) ts.push(k * step - s0);
    ts.push(len);
    const rows = [];
    for (const t of ts) {
      const f = t / len, x = xA + (xB - xA) * f, y = yA + (yB - yA) * f;
      const n = [nA[0] + (nB[0] - nA[0]) * f, nA[1] + (nB[1] - nA[1]) * f];
      const top = tA + (tB - tA) * f, b = bA + (bB - bA) * f, H = Math.max(top - b, 0.6), run = clamp2(1.5 * H, 1.2, 10);
      const sk = Math.round((s0 + t) * 4), j = (r) => (hash2(wi * 7 + r, sk) - 0.5) * 0.7;
      const prof = [[0.7, top + 0.06], [0, top + 0.16 + j(1) * 0.5], [-run * 0.34, top - H * 0.34 + j(2)], [-run * 0.67, top - H * 0.67 + j(3)], [-run - 0.4, b]];
      let dv = 0;
      const row = prof.map(([e, h], q) => {
        if (q) dv += Math.hypot(e - prof[q - 1][0], h - prof[q - 1][1]);
        return [x + n[0] * e, y + n[1] * e, h, s0 + t, dv];
      });
      rows.push(row);
    }
    for (let k = 0; k + 1 < rows.length; k++)
      for (let q = 0; q + 1 < 5; q++) quad(M2, P2, rows[k][q], rows[k + 1][q], rows[k + 1][q + 1], rows[k][q + 1], fx, fy, 1.2);
    const endFan = (row, dir) => {
      for (let q = 0; q + 2 < 5; q++) tri(M2, P2, row[4], row[q], row[q + 1], ux * dir, uy * dir, 0);
    };
    if (i === a && !(jn & 1)) endFan(rows[0], -1);
    if (i + 1 === a + c2 - 1 && !(jn & 2)) endFan(rows[rows.length - 1], 1);
    return true;
  }
  function coastIn(reg, ix, iy, s2) {
    const f = reg && reg.feat;
    if (!f || !f.nC) return false;
    if (!f.cBox) {
      f.cBox = new Float32Array(f.nC * 4);
      for (let g = 0; g < f.nC; g++) {
        let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        for (let q = f.cStart[g]; q < f.cStart[g] + f.cCount[g]; q++) {
          x0 = Math.min(x0, f.cx[q]);
          x1 = Math.max(x1, f.cx[q]);
          y0 = Math.min(y0, f.cy[q]);
          y1 = Math.max(y1, f.cy[q]);
        }
        const m = f.cW[g] + 12;
        f.cBox.set([reg.x0 + x0 - m, reg.y0 + y0 - m, reg.x0 + x1 + m, reg.y0 + y1 + m], g * 4);
      }
    }
    const X0 = ix * s2, Y0 = iy * s2;
    for (let g = 0; g < f.nC; g++) if (f.cBox[g * 4 + 2] >= X0 && f.cBox[g * 4] < X0 + s2 && f.cBox[g * 4 + 3] >= Y0 && f.cBox[g * 4 + 1] < Y0 + s2) return true;
    return false;
  }
  function triangulate(xs, ys) {
    const n = xs.length, V2 = Array.from({ length: n }, (_, i) => i), out = [];
    const area22 = (a, b, c2) => (xs[b] - xs[a]) * (ys[c2] - ys[a]) - (ys[b] - ys[a]) * (xs[c2] - xs[a]);
    const inside2 = (a, b, c2, p) => area22(a, b, p) >= 0 && area22(b, c2, p) >= 0 && area22(c2, a, p) >= 0;
    let guard = 0;
    while (V2.length > 3 && guard++ < n * n) {
      let cut = false;
      for (let k = 0; k < V2.length; k++) {
        const a = V2[(k + V2.length - 1) % V2.length], b = V2[k], c2 = V2[(k + 1) % V2.length];
        if (area22(a, b, c2) <= 1e-9) continue;
        let ok = true;
        for (const p of V2) if (p !== a && p !== b && p !== c2 && inside2(a, b, c2, p)) {
          ok = false;
          break;
        }
        if (!ok) continue;
        out.push(a, b, c2);
        V2.splice(k, 1);
        cut = true;
        break;
      }
      if (!cut) break;
    }
    if (V2.length === 3) out.push(V2[0], V2[1], V2[2]);
    return out;
  }
  var PIER_DECK = [MAT.PLANKS, MAT.CONCRETE, MAT.METAL];
  function addCoast(M2, world2, reg, ix, iy, s2, P2) {
    const f = reg.feat, X0 = ix * s2, Y0 = iy * s2, inT = (x, y) => x >= X0 && x < X0 + s2 && wrapY(y) >= Y0 && wrapY(y) < Y0 + s2;
    let count = 0;
    for (let g = 0; g < f.nC; g++) {
      if (f.cBox[g * 4 + 2] < X0 || f.cBox[g * 4] >= X0 + s2 || f.cBox[g * 4 + 3] < Y0 || f.cBox[g * 4 + 1] >= Y0 + s2) continue;
      const a0 = f.cStart[g], n = f.cCount[g], kind = f.cKind[g], sub = f.cSub[g], top = f.cTop[g], w = f.cW[g], seed = f.cSeed[g];
      const xs = new Float64Array(n), ys = new Float64Array(n);
      for (let q = 0; q < n; q++) {
        xs[q] = reg.x0 + f.cx[a0 + q];
        ys[q] = reg.y0 + f.cy[a0 + q];
      }
      if (kind === 1) count += mound(M2, world2, P2, xs, ys, top, w, sub, seed, inT);
      else if (kind === 2) {
        const c2 = ringCentre(xs, ys);
        if (inT(c2[0], c2[1])) count += moundArea(M2, world2, P2, xs, ys, top, w, seed);
      } else if (kind === 3) count += timberGroin(M2, world2, P2, xs, ys, top, seed, inT);
      else if (kind === 4) count += pier(M2, world2, P2, xs, ys, top, w, sub, seed, inT);
      else if (kind === 5) {
        const c2 = ringCentre(xs, ys);
        if (inT(c2[0], c2[1])) count += pierArea(M2, world2, P2, xs, ys, top, sub, seed);
      }
    }
    return count;
  }
  function ringCentre(xs, ys) {
    let x = 0, y = 0;
    for (let q = 0; q < xs.length; q++) {
      x += xs[q];
      y += ys[q];
    }
    return [x / xs.length, y / ys.length];
  }
  function stations(xs, ys, step) {
    const out = [];
    let s2 = 0;
    for (let q = 0; q + 1 < xs.length; q++) {
      const dx = xs[q + 1] - xs[q], dy = ys[q + 1] - ys[q], l = Math.hypot(dx, dy);
      if (l < 1e-6) continue;
      const tx = dx / l, ty = dy / l;
      if (!out.length) out.push([xs[q], ys[q], s2, tx, ty]);
      else {
        const p = out[out.length - 1];
        const ax2 = p[3] + tx, ay = p[4] + ty, al = Math.hypot(ax2, ay) || 1;
        p[3] = ax2 / al;
        p[4] = ay / al;
      }
      for (let k = Math.floor(s2 / step) + 1; k * step < s2 + l - 0.25; k++) {
        const t = k * step - s2;
        out.push([xs[q] + tx * t, ys[q] + ty * t, k * step, tx, ty]);
      }
      s2 += l;
      out.push([xs[q + 1], ys[q + 1], s2, tx, ty]);
    }
    return out;
  }
  function mound(M2, world2, P2, xs, ys, top, cw, sub, seed, inT) {
    const st2 = stations(xs, ys, 1.6);
    if (st2.length < 2) return 0;
    const lev0 = world2.levelAt(xs[0], ys[0]), half2 = tideHalf(xs[0], ys[0]), size = clamp2(0.55 + 0.25 * cw, 0.9, 2.2);
    const L2 = st2[st2.length - 1][2];
    const prof = [];
    const make = (x, y, sAt, tx, ty, kc, kh) => {
      const u = under(world2, x, y), water = u[1], bed = water ? u[2] - 1.2 : u[0] - 0.4;
      if (!water && u[0] > top + 0.15) return null;
      const H = Math.max(top - bed, 0.4), run = 1.5 * H, nx = -ty, ny = tx, c2 = cw * 0.5 * kc;
      const crest = bed + (top - bed) * kh, hk = Math.round(sAt * 2);
      const j = (r) => (hash2(seed * 13 + r, hk) - 0.5) * 0.5 * size;
      const P7 = [[-(c2 + run * kh), bed], [-(c2 + 0.45 * run * kh), crest - 0.55 * H * kh + j(1)], [-c2, crest + j(2) * 0.9], [0, crest + j(3) * 0.8], [c2, crest + j(4) * 0.9], [c2 + 0.45 * run * kh, crest - 0.55 * H * kh + j(5)], [c2 + run * kh, bed]];
      let dv = 0;
      return P7.map(([o, h], q) => {
        if (q) dv += Math.hypot(o - P7[q - 1][0], h - P7[q - 1][1]);
        return [x + nx * o, y + ny * o, h, sAt, dv];
      });
    };
    const a = st2[0], b = st2[st2.length - 1];
    const H0 = Math.max(top - under(world2, a[0], a[1])[0], 0.4) * 1.5, H1 = Math.max(top - under(world2, b[0], b[1])[0], 0.4) * 1.5;
    const list = [[a[0] - a[3] * H0, a[1] - a[4] * H0, -H0, a[3], a[4], 0.05, 0.02], [a[0] - a[3] * H0 * 0.5, a[1] - a[4] * H0 * 0.5, -H0 * 0.5, a[3], a[4], 0.45, 0.6]];
    for (const q of st2) list.push([q[0], q[1], q[2], q[3], q[4], 1, 1]);
    list.push([b[0] + b[3] * H1 * 0.5, b[1] + b[4] * H1 * 0.5, L2 + H1 * 0.5, b[3], b[4], 0.45, 0.6], [b[0] + b[3] * H1, b[1] + b[4] * H1, L2 + H1, b[3], b[4], 0.05, 0.02]);
    for (const q of list) prof.push(make(...q));
    let n = 0;
    setMat(M2, MAT.ARMOR, seed, lev0, half2, size);
    for (let k = 0; k + 1 < list.length; k++) {
      const A = prof[k], B = prof[k + 1];
      if (!A || !B) continue;
      const mx = (list[k][0] + list[k + 1][0]) / 2, my = (list[k][1] + list[k + 1][1]) / 2;
      if (!inT(mx, my)) continue;
      centre(M2, P2, mx, my, top);
      for (let q = 0; q + 1 < 7; q++) {
        const side = q < 3 ? -1 : 1, nx = -list[k][4] * side, ny = list[k][3] * side;
        quad(M2, P2, A[q], B[q], B[q + 1], A[q + 1], nx * 0.5, ny * 0.5, 1);
      }
      n++;
    }
    return n;
  }
  function moundArea(M2, world2, P2, xs, ys, top, run0, seed) {
    const n = xs.length;
    if (n < 3) return 0;
    const lev0 = world2.levelAt(xs[0], ys[0]), half2 = tideHalf(xs[0], ys[0]);
    const c2 = ringCentre(xs, ys);
    setMat(M2, MAT.ARMOR, seed, lev0, half2, 1.8);
    centre(M2, P2, c2[0], c2[1], top);
    const tris = triangulate(xs, ys);
    const tj = (q) => top + (hash2(seed * 31 + q, 7) - 0.5) * 0.35;
    for (let t = 0; t < tris.length; t += 3) {
      const A = tris[t], B = tris[t + 1], C2 = tris[t + 2];
      tri(M2, P2, [xs[A], ys[A], tj(A), xs[A] - c2[0], ys[A] - c2[1]], [xs[B], ys[B], tj(B), xs[B] - c2[0], ys[B] - c2[1]], [xs[C2], ys[C2], tj(C2), xs[C2] - c2[0], ys[C2] - c2[1]], 0, 0, 1);
    }
    const rows = [];
    let sAt = 0;
    for (let q = 0; q < n; q++) {
      const p = (q + n - 1) % n, r = (q + 1) % n;
      let ax2 = ys[q] - ys[p], ay = -(xs[q] - xs[p]);
      const al = Math.hypot(ax2, ay) || 1;
      ax2 /= al;
      ay /= al;
      let bx = ys[r] - ys[q], by = -(xs[r] - xs[q]);
      const bl = Math.hypot(bx, by) || 1;
      bx /= bl;
      by /= bl;
      let mx = ax2 + bx, my = ay + by;
      const ml = Math.hypot(mx, my) || 1;
      mx /= ml;
      my /= ml;
      const k = 1 / Math.max(0.5, mx * ax2 + my * ay);
      if (q) sAt += Math.hypot(xs[q] - xs[q - 1], ys[q] - ys[q - 1]);
      const u = under(world2, xs[q] + mx * run0, ys[q] + my * run0), bed = u[1] ? u[2] - 1.2 : u[0] - 0.4;
      const H = Math.max(top - bed, 0.4), run = Math.max(run0, 1.5 * H) * k;
      const j = (hash2(seed * 17 + q, 3) - 0.5) * 0.4;
      rows.push([[xs[q], ys[q], tj(q), sAt, 0], [xs[q] + mx * run * 0.45, ys[q] + my * run * 0.45, top - 0.55 * H + j, sAt, H * 0.9], [xs[q] + mx * run, ys[q] + my * run, bed, sAt, H * 1.8]]);
    }
    for (let q = 0; q < n; q++) {
      const A = rows[q], B = rows[(q + 1) % n], ox = (A[2][0] + B[2][0]) / 2 - c2[0], oy = (A[2][1] + B[2][1]) / 2 - c2[1];
      for (let r = 0; r < 2; r++) quad(M2, P2, A[r], B[r], B[r + 1], A[r + 1], ox, oy, 0.5);
    }
    return 1;
  }
  function timberGroin(M2, world2, P2, xs, ys, top, seed, inT) {
    const st2 = stations(xs, ys, 2);
    if (st2.length < 2) return 0;
    const lev0 = world2.levelAt(xs[0], ys[0]), half2 = tideHalf(xs[0], ys[0]);
    let n = 0;
    const bots = st2.map((q) => {
      const u = under(world2, q[0], q[1]);
      return !u[1] && u[0] > top - 0.1 ? null : u[1] ? u[2] - 1 : u[0] - 0.6;
    });
    for (let k = 0; k + 1 < st2.length; k++) {
      const A = st2[k], B = st2[k + 1];
      if (bots[k] === null || bots[k + 1] === null) continue;
      if (!inT((A[0] + B[0]) / 2, (A[1] + B[1]) / 2)) continue;
      centre(M2, P2, (A[0] + B[0]) / 2, (A[1] + B[1]) / 2, top);
      setMat(M2, MAT.TIMBER, seed, lev0, half2, 1);
      const nx = -A[4], ny = A[3], e = 0.11;
      for (const sd of [-1, 1]) quad(
        M2,
        P2,
        [A[0] + nx * e * sd, A[1] + ny * e * sd, bots[k], A[2], bots[k]],
        [B[0] + nx * e * sd, B[1] + ny * e * sd, bots[k + 1], B[2], bots[k + 1]],
        [B[0] + nx * e * sd, B[1] + ny * e * sd, top, B[2], top],
        [A[0] + nx * e * sd, A[1] + ny * e * sd, top, A[2], top],
        nx * sd,
        ny * sd,
        0
      );
      quad(M2, P2, [A[0] - nx * e, A[1] - ny * e, top, A[2], 0], [B[0] - nx * e, B[1] - ny * e, top, B[2], 0], [B[0] + nx * e, B[1] + ny * e, top, B[2], 0.22], [A[0] + nx * e, A[1] + ny * e, top, A[2], 0.22], 0, 0, 1);
      setMat(M2, MAT.PILE, seed, lev0, half2, 1);
      post2(M2, P2, A[0], A[1], A[3], A[4], 0.16, 0.16, bots[k], top + 0.25);
      if (k + 2 === st2.length) post2(M2, P2, B[0], B[1], B[3], B[4], 0.16, 0.16, bots[k + 1], top + 0.25);
      n++;
    }
    return n;
  }
  function pier(M2, world2, P2, xs, ys, top, w, sub, seed, inT) {
    const floating = !!(sub & 1), dm = PIER_DECK[sub >> 1 & 3], th = floating ? 0.45 : 0.35, hw = w / 2;
    const st2 = stations(xs, ys, 4);
    if (st2.length < 2) return 0;
    const lev0 = world2.levelAt(xs[0], ys[0]), half2 = tideHalf(xs[0], ys[0]);
    const land = st2.map((q) => {
      const u = under(world2, q[0], q[1]);
      return !u[1] && u[0] > top - 0.08;
    });
    let n = 0;
    const L2 = st2[st2.length - 1][2];
    for (let k = 0; k + 1 < st2.length; k++) {
      const A = st2[k], B = st2[k + 1];
      if (land[k] && land[k + 1]) continue;
      if (!inT((A[0] + B[0]) / 2, (A[1] + B[1]) / 2)) continue;
      centre(M2, P2, (A[0] + B[0]) / 2, (A[1] + B[1]) / 2, top);
      const an = [-A[4], A[3]], bn = [-B[4], B[3]];
      const c2 = (S, nn, e, h, u, v) => [S[0] + nn[0] * e, S[1] + nn[1] * e, h, u, v];
      setMat(M2, dm, seed, lev0, half2, 1);
      quad(M2, P2, c2(A, an, -hw, top, A[2], -hw), c2(B, bn, -hw, top, B[2], -hw), c2(B, bn, hw, top, B[2], hw), c2(A, an, hw, top, A[2], hw), 0, 0, 1);
      setMat(M2, dm === MAT.PLANKS ? MAT.TIMBER : dm, seed, lev0, half2, 1);
      for (const sd of [-1, 1]) quad(M2, P2, c2(A, an, hw * sd, top - th, A[2], top - th), c2(B, bn, hw * sd, top - th, B[2], top - th), c2(B, bn, hw * sd, top, B[2], top), c2(A, an, hw * sd, top, A[2], top), an[0] * sd, an[1] * sd, 0);
      quad(M2, P2, c2(A, an, -hw, top - th, A[2], 0), c2(B, bn, -hw, top - th, B[2], 0), c2(B, bn, hw, top - th, B[2], w), c2(A, an, hw, top - th, A[2], w), 0, 0, -1);
      const endFace = (S, nn, dir) => quad(M2, P2, c2(S, nn, -hw, top - th, 0, top - th), c2(S, nn, hw, top - th, w, top - th), c2(S, nn, hw, top, w, top), c2(S, nn, -hw, top, 0, top), S[3] * dir, S[4] * dir, 0);
      if (k === 0) endFace(A, an, -1);
      if (k + 2 === st2.length) endFace(B, bn, 1);
      setMat(M2, MAT.PILE, seed, lev0, half2, 1);
      const every = floating ? 10 : 3;
      for (let m = Math.ceil(A[2] / every + 1e-6); m * every < B[2] + 1e-6 && m * every <= L2; m++) {
        const t = (m * every - A[2]) / Math.max(B[2] - A[2], 1e-6), x = A[0] + (B[0] - A[0]) * t, y = A[1] + (B[1] - A[1]) * t;
        const u = under(world2, x, y);
        if (!u[1] && u[0] > top - th - 0.2) continue;
        const bed = u[1] ? u[2] - 1.5 : u[0] - 0.3;
        if (floating) {
          post2(M2, P2, x + an[0] * (hw + 0.22), y + an[1] * (hw + 0.22), A[3], A[4], 0.16, 0.16, bed, top + 1.6);
          continue;
        }
        const offs = w > 5 ? [-hw + 0.3, 0, hw - 0.3] : [-hw + 0.25, hw - 0.25];
        for (const o of offs) post2(M2, P2, x + an[0] * o, y + an[1] * o, A[3], A[4], 0.14, 0.14, bed, top - th);
      }
      n++;
    }
    return n;
  }
  function pierArea(M2, world2, P2, xs, ys, top, sub, seed) {
    const n = xs.length;
    if (n < 3) return 0;
    const floating = !!(sub & 1), dm = PIER_DECK[sub >> 1 & 3], th = floating ? 0.45 : 0.35;
    let onLand = 0;
    for (let q = 0; q < n; q++) {
      const u = under(world2, xs[q], ys[q]);
      if (!u[1] && u[0] > top - 0.08) onLand++;
    }
    if (onLand === n) return 0;
    const lev0 = world2.levelAt(xs[0], ys[0]), half2 = tideHalf(xs[0], ys[0]), c2 = ringCentre(xs, ys);
    let bx = 1, by = 0, bl = 0;
    for (let q = 0; q < n; q++) {
      const r = (q + 1) % n, dx = xs[r] - xs[q], dy = ys[r] - ys[q], l = Math.hypot(dx, dy);
      if (l > bl) {
        bl = l;
        bx = dx / l;
        by = dy / l;
      }
    }
    centre(M2, P2, c2[0], c2[1], top);
    setMat(M2, dm, seed, lev0, half2, 1);
    const tris = triangulate(xs, ys);
    const uvp = (q) => [xs[q], ys[q], top, (xs[q] - c2[0]) * bx + (ys[q] - c2[1]) * by, -(xs[q] - c2[0]) * by + (ys[q] - c2[1]) * bx];
    for (let t = 0; t < tris.length; t += 3) tri(M2, P2, uvp(tris[t]), uvp(tris[t + 1]), uvp(tris[t + 2]), 0, 0, 1);
    setMat(M2, dm === MAT.PLANKS ? MAT.TIMBER : dm, seed, lev0, half2, 1);
    let sAt = 0;
    for (let q = 0; q < n; q++) {
      const r = (q + 1) % n, dx = xs[r] - xs[q], dy = ys[r] - ys[q], l = Math.hypot(dx, dy);
      if (l < 1e-6) continue;
      quad(M2, P2, [xs[q], ys[q], top - th, sAt, top - th], [xs[r], ys[r], top - th, sAt + l, top - th], [xs[r], ys[r], top, sAt + l, top], [xs[q], ys[q], top, sAt, top], dy, -dx, 0);
      sAt += l;
    }
    setMat(M2, MAT.PILE, seed, lev0, half2, 1);
    const every = floating ? 10 : 3;
    let acc = 0;
    for (let q = 0; q < n; q++) {
      const r = (q + 1) % n, dx = xs[r] - xs[q], dy = ys[r] - ys[q], l = Math.hypot(dx, dy);
      if (l < 1e-6) continue;
      const ux = dx / l, uy = dy / l;
      for (let m = Math.ceil(acc / every + 1e-6); m * every < acc + l; m++) {
        const t = m * every - acc, x = xs[q] + ux * t - uy * 0.3 * 1, y = ys[q] + uy * t + ux * 0.3;
        const u = under(world2, x, y);
        if (!u[1] && u[0] > top - th - 0.2) continue;
        const bed = u[1] ? u[2] - 1.5 : u[0] - 0.3;
        post2(M2, P2, x, y, ux, uy, 0.14, 0.14, bed, floating ? top + 1.6 : top - th);
      }
      acc += l;
    }
    return 1;
  }

  // src/dams.js
  var _n2 = [0, 0, 0];
  function vtx2(M2, P2, x, y, h, n, tu, tv) {
    const q = P2(x, y, h);
    return M2.v(q[0], q[1], q[2], n[0], n[2], -n[1], tu, tv);
  }
  function quad2(M2, P2, a, b, c2, d, hx, hy, hz) {
    const ux = c2[0] - a[0], uy = c2[1] - a[1], uz = c2[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) return;
    if (nx * hx + ny * hy + nz * hz < 0) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    _n2[0] = nx / l;
    _n2[1] = ny / l;
    _n2[2] = nz / l;
    M2.quad(
      vtx2(M2, P2, a[0], a[1], a[2], _n2, a[3], a[4]),
      vtx2(M2, P2, b[0], b[1], b[2], _n2, b[3], b[4]),
      vtx2(M2, P2, c2[0], c2[1], c2[2], _n2, c2[3], c2[4]),
      vtx2(M2, P2, d[0], d[1], d[2], _n2, d[3], d[4])
    );
  }
  function setMat2(M2, mat, seed, lev, half2, size) {
    M2.M[0] = mat;
    M2.M[1] = 0;
    M2.M[2] = 0;
    M2.M[3] = seed & 255;
    M2.W[0] = lev;
    M2.W[1] = half2;
    M2.W[2] = size;
    M2.W[3] = 0;
    M2.K[0] = M2.K[1] = M2.K[2] = M2.K[3] = 0;
  }
  function damsIn(world2, ix, iy, s2) {
    return !!world2.dams && world2.damsNear(ix * s2, iy * s2, s2);
  }
  function stations2(X, Y, step) {
    const out = [];
    let s0 = 0;
    for (let q = 0; q + 1 < X.length; q++) {
      const dx = X[q + 1] - X[q], dy = Y[q + 1] - Y[q], l = Math.hypot(dx, dy);
      if (l < 1e-6) continue;
      const tx = dx / l, ty = dy / l;
      if (!out.length) out.push([X[q], Y[q], 0, tx, ty]);
      else {
        const p = out[out.length - 1];
        const ax2 = p[3] + tx, ay = p[4] + ty, al = Math.hypot(ax2, ay) || 1;
        p[3] = ax2 / al;
        p[4] = ay / al;
      }
      for (let k = Math.floor(s0 / step) + 1; k * step < s0 + l - 0.25; k++) {
        const t = k * step - s0;
        out.push([X[q] + tx * t, Y[q] + ty * t, k * step, tx, ty]);
      }
      s0 += l;
      out.push([X[q + 1], Y[q + 1], s0, tx, ty]);
    }
    return out;
  }
  function addDams(M2, world2, ix, iy, s2, P2) {
    const X0 = ix * s2, Y0 = iy * s2, D2 = world2.dams.D, seen = /* @__PURE__ */ new Set();
    let count = 0;
    for (let cy = Math.floor(Y0 / DCELL); cy <= Math.floor((Y0 + s2) / DCELL); cy++)
      for (let cx = Math.floor(X0 / DCELL); cx <= Math.floor((X0 + s2) / DCELL); cx++) {
        for (const i of world2.dams.cells.get(cy * 65536 + cx) || []) {
          if (seen.has(i)) continue;
          seen.add(i);
          const b = D2[i].sbox;
          if (b[2] < X0 || b[0] > X0 + s2 || b[3] < Y0 || b[1] > Y0 + s2) continue;
          count += dam(M2, world2, P2, D2[i], X0, Y0, s2);
        }
      }
    return count;
  }
  function dam(M2, world2, P2, d, X0, Y0, s2) {
    const st2 = stations2(d.X, d.Y, 2), w = d.w, top = d.top, up = d.up, dn = d.dn, sd = d.sd;
    const face = d.m === 2 ? MAT.SEASTONE : MAT.SEACONC, seed = d.id * 37 + 5 & 255;
    const a = -w / 2, b = w / 2, run = 0.75 * (top - dn + 1.2);
    const prof = st2.map(([x, y, sa, tx, ty]) => {
      const nx = -ty * sd, ny = tx * sd;
      if (world2._damSpill(d, sa, 0)) return { x, y, nx, ny, sa, spill: true, p: [[a, up - 1.2], [a, top], [b, top], [b + run, dn - 1.2]] };
      const gU = world2.groundH(x + nx * (a - 0.4), y + ny * (a - 0.4), true), gD = world2.groundH(x + nx * (b + 0.4), y + ny * (b + 0.4), true);
      if (Math.min(gU, gD) > top - 0.15) return null;
      return { x, y, nx, ny, sa, spill: false, p: [[a, Math.min(gU, top) - 0.4], [a, top], [b, top], [b, Math.min(gD, top) - 0.4]] };
    });
    const at = (q, k) => {
      const e = q.p[k][0];
      return [q.x + q.nx * e, q.y + q.ny * e, q.p[k][1]];
    };
    let count = 0;
    for (let k = 0; k + 1 < st2.length; k++) {
      const A = prof[k], B = prof[k + 1];
      if (!A || !B) continue;
      const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2;
      if (mx < X0 || mx >= X0 + s2 || my < Y0 || my >= Y0 + s2) continue;
      const ux = B.x - A.x, uy = B.y - A.y, nx = (A.nx + B.nx) / 2, ny = (A.ny + B.ny) / 2;
      const q = P2(mx, my, top);
      M2.C[0] = q[0];
      M2.C[1] = q[1];
      M2.C[2] = q[2];
      const v = (Q, k2, u, t) => {
        const p = at(Q, k2);
        return [p[0], p[1], p[2], u, t];
      };
      setMat2(M2, face, seed, up, 0, 1);
      quad2(M2, P2, v(A, 0, A.sa, A.p[0][1]), v(B, 0, B.sa, B.p[0][1]), v(B, 1, B.sa, top), v(A, 1, A.sa, top), -nx, -ny, 0);
      setMat2(M2, face, seed, A.spill && B.spill ? top : up, 0, 1);
      quad2(M2, P2, v(A, 1, A.sa, 0), v(B, 1, B.sa, 0), v(B, 2, B.sa, w), v(A, 2, A.sa, w), 0, 0, 1);
      const fall = !!d.f && A.spill && B.spill, len = Math.hypot(run, top - dn + 1.2);
      if (fall) setMat2(M2, MAT.FALLS, seed, dn, 0, len * (top - dn) / (top - dn + 1.2));
      else setMat2(M2, face, seed, dn, 0, 1);
      const fu = (Q, k2) => fall ? k2 === 2 ? 0 : len : Q.p[k2][1];
      quad2(M2, P2, v(A, 2, A.sa, fu(A, 2)), v(B, 2, B.sa, fu(B, 2)), v(B, 3, B.sa, fu(B, 3)), v(A, 3, A.sa, fu(A, 3)), nx, ny, 0.3);
      const cap2 = (Q, dir) => {
        setMat2(M2, face, seed, up, 0, 1);
        const p0 = v(Q, 0, 0, Q.p[0][1]), p1 = v(Q, 1, 0, top), p2 = v(Q, 2, w, top), p32 = v(Q, 3, w + (Q.spill ? run : 0), Q.p[3][1]);
        quad2(M2, P2, p0, p1, p2, p32, ux * dir, uy * dir, 0);
      };
      if (k === 0 || !prof[k - 1]) cap2(A, -1);
      if (k + 2 === st2.length || !prof[k + 2]) cap2(B, 1);
      count++;
    }
    return count;
  }

  // src/solar.js
  var PITCH2 = 5.5;
  var DEPTH = 3.6;
  var LOW = 0.8;
  var RISE = Math.tan(25 * Math.PI / 180);
  var POST = 8;
  var RUN = 24;
  var _n3 = [0, 0, 0];
  function vtx3(M2, P2, x, y, h, n, tu, tv) {
    const q = P2(x, y, h);
    return M2.v(q[0], q[1], q[2], n[0], n[2], -n[1], tu, tv);
  }
  function quad3(M2, P2, a, b, c2, d, hx, hy, hz) {
    const ux = c2[0] - a[0], uy = c2[1] - a[1], uz = c2[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) return;
    if (nx * hx + ny * hy + nz * hz < 0) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    _n3[0] = nx / l;
    _n3[1] = ny / l;
    _n3[2] = nz / l;
    M2.quad(
      vtx3(M2, P2, a[0], a[1], a[2], _n3, a[3], a[4]),
      vtx3(M2, P2, b[0], b[1], b[2], _n3, b[3], b[4]),
      vtx3(M2, P2, c2[0], c2[1], c2[2], _n3, c2[3], c2[4]),
      vtx3(M2, P2, d[0], d[1], d[2], _n3, d[3], d[4])
    );
  }
  function setMat3(M2, mat, seed, under2) {
    M2.M[0] = mat;
    M2.M[1] = 0;
    M2.M[2] = 0;
    M2.M[3] = seed & 255;
    M2.W[0] = -100;
    M2.W[1] = 0;
    M2.W[2] = 1;
    M2.W[3] = under2 ? 1 : 0;
    M2.K[0] = M2.K[1] = M2.K[2] = M2.K[3] = 0;
  }
  function solarIn(world2, ix, iy, s2) {
    const S = world2.solar;
    if (!S) return false;
    const X0 = ix * s2, Y0 = iy * s2;
    for (let cy = Math.floor(Y0 / DCELL); cy <= Math.floor((Y0 + s2) / DCELL); cy++)
      for (let cx = Math.floor(X0 / DCELL); cx <= Math.floor((X0 + s2) / DCELL); cx++)
        for (const i of S.cells.get(cy * 65536 + cx) || []) {
          const b = S.B[i].box;
          if (b[2] >= X0 && b[0] <= X0 + s2 && b[3] >= Y0 && b[1] <= Y0 + s2) return true;
        }
    return false;
  }
  function spans(R3, v) {
    const xs = [];
    for (const [U, V2] of R3) {
      for (let k = 0, n = U.length; k < n; k++) {
        const a = (k + n - 1) % n, va = V2[a], vb = V2[k];
        if (va > v !== vb > v) xs.push(U[a] + (U[k] - U[a]) * (v - va) / (vb - va));
      }
    }
    xs.sort((p, q) => p - q);
    const out = [];
    for (let k = 0; k + 1 < xs.length; k += 2) out.push([xs[k], xs[k + 1]]);
    return out;
  }
  function both(A, B) {
    const out = [];
    for (const [a0, a1] of A) for (const [b0, b1] of B) {
      const l = Math.max(a0, b0), r = Math.min(a1, b1);
      if (r > l) out.push([l, r]);
    }
    return out;
  }
  function addSolar(M2, world2, ix, iy, s2, P2) {
    const S = world2.solar, X0 = ix * s2, Y0 = iy * s2, seen = /* @__PURE__ */ new Set();
    let count = 0;
    for (let cy = Math.floor(Y0 / DCELL); cy <= Math.floor((Y0 + s2) / DCELL); cy++)
      for (let cx = Math.floor(X0 / DCELL); cx <= Math.floor((X0 + s2) / DCELL); cx++)
        for (const i of S.cells.get(cy * 65536 + cx) || []) {
          if (seen.has(i)) continue;
          seen.add(i);
          const b = S.B[i].box;
          if (b[2] < X0 || b[0] > X0 + s2 || b[3] < Y0 || b[1] > Y0 + s2) continue;
          count += block(M2, world2, P2, S.B[i], i, X0, Y0, s2);
        }
    return count;
  }
  function block(M2, world2, P2, B, idx, X0, Y0, s2) {
    const ux = Math.cos(B.a), uy = Math.sin(B.a);
    let vx = -uy, vy = ux;
    if (vy < 0) {
      vx = -vx;
      vy = -vy;
    }
    const R3 = B.rings.map(([X, Y]) => [X.map((x, k) => x * ux + Y[k] * uy), X.map((x, k) => x * vx + Y[k] * vy)]);
    const V2 = R3[0][1];
    let v0 = Infinity, v1 = -Infinity;
    for (const v of V2) {
      v0 = Math.min(v0, v);
      v1 = Math.max(v1, v);
    }
    const W = v1 - v0;
    if (W < 1.2) return 0;
    const one = W < DEPTH + 2, d = one ? Math.min(DEPTH, W - 0.4) : DEPTH;
    const rows = [];
    if (one) rows.push(v0 + (W - d) / 2);
    else for (let v = v0 + 1; v + d <= v1 - 0.5; v += PITCH2) rows.push(v);
    const at = (u, v) => [u * ux + v * vx, u * uy + v * vy];
    const seed = idx * 53 + 7 & 255, slope = Math.hypot(d, d * RISE);
    let count = 0;
    for (const rv of rows) {
      for (const [a0, a1] of both(spans(R3, rv), spans(R3, rv + d))) {
        const u0 = a0 + 0.5, u1 = a1 - 0.5;
        if (u1 - u0 < 3) continue;
        const n = Math.ceil((u1 - u0) / RUN);
        for (let q = 0; q < n; q++) {
          const ua = u0 + (u1 - u0) * q / n, ub = u0 + (u1 - u0) * (q + 1) / n;
          const [mx, my] = at((ua + ub) / 2, rv + d / 2);
          if (mx < X0 || mx >= X0 + s2 || my < Y0 || my >= Y0 + s2) continue;
          const F0 = at(ua, rv), F1 = at(ub, rv), B0 = at(ua, rv + d), B1 = at(ub, rv + d);
          const g = (p) => world2.groundH(p[0], p[1], true);
          const gF0 = g(F0), gF1 = g(F1), gB0 = g(B0), gB1 = g(B1);
          if (world2.g.water) continue;
          const zF0 = gF0 + LOW, zF1 = gF1 + LOW, zB0 = Math.max(gB0, gF0) + LOW + d * RISE, zB1 = Math.max(gB1, gF1) + LOW + d * RISE;
          const q3 = P2(mx, my, (zF0 + zB1) / 2);
          M2.C[0] = q3[0];
          M2.C[1] = q3[1];
          M2.C[2] = q3[2];
          setMat3(M2, MAT.SOLAR, seed, false);
          quad3(M2, P2, [F0[0], F0[1], zF0, ua, 0], [F1[0], F1[1], zF1, ub, 0], [B1[0], B1[1], zB1, ub, slope], [B0[0], B0[1], zB0, ua, slope], -vx * 0.4, -vy * 0.4, 1);
          setMat3(M2, MAT.SOLAR, seed, true);
          quad3(M2, P2, [F0[0], F0[1], zF0 - 0.05, ua, 0], [F1[0], F1[1], zF1 - 0.05, ub, 0], [B1[0], B1[1], zB1 - 0.05, ub, slope], [B0[0], B0[1], zB0 - 0.05, ua, slope], vx * 0.4, vy * 0.4, -1);
          setMat3(M2, MAT.METAL, seed, false);
          const k0 = Math.ceil((ua - u0) / POST - 1e-6), k1 = Math.floor((ub - u0) / POST + 1e-6);
          for (let k = k0; k <= k1; k++) {
            const u = u0 + k * POST, t = (u - ua) / (ub - ua || 1);
            for (const [vv, zTop] of [[rv + 0.3, zF0 + (zF1 - zF0) * t - 0.08], [rv + d - 0.3, zB0 + (zB1 - zB0) * t - 0.4]]) {
              const p = at(u, vv), gp = world2.groundH(p[0], p[1], true) - 0.2;
              if (zTop - gp < 0.2) continue;
              const c2 = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([su, sv]) => [p[0] + (ux * su + vx * sv) * 0.07, p[1] + (uy * su + vy * sv) * 0.07]);
              for (let e = 0; e < 4; e++) {
                const A = c2[e], Bq = c2[e + 1 & 3], hx = (A[0] + Bq[0]) / 2 - p[0], hy = (A[1] + Bq[1]) / 2 - p[1];
                quad3(M2, P2, [A[0], A[1], gp, e, gp], [Bq[0], Bq[1], gp, e + 1, gp], [Bq[0], Bq[1], zTop, e + 1, zTop], [A[0], A[1], zTop, e, zTop], hx, hy, 0);
              }
            }
          }
          count++;
        }
      }
    }
    return count;
  }

  // src/steeples.js
  var _n4 = [0, 0, 0];
  function vtx4(M2, P2, x, y, h, n, tu, tv) {
    const q = P2(x, y, h);
    return M2.v(q[0], q[1], q[2], n[0], n[2], -n[1], tu, tv);
  }
  function quad4(M2, P2, a, b, c2, d, hx, hy, hz) {
    const ux = c2[0] - a[0], uy = c2[1] - a[1], uz = c2[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) return;
    if (nx * hx + ny * hy + nz * hz < 0) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    _n4[0] = nx / l;
    _n4[1] = ny / l;
    _n4[2] = nz / l;
    M2.quad(
      vtx4(M2, P2, a[0], a[1], a[2], _n4, a[3], a[4]),
      vtx4(M2, P2, b[0], b[1], b[2], _n4, b[3], b[4]),
      vtx4(M2, P2, c2[0], c2[1], c2[2], _n4, c2[3], c2[4]),
      vtx4(M2, P2, d[0], d[1], d[2], _n4, d[3], d[4])
    );
  }
  function tri2(M2, P2, a, b, c2, hx, hy, hz) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c2[0] - a[0], vy = c2[1] - a[1], vz = c2[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) return;
    if (nx * hx + ny * hy + nz * hz < 0) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    _n4[0] = nx / l;
    _n4[1] = ny / l;
    _n4[2] = nz / l;
    M2.tri(vtx4(M2, P2, a[0], a[1], a[2], _n4, a[3], a[4]), vtx4(M2, P2, b[0], b[1], b[2], _n4, b[3], b[4]), vtx4(M2, P2, c2[0], c2[1], c2[2], _n4, c2[3], c2[4]));
  }
  function setMat4(M2, part2, fin, w, h, seed) {
    M2.M[0] = MAT.STEEPLE;
    M2.M[1] = 0;
    M2.M[2] = 0;
    M2.M[3] = seed & 255;
    M2.W[0] = part2;
    M2.W[1] = fin;
    M2.W[2] = w;
    M2.W[3] = h;
    M2.K[0] = M2.K[1] = M2.K[2] = M2.K[3] = 0;
  }
  function steeplesIn(world2, ix, iy, s2) {
    const S = world2.steeples;
    if (!S) return false;
    const X0 = ix * s2, Y0 = iy * s2, H = world2.steepleHide;
    for (let cy = Math.floor(Y0 / DCELL); cy <= Math.floor((Y0 + s2) / DCELL); cy++)
      for (let cx = Math.floor(X0 / DCELL); cx <= Math.floor((X0 + s2) / DCELL); cx++)
        for (const i of S.cells.get(cy * 65536 + cx) || []) {
          const e = S.L[i];
          if (H && H.has(e.id)) continue;
          if (e.x >= X0 && e.x < X0 + s2 && e.y >= Y0 && e.y < Y0 + s2) return true;
        }
    return false;
  }
  function addSteeples(M2, world2, ix, iy, s2, P2) {
    const S = world2.steeples, X0 = ix * s2, Y0 = iy * s2, H = world2.steepleHide;
    let count = 0;
    for (let cy = Math.floor(Y0 / DCELL); cy <= Math.floor((Y0 + s2) / DCELL); cy++)
      for (let cx = Math.floor(X0 / DCELL); cx <= Math.floor((X0 + s2) / DCELL); cx++)
        for (const i of S.cells.get(cy * 65536 + cx) || []) {
          const e = S.L[i];
          if (H && H.has(e.id)) continue;
          if (e.x < X0 || e.x >= X0 + s2 || e.y < Y0 || e.y >= Y0 + s2) continue;
          steeple(M2, P2, e, i);
          count++;
        }
    return count;
  }
  function box(M2, P2, e, a, h0, h12, part2, fin, seed, ux, uy, stage) {
    const vx = -uy, vy = ux;
    const c2 = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([su, sv]) => [e.x + (ux * su + vx * sv) * a, e.y + (uy * su + vy * sv) * a]);
    setMat4(M2, part2, fin, 2 * a, stage ? h12 - h0 : 0, seed);
    for (let k = 0; k < 4; k++) {
      const A = c2[k], B = c2[k + 1 & 3], hx = (A[0] + B[0]) / 2 - e.x, hy = (A[1] + B[1]) / 2 - e.y;
      const v0 = stage ? 0 : h0, v1 = stage ? h12 - h0 : h12;
      quad4(M2, P2, [A[0], A[1], h0, 0, v0], [B[0], B[1], h0, 2 * a, v0], [B[0], B[1], h12, 2 * a, v1], [A[0], A[1], h12, 0, v1], hx, hy, 0);
    }
    return c2;
  }
  function cap(M2, P2, c2, h, fin, seed) {
    setMat4(M2, 3, fin, 1, 0, seed);
    quad4(M2, P2, [c2[0][0], c2[0][1], h, 0, 0], [c2[1][0], c2[1][1], h, 1, 0], [c2[2][0], c2[2][1], h, 1, 1], [c2[3][0], c2[3][1], h, 0, 1], 0, 0, 1);
  }
  function steeple(M2, P2, e, i) {
    const seed = e.id * 31 + 7 & 255, fin = e.m, ux = Math.cos(e.o || 0), uy = Math.sin(e.o || 0);
    const q = P2(e.x, e.y, (e.g + e.t) / 2);
    M2.C[0] = q[0];
    M2.C[1] = q[1];
    M2.C[2] = q[2];
    const a = e.a, spire = e.s < e.t - 0.5;
    const top = spire ? e.s : e.t, bh = Math.min(5, Math.max(2.5, 0.22 * (top - e.g)));
    const b0 = top - bh;
    box(M2, P2, e, a, e.g - 0.5, b0, 0, fin, seed, ux, uy, false);
    const ledge = box(M2, P2, e, a + 0.15, b0, b0 + 0.25, 3, fin, seed, ux, uy, false);
    cap(M2, P2, ledge, b0 + 0.25, fin, seed);
    const ab = spire ? a * 0.9 : a;
    box(M2, P2, e, ab, b0 + 0.25, top, 1, fin, seed, ux, uy, true);
    const corn = box(M2, P2, e, ab + 0.15, top, top + 0.35, 3, fin, seed, ux, uy, false);
    cap(M2, P2, corn, top + 0.35, fin, seed);
    if (!spire) return;
    const r = ab * 0.92, h0 = top + 0.35, ang0 = Math.atan2(uy, ux) + Math.PI / 8;
    setMat4(M2, 2, fin, 1, 0, seed);
    const slant = Math.hypot(e.t - h0, r);
    for (let k = 0; k < 8; k++) {
      const a0 = ang0 + k * Math.PI / 4, a1 = a0 + Math.PI / 4;
      const A = [e.x + Math.cos(a0) * r, e.y + Math.sin(a0) * r, h0, 0, 0], B = [e.x + Math.cos(a1) * r, e.y + Math.sin(a1) * r, h0, 2 * r * Math.sin(Math.PI / 8), 0];
      const T = [e.x, e.y, e.t, r * Math.sin(Math.PI / 8), slant];
      const mx = (A[0] + B[0]) / 2 - e.x, my = (A[1] + B[1]) / 2 - e.y;
      tri2(M2, P2, A, B, T, mx, my, r / Math.max(e.t - h0, 0.1));
    }
  }

  // src/landmarks.js
  var ROOF5 = { FLAT: 0, GABLED: 1, HIPPED: 2, PYRAMIDAL: 3, DOME: 4, ONION: 5, CONE: 6, SKILLION: 7 };
  function landmarksIn(world2, ix, iy, s2) {
    const S = world2.landmarks;
    if (!S) return false;
    const X0 = ix * s2, Y0 = iy * s2;
    for (let cy = Math.floor(Y0 / DCELL); cy <= Math.floor((Y0 + s2) / DCELL); cy++)
      for (let cx = Math.floor(X0 / DCELL); cx <= Math.floor((X0 + s2) / DCELL); cx++)
        for (const i of S.cells.get(cy * 65536 + cx) || []) {
          const e = S.L[i];
          if (e.x >= X0 && e.x < X0 + s2 && e.y >= Y0 && e.y < Y0 + s2) return true;
        }
    return false;
  }
  function addLandmarks(M2, world2, ix, iy, s2, P2) {
    const S = world2.landmarks, X0 = ix * s2, Y0 = iy * s2;
    let count = 0;
    for (let cy = Math.floor(Y0 / DCELL); cy <= Math.floor((Y0 + s2) / DCELL); cy++)
      for (let cx = Math.floor(X0 / DCELL); cx <= Math.floor((X0 + s2) / DCELL); cx++)
        for (const i of S.cells.get(cy * 65536 + cx) || []) {
          const e = S.L[i];
          if (e.x < X0 || e.x >= X0 + s2 || e.y < Y0 || e.y >= Y0 + s2) continue;
          landmark(M2, world2, P2, e);
          count++;
        }
    return count;
  }
  var _n5 = [0, 0, 0];
  function put(M2, P2, x, y, z, n, tu, tv) {
    const q = P2(x, y, z);
    return M2.v(q[0], q[1], q[2], n[0], n[2], -n[1], tu, tv);
  }
  function tri3(M2, P2, a, b, c2, hx, hy, hz) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c2[0] - a[0], vy = c2[1] - a[1], vz = c2[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) return;
    if (nx * hx + ny * hy + nz * hz < 0) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    _n5[0] = nx / l;
    _n5[1] = ny / l;
    _n5[2] = nz / l;
    M2.tri(put(M2, P2, a[0], a[1], a[2], _n5, a[3], a[4]), put(M2, P2, b[0], b[1], b[2], _n5, b[3], b[4]), put(M2, P2, c2[0], c2[1], c2[2], _n5, c2[3], c2[4]));
  }
  function area2(p) {
    let s2 = 0;
    for (let i = 0, n = p.length, j = n - 1; i < n; j = i++) s2 += p[j][0] * p[i][1] - p[i][0] * p[j][1];
    return s2;
  }
  function ears2(p) {
    const n = p.length, idx = [], out = [];
    for (let i = 0; i < n; i++) idx.push(i);
    const cr = (a, b, c2) => (b[0] - a[0]) * (c2[1] - a[1]) - (b[1] - a[1]) * (c2[0] - a[0]);
    const same = (u, v) => Math.abs(u[0] - v[0]) < 1e-6 && Math.abs(u[1] - v[1]) < 1e-6;
    let guard = 0;
    while (idx.length > 3 && guard++ < 1e4) {
      let cut = false, best = -1, bestCr = 0;
      for (let k = 0; k < idx.length; k++) {
        const i0 = idx[(k + idx.length - 1) % idx.length], i1 = idx[k], i2 = idx[(k + 1) % idx.length];
        const a = p[i0], b = p[i1], c2 = p[i2];
        const ck = cr(a, b, c2);
        if (ck <= 1e-9) continue;
        if (ck > bestCr) {
          bestCr = ck;
          best = k;
        }
        let inside2 = false;
        for (const j of idx) {
          if (j === i0 || j === i1 || j === i2) continue;
          const q = p[j];
          if (same(q, a) || same(q, b) || same(q, c2)) continue;
          if (cr(a, b, q) >= 0 && cr(b, c2, q) >= 0 && cr(c2, a, q) >= 0) {
            inside2 = true;
            break;
          }
        }
        if (inside2) continue;
        out.push([i0, i1, i2]);
        idx.splice(k, 1);
        cut = true;
        break;
      }
      if (!cut && best >= 0) {
        const k = best;
        out.push([idx[(k + idx.length - 1) % idx.length], idx[k], idx[(k + 1) % idx.length]]);
        idx.splice(k, 1);
        cut = true;
      }
      if (!cut) break;
    }
    if (idx.length === 3) out.push([idx[0], idx[1], idx[2]]);
    return out;
  }
  function cleanRing(p) {
    const q = [];
    for (const v of p) {
      const l = q[q.length - 1];
      if (!l || Math.hypot(v[0] - l[0], v[1] - l[1]) > 0.02) q.push(v);
    }
    while (q.length > 3 && Math.hypot(q[0][0] - q[q.length - 1][0], q[0][1] - q[q.length - 1][1]) <= 0.02) q.pop();
    for (let i = 0; q.length > 3 && i < q.length; ) {
      const a = q[(i + q.length - 1) % q.length], b = q[i], c2 = q[(i + 1) % q.length];
      const L2 = Math.hypot(c2[0] - a[0], c2[1] - a[1]);
      const off2 = Math.abs((b[0] - a[0]) * (c2[1] - a[1]) - (b[1] - a[1]) * (c2[0] - a[0])) / Math.max(L2, 1e-6);
      if (off2 < 0.01) {
        q.splice(i, 1);
        if (i > 0) i--;
      } else i++;
    }
    return q;
  }
  function obb2(p) {
    let best = null;
    for (let i = 0, n = p.length; i < n; i++) {
      const a = p[i], b = p[(i + 1) % n];
      let ux2 = b[0] - a[0], uy2 = b[1] - a[1];
      const l = Math.hypot(ux2, uy2);
      if (l < 1e-6) continue;
      ux2 /= l;
      uy2 /= l;
      let s02 = 1e9, s12 = -1e9, t02 = 1e9, t12 = -1e9;
      for (const q of p) {
        const s2 = q[0] * ux2 + q[1] * uy2, t = -q[0] * uy2 + q[1] * ux2;
        s02 = Math.min(s02, s2);
        s12 = Math.max(s12, s2);
        t02 = Math.min(t02, t);
        t12 = Math.max(t12, t);
      }
      const ar = (s12 - s02) * (t12 - t02);
      if (!best || ar < best.ar) best = { ar, ux: ux2, uy: uy2, s0: s02, s1: s12, t0: t02, t1: t12 };
    }
    if (!best) return null;
    let { ux, uy, s0, s1, t0, t1 } = best;
    const sm = (s0 + s1) / 2, tm = (t0 + t1) / 2;
    let hl = (s1 - s0) / 2, hw = (t1 - t0) / 2;
    const cx = sm * ux - tm * uy, cy = sm * uy + tm * ux;
    if (hw > hl) {
      [hl, hw] = [hw, hl];
      [ux, uy] = [-uy, ux];
    }
    return { cx, cy, ux, uy, hl: Math.max(hl, 0.1), hw: Math.max(hw, 0.1) };
  }
  function clip(poly, a, b, c2) {
    const out = [];
    for (let i = 0, n = poly.length; i < n; i++) {
      const P2 = poly[i], Q = poly[(i + 1) % n];
      const fp = a * P2[0] + b * P2[1] + c2, fq = a * Q[0] + b * Q[1] + c2;
      if (fp >= 0) out.push(P2);
      if (fp >= 0 !== fq >= 0) {
        const t = fp / (fp - fq);
        out.push([P2[0] + (Q[0] - P2[0]) * t, P2[1] + (Q[1] - P2[1]) * t]);
      }
    }
    return out;
  }
  function wallMat(M2, e, q, len, eave2, seed) {
    M2.M[0] = MAT.WALL;
    M2.M[1] = q.wm;
    M2.M[2] = e.cls;
    M2.M[3] = seed & 255;
    const lv = Math.max(1, Math.min(63, q.lv || Math.round(eave2 / 3.6)));
    M2.W[0] = len;
    M2.W[1] = eave2;
    M2.W[2] = lv + (q.pl ? 16 : 0) * 64;
    M2.W[3] = -1;
    if (q.wc) {
      M2.J[0] = q.wc[0];
      M2.J[1] = q.wc[1];
      M2.J[2] = q.wc[2];
      M2.J[3] = 255;
    } else M2.J[0] = M2.J[1] = M2.J[2] = M2.J[3] = 0;
    M2.T[0] = M2.T[1] = M2.T[2] = M2.T[3] = 0;
    M2.K[0] = M2.K[1] = M2.K[2] = M2.K[3] = 0;
  }
  function roofMat(M2, e, q, flat2, seed) {
    M2.M[0] = flat2 ? MAT.FLATROOF : MAT.ROOF;
    M2.M[1] = q.wm;
    M2.M[2] = e.cls;
    M2.M[3] = seed & 255;
    M2.W[0] = 0;
    M2.W[1] = 0;
    M2.W[2] = 0;
    M2.W[3] = -1;
    if (q.rc) {
      M2.K[0] = q.rc[0];
      M2.K[1] = q.rc[1];
      M2.K[2] = q.rc[2];
      M2.K[3] = 255;
    } else M2.K[0] = M2.K[1] = M2.K[2] = M2.K[3] = 0;
    M2.J[0] = M2.J[1] = M2.J[2] = M2.J[3] = 0;
  }
  function roofPlanes(q, p, zE, rh) {
    if (q.r === ROOF5.FLAT || rh < 0.05) return [[0, 0, zE]];
    const o = obb2(p);
    if (!o) return [[0, 0, zE]];
    let { cx, cy, ux, uy, hl, hw } = o;
    if (q.ro === 1 && (q.r === ROOF5.GABLED || q.r === ROOF5.HIPPED)) {
      [ux, uy] = [-uy, ux];
      [hl, hw] = [hw, hl];
    }
    const vx = -uy, vy = ux;
    const dv = [vx, vy, -(vx * cx + vy * cy)], eu = [ux, uy, -(ux * cx + uy * cy)];
    const plane = (k, f, z0) => [k * f[0], k * f[1], k * f[2] + z0];
    const s2 = rh / hw;
    if (q.r === ROOF5.GABLED) return [plane(-s2, dv, zE + rh), plane(s2, dv, zE + rh)];
    if (q.r === ROOF5.HIPPED) return [plane(-s2, dv, zE + rh), plane(s2, dv, zE + rh), plane(-s2, eu, zE + s2 * hl), plane(s2, eu, zE + s2 * hl)];
    if (q.r === ROOF5.PYRAMIDAL) return [plane(-s2, dv, zE + rh), plane(s2, dv, zE + rh), plane(-rh / hl, eu, zE + rh), plane(rh / hl, eu, zE + rh)];
    if (q.r === ROOF5.SKILLION) {
      if (q.rd === null || q.rd === void 0) return [plane(-rh / (2 * hw), dv, zE + rh / 2)];
      const sx = Math.sin(q.rd * Math.PI / 180), sy = Math.cos(q.rd * Math.PI / 180);
      let s0 = 1e9, s1 = -1e9;
      for (const v of p) {
        const t = v[0] * sx + v[1] * sy;
        s0 = Math.min(s0, t);
        s1 = Math.max(s1, t);
      }
      const k = rh / Math.max(s1 - s0, 0.05);
      return [[-k * sx, -k * sy, zE + rh + k * s0]];
    }
    return null;
  }
  var envZ = (pl, x, y) => {
    let z = 1e9;
    for (const P2 of pl) z = Math.min(z, P2[0] * x + P2[1] * y + P2[2]);
    return z;
  };
  function landmark(M2, world2, P2, e) {
    if (e.g === void 0) {
      let g2 = 1e9;
      for (const q of e.parts) for (let i = 0; i + 1 < q.p.length; i += 2) g2 = Math.min(g2, world2.groundH(q.p[i], q.p[i + 1], true));
      e.g = g2 < 1e8 ? g2 : world2.groundH(e.x, e.y, true);
    }
    const g = e.g;
    const q0 = P2(e.x, e.y, g + (e.h || 20) / 2);
    M2.C[0] = q0[0];
    M2.C[1] = q0[1];
    M2.C[2] = q0[2];
    e.parts.forEach((q, pi) => part(M2, P2, e, q, g, e.id * 37 + pi * 11 & 255));
  }
  function part(M2, P2, e, q, g, seed) {
    let p = [];
    for (let i = 0; i + 1 < q.p.length; i += 2) p.push([q.p[i], q.p[i + 1]]);
    p = cleanRing(p);
    if (p.length < 3) return;
    if (area2(p) < 0) p.reverse();
    const gq = g + (q.g || 0);
    const zb = gq + q.b - (q.b > 0.05 ? 0 : 1 + (q.g || 0)), zt = gq + q.t;
    const rh = Math.max(0, Math.min(q.rh || 0, q.t - q.b - 0.3));
    const zE = q.r === ROOF5.FLAT ? zt : zt - rh;
    const pl = roofPlanes(q, p, zE, rh);
    const cxp = p.reduce((s2, v) => s2 + v[0], 0) / p.length, cyp = p.reduce((s2, v) => s2 + v[1], 0) / p.length;
    let u = 0;
    for (let i = 0, n = p.length; i < n; i++) {
      const A = p[i], B = p[(i + 1) % n], L2 = Math.hypot(B[0] - A[0], B[1] - A[1]);
      if (L2 < 0.02) continue;
      const hx = (B[1] - A[1]) / L2, hy = -(B[0] - A[0]) / L2;
      const k = Math.max(1, Math.ceil(L2 / 1));
      wallMat(M2, e, q, L2, zE - gq, seed);
      for (let j = 0; j < k; j++) {
        const t0 = j / k, t1 = (j + 1) / k;
        const x0 = A[0] + (B[0] - A[0]) * t0, y0 = A[1] + (B[1] - A[1]) * t0, x1 = A[0] + (B[0] - A[0]) * t1, y1 = A[1] + (B[1] - A[1]) * t1;
        const z0 = pl ? Math.max(zE, envZ(pl, x0, y0)) : zE, z1 = pl ? Math.max(zE, envZ(pl, x1, y1)) : zE;
        const a = [x0, y0, zb, L2 * t0, zb - gq], b = [x1, y1, zb, L2 * t1, zb - gq], c2 = [x1, y1, z1, L2 * t1, z1 - gq], d = [x0, y0, z0, L2 * t0, z0 - gq];
        tri3(M2, P2, a, b, c2, hx, hy, 0);
        tri3(M2, P2, a, c2, d, hx, hy, 0);
      }
      u += L2;
    }
    if (pl) {
      const T = ears2(p);
      if (q.rw) {
        wallMat(M2, e, q, 1, zE - gq, seed);
        M2.W[2] = 1 + 16 * 64;
      } else roofMat(M2, e, q, pl.length === 1 && Math.abs(pl[0][0]) < 1e-6 && Math.abs(pl[0][1]) < 1e-6, seed);
      for (let k = 0; k < pl.length; k++) {
        for (const t of T) {
          let poly = [p[t[0]], p[t[1]], p[t[2]]];
          for (let r = 0; r < pl.length && poly.length >= 3; r++) {
            if (r === k) continue;
            poly = clip(poly, pl[r][0] - pl[k][0], pl[r][1] - pl[k][1], pl[r][2] - pl[k][2]);
          }
          if (poly.length < 3) continue;
          const z = (v) => Math.max(zE, pl[k][0] * v[0] + pl[k][1] * v[1] + pl[k][2]);
          const V2 = (v) => {
            const zz = z(v);
            return q.rw ? [v[0], v[1], zz, v[0] - e.x + (v[1] - e.y), zz - gq] : [v[0], v[1], zz, v[0] - e.x, v[1] - e.y];
          };
          const v0 = V2(poly[0]);
          for (let j = 1; j + 1 < poly.length; j++) {
            const v1 = V2(poly[j]), v2 = V2(poly[j + 1]);
            tri3(M2, P2, v0, v1, v2, 0, 0, 1);
          }
        }
      }
      return;
    }
    if (q.rw) {
      wallMat(M2, e, q, 1, zE - gq, seed);
      M2.W[2] = 1 + 16 * 64;
    } else roofMat(M2, e, q, false, seed);
    const R3 = 12, ring2 = [];
    const per = p.reduce((s2, v, i) => s2 + Math.hypot(p[(i + 1) % p.length][0] - v[0], p[(i + 1) % p.length][1] - v[1]), 0);
    const nS = Math.max(p.length, Math.min(48, Math.ceil(per / 1.5)));
    const pts = [];
    for (let i = 0, acc = 0, target = 0, k = 0; i < p.length && k < nS; i++) {
      const A = p[i], B = p[(i + 1) % p.length], L2 = Math.hypot(B[0] - A[0], B[1] - A[1]);
      while (k < nS && target <= acc + L2 + 1e-9) {
        const t = L2 > 0 ? (target - acc) / L2 : 0;
        pts.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]);
        k++;
        target = k * per / nS;
      }
      acc += L2;
    }
    const prof = (s2) => q.r === ROOF5.CONE ? [1 - s2, s2] : q.r === ROOF5.ONION ? [(1 + 0.32 * Math.sin(Math.min(1, s2 * 1.6) * Math.PI)) * Math.cos(s2 * Math.PI / 2), s2] : [Math.cos(s2 * Math.PI / 2), Math.sin(s2 * Math.PI / 2)];
    for (let r = 0; r <= R3; r++) {
      const [f, hz] = prof(r / R3), row = [];
      for (const v of pts) row.push([cxp + (v[0] - cxp) * f, cyp + (v[1] - cyp) * f, zE + rh * hz]);
      ring2.push(row);
    }
    for (let r = 0; r < R3; r++) {
      const A = ring2[r], B = ring2[r + 1];
      for (let i = 0; i < pts.length; i++) {
        const i2 = (i + 1) % pts.length;
        const a = [A[i][0], A[i][1], A[i][2], i, r], b = [A[i2][0], A[i2][1], A[i2][2], i + 1, r], c2 = [B[i2][0], B[i2][1], B[i2][2], i + 1, r + 1], d = [B[i][0], B[i][1], B[i][2], i, r + 1];
        const hx = (A[i][0] + A[i2][0]) / 2 - cxp, hy = (A[i][1] + A[i2][1]) / 2 - cyp;
        tri3(M2, P2, a, b, c2, hx, hy, 0.6);
        tri3(M2, P2, a, c2, d, hx, hy, 0.6);
      }
    }
  }

  // src/decks.js
  var _shD = { r: 0, l: 0, b: 0 };
  var PIER_GAP = 30;
  var _pier = {};
  function greatArch(M2, P2, reg, ri, setM, depth2, north2, south2) {
    const a = reg.rStart[ri], b = a + reg.rCount[ri] - 1;
    const dx = reg.px[b] - reg.px[a], dy = reg.py[b] - reg.py[a], L2 = Math.hypot(dx, dy);
    const tx = dx / L2, ty = dy / L2, half2 = 6.4, rise = 2.3;
    const radius = (half2 * half2 + rise * rise) / (2 * rise), angle = Math.asin(half2 / radius);
    const vertex = ([u, h, v], [nu, nh, nv], s2, t) => {
      const d = u + L2 / 2;
      const z = reg.pz[a] + (reg.pz[b] - reg.pz[a]) * d / L2;
      const p = P2(reg.x0 + reg.px[a] + tx * d + ty * v, reg.y0 + reg.py[a] + ty * d - tx * v, z + h);
      return M2.v(p[0], p[1], p[2], nu * tx + nv * ty, nh, nv * tx - nu * ty, s2, t);
    };
    const face = (A, B, C2, D2, n, across2 = false) => {
      const point = (p) => vertex(p, n, across2 ? p[2] : p[0], p[1]);
      M2.quad(point(A), point(B), point(C2), point(D2));
    };
    const crown2 = -depth2 - 0.73, spring = crown2 - rise, foot = -10;
    const arc = (t, r, v) => [r * Math.sin(t), crown2 + r * Math.cos(t) - radius, v];
    M2.W[0] = 125.05;
    setM(MAT.SEASTONE);
    for (const dir of [-1, 1]) {
      const x = dir * half2, end = dir * L2 / 2;
      face([x, foot, north2], [x, foot, south2], [x, spring, south2], [x, spring, north2], [-dir, 0, 0], true);
      face([end, foot, north2], [end, foot, south2], [end, -depth2, south2], [end, -depth2, north2], [dir, 0, 0], true);
      for (const v of [north2, south2]) {
        face([x, foot, v], [end, foot, v], [end, -depth2, v], [x, -depth2, v], [0, 0, Math.sign(v)]);
      }
    }
    const blocks = 29, step = 2 * angle / blocks;
    for (let i = 0; i < blocks; i++) {
      const t0 = i * step - angle, t1 = t0 + step;
      setM(MAT.SEASTONE);
      const vault = (t, v) => vertex(arc(t, radius, v), [-Math.sin(t), -Math.cos(t), 0], v, radius * t);
      M2.quad(vault(t0, north2), vault(t1, north2), vault(t1, south2), vault(t0, south2));
      for (const v of [north2, south2]) {
        const side = Math.sign(v), normal = [0, 0, side];
        const A = arc(t0, radius, v), B = arc(t1, radius, v);
        setM(MAT.SEASTONE);
        face(A, B, [B[0], -depth2, v], [A[0], -depth2, v], normal);
        const key2 = i === (blocks - 1) / 2, outer = radius + (key2 ? 0.65 : 0.49);
        const front = v + side * (key2 ? 0.15 : 0.095);
        const corners = (w) => [
          arc(t0 + 1e-3, radius, w),
          arc(t1 - 1e-3, radius, w),
          arc(t1 - 1e-3, outer, w),
          arc(t0 + 1e-3, outer, w)
        ];
        const F = corners(front), G = corners(v);
        setM(MAT.CONCRETE);
        face(...F, normal);
        for (let j = 0; j < 4; j++) {
          const k = (j + 1) % 4;
          face(F[j], F[k], G[k], G[j], [F[k][1] - F[j][1], F[j][0] - F[k][0], 0], true);
        }
      }
    }
    M2.W[0] = 0;
  }
  var _abut = {};
  function drawAbutment(M2, P2, o) {
    const base = P2(o.X, o.Y, 0);
    M2.ox = base[0];
    M2.oy = base[1];
    M2.oz = base[2];
    M2.ux = o.ux;
    M2.uz = -o.uy;
    M2.vx = o.vx;
    M2.vz = -o.vy;
    M2.box(-o.th, 0, o.low, o.top, -o.len, o.len, 1 | 16 | 32);
    M2.ox = 0;
    M2.oy = 0;
    M2.oz = 0;
    M2.ux = 1;
    M2.uz = 0;
    M2.vx = 0;
    M2.vz = 1;
    for (const [x0, y0, x1, y1, t0, t1, f0, f1, side] of o.wings) {
      const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1;
      let nx = dy / l, ny = -dx / l;
      if (nx * o.vx * side + ny * o.vy * side < 0) {
        nx = -nx;
        ny = -ny;
      }
      const q = (x, y, h, d) => {
        const t = P2(x + nx * d, y + ny * d, h);
        return [t[0], t[1], t[2]];
      };
      const n = P2(x0 + nx, y0 + ny, f0).slice(), c2 = P2(x0, y0, f0), wn = [n[0] - c2[0], n[1] - c2[1], n[2] - c2[2]];
      const A = q(x0, y0, f0, 0.2), B = q(x1, y1, f1, 0.2), Cc = q(x1, y1, t1, 0.2), D2 = q(x0, y0, t0, 0.2);
      const i0 = M2.v(A[0], A[1], A[2], wn[0], wn[1], wn[2], 0, 0), i1 = M2.v(B[0], B[1], B[2], wn[0], wn[1], wn[2], l, 0);
      const i2 = M2.v(Cc[0], Cc[1], Cc[2], wn[0], wn[1], wn[2], l, t1 - f1), i3 = M2.v(D2[0], D2[1], D2[2], wn[0], wn[1], wn[2], 0, t0 - f0);
      M2.quad(i0, i1, i2, i3);
      const E = q(x1, y1, t1, -0.2), F = q(x0, y0, t0, -0.2);
      const j0 = M2.v(D2[0], D2[1], D2[2], 0, 1, 0, 0, 0), j1 = M2.v(Cc[0], Cc[1], Cc[2], 0, 1, 0, l, 0), j2 = M2.v(E[0], E[1], E[2], 0, 1, 0, l, 0.4), j3 = M2.v(F[0], F[1], F[2], 0, 1, 0, 0, 0.4);
      M2.quad(j0, j1, j2, j3);
    }
  }
  function drawPier(M2, P2, X, Y, o, kind, setM) {
    const base = P2(X, Y, 0);
    M2.ox = base[0];
    M2.oy = base[1];
    M2.oz = base[2];
    M2.ux = o.ux;
    M2.uz = -o.uy;
    M2.vx = o.vx;
    M2.vz = -o.vy;
    const y0 = o.low - 1.5, y1 = o.top - o.capD, th = o.th, L2 = o.len;
    if (kind === 3) setM(MAT.SEASTONE);
    if (kind === 1) {
      for (const c2 of o.cols) {
        const r = o.cr, ring2 = [];
        for (let i = 0; i < 8; i++) {
          const a = (i + 0.5) * Math.PI / 4;
          ring2.push([Math.cos(a), Math.sin(a)]);
        }
        for (let i = 0; i < 8; i++) {
          const A = ring2[i], B = ring2[i + 1 & 7], nu = (A[0] + B[0]) / 2, nv = (A[1] + B[1]) / 2;
          const i0 = M2.v(A[0] * r, y0, c2 + A[1] * r, nu, 0, nv, i, 0), i1 = M2.v(B[0] * r, y0, c2 + B[1] * r, nu, 0, nv, i + 1, 0);
          const i2 = M2.v(B[0] * r, y1, c2 + B[1] * r, nu, 0, nv, i + 1, y1 - y0), i3 = M2.v(A[0] * r, y1, c2 + A[1] * r, nu, 0, nv, i, y1 - y0);
          M2.quad(i0, i1, i2, i3);
        }
      }
    } else if (kind === 2) {
      M2.box(-th, th, y0, y1, -L2, L2, 1 | 2);
      const n = o.nose;
      for (const e of [1, -1]) {
        for (const side of [1, -1]) {
          const nu = n * side, nv = th * e, i0 = M2.v(side * th, y0, e * L2, nu, 0, nv, 0, 0), i1 = M2.v(0, y0, e * (L2 + n), nu, 0, nv, n, 0);
          const i2 = M2.v(0, y1, e * (L2 + n), nu, 0, nv, n, y1 - y0), i3 = M2.v(side * th, y1, e * L2, nu, 0, nv, 0, y1 - y0);
          M2.quad(i0, i1, i2, i3);
        }
        M2.tri(M2.v(th, y1, e * L2, 0, 1, 0, 0, 0), M2.v(0, y1, e * (L2 + n), 0, 1, 0, 0, n), M2.v(-th, y1, e * L2, 0, 1, 0, 2 * th, 0));
      }
    } else M2.box(-th, th, y0, y1, -L2, L2, 1 | 2 | 16 | 32);
    M2.box(-o.capT, o.capT, y1, o.top, -o.capL, o.capL, 1 | 2 | 8 | 16 | 32);
    if (kind === 3) setM(MAT.CONCRETE);
    M2.ox = 0;
    M2.oy = 0;
    M2.oz = 0;
    M2.ux = 1;
    M2.uz = 0;
    M2.vx = 0;
    M2.vz = 1;
  }
  var EDGE_STEP = 1.5;
  var p3 = new Float64Array(3);
  var runsL = [];
  var runsR = [];
  var lin = (o, f) => typeof o === "number" ? o : o[0] + (o[1] - o[0]) * f;
  var off = (o, d, s2 = 1) => typeof o === "number" ? s2 * o + d : [s2 * o[0] + d, s2 * o[1] + d];
  function openRuns(reg, ri, ax2, ay, az2, bx, by, bz, n0, n1, off2, out) {
    const len = Math.hypot(bx - ax2, by - ay), n = Math.max(1, Math.ceil(len / EDGE_STEP));
    const cov = (f) => {
      const x = ax2 + (bx - ax2) * f + (n0[0] + (n1[0] - n0[0]) * f) * off2, y = ay + (by - ay) * f + (n0[1] + (n1[1] - n0[1]) * f) * off2, z = az2 + (bz - az2) * f;
      return onOtherWay(reg, x, y, z, ri, false) || reg.rCls[ri] >= 14 && onPlatform(reg.x0 + x, reg.y0 + y, z);
    };
    out.length = 0;
    let prev = cov(0), start = 0, open = 0;
    for (let k = 1; k <= n; k++) {
      const f = k / n, c2 = cov(f);
      if (c2 === prev) continue;
      let lo = (k - 1) / n, hi = f;
      for (let it = 0; it < 6; it++) {
        const mid = (lo + hi) / 2;
        if (cov(mid) === prev) lo = mid;
        else hi = mid;
      }
      const x = (lo + hi) / 2;
      if (prev) start = x;
      else {
        out.push(start, x);
        open += x - start;
      }
      prev = c2;
    }
    if (!prev) {
      out.push(start, 1);
      open += 1 - start;
    }
    return 1 - open;
  }
  function index2(reg, s2) {
    if (reg.deckIdx && reg.deckIdxS === s2) return reg.deckIdx;
    const m = reg.deckIdx = /* @__PURE__ */ new Map();
    reg.deckIdxS = s2;
    for (let ri = 0; ri < reg.nRoads; ri++) {
      if (!reg.rEnd[ri]) continue;
      const a = reg.rStart[ri], n = reg.rCount[ri];
      for (let q = a; q < a + n - 1; q++) {
        const key2 = Math.floor((reg.y0 + (reg.py[q] + reg.py[q + 1]) / 2) / s2) * 65536 + Math.floor((reg.x0 + (reg.px[q] + reg.px[q + 1]) / 2) / s2);
        let l = m.get(key2);
        if (!l) m.set(key2, l = []);
        l.push(q);
      }
    }
    return m;
  }
  function buildDeckTile(world2, reg, ix, iy, s2, cx, cy, cz, th, nbi) {
    const walls = !!reg && wallsIn(world2, ix, iy, s2);
    const stn = reg ? stationsIn(ix, iy) : null;
    const coast = !!reg && coastIn(reg, ix, iy, s2);
    const dams = !!reg && damsIn(world2, ix, iy, s2);
    const sol = !!reg && solarIn(world2, ix, iy, s2);
    const stp = !!reg && steeplesIn(world2, ix, iy, s2);
    const lmk = !!reg && landmarksIn(world2, ix, iy, s2);
    if (!reg || !(reg.nDeck || reg.nTun || walls || stn || coast || dams || sol || stp || lmk)) return null;
    const list = reg.nDeck && index2(reg, s2).get(iy * 65536 + ix) || [];
    if (!list.length && !reg.nTun && !walls && !stn && !coast && !dams && !sol && !stp && !lmk) return null;
    const M2 = new Mesh();
    const c2 = Math.cos(th), sn = Math.sin(th);
    const px = reg.px, py = reg.py, pz = reg.pz, cum = reg.cum, segR = reg.segR;
    const T = [0, 0, 0];
    const P2 = (mx, my, h) => {
      cyl(mx, my, h, p3);
      const dx = p3[0] - cx, dy = p3[1] - cy, dz = p3[2] - cz;
      T[0] = dx;
      T[1] = c2 * dy + sn * dz;
      T[2] = -sn * dy + c2 * dz;
      return T;
    };
    const cross = (ri, q, out, unit) => {
      const a = reg.rStart[ri], b = a + reg.rCount[ri] - 1;
      let tx = 0, ty = 0;
      if (q > a) {
        const dx = px[q] - px[q - 1], dy = py[q] - py[q - 1], l2 = Math.hypot(dx, dy) || 1;
        tx += dx / l2;
        ty += dy / l2;
      }
      if (q < b) {
        const dx = px[q + 1] - px[q], dy = py[q + 1] - py[q], l2 = Math.hypot(dx, dy) || 1;
        tx += dx / l2;
        ty += dy / l2;
      }
      const l = Math.hypot(tx, ty) || 1;
      tx /= l;
      ty /= l;
      let k = 1;
      if (q > a && q < b) {
        const dx = px[q + 1] - px[q], dy = py[q + 1] - py[q], l2 = Math.hypot(dx, dy) || 1;
        k = 1 / Math.max(0.75, (tx * dx + ty * dy) / l2);
      }
      out[0] = ty * k;
      out[1] = -tx * k;
      unit[0] = ty;
      unit[1] = -tx;
    };
    const n0 = [0, 0], n1 = [0, 0], u0 = [0, 0], u1 = [0, 0];
    let count = 0;
    const spanSts = nbi ? nbi.structures.get(reg.ry * 28 + reg.rx) : null;
    const underMainSpan = (X, Y) => {
      for (const st2 of spanSts) {
        const Ls = clamp2(st2[3] / 10, 12, 400), W = Math.max(st2[6] / 10, 7), dx = X - st2[7] / 10, dy = Y - st2[8] / 10;
        let tx = st2[9] / 1e3, ty = st2[10] / 1e3;
        const tl = Math.hypot(tx, ty) || 1;
        tx /= tl;
        ty /= tl;
        if (Math.abs(dx * tx + dy * ty) < Ls / 2 - 4 && Math.abs(dx * ty - dy * tx) < W / 2 + 20) return true;
      }
      return false;
    };
    for (const q of list) {
      const ri = segR[q], cls = reg.rCls[ri], rail = cls >= 14, hw = reg.rHw[ri];
      const ax2 = reg.x0 + px[q], ay = reg.y0 + py[q], bx = reg.x0 + px[q + 1], by = reg.y0 + py[q + 1], az2 = pz[q], bz = pz[q + 1];
      const len = Math.hypot(bx - ax2, by - ay);
      if (len < 0.05) continue;
      const tx = (bx - ax2) / len, ty = (by - ay) / len;
      cross(ri, q, n0, u0);
      cross(ri, q + 1, n1, u1);
      const great = reg.greatBridge === ri;
      const PW = great ? 0.22 : rail ? 0.34 : 0.42, PH = rail ? 0.55 : 0.86, DT = great ? 0.32 : rail ? 1.5 : DECK_T - 0.05;
      const xs = rail ? void 0 : xsOf(reg, ri), qi = q - reg.rStart[ri];
      const prR = xs && xs[9] && xs[9].length ? xs[9] : null, prL = xs && xs[10] && xs[10].length ? xs[10] : null;
      const inset2 = great ? PW : 0;
      const wR0 = prR ? prR[qi] / 10 : xs && xs[7] >= 10 ? xs[7] / 10 - inset2 : 0, wR1 = prR ? prR[qi + 1] / 10 : wR0;
      const wL0 = prL ? prL[qi] / 10 : xs && xs[8] >= 10 ? xs[8] / 10 - inset2 : 0, wL1 = prL ? prL[qi + 1] / 10 : wL0;
      const wL = (wL0 + wL1) / 2, wR = (wR0 + wR1) / 2, CH = 0.18, PB = 0.15;
      const pL = wL0 === wL1 ? hw + wL : [hw + wL0, hw + wL1], pR = wR0 === wR1 ? hw + wR : [hw + wR0, hw + wR1];
      const s0 = cum[q], s1 = cum[q + 1], dOff = rail ? 0 : dashOff(reg)[ri];
      const mid = P2((ax2 + bx) / 2, (ay + by) / 2, (az2 + bz) / 2);
      M2.C[0] = mid[0];
      M2.C[1] = mid[1];
      M2.C[2] = mid[2];
      const seed = ri * 37 + 11 & 255;
      const setM = (m) => {
        M2.M[0] = m;
        M2.M[1] = 0;
        M2.M[2] = cls;
        M2.M[3] = seed;
      };
      const lx = px[q], ly = py[q], lbx = px[q + 1], lby = py[q + 1];
      let pwAt = null;
      let tnAt = null;
      const tone = (f) => {
        const b = Math.round(tnAt(f));
        M2.K[0] = b;
        M2.K[3] = b > 0 ? 255 : 0;
      };
      const paired = reg.rimPair?.roads.includes(ri) && q === reg.rStart[ri];
      const surface = (x, y, z, lift2) => P2(x, y, (paired ? pairedGrade(reg, ri, x, y, z) : z) + lift2);
      const strip = (f0, f1, o0, y0, o1, y1, nl, nu, tv0, tv1) => {
        if (paired && (f1 - f0) * len > 2) {
          const m = (f0 + f1) / 2;
          strip(f0, m, o0, y0, o1, y1, nl, nu, tv0, tv1);
          strip(m, f1, o0, y0, o1, y1, nl, nu, tv0, tv1);
          return;
        }
        const cxA = n0[0] + (n1[0] - n0[0]) * f0, cyA = n0[1] + (n1[1] - n0[1]) * f0, cxB = n0[0] + (n1[0] - n0[0]) * f1, cyB = n0[1] + (n1[1] - n0[1]) * f1;
        let uxA = u0[0] + (u1[0] - u0[0]) * f0, uyA = u0[1] + (u1[1] - u0[1]) * f0, uxB = u0[0] + (u1[0] - u0[0]) * f1, uyB = u0[1] + (u1[1] - u0[1]) * f1;
        const lA = Math.hypot(uxA, uyA) || 1, lB = Math.hypot(uxB, uyB) || 1;
        uxA /= lA;
        uyA /= lA;
        uxB /= lB;
        uyB /= lB;
        const xA = ax2 + (bx - ax2) * f0, yA = ay + (by - ay) * f0, zA = az2 + (bz - az2) * f0, xB = ax2 + (bx - ax2) * f1, yB = ay + (by - ay) * f1, zB = az2 + (bz - az2) * f1;
        const sA = s0 + dOff + (s1 - s0) * f0, sB = s0 + dOff + (s1 - s0) * f1;
        const oA0 = lin(o0, f0), oA1 = lin(o1, f0), oB0 = lin(o0, f1), oB1 = lin(o1, f1);
        if (pwAt) M2.W[0] = pwAt(f0);
        if (tnAt) tone(f0);
        let t = surface(xA + cxA * oA0, yA + cyA * oA0, zA, y0);
        const i0 = M2.v(t[0], t[1], t[2], uxA * nl, nu, -uyA * nl, sA, tv0);
        t = surface(xA + cxA * oA1, yA + cyA * oA1, zA, y1);
        const i1 = M2.v(t[0], t[1], t[2], uxA * nl, nu, -uyA * nl, sA, tv1);
        if (pwAt) M2.W[0] = pwAt(f1);
        if (tnAt) tone(f1);
        t = surface(xB + cxB * oB1, yB + cyB * oB1, zB, y1);
        const i2 = M2.v(t[0], t[1], t[2], uxB * nl, nu, -uyB * nl, sB, tv1);
        t = surface(xB + cxB * oB0, yB + cyB * oB0, zB, y0);
        const i3 = M2.v(t[0], t[1], t[2], uxB * nl, nu, -uyB * nl, sB, tv0);
        M2.quad(i0, i1, i2, i3);
      };
      const stub = (f, sg, dir, a = hw, b = hw + PW, h = PH) => {
        const cx2 = n0[0] + (n1[0] - n0[0]) * f, cy2 = n0[1] + (n1[1] - n0[1]) * f, X = ax2 + (bx - ax2) * f, Y = ay + (by - ay) * f, Z = az2 + (bz - az2) * f;
        a = lin(a, f);
        b = lin(b, f);
        const oa = sg * a, ob = sg * b;
        let t = surface(X + cx2 * oa, Y + cy2 * oa, Z, 0);
        const i0 = M2.v(t[0], t[1], t[2], tx * dir, 0, -ty * dir, 0, 0);
        t = surface(X + cx2 * ob, Y + cy2 * ob, Z, 0);
        const i1 = M2.v(t[0], t[1], t[2], tx * dir, 0, -ty * dir, b - a, 0);
        t = surface(X + cx2 * ob, Y + cy2 * ob, Z, h);
        const i2 = M2.v(t[0], t[1], t[2], tx * dir, 0, -ty * dir, b - a, h);
        t = surface(X + cx2 * oa, Y + cy2 * oa, Z, h);
        const i3 = M2.v(t[0], t[1], t[2], tx * dir, 0, -ty * dir, 0, h);
        M2.quad(i0, i1, i2, i3);
      };
      const covL = great ? 0 : openRuns(reg, ri, lx, ly, az2, lbx, lby, bz, n0, n1, -(hw + 0.05), runsL);
      const covR = great ? 0 : openRuns(reg, ri, lx, ly, az2, lbx, lby, bz, n0, n1, hw + 0.05, runsR);
      if (great) {
        runsL.length = runsR.length = 0;
        runsL.push(0, 1);
        runsR.push(0, 1);
      }
      setM(rail ? MAT.TRACK : MAT.ROADWAY);
      const LN = rail ? null : laneCounts(reg), ext = LN && LN[ri * 4] === 1 ? (LN[ri * 4 + 2] !== LN[ri * 4 + 1] ? Math.min(LN[ri * 4 + 2], 7) : 0) + (LN[ri * 4 + 3] > 0 ? 8 : 0) : 0;
      const shb = rail ? 0 : shoulderOf(reg, ri, hw, _shD).b;
      M2.W[0] = hw;
      M2.W[1] = rail ? cls === 14 ? 1 : 2 : roadKindXS(reg, ri, xs) + 256 * ext + 4096 * shb;
      M2.W[2] = (covL > 0.3 ? 1 : 0) + (covR > 0.3 ? 2 : 0);
      M2.W[3] = xs ? bikeByte(xs[1], xs[2], xs[3]) + 256 * bikeByte(xs[4], xs[5], xs[6]) : -1;
      const lift = rail ? 0 : (13 - Math.min(cls, 13)) * 3e-3 + (reg.rName[ri] & 7) * 4e-4;
      const NA = Math.max(1, Math.ceil(len / 1.5)), NC = Math.max(2, Math.ceil(2 * hw / 1.5));
      const thi = deckSegDir(tx, ty), oi = -ax2 * Math.sin(thi) + ay * Math.cos(thi);
      let any = false;
      const own = rail || covL < 0.01 && covR < 0.01 && deckOwnerAt(reg, (lx + lbx) / 2, (ly + lby) / 2, (az2 + bz) / 2, ri, thi, oi, 0.25, 0.02) < 0 ? null : new Int32Array((NA + 1) * (NC + 1));
      if (own) {
        for (let ia = 0; ia <= NA; ia++) for (let ic = 0; ic <= NC; ic++) {
          const f = ia / NA, o = -hw + 2 * hw * ic / NC;
          const cxA = n0[0] + (n1[0] - n0[0]) * f, cyA = n0[1] + (n1[1] - n0[1]) * f;
          const rj = deckOwnerAt(reg, lx + (lbx - lx) * f + cxA * o, ly + (lby - ly) * f + cyA * o, az2 + (bz - az2) * f, ri, thi, oi, 0.25, 0.02);
          if (rj >= 0) {
            own[ia * (NC + 1) + ic] = rj + 1;
            any = true;
          }
        }
      }
      const sW0 = cum[q] - cum[reg.rStart[ri]], sW1 = cum[q + 1] - cum[reg.rStart[ri]];
      if (!rail && [0, 0.5, 1].some((f) => Math.abs(paintHw(reg, ri, sW0 + (sW1 - sW0) * f) - hw) > 1e-3)) pwAt = (f) => paintHw(reg, ri, sW0 + (sW1 - sW0) * f);
      if (!rail && reg.tone) tnAt = (f) => toneAt(reg, ri, sW0 + (sW1 - sW0) * f);
      if (!any) {
        const np = pwAt ? Math.max(1, Math.ceil(len / 3)) : 1;
        for (let i = 0; i < np; i++) strip(i / np, (i + 1) / np, -hw, lift, hw, lift, 0, 1, -hw, hw);
      } else {
        for (let ia = 0; ia < NA; ia++) {
          let c0 = -1;
          for (let ic = 0; ic <= NC; ic++) {
            const o0 = ic < NC ? own[ia * (NC + 1) + ic] : 0;
            const gone = o0 > 0 && own[ia * (NC + 1) + ic + 1] === o0 && own[(ia + 1) * (NC + 1) + ic] === o0 && own[(ia + 1) * (NC + 1) + ic + 1] === o0;
            if (ic < NC && !gone) {
              if (c0 < 0) c0 = ic;
              continue;
            }
            if (c0 >= 0) {
              const oA = -hw + 2 * hw * c0 / NC, oB = -hw + 2 * hw * ic / NC;
              strip(ia / NA, (ia + 1) / NA, oA, lift, oB, lift, 0, 1, oA, oB);
              c0 = -1;
            }
          }
        }
      }
      pwAt = null;
      M2.W[0] = hw;
      tnAt = null;
      M2.K[0] = M2.K[3] = 0;
      setM(rail ? MAT.METAL : MAT.CONCRETE);
      const rimA = q === reg.rStart[ri] && reg.rEnd[ri] & 1, rimB = q + 1 === reg.rStart[ri] + reg.rCount[ri] - 1 && reg.rEnd[ri] & 2;
      const stubAtRim = (f0, f1) => (f1 - f0) * len < 3 && (rimA && f0 < 1e-3 && f1 < 1 - 1e-3 || rimB && f1 > 1 - 1e-3 && f0 > 1e-3);
      M2.W[0] = 0;
      M2.W[1] = 0;
      M2.W[2] = 0;
      M2.W[3] = -1;
      const rails = [];
      let endL = 0, endR = 0;
      for (let i = 0; i < runsL.length; i += 2) {
        const f0 = runsL[i], f1 = runsL[i + 1];
        if ((f1 - f0) * len < 0.1 || stubAtRim(f0, f1)) continue;
        endL |= (f0 < 1e-3 ? 1 : 0) | (f1 > 1 - 1e-3 ? 2 : 0);
        const b = wL ? CH : 0, ph = wL ? PB : PH;
        if (wL) {
          strip(f0, f1, -hw, CH, -hw, 0, 1, 0, CH, 0);
          strip(f0, f1, off(pL, 0, -1), CH, -hw, CH, 0, 1, 0, wL);
          if (f0 > 1e-3) stub(f0, -1, -1, hw, pL, CH);
          if (f1 < 1 - 1e-3) stub(f1, -1, 1, hw, pL, CH);
          rails.push(f0, f1, off(pL, -PW / 2, -1), b + ph, 1);
        }
        strip(f0, f1, off(pL, -PW, -1), b + ph, off(pL, 0, -1), b + ph, 0, 1, 0, PW);
        strip(f0, f1, off(pL, 0, -1), b + ph, off(pL, 0, -1), b, 1, 0, ph, 0);
        strip(f0, f1, off(pL, -PW, -1), -DT, off(pL, -PW, -1), b + ph, -1, 0, 0, b + ph + DT);
        if (f0 > 1e-3) stub(f0, -1, -1, pL, off(pL, PW), b + ph);
        if (f1 < 1 - 1e-3) stub(f1, -1, 1, pL, off(pL, PW), b + ph);
      }
      for (let i = 0; i < runsR.length; i += 2) {
        const f0 = runsR[i], f1 = runsR[i + 1];
        if ((f1 - f0) * len < 0.1 || stubAtRim(f0, f1)) continue;
        endR |= (f0 < 1e-3 ? 1 : 0) | (f1 > 1 - 1e-3 ? 2 : 0);
        const b = wR ? CH : 0, ph = wR ? PB : PH;
        if (wR) {
          strip(f0, f1, hw, 0, hw, CH, -1, 0, 0, CH);
          strip(f0, f1, hw, CH, pR, CH, 0, 1, 0, wR);
          if (f0 > 1e-3) stub(f0, 1, -1, hw, pR, CH);
          if (f1 < 1 - 1e-3) stub(f1, 1, 1, hw, pR, CH);
          rails.push(f0, f1, off(pR, PW / 2), b + ph, -1);
        }
        strip(f0, f1, pR, b, pR, b + ph, -1, 0, 0, ph);
        strip(f0, f1, pR, b + ph, off(pR, PW), b + ph, 0, 1, 0, PW);
        strip(f0, f1, off(pR, PW), b + ph, off(pR, PW), -DT, 1, 0, b + ph + DT, 0);
        if (f0 > 1e-3) stub(f0, 1, -1, pR, off(pR, PW), b + ph);
        if (f1 < 1 - 1e-3) stub(f1, 1, 1, pR, off(pR, PW), b + ph);
      }
      if (!great) strip(0, 1, off(pR, PW), -DT, off(pL, -PW, -1), -DT, 0, -1, 0, lin(pR, 0.5) + lin(pL, 0.5) + 2 * PW);
      if (rails.length) {
        setM(MAT.RAIL);
        M2.M[1] = 255;
        for (let i = 0; i < rails.length; i += 5) strip(rails[i], rails[i + 1], rails[i + 2], rails[i + 3], rails[i + 2], rails[i + 3] + 0.95, rails[i + 4], 0, 0, 0.95);
        setM(MAT.CONCRETE);
      }
      const en = reg.rEnd[ri], a0 = reg.rStart[ri], b0 = a0 + reg.rCount[ri] - 1, pLs = pL, pRs = pR;
      const cap2 = (X, Y, Z, nn, dir, f) => {
        const pL2 = lin(pLs, f), pR2 = lin(pRs, f), eL = pL2 + PW, eR = pR2 + PW;
        const face = (o0, o1, h0, h12) => {
          let t = surface(X + nn[0] * o0, Y + nn[1] * o0, Z, h0);
          const i0 = M2.v(t[0], t[1], t[2], tx * dir, 0, -ty * dir, o0 + eL, h0 + DT);
          t = surface(X + nn[0] * o1, Y + nn[1] * o1, Z, h0);
          const i1 = M2.v(t[0], t[1], t[2], tx * dir, 0, -ty * dir, o1 + eL, h0 + DT);
          t = surface(X + nn[0] * o1, Y + nn[1] * o1, Z, h12);
          const i2 = M2.v(t[0], t[1], t[2], tx * dir, 0, -ty * dir, o1 + eL, h12 + DT);
          t = surface(X + nn[0] * o0, Y + nn[1] * o0, Z, h12);
          const i3 = M2.v(t[0], t[1], t[2], tx * dir, 0, -ty * dir, o0 + eL, h12 + DT);
          M2.quad(i0, i1, i2, i3);
        };
        const bit = dir < 0 ? 1 : 2;
        face(-eL, eR, -DT, 0);
        if (endL & bit) {
          if (wL) {
            face(-pL2, -hw, 0, CH);
            face(-eL, -pL2, 0, CH + PB);
          } else face(-eL, -hw, 0, PH);
        }
        if (endR & bit) {
          if (wR) {
            face(hw, pR2, 0, CH);
            face(pR2, eR, 0, CH + PB);
          } else face(hw, eR, 0, PH);
        }
      };
      if (q === a0 && en & 1) cap2(ax2, ay, az2, n0, -1, 0);
      if (q + 1 === b0 && en & 2) cap2(bx, by, bz, n1, 1, 1);
      if (great) {
        if (q === a0) greatArch(M2, P2, reg, ri, setM, DT, -pL - PW, pR + PW);
        count++;
        continue;
      }
      if (piersOf(reg, ri) && (q === a0 && en & 1 || q + 1 === b0 && en & 2)) {
        for (const e of [0, 1]) {
          if (e === 0 ? !(q === a0 && en & 1) : !(q + 1 === b0 && en & 2)) continue;
          if (abutmentAt(world2, reg, ri, e, hw, deckReach(reg, ri, e, PW), DT, wayAngle(reg, ri), _abut)) {
            setM(MAT.CONCRETE);
            drawAbutment(M2, P2, _abut);
          }
        }
      }
      setM(MAT.CONCRETE);
      const PL = piersOf(reg, ri);
      if (PL) {
        const sa = cum[reg.rStart[ri]];
        for (let k = 0; k < PL.length; k += 3) {
          const sp = sa + PL[k] / 10;
          if (sp < s0 || sp >= s1) continue;
          const f = (sp - s0) / (s1 - s0), X = ax2 + (bx - ax2) * f, Y = ay + (by - ay) * f, Z = az2 + (bz - az2) * f;
          if (!pierAt(world2, X, Y, Z, tx, ty, hw, PW, DT, PL[k + 1], PL[k + 2], _pier)) continue;
          drawPier(M2, P2, X, Y, _pier, PL[k + 2], setM);
        }
      } else for (let k = Math.ceil(s0 / PIER_GAP); k * PIER_GAP < s1; k++) {
        const f = (k * PIER_GAP - s0) / (s1 - s0), X = ax2 + (bx - ax2) * f, Y = ay + (by - ay) * f, Z = az2 + (bz - az2) * f;
        if (spanSts && underMainSpan(X, Y)) continue;
        const half2 = clamp2(hw * 0.62, 0.6, 5), nx = ty, ny = -tx;
        let low = 1e9, ok = true;
        for (const o of [-half2, 0, half2]) {
          const gx = X + nx * o, gy = Y + ny * o;
          const g = world2.groundH(gx, gy, true);
          if (world2.g.road >= 0 && world2.g.edge < 2) {
            ok = false;
            break;
          }
          if (world2.nearestDeck(gx, gy, Z - 2.5) < 0.5 && world2._nd.road !== ri) {
            ok = false;
            break;
          }
          if (g < low) low = g;
        }
        const clear = Z - DT - low;
        if (!ok || clear < 3) continue;
        const every = clear < 12 ? 1 : clear < 25 ? 2 : clear < 40 ? 3 : 4;
        if (k % every) continue;
        const base = P2(X, Y, 0);
        const ox = base[0], oy = base[1], oz = base[2];
        M2.ox = ox;
        M2.oy = oy;
        M2.oz = oz;
        M2.ux = tx;
        M2.uz = -ty;
        M2.vx = nx;
        M2.vz = -ny;
        const top = Z - DT, th2 = 0.55 + Math.max(0, clear - 8) * 0.04, cap3 = 0.9 + Math.max(0, clear - 8) * 0.03;
        const wide = clear < 12 ? half2 : Math.max(half2, hw * 0.8);
        M2.box(-th2, th2, low - 1.5, top - cap3, -wide, wide, 1 | 2 | 16 | 32);
        M2.box(-th2 - 0.25, th2 + 0.25, top - cap3, top, -(hw + PW * 0.5), hw + PW * 0.5, 1 | 2 | 8 | 16 | 32);
        M2.ox = 0;
        M2.oy = 0;
        M2.oz = 0;
        M2.ux = 1;
        M2.uz = 0;
        M2.vx = 0;
        M2.vz = 1;
      }
      count++;
    }
    if (nbi) {
      const key2 = reg.ry * 28 + reg.rx;
      const recs = nbi.ways.get(key2), sts = nbi.structures.get(key2);
      const setW = (cls, seed) => (m) => {
        M2.M[0] = m;
        M2.M[1] = 0;
        M2.M[2] = cls;
        M2.M[3] = seed;
      };
      M2.W[0] = 0;
      M2.W[1] = 0;
      M2.W[2] = 0;
      M2.W[3] = -1;
      if (recs) {
        const segs = /* @__PURE__ */ new Map();
        for (const q of list) {
          const ri = segR[q];
          if (reg.greatBridge === ri || !recs.has(ri)) continue;
          const a = cum[reg.rStart[ri]];
          let l = segs.get(ri);
          if (!l) segs.set(ri, l = []);
          l.push([cum[q] - a, cum[q + 1] - a]);
        }
        for (const [ri, l] of segs) {
          const cls = reg.rCls[ri], rail = cls >= 14;
          const a = reg.rStart[ri], mid = P2(reg.x0 + px[a], reg.y0 + py[a], pz[a]);
          M2.C[0] = mid[0];
          M2.C[1] = mid[1];
          M2.C[2] = mid[2];
          wayStructure(M2, P2, world2, reg, ri, recs.get(ri), l, setW(cls, ri * 37 + 11 & 255), cls, rail ? 0.34 : 0.42, rail ? 1.5 : DECK_T - 0.05);
        }
      }
      if (sts) for (const st2 of sts) {
        const sx = st2[7] / 10, sy = st2[8] / 10;
        if (Math.floor(sx / s2) !== ix || Math.floor(sy / s2) !== iy) continue;
        const mid = P2(sx, sy, world2.groundH(sx, sy, true));
        M2.C[0] = mid[0];
        M2.C[1] = mid[1];
        M2.C[2] = mid[2];
        bigStructure(M2, P2, world2, st2, setW(0, 7), 0.42, reg);
      }
    }
    if (reg.nTun) count += addTunnels(M2, world2, reg, ix, iy, s2, P2);
    if (walls) count += addWalls(M2, world2, ix, iy, s2, P2);
    if (coast) count += addCoast(M2, world2, reg, ix, iy, s2, P2);
    if (dams) count += addDams(M2, world2, ix, iy, s2, P2);
    if (sol) count += addSolar(M2, world2, ix, iy, s2, P2);
    if (stp) count += addSteeples(M2, world2, ix, iy, s2, P2);
    if (lmk) count += addLandmarks(M2, world2, ix, iy, s2, P2);
    if (stn) count += addStations(world2, M2, stn, P2);
    if (!M2.n) return null;
    return { n: M2.n, count, pos: M2.pos.slice(0, M2.n * 3), nor: M2.nor.slice(0, M2.n * 4), uv: M2.uv.slice(0, M2.n * 2), w: M2.w.slice(0, M2.n * 4), m: M2.m.slice(0, M2.n * 4), c: M2.c.slice(0, M2.n * 3), k: M2.k.slice(0, M2.n * 4), j: M2.j.slice(0, M2.n * 4), t: M2.t.slice(0, M2.n * 4), idx: M2.idx.slice(0, M2.ni) };
  }
  var WALL_FACE = -0.12;
  var WALL_BACK = 0.35;
  var WALL_CAP = 0.35;
  var WALL_SINK = 0.5;
  function wallsIn(world2, ix, iy, s2) {
    const W = world2.walls;
    if (!W) return false;
    for (let cy = Math.floor(iy * s2 / WCELL); cy <= Math.floor((iy + 1) * s2 / WCELL); cy++)
      for (let cx = Math.floor(ix * s2 / WCELL); cx <= Math.floor((ix + 1) * s2 / WCELL); cx++) if (W.cells.has(cy * 65536 + cx)) return true;
    return false;
  }
  function wallNormal(W, i, a, c2, sg, out) {
    let tx = 0, ty = 0;
    if (i > a) {
      const dx = W.X[i] - W.X[i - 1], dy = W.Y[i] - W.Y[i - 1], l2 = Math.hypot(dx, dy) || 1;
      tx += dx / l2;
      ty += dy / l2;
    }
    if (i < a + c2 - 1) {
      const dx = W.X[i + 1] - W.X[i], dy = W.Y[i + 1] - W.Y[i], l2 = Math.hypot(dx, dy) || 1;
      tx += dx / l2;
      ty += dy / l2;
    }
    const l = Math.hypot(tx, ty) || 1;
    tx /= l;
    ty /= l;
    let k = 1;
    if (i > a && i < a + c2 - 1) {
      const dx = W.X[i + 1] - W.X[i], dy = W.Y[i + 1] - W.Y[i], l2 = Math.hypot(dx, dy) || 1;
      k = 1 / Math.max(0.6, (tx * dx + ty * dy) / l2);
    }
    out[0] = -ty * sg * k;
    out[1] = tx * sg * k;
  }
  var wnA = [0, 0];
  var wnB = [0, 0];
  function addWalls(M2, world2, ix, iy, s2, P2) {
    const W = world2.walls, seen = /* @__PURE__ */ new Set();
    let count = 0;
    for (let cy = Math.floor(iy * s2 / WCELL); cy <= Math.floor((iy + 1) * s2 / WCELL); cy++)
      for (let cx = Math.floor(ix * s2 / WCELL); cx <= Math.floor((ix + 1) * s2 / WCELL); cx++) {
        const l = W.cells.get(cy * 65536 + cx);
        if (!l) continue;
        for (const i of l) {
          if (seen.has(i)) continue;
          seen.add(i);
          const xm = (W.X[i] + W.X[i + 1]) / 2, ym = (W.Y[i] + W.Y[i + 1]) / 2;
          if (Math.floor(xm / s2) !== ix || Math.floor(ym / s2) !== iy) continue;
          if (W.kind && W.kind[W.Wi[i]]) {
            for (const [t0, t1] of seaPieces(world2, W, i)) if (seaWallSegment(M2, world2, W, i, P2, wallNormal, t0, t1)) count++;
            continue;
          }
          if (!(W.cut && W.cut[W.Wi[i]]) && (world2.nearestRoad(W.X[i], W.Y[i]) < 0.3 || world2.nearestRoad(xm, ym) < 0.3 || world2.nearestRoad(W.X[i + 1], W.Y[i + 1]) < 0.3)) continue;
          if (wallSegment(M2, W, i, P2)) count++;
        }
      }
    return count;
  }
  function wallSegment(M2, W, i, P2) {
    const wi = W.Wi[i], a = W.ws[wi * 5], c2 = W.ws[wi * 5 + 1], sw = W.ws[wi * 5 + 2], mat = W.ws[wi * 5 + 3], jn = W.ws[wi * 5 + 4];
    const xA = W.X[i], yA = W.Y[i], xB = W.X[i + 1], yB = W.Y[i + 1], len = Math.hypot(xB - xA, yB - yA);
    if (len < 0.05) return false;
    const ux = (xB - xA) / len, uy = (yB - yA) / len;
    wallNormal(W, i, a, c2, sw || 1, wnA);
    wallNormal(W, i + 1, a, c2, sw || 1, wnB);
    let s0 = 0;
    for (let k = a; k < i; k++) s0 += Math.hypot(W.X[k + 1] - W.X[k], W.Y[k + 1] - W.Y[k]);
    const s1 = s0 + len;
    const fA = W.F[i], tA = W.T[i], fB = W.F[i + 1], tB = W.T[i + 1];
    let e0, e1, botA, botB, capA, capB, backA, backB;
    const wcap = W.cap ? W.cap[wi] : WALL_CAP;
    if (sw) {
      e0 = WALL_FACE;
      e1 = WALL_BACK;
      botA = fA - WALL_SINK;
      botB = fB - WALL_SINK;
      capA = tA + wcap;
      capB = tB + wcap;
      backA = tA - WALL_SINK;
      backB = tB - WALL_SINK;
    } else {
      e0 = -0.2;
      e1 = 0.2;
      botA = fA - 0.3;
      botB = fB - 0.3;
      capA = tA;
      capB = tB;
      backA = botA;
      backB = botB;
    }
    M2.M[0] = mat === 2 ? MAT.BRICK : MAT.CONCRETE;
    M2.M[1] = 0;
    M2.M[2] = 0;
    M2.M[3] = wi * 37 + 11 & 255;
    M2.W[0] = 0;
    M2.W[1] = 0;
    M2.W[2] = 0;
    M2.W[3] = -1;
    let t = P2(xA + wnA[0] * e0, yA + wnA[1] * e0, (capA + botA) / 2);
    M2.C[0] = t[0];
    M2.C[1] = t[1];
    M2.C[2] = t[2];
    const nA2 = Math.hypot(wnA[0], wnA[1]) || 1, nB2 = Math.hypot(wnB[0], wnB[1]) || 1;
    const v = (x, y, e, h, wn, nx, ny, nz, tu, tv) => {
      const q = P2(x + wn[0] * e, y + wn[1] * e, h);
      return M2.v(q[0], q[1], q[2], nx, nz, -ny, tu, tv);
    };
    const cutConcrete = mat !== 2 && sw && Math.max(capA - fA, capB - fB) > 0.58;
    if (cutConcrete) {
      M2.M[1] = 253;
      const grade = (fB - fA) / len, topGrade = (capB - capA) / len;
      M2.W[0] = fA - grade * s0;
      M2.W[1] = grade;
      M2.W[2] = capA - topGrade * s0;
      M2.W[3] = topGrade;
    }
    {
      const fx = -(wnA[0] / nA2 + wnB[0] / nB2) / 2, fy = -(wnA[1] / nA2 + wnB[1] / nB2) / 2, fl = Math.hypot(fx, fy) || 1;
      const i0 = v(xA, yA, e0, botA, wnA, fx / fl, fy / fl, 0, s0, botA), i1 = v(xB, yB, e0, botB, wnB, fx / fl, fy / fl, 0, s1, botB);
      const i2 = v(xB, yB, e0, capB, wnB, fx / fl, fy / fl, 0, s1, capB), i3 = v(xA, yA, e0, capA, wnA, fx / fl, fy / fl, 0, s0, capA);
      M2.quad(i0, i1, i2, i3);
    }
    if (cutConcrete) {
      M2.M[1] = 0;
      M2.W[0] = M2.W[1] = M2.W[2] = 0;
      M2.W[3] = -1;
    }
    {
      const i0 = v(xA, yA, e0, capA, wnA, 0, 0, 1, s0, 0), i1 = v(xB, yB, e0, capB, wnB, 0, 0, 1, s1, 0);
      const i2 = v(xB, yB, e1, capB, wnB, 0, 0, 1, s1, e1 - e0), i3 = v(xA, yA, e1, capA, wnA, 0, 0, 1, s0, e1 - e0);
      M2.quad(i0, i1, i2, i3);
    }
    {
      const bx = (wnA[0] / nA2 + wnB[0] / nB2) / 2, by = (wnA[1] / nA2 + wnB[1] / nB2) / 2, bl = Math.hypot(bx, by) || 1;
      const i0 = v(xA, yA, e1, capA, wnA, bx / bl, by / bl, 0, s0, capA), i1 = v(xB, yB, e1, capB, wnB, bx / bl, by / bl, 0, s1, capB);
      const i2 = v(xB, yB, e1, backB, wnB, bx / bl, by / bl, 0, s1, backB), i3 = v(xA, yA, e1, backA, wnA, bx / bl, by / bl, 0, s0, backA);
      M2.quad(i0, i1, i2, i3);
    }
    if (W.mouth && W.mouth[wi] > 0 && len > 1) {
      const mh = W.mouth[wi], mb = W.mouthB ? W.mouthB[wi] : 0, m0 = i === a ? 0.3 : 0, m1 = i + 1 === a + c2 - 1 ? len - 0.3 : len;
      const fx = -(wnA[0] / nA2 + wnB[0] / nB2) / 2, fy = -(wnA[1] / nA2 + wnB[1] / nB2) / 2, fl = Math.hypot(fx, fy) || 1;
      const e = WALL_FACE - 0.03;
      M2.M[0] = MAT.CARDARK;
      const xa = xA + ux * m0, ya = yA + uy * m0, xb = xA + ux * m1, yb = yA + uy * m1, fa = fA + (fB - fA) * m0 / len + mb, fb = fA + (fB - fA) * m1 / len + mb;
      const i0 = v(xa, ya, e, fa, wnA, fx / fl, fy / fl, 0, 0, 0), i1 = v(xb, yb, e, fb, wnB, fx / fl, fy / fl, 0, m1 - m0, 0);
      const i2 = v(xb, yb, e, fb + mh, wnB, fx / fl, fy / fl, 0, m1 - m0, mh), i3 = v(xa, ya, e, fa + mh, wnA, fx / fl, fy / fl, 0, 0, mh);
      M2.quad(i0, i1, i2, i3);
      M2.M[0] = mat === 2 ? MAT.BRICK : MAT.CONCRETE;
    }
    const endCap = (x, y, wn, bot, cap2, back, dir) => {
      const i0 = v(x, y, e0, bot, wn, ux * dir, uy * dir, 0, 0, bot), i1 = v(x, y, e1, back, wn, ux * dir, uy * dir, 0, e1 - e0, back);
      const i2 = v(x, y, e1, cap2, wn, ux * dir, uy * dir, 0, e1 - e0, cap2), i3 = v(x, y, e0, cap2, wn, ux * dir, uy * dir, 0, 0, cap2);
      M2.quad(i0, i1, i2, i3);
    };
    if (i === a && !(jn & 1)) endCap(xA, yA, wnA, botA, capA, backA, -1);
    if (i + 1 === a + c2 - 1 && !(jn & 2)) endCap(xB, yB, wnB, botB, capB, backB, 1);
    return true;
  }

  // src/streets.js
  var TS = RS2 / 64;
  var CURB2 = 0.15;
  var COL3 = {
    1: [0.27, 0.262, 0.248],
    2: [0.105, 0.052, 0.04],
    3: [0.1, 0.099, 0.101],
    4: [0.06, 0.042, 0.026],
    5: [0.24, 0.233, 0.22],
    6: [0.3, 0.27, 0.22],
    grass: [0.05, 0.095, 0.024],
    kerb: [0.25, 0.245, 0.24],
    face: [0.22, 0.213, 0.205],
    basin: [0.03, 0.03, 0.03],
    64: [0.78, 0.78, 0.74],
    65: [0.78, 0.55, 0.06],
    66: [0.1, 0.33, 0.12],
    67: [0.05, 0.12, 0.45]
  };
  var GRASSY = /* @__PURE__ */ new Set([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 16, 17, 20]);
  var LIP = 0.05;
  var RAMP_COL = { 0: [0.32, 0.312, 0.296], 1: COL3[2], 2: COL3[3], 3: [0.2, 0.198, 0.19] };
  var PANEL3 = [0.17, 0.04, 0.03];
  var RAMP_STEP = 0.3;
  var UV = new Float64Array(3);
  function rampUV(r, x, y, o) {
    const P2 = r.P, n = P2.length / 2;
    let best = 1e18;
    for (let j = 0; j + 1 < n; j++) {
      const ax2 = P2[j * 2], ay = P2[j * 2 + 1], dx = P2[j * 2 + 2] - ax2, dy = P2[j * 2 + 3] - ay;
      const L2 = dx * dx + dy * dy;
      if (L2 < 1e-10) continue;
      const t = clamp2(((x - ax2) * dx + (y - ay) * dy) / L2, 0, 1);
      const px = ax2 + dx * t - x, py = ay + dy * t - y, d2 = px * px + py * py;
      if (d2 < best) {
        best = d2;
        const L3 = Math.sqrt(L2);
        o[0] = r.cum[j] + t * L3 - r.sB;
        o[1] = (dx * (y - ay) - dy * (x - ax2)) / L3;
        o[2] = j;
      }
    }
  }
  function rampF(R3, x, y) {
    let f = 1;
    for (let i = 0; i < R3.length; i++) {
      const r = R3[i];
      if (x < r.bx0 || x > r.bx1 || y < r.by0 || y > r.by1) continue;
      rampUV(r, x, y, UV);
      const v = Math.max(UV[1], 0);
      if (v >= r.D) continue;
      const a = Math.abs(UV[0]) - r.W / 2;
      const g = v / r.D + (a > 0 ? a / r.F : 0);
      if (g < f) f = g;
    }
    return f < LIP ? LIP : f;
  }
  function rampAt(r, u, v, out) {
    const P2 = r.P, n = P2.length / 2, cum = r.cum;
    const s2 = clamp2(r.sB + u, 0, cum[n - 1]);
    let j = 0;
    while (j + 2 < n && cum[j + 1] < s2) j++;
    const L2 = cum[j + 1] - cum[j] || 1, w = (s2 - cum[j]) / L2;
    const nrm = (k) => {
      let nx2 = 0, ny2 = 0;
      for (const m of [k - 1, k]) {
        if (m < 0 || m + 1 >= n) continue;
        const dx = P2[m * 2 + 2] - P2[m * 2], dy = P2[m * 2 + 3] - P2[m * 2 + 1], l3 = Math.hypot(dx, dy) || 1;
        nx2 += -dy / l3;
        ny2 += dx / l3;
      }
      const l2 = Math.hypot(nx2, ny2) || 1;
      return [nx2 / l2, ny2 / l2];
    };
    const [ax2, ay] = nrm(j), [bx, by] = nrm(j + 1);
    let nx = ax2 + (bx - ax2) * w, ny = ay + (by - ay) * w;
    const l = Math.hypot(nx, ny) || 1;
    out[0] = P2[j * 2] + (P2[j * 2 + 2] - P2[j * 2]) * w + nx / l * v;
    out[1] = P2[j * 2 + 1] + (P2[j * 2 + 3] - P2[j * 2 + 1]) * w + ny / l * v;
  }
  function decodeTile(st2, t) {
    const ent = st2.tab.get(t);
    if (!ent) return null;
    const [off2, len] = ent, dv = st2.dv, base = st2.e.byteOffset + off2, buf = st2.e.buffer;
    let q = off2;
    const u16 = (o, n) => new Uint16Array(buf.slice(base + (o - off2), base + (o - off2) + n * 2));
    const nv = dv.getUint32(q, true), nt = dv.getUint32(q + 4, true);
    q += 8;
    const V2 = u16(q, nv * 2);
    q += nv * 4;
    const T = u16(q, nt * 3);
    q += nt * 6;
    const C2 = st2.e.slice(q, q + nt);
    q += nt;
    q = q + 3 & ~3;
    const lines = [];
    const nl = dv.getUint32(q, true);
    q += 4;
    for (let i = 0; i < nl; i++) {
      const n = dv.getUint16(q, true), col = dv.getUint8(q + 2), w = dv.getUint8(q + 3) / 100;
      q += 4;
      lines.push({ xy: u16(q, n * 2), col, w });
      q += n * 4;
    }
    const rings = [];
    const nr = dv.getUint32(q, true);
    q += 4;
    for (let i = 0; i < nr; i++) {
      const n = dv.getUint16(q, true);
      q += 4;
      const xy = u16(q, n * 2);
      q += n * 4;
      const fl = st2.e.slice(q, q + n);
      q += n;
      q = q + 3 & ~3;
      rings.push({ xy, fl });
    }
    const pts = [];
    const np = dv.getUint32(q, true);
    q += 4;
    for (let i = 0; i < np; i++) {
      pts.push([dv.getUint16(q, true), dv.getUint16(q + 2, true), dv.getUint8(q + 4)]);
      q += 8;
    }
    return { V: V2, T, C: C2, lines, rings, pts };
  }
  function streetTris(world2, reg, mx0, my0, s2, cx, cy, cz, lc) {
    const st2 = reg && reg.streets;
    if (!st2) return new Float32Array(0);
    const ti = Math.round((mx0 - reg.x0) / TS), tj = Math.round((my0 - reg.y0) / TS);
    const d = decodeTile(st2, tj * 64 + ti);
    if (!d) return new Float32Array(0);
    const out = [], p32 = new Float64Array(3), u3 = new Float64Array(3), A = new Float64Array(3);
    const k = TS / 65535;
    const hc = /* @__PURE__ */ new Map();
    const ground = (x, y) => {
      const key2 = Math.round(x * 20) * 1e7 + Math.round(y * 20);
      let h = hc.get(key2);
      if (h === void 0) {
        h = world2.groundH(x, y, true);
        hc.set(key2, h);
      }
      return h;
    };
    let wkKind = -1;
    const wkAt = (x, y) => {
      world2.nearestRoad(x, y);
      const nr = world2._nr;
      return nr.road >= 0 ? [nr.s, Math.max(0, nr.d - nr.hw), nr.road + (nr.reg.rx * 64 + nr.reg.ry) * 1e6] : [0, 0, -1];
    };
    const tri4 = (a, b, c2, col, want) => {
      const P2 = [a, b, c2].map(([x, y, h]) => {
        cyl(x, y, h, p32);
        return [p32[0] - cx, p32[1] - cy, p32[2] - cz];
      });
      let nx, ny, nz;
      if (want) [nx, ny, nz] = want;
      else {
        const [x, y, h] = a;
        cyl(x, y, h, p32);
        cyl(x, y, h + 1, u3);
        nx = u3[0] - p32[0];
        ny = u3[1] - p32[1];
        nz = u3[2] - p32[2];
      }
      const e1 = [P2[1][0] - P2[0][0], P2[1][1] - P2[0][1], P2[1][2] - P2[0][2]], e2 = [P2[2][0] - P2[0][0], P2[2][1] - P2[0][1], P2[2][2] - P2[0][2]];
      const fx = e1[1] * e2[2] - e1[2] * e2[1], fy = e1[2] * e2[0] - e1[0] * e2[2], fz = e1[0] * e2[1] - e1[1] * e2[0];
      const order = fx * nx + fy * ny + fz * nz >= 0 ? [0, 1, 2] : [0, 2, 1];
      let W = null;
      if (wkKind >= 0) {
        W = [a, b, c2].map(([x, y]) => wkAt(x, y));
        if (!(W[0][2] >= 0 && W[0][2] === W[1][2] && W[1][2] === W[2][2])) for (const w of W) w[0] = -1e4;
      }
      for (const i of order) out.push(P2[i][0], P2[i][1], P2[i][2], nx, ny, nz, col[0], col[1], col[2], W ? W[i][0] : 0, W ? W[i][1] : 0, 1, W ? wkKind : -1);
    };
    const flat2 = (a, b, c2, col, h, depth2 = 0) => {
      const lab = Math.hypot(a[0] - b[0], a[1] - b[1]), lbc = Math.hypot(b[0] - c2[0], b[1] - c2[1]), lca = Math.hypot(c2[0] - a[0], c2[1] - a[1]);
      const l = Math.max(lab, lbc, lca);
      if (l > 3 && depth2 < 12) {
        const m = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
        if (l === lab) {
          const ab = m(a, b);
          flat2(a, ab, c2, col, h, depth2 + 1);
          flat2(ab, b, c2, col, h, depth2 + 1);
        } else if (l === lbc) {
          const bc = m(b, c2);
          flat2(a, b, bc, col, h, depth2 + 1);
          flat2(a, bc, c2, col, h, depth2 + 1);
        } else {
          const ca = m(c2, a);
          flat2(a, b, ca, col, h, depth2 + 1);
          flat2(ca, b, c2, col, h, depth2 + 1);
        }
        return;
      }
      tri4([a[0], a[1], h(a[0], a[1])], [b[0], b[1], h(b[0], b[1])], [c2[0], c2[1], h(c2[0], c2[1])], col);
    };
    const ox = mx0, oy = my0;
    const raisedH = (x, y) => ground(x, y) + CURB2;
    const { V: V2, T, C: C2 } = d;
    for (let t = 0; t < C2.length; t++) {
      const cls = C2[t], ia = T[t * 3], ib = T[t * 3 + 1], ic = T[t * 3 + 2];
      const a = [ox + V2[ia * 2] * k, oy + V2[ia * 2 + 1] * k], b = [ox + V2[ib * 2] * k, oy + V2[ib * 2 + 1] * k], c2 = [ox + V2[ic * 2] * k, oy + V2[ic * 2 + 1] * k];
      if (cls < 64) {
        let col = COL3[cls];
        wkKind = cls === 1 || cls === 6 ? 5 : cls === 2 ? 6 : cls === 3 ? 2 : cls === 5 ? 5 : -1;
        if (cls === 5) {
          const v = lc((a[0] + b[0] + c2[0]) / 3, (a[1] + b[1] + c2[1]) / 3);
          if (GRASSY.has(v)) {
            col = COL3.grass;
            wkKind = 1;
          }
        }
        flat2(a, b, c2, col, raisedH);
        wkKind = -1;
      } else {
        const zD = deckOwner(world2, (a[0] + b[0] + c2[0]) / 3, (a[1] + b[1] + c2[1]) / 3);
        if (zD === null) {
          world2.groundH((a[0] + b[0] + c2[0]) / 3, (a[1] + b[1] + c2[1]) / 3, true);
          if (world2.g.water) continue;
        }
        flat2(a, b, c2, COL3[cls] || COL3[64], (x, y) => surfaceH(world2, x, y, zD) + 0.015);
      }
    }
    for (const ln of d.lines) {
      const n = ln.xy.length / 2, hw = ln.w / 2, col = COL3[64 + ln.col] || COL3[64];
      if (n < 2) continue;
      const P2 = [];
      for (let i = 0; i < n; i++) P2.push([ox + ln.xy[i * 2] * k, oy + ln.xy[i * 2 + 1] * k]);
      const mid = P2[n >> 1], zD = deckOwner(world2, mid[0], mid[1]);
      if (zD === null) {
        world2.groundH(mid[0], mid[1], true);
        if (world2.g.water) continue;
      }
      const h = (x, y) => surfaceH(world2, x, y, zD) + 0.017;
      const N = [];
      for (let i = 0; i < n; i++) {
        const p = P2[Math.max(0, i - 1)], q = P2[Math.min(n - 1, i + 1)];
        let tx = q[0] - p[0], ty = q[1] - p[1];
        const l = Math.hypot(tx, ty) || 1;
        tx /= l;
        ty /= l;
        let m = 1;
        if (i > 0 && i < n - 1) {
          const ux = P2[i][0] - P2[i - 1][0], uy = P2[i][1] - P2[i - 1][1], ul = Math.hypot(ux, uy) || 1;
          m = 1 / Math.max(0.5, Math.abs(ux / ul * tx + uy / ul * ty));
        }
        N.push([ty * hw * m, -tx * hw * m]);
      }
      for (let i = 0; i + 1 < n; i++) {
        const a = P2[i], b = P2[i + 1], na = N[i], nb = N[i + 1];
        const L2 = [a[0] + na[0], a[1] + na[1]], R4 = [a[0] - na[0], a[1] - na[1]], L22 = [b[0] + nb[0], b[1] + nb[1]], R22 = [b[0] - nb[0], b[1] - nb[1]];
        flat2(L2, R4, R22, col, h);
        flat2(L2, R22, L22, col, h);
      }
    }
    for (const rg of d.rings) {
      const n = rg.xy.length / 2;
      for (let i = 0; i < n; i++) {
        if (rg.fl[i] === 2) continue;
        const j = (i + 1) % n;
        const ax2 = ox + rg.xy[i * 2] * k, ay = oy + rg.xy[i * 2 + 1] * k, bx = ox + rg.xy[j * 2] * k, by = oy + rg.xy[j * 2 + 1] * k;
        const L2 = Math.hypot(bx - ax2, by - ay);
        if (L2 < 0.01) continue;
        const wx = (by - ay) / L2, wy = -(bx - ax2) / L2, col = rg.fl[i] === 1 ? COL3.kerb : COL3.face;
        wkKind = rg.fl[i] === 1 ? 3 : 4;
        const m = Math.max(1, Math.ceil(L2 / 3));
        for (let s22 = 0; s22 < m; s22++) {
          const f0 = s22 / m, f1 = (s22 + 1) / m;
          const x0 = ax2 + (bx - ax2) * f0, y0 = ay + (by - ay) * f0, x1 = ax2 + (bx - ax2) * f1, y1 = ay + (by - ay) * f1;
          const g0 = ground(x0, y0), g1 = ground(x1, y1);
          cyl((x0 + x1) / 2, (y0 + y1) / 2, (g0 + g1) / 2, p32);
          cyl((x0 + x1) / 2 + wx, (y0 + y1) / 2 + wy, (g0 + g1) / 2, A);
          const want = [A[0] - p32[0], A[1] - p32[1], A[2] - p32[2]];
          tri4([x0, y0, g0 + CURB2], [x1, y1, g1 - 0.03], [x1, y1, g1 + CURB2], col, want);
          tri4([x0, y0, g0 + CURB2], [x0, y0, g0 - 0.03], [x1, y1, g1 - 0.03], col, want);
        }
      }
    }
    wkKind = -1;
    const RX = reg.x0, RY = reg.y0;
    const R3 = st2.ramps && st2.ramps.byTile.get(tj * 64 + ti) || [];
    const tl0x = ti * TS, tl0y = tj * TS, Q = [0, 0];
    for (const r of R3) {
      if (r.fx < tl0x || r.fx >= tl0x + TS || r.fy < tl0y || r.fy >= tl0y + TS) continue;
      const on = (u, v, lift) => {
        rampAt(r, u, v, Q);
        const x = Q[0] + RX, y = Q[1] + RY;
        return [x, y, ground(x, y) + CURB2 * rampF(R3, Q[0], Q[1]) + lift];
      };
      const grid = (rows, cols, uv, col, lift) => {
        const G = [];
        for (let a = 0; a <= rows; a++) for (let b = 0; b <= cols; b++) G.push(on(...uv(a / rows, b / cols), lift));
        for (let a = 0; a < rows; a++) for (let b = 0; b < cols; b++) {
          const p = G[a * (cols + 1) + b], q = G[a * (cols + 1) + b + 1], s3 = G[(a + 1) * (cols + 1) + b], t = G[(a + 1) * (cols + 1) + b + 1];
          tri4(p, q, t, col);
          tri4(p, t, s3, col);
        }
        return G;
      };
      const rc = RAMP_COL[r.mat] || RAMP_COL[0], hw = r.W / 2, nm = Math.max(1, Math.ceil(r.W / RAMP_STEP)), nf = Math.max(1, Math.ceil(r.F / RAMP_STEP));
      const M2 = grid(3, nm, (fv, fu) => [(fu * 2 - 1) * hw, fv * r.D], rc, 0);
      const Rf = grid(3, nf, (fv, fu) => [hw + fu * r.F * (1 - fv), fv * r.D], rc, 0);
      const Lf = grid(3, nf, (fv, fu) => [-hw - (1 - fu) * r.F * (1 - fv), fv * r.D], rc, 0);
      const foot = [...Lf.slice(0, nf), ...M2.slice(0, nm), ...Rf.slice(0, nf + 1)];
      for (let i = 0; i + 1 < foot.length; i++) {
        const [x0, y0, h0] = foot[i], [x1, y1, h12] = foot[i + 1];
        const g0 = ground(x0, y0), g1 = ground(x1, y1);
        const ex = x1 - x0, ey = y1 - y0, el = Math.hypot(ex, ey);
        if (el < 1e-4) continue;
        const wx = ey / el, wy = -ex / el;
        cyl((x0 + x1) / 2, (y0 + y1) / 2, (g0 + g1) / 2, p32);
        cyl((x0 + x1) / 2 + wx, (y0 + y1) / 2 + wy, (g0 + g1) / 2, A);
        const want = [A[0] - p32[0], A[1] - p32[1], A[2] - p32[2]];
        tri4([x0, y0, h0], [x1, y1, g1 - 0.03], [x1, y1, h12], COL3.kerb, want);
        tri4([x0, y0, h0], [x0, y0, g0 - 0.03], [x1, y1, g1 - 0.03], COL3.kerb, want);
      }
      if (r.fl & 1) {
        const pv0 = 0.05, pv1 = Math.max(pv0 + 0.2, Math.min(0.66, r.D - 0.05)), pw = Math.max(0.3, hw - 0.05);
        grid(1, Math.max(1, Math.ceil(2 * pw / RAMP_STEP)), (fv, fu) => [(fu * 2 - 1) * pw, pv0 + (pv1 - pv0) * fv], PANEL3, 8e-3);
      }
    }
    for (const [px, py, kind] of d.pts) {
      if (kind !== 1) continue;
      const x = ox + px * k, y = oy + py * k;
      if (world2.nearestRoad(x, y) > 6) continue;
      const tx = world2._nr.tx, ty = world2._nr.ty;
      const a = 0.45, c2 = 0.3;
      const Q2 = [[-a, -c2], [a, -c2], [a, c2], [-a, c2]].map(([u, v]) => [x + tx * u + ty * v, y + ty * u - tx * v]);
      const h = (xx, yy) => ground(xx, yy) + 0.012;
      flat2(Q2[0], Q2[1], Q2[2], COL3.basin, h);
      flat2(Q2[0], Q2[2], Q2[3], COL3.basin, h);
    }
    return new Float32Array(out);
  }

  // src/contact.js
  var M = 14;
  var STEPS = [1, 2, 3, 4.5, 6.5, 9, 12];
  var DIRS = 8;
  var DX = [];
  var DY = [];
  for (let k = 0; k < DIRS; k++) {
    DX.push(Math.cos(k * Math.PI * 2 / DIRS));
    DY.push(Math.sin(k * Math.PI * 2 / DIRS));
  }
  var R12 = STEPS[STEPS.length - 1];
  var TREE_S = RS2 / 64;
  function groundAO(world2, mx0, my0, s2, n) {
    const px = s2 / n;
    if (px > 1.5) return null;
    const W = n + 2 * M, gx0 = mx0 - M * px, gy0 = my0 - M * px;
    const H = new Float32Array(W * W);
    let any = false;
    const relX = (x) => (x - gx0) / px;
    const relY = (y) => {
      let d = y - gy0;
      if (d > C / 2) d -= C;
      else if (d < -C / 2) d += C;
      return d / px;
    };
    const poly = [];
    const fill = (h) => {
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      const np = poly.length / 2;
      for (let i = 0; i < np; i++) {
        const x = poly[i * 2], y = poly[i * 2 + 1];
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
      const i0 = Math.max(0, Math.ceil(x0 - 0.5)), i1 = Math.min(W - 1, Math.floor(x1 - 0.5));
      const j0 = Math.max(0, Math.ceil(y0 - 0.5)), j1 = Math.min(W - 1, Math.floor(y1 - 0.5));
      for (let j = j0; j <= j1; j++) {
        const py = j + 0.5;
        for (let i = i0; i <= i1; i++) {
          const px2 = i + 0.5;
          let inside2 = false;
          for (let a = 0, b = np - 1; a < np; b = a++) {
            const ya = poly[a * 2 + 1], yb = poly[b * 2 + 1];
            if (ya > py !== yb > py && px2 < poly[a * 2] + (poly[b * 2] - poly[a * 2]) * (py - ya) / (yb - ya)) inside2 = !inside2;
          }
          if (inside2 && h > H[j * W + i]) {
            H[j * W + i] = h;
            any = true;
          }
        }
      }
    };
    const seen = /* @__PURE__ */ new Set();
    for (const [cxm, cym] of [[gx0, gy0], [gx0 + W, gy0], [gx0, gy0 + W], [gx0 + W, gy0 + W]]) {
      const rx = Math.floor(cxm / RS2), ry = (Math.floor(cym / RS2) % RNY + RNY) % RNY;
      if (rx < 0 || rx >= RNX) continue;
      const key2 = regionKey(rx, ry);
      if (seen.has(key2)) continue;
      seen.add(key2);
      const rg = world2.regions.get(key2);
      if (!rg || !rg.b || !rg.nBld || !rg.bCell) continue;
      const cs = RS2 / rg.cells / px, ox = relX(rg.x0), oy = relY(rg.y0), RSq = RS2 / px;
      const i0 = clamp2(Math.floor((-ox - 60) / cs), 0, rg.cells - 1), i1 = clamp2(Math.floor((W - ox + 60) / cs), 0, rg.cells - 1);
      const j0 = clamp2(Math.floor((-oy - 60) / cs), 0, rg.cells - 1), j1 = clamp2(Math.floor((W - oy + 60) / cs), 0, rg.cells - 1);
      if (W - ox + 60 < 0 || -ox - 60 > RSq || W - oy + 60 < 0 || -oy - 60 > RSq) continue;
      const b = rg.b, real = rg.real;
      for (let cj = j0; cj <= j1; cj++) for (let ci = i0; ci <= i1; ci++) {
        const c2 = cj * rg.cells + ci, e = rg.bCell[c2 + 1];
        for (let id = rg.bCell[c2]; id < e; id++) {
          const o = id * BREC;
          const hq = b[o + 7] / 16, h = hq * hq;
          if (h < 1.5) continue;
          if (world2.isHidden && world2.isHidden(rg, id)) continue;
          const lf = world2.liftOf ? world2.liftOf(rg, id) : null;
          if (lf && lf.c) continue;
          poly.length = 0;
          if (real && id < real.n && real.off[id + 1] > real.off[id]) {
            const dv = real.dv, q = real.base + real.off[id], nv = dv.getUint8(q);
            if (nv < 3) continue;
            const mx = relX(rg.x0 + dv.getInt32(q + 4, true) * 0.01), my = relY(rg.y0 + dv.getInt32(q + 8, true) * 0.01);
            if (mx < -120 || my < -120 || mx > W + 120 || my > W + 120) continue;
            const a = dv.getInt16(q + 12, true) / 1e4, ca = Math.cos(a), sa = Math.sin(a);
            for (let v = 0, p = q + 16; v < nv; v++, p += 4) {
              const u = dv.getInt16(p, true) * 0.025 / px, w = dv.getInt16(p + 2, true) * 0.025 / px;
              poly.push(mx + ca * u - sa * w, my + sa * u + ca * w);
            }
          } else {
            const mx = (b[o] | b[o + 1] << 8) * 0.2 / px + ox, my = (b[o + 2] | b[o + 3] << 8) * 0.2 / px + oy;
            if (mx < -120 || my < -120 || mx > W + 120 || my > W + 120) continue;
            const wq = b[o + 4] / 16, dq = b[o + 5] / 16, w = wq * wq / px, d = dq * dq / px;
            const a = b[o + 6] / 256 * Math.PI, ca = Math.cos(a), sa = Math.sin(a);
            for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) poly.push(mx + (ca * su * w - sa * sv * d) / 2, my + (sa * su * w + ca * sv * d) / 2);
          }
          fill(h);
        }
      }
    }
    const crowns = [];
    for (const key2 of seen) {
      const rg = world2.regions.get(key2), tr = rg && rg.trees;
      if (!tr || !tr.off || !tr.rec) continue;
      const ox = relX(rg.x0), oy = relY(rg.y0), TS2 = TREE_S / px, RSq = RS2 / px;
      const t0x = clamp2(Math.floor((-ox - 20) / TS2), 0, tr.T - 1), t1x = clamp2(Math.floor((W - ox + 20) / TS2), 0, tr.T - 1);
      const t0y = clamp2(Math.floor((-oy - 20) / TS2), 0, tr.T - 1), t1y = clamp2(Math.floor((W - oy + 20) / TS2), 0, tr.T - 1);
      if (W - ox + 20 < 0 || -ox - 20 > RSq || W - oy + 20 < 0 || -oy - 20 > RSq) continue;
      for (let ty = t0y; ty <= t1y; ty++) for (let tx = t0x; tx <= t1x; tx++) {
        const tI = ty * tr.T + tx;
        if (tr.mode[tI] !== 1) continue;
        for (let q = tr.off[tI]; q < tr.off[tI + 1]; q++) {
          const x = ox + tx * TS2 + (tr.rec[q * 4] + 0.5) * TS2 / 256, y = oy + ty * TS2 + (tr.rec[q * 4 + 1] + 0.5) * TS2 / 256;
          const tall = tr.rec[q * 4 + 2] * 0.25 / px, rad = (tr.kinds ? tr.rec[q * 4 + 3] & 127 : tr.rec[q * 4 + 3]) * 0.1 / px;
          const R3 = clamp2(rad || 3, 0.8, 12.7);
          if (tall < 3 || x < -3 * R3 || y < -3 * R3 || x > W + 3 * R3 || y > W + 3 * R3) continue;
          crowns.push(x, y, R3, Math.max(tall * 0.55, R3 * 0.9));
        }
      }
    }
    if (!any && !crowns.length) return null;
    const out = new Uint8Array(n * n);
    const sat = new Uint32Array((W + 1) * (W + 1));
    for (let j = 0; j < W; j++) {
      let row = 0;
      for (let i = 0; i < W; i++) {
        row += H[j * W + i] > 0 ? 1 : 0;
        sat[(j + 1) * (W + 1) + i + 1] = sat[j * (W + 1) + i + 1] + row;
      }
    }
    const vis = new Float32Array(n * n).fill(1);
    if (any) {
      const NS = STEPS.length, jump = new Int32Array(DIRS * NS), dd = new Float32Array(DIRS * NS);
      for (let k = 0; k < DIRS; k++) for (let t = 0; t < NS; t++) {
        const di = Math.round(DX[k] * STEPS[t]), dj = Math.round(DY[k] * STEPS[t]);
        jump[k * NS + t] = dj * W + di;
        dd[k * NS + t] = (di * di + dj * dj) * px * px;
      }
      for (let b2 = 0; b2 < n; b2++) {
        const j = b2 + M;
        for (let a2 = 0; a2 < n; a2++) {
          const i = a2 + M;
          if (H[j * W + i] > 0) {
            vis[b2 * n + a2] = -1;
            continue;
          }
          const xa = Math.max(0, i - R12), xb = Math.min(W, i + R12 + 1), ya = Math.max(0, j - R12), yb = Math.min(W, j + R12 + 1);
          if (sat[yb * (W + 1) + xb] - sat[ya * (W + 1) + xb] - sat[yb * (W + 1) + xa] + sat[ya * (W + 1) + xa] === 0) continue;
          let occ = 0;
          const c0 = j * W + i;
          for (let k = 0, q = 0; k < DIRS; k++) {
            let m = 0;
            for (let t = 0; t < NS; t++, q++) {
              const h = H[c0 + jump[q]];
              if (h > 0) {
                const h2 = h * h, v = h2 / (h2 + dd[q]);
                if (v > m) m = v;
              }
            }
            occ += m;
          }
          vis[b2 * n + a2] = 1 - occ / DIRS;
        }
      }
      for (let b2 = 0; b2 < n; b2++) for (let a2 = 0; a2 < n; a2++) {
        const k = b2 * n + a2;
        if (vis[k] >= 0) continue;
        let v = 1;
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const a3 = a2 + di, b3 = b2 + dj;
          if (a3 < 0 || b3 < 0 || a3 >= n || b3 >= n) continue;
          const u = vis[b3 * n + a3];
          if (u >= 0 && u < v) v = u;
        }
        vis[k] = -2 - v;
      }
      for (let k = 0; k < n * n; k++) if (vis[k] < 0) vis[k] = -vis[k] - 2;
    }
    for (let t = 0; t < crowns.length; t += 4) {
      const x = crowns[t] - M, y = crowns[t + 1] - M, R3 = crowns[t + 2], h = crowns[t + 3], reach = 2.5 * R3 + 2;
      const a0 = Math.max(0, Math.floor(x - reach)), a1 = Math.min(n - 1, Math.ceil(x + reach));
      const b0 = Math.max(0, Math.floor(y - reach)), b1 = Math.min(n - 1, Math.ceil(y + reach));
      const k0 = 0.75 * R3 * R3 * h;
      for (let b2 = b0; b2 <= b1; b2++) for (let a2 = a0; a2 <= a1; a2++) {
        const dx = a2 + 0.5 - x, dy = b2 + 0.5 - y, r2 = dx * dx + dy * dy;
        if (r2 > reach * reach) continue;
        const D2 = h * h + r2, occ = Math.min(0.6, k0 / (D2 * Math.sqrt(D2)));
        vis[b2 * n + a2] *= 1 - occ;
      }
    }
    for (let k = 0; k < n * n; k++) out[k] = Math.round(clamp2(vis[k], 0, 1) * 255);
    return out;
  }

  // src/species.js
  var SPECIES = [
    { name: "maple", H: 14, R: 4.3, conifer: 0, leaf: [0.045, 0.09, 0.026], bark: [0.165, 0.155, 0.14] },
    { name: "oak", H: 15.5, R: 5.2, conifer: 0, leaf: [0.04, 0.077, 0.024], bark: [0.125, 0.115, 0.1] },
    { name: "birch", H: 12, R: 3.1, conifer: 0, leaf: [0.056, 0.1, 0.029], bark: [0.62, 0.6, 0.55] },
    { name: "shade tree", H: 13, R: 6.2, conifer: 0, leaf: [0.044, 0.088, 0.026], bark: [0.14, 0.13, 0.115] },
    { name: "white pine", H: 21, R: 5.4, conifer: 1, leaf: [0.024, 0.054, 0.03], bark: [0.105, 0.09, 0.078] },
    { name: "hemlock", H: 15, R: 3.9, conifer: 1, leaf: [0.016, 0.04, 0.02], bark: [0.12, 0.085, 0.066] },
    { name: "pitch pine", H: 11, R: 3.9, conifer: 1, leaf: [0.029, 0.052, 0.024], bark: [0.135, 0.1, 0.078] },
    { name: "shrub", H: 2.4, R: 1.5, conifer: 0, leaf: [0.04, 0.083, 0.024], bark: [0.11, 0.095, 0.08] }
  ];
  var PLAIN_H = [12.8, 14.4];
  var PLAIN_R = [3.9, 2.9];
  var PLAIN_LEAF = [[0.043, 0.086, 0.025], [0.019, 0.045, 0.022]];
  var v3 = (a) => `vec3(${a.map((x) => x.toFixed(4)).join(", ")})`;
  var FIT = [[1, 1, 1]].concat(SPECIES.map((s2) => [s2.R / PLAIN_R[s2.conifer], s2.H / PLAIN_H[s2.conifer], s2.R / PLAIN_R[s2.conifer]]));
  var TINT = [[1, 1, 1]].concat(SPECIES.map((s2) => s2.leaf.map((x, k) => x / PLAIN_LEAF[s2.conifer][k])));
  var SP_GLSL = `const vec3 SP_FIT[${FIT.length}] = vec3[${FIT.length}](${FIT.map(v3).join(", ")});
const vec3 SP_TINT[${TINT.length}] = vec3[${TINT.length}](${TINT.map(v3).join(", ")});`;

  // src/worker.js
  var TUN_SHELL = 0.6;
  var _kbOwn = { left: 0, right: 0, mid: 0, hw: 0 };
  function pickSpecies(conifer, mx, my, h, lcv, open, r) {
    const se = smoothstep(215e3, 24e4, mx) * (1 - smoothstep(88e3, 1e5, my));
    const hill = clamp2(smoothstep(230, 480, h) + 0.6 * (1 - smoothstep(7e4, 95e3, mx)), 0, 1);
    if (conifer) {
      const pitch = 0.72 * se;
      return r < pitch ? 6 : r < pitch + (1 - pitch) * (0.22 + 0.28 * hill) ? 5 : 4;
    }
    if (open) return 3;
    if (lcv === 10) return r < 0.8 ? 0 : r < 0.92 ? 2 : 1;
    const oak = se > 0.5 ? 0.75 : 0.48 - 0.3 * hill, birch = 0.1 + 0.16 * hill;
    return r < oak ? 1 : r < oak + birch ? 2 : 0;
  }
  var world = null;
  var towers = [];
  var realBuildings = false;
  var measured = /* @__PURE__ */ new Set();
  var treeFiles = /* @__PURE__ */ new Set();
  var groundFiles = /* @__PURE__ */ new Set();
  var featFiles = /* @__PURE__ */ new Set();
  var streetFiles = /* @__PURE__ */ new Set();
  var toneFiles = /* @__PURE__ */ new Set();
  var fldFiles = /* @__PURE__ */ new Set();
  var FLD = 4;
  var lcPacks = /* @__PURE__ */ new Set();
  var LCP = 8192;
  var LCQ = 2048;
  var packCache = /* @__PURE__ */ new Map();
  var packPending = /* @__PURE__ */ new Map();
  var quadCache = [/* @__PURE__ */ new Map(), /* @__PURE__ */ new Map()];
  var quadPending = /* @__PURE__ */ new Map();
  var PACK_KEEP = 6;
  var QUAD_KEEP = [12, 5];
  var tmp = new Float64Array(3);
  var DASH = 12.192;
  var pending = /* @__PURE__ */ new Map();
  var regionFails = /* @__PURE__ */ new Map();
  var givenUp = /* @__PURE__ */ new Map();
  var jobDegraded = false;
  var jobRetryIn = 0;
  var postMessage = (m, t) => {
    if (jobDegraded && m && (m.type === "chunk" || m.type === "scatter")) {
      m.degraded = true;
      m.retryIn = jobRetryIn;
    }
    self.postMessage(m, t || []);
  };
  var NBI = null;
  var nbiReady = null;
  var xsReady = null;
  var surfReady = null;
  var lanesReady = null;
  var sidesReady = null;
  var shouldersReady = null;
  var piersReady = null;
  var rbtReady = null;
  var townxReady = null;
  var msignsReady = null;
  var mobjsReady = null;
  var mmarkReady = null;
  var mfurnReady = null;
  var storesReady = null;
  var wallsReady = null;
  var liftedReady = null;
  var stationsReady = null;
  var landmarksReady = null;
  var useRoots = false;
  var rootsReady = null;
  function cityRoots(key2, bytes, n) {
    rootsReady ?? (rootsReady = fetch(vurl(anchorKey), { signal: AbortSignal.timeout(8e3) }).then((r) => r.ok ? r.arrayBuffer() : null).then((b) => b ? readAnchors(new Uint8Array(b)) : null).catch(() => null));
    return rootsReady.then((regions) => attachRoots(regions, key2, bytes, n));
  }
  function workerArray(Type, view) {
    return view instanceof Type ? view : new Type(view);
  }
  function init(m) {
    const meta = m.meta;
    const parts = { sdf: workerArray(Uint8Array, m.sdf), sdfW: m.sdfW, sdfH: m.sdfH, cover: workerArray(Uint8Array, m.cover), aux: workerArray(Uint8Array, m.aux) };
    if (m.cover2) parts.cover2 = workerArray(Uint8Array, m.cover2);
    Object.assign(parts, { base: workerArray(Uint16Array, m.base), bw: m.bw, bh: m.bh, bScale: m.bScale, level: workerArray(Uint16Array, m.level), lw: m.lw, lh: m.lh });
    Object.assign(parts, { webH: workerArray(Float32Array, m.webH), webW: workerArray(Uint8Array, m.webW), webWater: workerArray(Uint8Array, m.webWater), webFoot: workerArray(Uint8Array, m.webFoot) });
    if (m.zone) Object.assign(parts, { zone: workerArray(Uint8Array, m.zone), zoneW: m.zoneW, zoneH: m.zoneH, zoneRange: m.zoneRange });
    setVersions(meta.versions);
    useRoots = !!meta.versions?.[anchorKey] && typeof AbortSignal !== "undefined" && !!AbortSignal.timeout;
    rootsReady = null;
    world = new World(meta, parts);
    world.lcAt = (mx, my) => lcAt(mx, my, 0);
    world.sidewalkAt = (mx, my) => sidewalkAt(world, mx, my);
    world.walkBack = (mx, my) => walkBack(world, mx, my);
    world.fenceNear = (mx, my) => {
      const reg = world.regionAt(mx, my);
      let hit = false;
      if (reg) barrierStretches(world, reg, mx - 4, my - 4, mx + 4, my + 4, () => {
        hit = true;
      });
      return hit;
    };
    realBuildings = !!(meta.tiles && meta.tiles.buildings);
    measured = new Set(meta.tiles && meta.tiles.measured ? meta.tiles.measured : []);
    treeFiles = new Set(meta.tiles && meta.tiles.trees ? meta.tiles.trees : []);
    groundFiles = new Set(meta.tiles && meta.tiles.ground ? meta.tiles.ground : []);
    featFiles = new Set(meta.tiles && meta.tiles.feat ? meta.tiles.feat : []);
    streetFiles = new Set(meta.tiles && meta.tiles.streets ? meta.tiles.streets : []);
    toneFiles = new Set(meta.tiles && meta.tiles.tone ? meta.tiles.tone : []);
    fldFiles = new Set(meta.tiles && meta.tiles.fld ? meta.tiles.fld : []);
    FLD = meta.fldRes || 4;
    setDecks(meta.tiles && meta.tiles.decks);
    lcPacks = new Set(meta.tiles && meta.tiles.lcp ? meta.tiles.lcp : []);
    LCP = meta.lcPack || 8192;
    towers = realBuildings ? [] : meta.landmarks.filter((l) => l.k === "tower");
    const wf = meta.files && meta.files.walls, swf = meta.files && meta.files.seawalls;
    const getJ = (f) => f ? fetchRetry(vurl("data/" + f.file)).then((r) => r.ok ? r.json() : null).catch(() => null) : Promise.resolve(null);
    const damf = meta.files && meta.files.dams, solf = meta.files && meta.files.solar, stf = meta.files && meta.files.steeples;
    wallsReady = wf || swf || damf || solf || stf ? Promise.all([getJ(wf), getJ(swf), getJ(damf), getJ(solf), getJ(stf)]).then(([a, b, d, so, sp]) => {
      const l = (a || []).concat(b || []);
      if (l.length) world.setWalls(l);
      if (d && d.length) world.setDams(d);
      if (so && so.length) world.setSolar(so);
      if (sp && sp.length) world.setSteeples(sp);
    }).catch(() => {
    }) : null;
    const lf = meta.files && meta.files.lifted;
    liftedReady = lf ? fetchRetry(vurl("data/" + lf.file)).then((r) => r.ok ? r.json() : null).then((j) => {
      if (j) world.setLifted(j);
    }).catch(() => {
    }) : null;
    const sf = meta.files && meta.files.stations;
    stationsReady = sf ? fetchRetry(vurl("data/" + sf.file)).then((r) => r.ok ? r.json() : null).then((j) => {
      if (j) {
        setStations(j);
        world.setHidden(j.hide);
      }
    }).catch(() => {
    }) : null;
    const lmf = meta.files && meta.files.landmarks;
    landmarksReady = lmf ? fetchRetry(vurl("data/" + lmf.file)).then((r) => r.ok ? r.json() : null).then((j) => {
      if (j) {
        world.setLandmarks(j.models, j.steeples);
        world.setHidden(j.hide);
        world.setOverrides(j.rec);
      }
    }).catch(() => {
    }) : null;
    const xf = meta.files && meta.files.xs;
    xsReady = xf ? fetchRetry(vurl("data/" + xf.file)).then((r) => r.ok ? r.json() : null).then((j) => {
      if (!j || !j.r) return;
      const X = /* @__PURE__ */ new Map(), K = /* @__PURE__ */ new Map();
      for (const [k, v] of Object.entries(j.r)) X.set(+k, new Map(Object.entries(v).map(([ri, rec]) => [+ri, rec])));
      for (const [k, v] of Object.entries(j.k || {})) K.set(+k, new Map(Object.entries(v).map(([ri, rec]) => [+ri, rec])));
      setXS(X, K);
    }).catch(() => {
    }) : null;
    const nf = meta.files && meta.files.lanes;
    lanesReady = nf ? fetchRetry(vurl("data/" + nf.file)).then((r) => r.ok ? r.json() : null).then((j) => {
      if (!j || !j.r) return;
      const M2 = /* @__PURE__ */ new Map();
      for (const [k, v] of Object.entries(j.r)) M2.set(+k, new Map(Object.entries(v).map(([ri, rec]) => [+ri, rec])));
      setLanes(M2);
    }).catch(() => {
    }) : null;
    const df = meta.files && meta.files.sides;
    sidesReady = df ? fetchRetry(vurl("data/" + df.file)).then((r) => r.ok ? r.json() : null).then((j) => {
      if (!j || !j.r) return;
      const M2 = /* @__PURE__ */ new Map();
      for (const [k, v] of Object.entries(j.r)) M2.set(+k, new Map(Object.entries(v).map(([ri, rec]) => [+ri, rec])));
      setSides(M2);
    }).catch(() => {
    }) : null;
    const hf = meta.files && meta.files.shoulders;
    shouldersReady = hf ? fetchRetry(vurl("data/" + hf.file)).then((r) => r.ok ? r.json() : null).then((j) => {
      if (!j || !j.r) return;
      const M2 = /* @__PURE__ */ new Map();
      for (const [k, v] of Object.entries(j.r)) M2.set(+k, new Map(Object.entries(v).map(([ri, rec]) => [+ri, rec])));
      setShoulders(M2);
    }).catch(() => {
    }) : null;
    const uf = meta.files && meta.files.surf;
    surfReady = uf ? fetchRetry(vurl("data/" + uf.file)).then((r) => r.ok ? r.json() : null).then((j) => {
      if (!j || !j.r) return;
      const M2 = /* @__PURE__ */ new Map();
      for (const [k, v] of Object.entries(j.r)) M2.set(+k, new Map(Object.entries(v).map(([ri, c2]) => [+ri, c2])));
      setSurf(M2);
    }).catch(() => {
    }) : null;
    const rbf = meta.files && meta.files.rbt;
    rbtReady = rbf ? fetchRetry(vurl("data/" + rbf.file)).then((r) => r.ok ? r.json() : null).then((j) => {
      if (j) setRoundabouts(j);
    }).catch(() => {
    }) : null;
    const txf = meta.files && meta.files.townx;
    townxReady = txf ? fetchRetry(vurl("data/" + txf.file)).then((r) => r.ok ? r.json() : null).then((j) => {
      if (j) setTownLines(j);
    }).catch(() => {
    }) : null;
    const msf = meta.files && meta.files.msigns;
    msignsReady = msf ? fetchRetry(vurl("data/" + msf.file)).then((r) => r.ok ? r.arrayBuffer() : null).then((b) => {
      if (b) setMlySigns(b);
    }).catch(() => {
    }) : null;
    const mof = meta.files && meta.files.mobjs;
    mobjsReady = mof ? fetchRetry(vurl("data/" + mof.file)).then((r) => r.ok ? r.arrayBuffer() : null).then((b) => {
      if (b) setMlyObjects(b);
    }).catch(() => {
    }) : null;
    const mmf = meta.files && meta.files.mmark;
    mmarkReady = mmf ? fetchRetry(vurl("data/" + mmf.file)).then((r) => r.ok ? r.arrayBuffer() : null).then((b) => {
      if (b) setMlyMarkings(b);
    }).catch(() => {
    }) : null;
    const mff = meta.files && meta.files.mfurn;
    mfurnReady = mff ? fetchRetry(vurl("data/" + mff.file)).then((r) => r.ok ? r.arrayBuffer() : null).then((b) => {
      if (b) setMlyFurniture(b, meta.towns);
    }).catch(() => {
    }) : null;
    const mst = meta.files && meta.files.mstore;
    storesReady = mst ? fetchRetry(vurl("data/" + mst.file)).then((r) => r.ok ? r.arrayBuffer() : null).then((b) => {
      if (b) setStores(b);
    }).catch(() => {
    }) : null;
    const pf = meta.files && meta.files.piers;
    piersReady = pf ? fetchRetry(vurl("data/" + pf.file)).then((r) => r.ok ? r.json() : null).then((j) => {
      if (!j || !j.r) return;
      setPiers(...piersFromJSON(j));
    }).catch(() => {
    }) : null;
    const empty = () => ({ ways: /* @__PURE__ */ new Map(), structures: /* @__PURE__ */ new Map() });
    const bf = meta.files && meta.files.bridges;
    nbiReady = bf ? fetchRetry(vurl("data/" + bf.file)).then((r) => r.ok ? r.json() : null).then((j) => {
      NBI = empty();
      if (!j) return;
      for (const [k, v] of Object.entries(j.ways || {})) NBI.ways.set(+k, new Map(v.map((r) => [r[0], r])));
      for (const [k, v] of Object.entries(j.structures || {})) NBI.structures.set(+k, v);
    }).catch(() => {
      NBI = empty();
    }) : Promise.resolve().then(() => {
      NBI = empty();
    });
  }
  function trim(map, keep) {
    if (map.size <= keep) return;
    const old = [...map.entries()].sort((a, b) => a[1].last - b[1].last);
    for (let n = 0; n < old.length - keep; n++) map.delete(old[n][0]);
  }
  function ensurePack(I, J) {
    const k = J * 1024 + I;
    const c2 = packCache.get(k);
    if (c2) {
      c2.last = world.tick;
      return Promise.resolve(c2);
    }
    let pr = packPending.get(k);
    if (!pr) {
      pr = fetch(vurl("data/lcp/" + I + "_" + J + ".bin")).then((r) => {
        if (!r.ok) throw new Error("lcp " + I + "_" + J + " " + r.status);
        return r.arrayBuffer();
      }).then((buf) => {
        const dv = new DataView(buf);
        if (dv.getUint32(0, true) !== 827343692 || dv.getUint32(4, true) !== 2 || dv.getUint32(8, true) !== LCQ) throw new Error("lcp " + I + "_" + J + " is not a land cover pack");
        const n = dv.getUint32(12, true), off2 = new Uint32Array(n), len = new Uint32Array(n);
        for (let q = 0; q < n; q++) {
          off2[q] = dv.getUint32(16 + q * 8, true);
          len[q] = dv.getUint32(20 + q * 8, true);
        }
        const p = { buf, off: off2, len, last: world.tick };
        packCache.set(k, p);
        trim(packCache, PACK_KEEP);
        return p;
      }).finally(() => packPending.delete(k));
      packPending.set(k, pr);
    }
    return pr;
  }
  var quadFails = /* @__PURE__ */ new Map();
  function ensureQuad(t, I, J, q) {
    const k = (J * 1024 + I) * 32 + q;
    const c2 = quadCache[t].get(k);
    if (c2) {
      c2.last = world.tick;
      return null;
    }
    const qf = quadFails.get(k);
    if (qf && Date.now() < qf[1]) return null;
    let pr = quadPending.get(k);
    if (!pr) {
      pr = ensurePack(I, J).then((p) => p.len[q] ? decodePNG(p.buf.slice(p.off[q], p.off[q] + p.len[q])).then((img) => img.data) : null).then((data) => {
        quadCache[t].set(k, { data, last: world.tick });
        quadFails.delete(k);
      }).catch((err) => {
        const n = (quadFails.has(k) ? quadFails.get(k)[0] : 0) + 1;
        quadFails.set(k, [n, Date.now() + 1e3 * (n >= 6 ? 120 : Math.min(60, 2 ** n))]);
        postMessage({ type: "warn", message: "land cover: " + String(err && err.message || err) });
      }).finally(() => {
        quadPending.delete(k);
        trim(quadCache[t], QUAD_KEEP[t]);
      });
      quadPending.set(k, pr);
    }
    return pr;
  }
  function quadKey(mx, my, t) {
    const side = t ? 4096 : 2048, per = LCP / side;
    const gx = Math.floor(mx / side), gy = Math.floor(my / side), I = Math.floor(gx / per), J = Math.floor(gy / per);
    if (!lcPacks.has(J * 1024 + I)) return -1;
    const qx = gx - I * per, qy = gy - J * per;
    return (J * 1024 + I) * 32 + (t ? 16 + qx + 2 * qy : qx + 4 * qy);
  }
  function lcAt(mx, my, t = 0) {
    const k = quadKey(mx, my, t);
    if (k < 0) return -1;
    const c2 = quadCache[t].get(k);
    if (!c2 || !c2.data) return -1;
    const side = t ? 4096 : 2048, res = side / LCQ;
    const x0 = Math.floor(mx / side) * side, y0 = Math.floor(my / side) * side;
    return c2.data[Math.floor((my - y0) / res) * LCQ + Math.floor((mx - x0) / res)];
  }
  function lcRetryIn(mx0, my0, s2, t) {
    const side = t ? 4096 : 2048, per = LCP / side, now = Date.now();
    let r = 0;
    for (let gy = Math.floor(my0 / side); gy <= Math.floor((my0 + s2 - 1e-6) / side); gy++) for (let gx = Math.floor(mx0 / side); gx <= Math.floor((mx0 + s2 - 1e-6) / side); gx++) {
      const I = Math.floor(gx / per), J = Math.floor(gy / per);
      if (!lcPacks.has(J * 1024 + I)) continue;
      const qx = gx - I * per, qy = gy - J * per, f = quadFails.get((J * 1024 + I) * 32 + (t ? 16 + qx + 2 * qy : qx + 4 * qy));
      if (f && !quadCache[t].has((J * 1024 + I) * 32 + (t ? 16 + qx + 2 * qy : qx + 4 * qy))) {
        const w = Math.max(1, f[1] - now);
        r = r ? Math.min(r, w) : w;
      }
    }
    return r;
  }
  function lcPromises(mx0, my0, s2, t) {
    const out = [], side = t ? 4096 : 2048, per = LCP / side;
    for (let gy = Math.floor(my0 / side); gy <= Math.floor((my0 + s2 - 1e-6) / side); gy++) for (let gx = Math.floor(mx0 / side); gx <= Math.floor((mx0 + s2 - 1e-6) / side); gx++) {
      const I = Math.floor(gx / per), J = Math.floor(gy / per);
      if (!lcPacks.has(J * 1024 + I)) continue;
      const qx = gx - I * per, qy = gy - J * per;
      const pr = ensureQuad(t, I, J, t ? 16 + qx + 2 * qy : qx + 4 * qy);
      if (pr) out.push(pr);
    }
    return out;
  }
  var firstPacks;
  async function fetchPart(dir, rx, ry) {
    const url = vurl("data/" + dir + "/" + rx + "_" + ry + ".png");
    const shared = firstPacks?.get(url);
    if (shared) {
      firstPacks.delete(url);
      if (!firstPacks.size) firstPacks = null;
      return (await decodePNG(await shared.arrayBuffer())).data;
    }
    const r = await fetch(url);
    if (!r.ok) throw new Error(dir + " " + rx + "_" + ry + " " + r.status);
    return (await decodePNG(await r.arrayBuffer())).data;
  }
  async function readParts(reg, rx, ry, which, got) {
    const missing = [];
    const all = which.map((dir) => got && got[dir] || fetchPart(dir, rx, ry).then((e) => ({ e }), (err) => ({ err })));
    for (let i = 0; i < which.length; i++) {
      const dir = which[i];
      try {
        const r = await all[i];
        if (r.err) throw r.err;
        const e = r.e;
        if (dir === "b3") {
          reg.real = parseReal(e.buffer);
          applyBostonColours(reg, world);
        } else if (dir === "g3") reg.ground = parseGround(e);
        else if (dir === "f1") reg.feat = parseFeat(e);
        else if (dir === "s1") reg.streets = parseStreets(e);
        else if (dir === "tone") reg.tone = parseTone(e, reg.nRoads);
        else if (dir === "fld") {
          const I0 = Math.floor(rx * RS2 / FLD), J0 = Math.floor(ry * RS2 / FLD);
          const w = Math.ceil((rx + 1) * RS2 / FLD) - I0, h = Math.ceil((ry + 1) * RS2 / FLD) - J0;
          if (e.length !== w * h) throw new Error("fields: " + e.length + " bytes, not " + w + " x " + h);
          reg.fld = { data: e, I0, J0, w, h };
        } else if (dir === "t3") {
          const dv = new DataView(e.buffer, e.byteOffset, e.byteLength);
          const magic = dv.getUint32(0, true);
          if (magic !== 860181076 && magic !== 876958292) throw new Error("bad tree file");
          const T = dv.getUint32(4, true), n = dv.getUint32(8, true), cn = dv.getUint32(12, true), o1 = 16 + (T * T + 1) * 4, o2 = o1 + T * T + 3 & ~3, o3 = o2 + n * 4;
          reg.trees = { T, off: new Uint32Array(e.buffer.slice(e.byteOffset + 16, e.byteOffset + o1)), mode: e.subarray(o1, o1 + T * T), rec: e.subarray(o2, o3), kinds: magic === 876958292 };
          if (useRoots && treeRegions.includes(rx + "_" + ry)) reg.trees.roots = await cityRoots(rx + "_" + ry, e, n);
          if (cn && e.length >= o3 + 2 * cn * cn) {
            reg.trees.cn = cn;
            reg.trees.cov = e.subarray(o3, o3 + cn * cn);
            reg.trees.ch = e.subarray(o3 + cn * cn, o3 + 2 * cn * cn);
          }
        }
      } catch (err) {
        missing.push(dir);
        postMessage({ type: "warn", message: dir + " " + rx + "_" + ry + ": " + String(err && err.message || err) });
      }
    }
    if (missing.length) {
      const n = reg.partial ? reg.partial.n + 1 : 1;
      reg.partial = { which: missing, n: Math.min(n, 6), next: Date.now() + 1e3 * (n >= 6 ? 120 : Math.min(60, 2 ** n)) };
    } else reg.partial = null;
  }
  function ensureRegion(rx, ry) {
    const k = regionKey(rx, ry);
    if (world.regions.has(k)) {
      const g = givenUp.get(k);
      if (g === void 0 || Date.now() < g) return null;
      world.regions.delete(k);
      givenUp.delete(k);
      regionFails.set(k, { n: 5, next: 0 });
    }
    if (!world.have.has(k)) return null;
    const f = regionFails.get(k);
    if (f && Date.now() < f.next) return null;
    let pr = pending.get(k);
    if (!pr) {
      pr = (async () => {
        try {
          const parts = [];
          if (measured.has(k)) parts.push("b3");
          if (treeFiles.has(k)) parts.push("t3");
          if (groundFiles.has(k)) parts.push("g3");
          if (featFiles.has(k)) parts.push("f1");
          if (streetFiles.has(k)) parts.push("s1");
          if (toneFiles.has(k)) parts.push("tone");
          if (fldFiles.has(k)) parts.push("fld");
          const got = {};
          for (const dir of parts) got[dir] = fetchPart(dir, rx, ry).then((e) => ({ e }), (err) => ({ err }));
          const d = await fetchPart("r2", rx, ry);
          if (lanesReady) await lanesReady;
          if (landmarksReady) await landmarksReady;
          const reg = parseRegion(d.buffer, rx, ry);
          world.applyOverrides(reg);
          await readParts(reg, rx, ry, parts, got);
          world.addRegion(rx, ry, reg);
          regionFails.delete(k);
          givenUp.delete(k);
        } catch (err) {
          const n = (regionFails.get(k) || f ? (regionFails.get(k) || f).n : 0) + 1;
          if (n >= 6) {
            world.addRegion(rx, ry, EMPTY_REGION);
            givenUp.set(k, Date.now() + 12e4);
          } else regionFails.set(k, { n, next: Date.now() + 1e3 * Math.min(60, 2 ** n) });
          postMessage({ type: "warn", message: String(err && err.message || err) });
        }
        pending.delete(k);
        world.tick++;
        world.trimRegions(10);
      })();
      pending.set(k, pr);
    }
    return pr;
  }
  function inRightOfWay(reg, mx, my) {
    const f = reg && reg.feat;
    if (!f || !f.nL) return false;
    if (!reg.row) {
      const G = /* @__PURE__ */ new Map();
      for (let l = 0; l < f.nL; l++) {
        if (f.lKind[l] === 1) continue;
        const kv = f.lKv[l], a = f.lStart[l], e = a + f.lCount[l];
        let tower = false;
        for (let v = a; v < e; v++) if (f.lk[v] === 1) {
          tower = true;
          break;
        }
        const hw = kv >= 300 ? 30 : kv >= 100 || kv === 0 && tower ? 17 : kv >= 60 ? 12 : 0;
        if (!hw) continue;
        for (let v = a; v + 1 < e; v++) {
          const x0 = f.lx[v], y0 = f.ly[v], x1 = f.lx[v + 1], y1 = f.ly[v + 1];
          for (let cy = Math.floor((Math.min(y0, y1) - hw) / 64); cy <= Math.floor((Math.max(y0, y1) + hw) / 64); cy++)
            for (let cx = Math.floor((Math.min(x0, x1) - hw) / 64); cx <= Math.floor((Math.max(x0, x1) + hw) / 64); cx++) {
              const k = cy * 4096 + cx;
              if (!G.has(k)) G.set(k, []);
              G.get(k).push(x0, y0, x1, y1, hw);
            }
        }
      }
      reg.row = G;
    }
    const lx = mx - reg.x0, ly = my - reg.y0, L2 = reg.row.get(Math.floor(ly / 64) * 4096 + Math.floor(lx / 64));
    if (!L2) return false;
    for (let i = 0; i < L2.length; i += 5) {
      const ax2 = L2[i], ay = L2[i + 1], dx = L2[i + 2] - ax2, dy = L2[i + 3] - ay, l2 = dx * dx + dy * dy;
      const t = l2 > 0 ? Math.max(0, Math.min(1, ((lx - ax2) * dx + (ly - ay) * dy) / l2)) : 0;
      if (Math.hypot(lx - ax2 - dx * t, ly - ay - dy * t) < L2[i + 4]) return true;
    }
    return false;
  }
  function overMouth(reg, mx, my, h) {
    return !!(reg && reg.nTun && world.nearestTunnel(mx, my) < 3 + TUN_SHELL && world._nt.z + TUN_H + TUN_SHELL + 1.5 > h);
  }
  function surveyedAt(mx, my) {
    const rx = Math.floor(mx / RS2), wy = wrapY(my);
    if (rx < 0 || rx >= RNX) return false;
    const rg = world.regions.get(Math.floor(wy / RS2) * RNX + rx);
    return !!(rg && rg.streets && streetsCovered(rg.streets, mx - rg.x0, wy - rg.y0));
  }
  function shoreNear(mx0, my0, s2) {
    const W = world.walls;
    if (W && W.seaCells.size) {
      for (let cy = Math.floor(my0 / WCELL); cy <= Math.floor((my0 + s2) / WCELL); cy++)
        for (let cx = Math.floor(mx0 / WCELL); cx <= Math.floor((mx0 + s2) / WCELL); cx++) if (W.seaCells.has(cy * 65536 + cx)) return true;
    }
    for (let j = 0; j <= 8; j++) for (let i = 0; i <= 8; i++) {
      const mx = mx0 + i / 8 * s2, my = my0 + j / 8 * s2;
      if (surveyedAt(mx, my) && (Math.abs(world.sdfAt(mx, my)) < 200 || Math.abs(world.sdfCoarseAt(mx, my)) < 200)) return true;
    }
    return false;
  }
  function seawallAt(mx, my) {
    const W = world.walls;
    return !!(W && W.seaCells.size && W.seaCells.has(Math.floor(wrapY(my) / WCELL) * 65536 + Math.floor(mx / WCELL)));
  }
  function tunnelsNear(reg, mx0, my0, s2) {
    if (!reg.tunBox) {
      const out = [];
      for (let ri = 0; ri < reg.nRoads; ri++) {
        if (!reg.rTun[ri]) continue;
        const a = reg.rStart[ri], n = reg.rCount[ri];
        let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        for (let q = a; q < a + n; q++) {
          x0 = Math.min(x0, reg.px[q]);
          x1 = Math.max(x1, reg.px[q]);
          y0 = Math.min(y0, reg.py[q]);
          y1 = Math.max(y1, reg.py[q]);
        }
        const m = reg.rHw[ri] + 20;
        out.push(reg.x0 + x0 - m, reg.y0 + y0 - m, reg.x0 + x1 + m, reg.y0 + y1 + m);
      }
      reg.tunBox = out;
    }
    const b = reg.tunBox;
    for (let i = 0; i < b.length; i += 4) if (b[i] < mx0 + s2 && b[i + 2] > mx0 && b[i + 1] < my0 + s2 && b[i + 3] > my0) return true;
    return false;
  }
  function roadsNear(reg, lx0, ly0, lx1, ly1) {
    if (!reg || !reg.nRoads) return false;
    const gw = reg.gw, f = (v) => clamp2(Math.floor((v + 160) / 128), 0, gw - 1);
    const x0 = f(lx0), x1 = f(lx1), y0 = f(ly0), y1 = f(ly1);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const c2 = y * gw + x;
      if (reg.gstart[c2 + 1] > reg.gstart[c2]) return true;
    }
    return false;
  }
  function crossesWall(w, o, p, dx, dy) {
    const sd = w[o * 4], sdp = sd + dx * w[o * 4 + 1] + dy * w[o * 4 + 2];
    return sd > 0 !== sdp > 0;
  }
  function wallsNear(x0, y0, size) {
    const W = world.walls;
    if (!W) return false;
    for (let cy = Math.floor(y0 / WCELL); cy <= Math.floor((y0 + size) / WCELL); cy++)
      for (let cx = Math.floor(x0 / WCELL); cx <= Math.floor((x0 + size) / WCELL); cx++) if (W.cells.has(cy * 65536 + cx)) return true;
    return false;
  }
  function morphTargets(N, G, cell2, hs, pos, nor, sea, across2, hasAcross, my0, off2, hOut, cgs) {
    const N1 = N + 1, nv = N1 * N1 + 4 * N1;
    const mor = new Float32Array(nv * 6), morN = new Int8Array(nv * 6);
    if (sea || N % 4) {
      for (let v = 0; v < nv; v++) for (let k = 0; k < 3; k++) {
        morN[v * 6 + k] = nor[v * 3 + k];
        morN[v * 6 + 3 + k] = nor[v * 3 + k];
      }
      return { mor, morN };
    }
    const hAt = (i, j) => i >= -1 && i <= N + 1 && j >= -1 && j <= N + 1 ? hs[(j + 1) * G + i + 1] : hOut(i, j);
    const coarseNormals = (st2) => {
      const M2 = N / st2 + 1, a = new Float32Array(M2 * M2 * 3);
      for (let J = 0; J < M2; J++) for (let I = 0; I < M2; I++) {
        const i = I * st2, j = J * st2, o = (j + 1) * G + i + 1;
        const hl = hAt(i - st2, j), hr = hAt(i + st2, j), hd = hAt(i, j - st2), hu = hAt(i, j + st2), h0 = hs[o];
        const inG = (ii, jj) => ii >= -1 && ii <= N + 1 && jj >= -1 && jj <= N + 1;
        const l = hasAcross && inG(i - st2, j) && across2(o, o - st2), r = hasAcross && inG(i + st2, j) && across2(o, o + st2);
        const d = hasAcross && inG(i, j - st2) && across2(o, o - st2 * G), u = hasAcross && inG(i, j + st2) && across2(o, o + st2 * G);
        const w = st2 * cell2;
        const dx = l && r ? 0 : l ? (hr - h0) / w : r ? (h0 - hl) / w : (hr - hl) / (2 * w);
        const dy = d && u ? 0 : d ? (hu - h0) / w : u ? (h0 - hd) / w : (hu - hd) / (2 * w);
        const il2 = 1 / Math.hypot(dx, dy, 1), q = (J * M2 + I) * 3;
        a[q] = -dx * il2;
        a[q + 1] = -dy * il2;
        a[q + 2] = il2;
      }
      return a;
    };
    const cn = [cgs && cgs[0] ? cgs[0].nrm : coarseNormals(2), cgs && cgs[1] ? cgs[1].nrm : coarseNormals(4)];
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const v = j * N1 + i;
      const oy = off2 ? off2[((j + 1) * G + i + 1) * 2 + 1] : 0;
      const th = (my0 + j * cell2 + oy) / R, c2 = Math.cos(th), sn = Math.sin(th);
      for (let t = 0; t < 2; t++) {
        const st2 = t ? 4 : 2, M2 = N / st2 + 1, C2 = cn[t];
        const I = Math.min(Math.floor(i / st2), N / st2 - 1), J = Math.min(Math.floor(j / st2), N / st2 - 1);
        const a = (i - I * st2) / st2, b = (j - J * st2) / st2;
        let x0, y0, w0, x1, y1, w1, x2, y2, w2;
        if (a + b <= 1) {
          x0 = I;
          y0 = J;
          w0 = 1 - a - b;
          x1 = I + 1;
          y1 = J;
          w1 = a;
          x2 = I;
          y2 = J + 1;
          w2 = b;
        } else {
          x0 = I + 1;
          y0 = J + 1;
          w0 = a + b - 1;
          x1 = I + 1;
          y1 = J;
          w1 = 1 - b;
          x2 = I;
          y2 = J + 1;
          w2 = 1 - a;
        }
        const o = v * 6 + t * 3, cg = cgs && cgs[t];
        if (cg) {
          const P2 = cg.cp, c0 = (y0 * M2 + x0) * 3, c1 = (y1 * M2 + x1) * 3, c22 = (y2 * M2 + x2) * 3;
          for (let k = 0; k < 3; k++) mor[o + k] = w0 * P2[c0 + k] + w1 * P2[c1 + k] + w2 * P2[c22 + k] - pos[v * 3 + k];
        } else {
          const v0 = y0 * st2 * N1 + x0 * st2, v1 = y1 * st2 * N1 + x1 * st2, v2 = y2 * st2 * N1 + x2 * st2;
          for (let k = 0; k < 3; k++) mor[o + k] = w0 * pos[v0 * 3 + k] + w1 * pos[v1 * 3 + k] + w2 * pos[v2 * 3 + k] - pos[v * 3 + k];
        }
        const q0 = (y0 * M2 + x0) * 3, q1 = (y1 * M2 + x1) * 3, q2 = (y2 * M2 + x2) * 3;
        let ne = w0 * C2[q0] + w1 * C2[q1] + w2 * C2[q2], nn = w0 * C2[q0 + 1] + w1 * C2[q1 + 1] + w2 * C2[q2 + 1], nu = w0 * C2[q0 + 2] + w1 * C2[q1 + 2] + w2 * C2[q2 + 2];
        const il = 1 / Math.hypot(ne, nn, nu);
        ne *= il;
        nn *= il;
        nu *= il;
        morN[o] = Math.round(ne * 127);
        morN[o + 1] = Math.round((nn * sn + nu * c2) * 127);
        morN[o + 2] = Math.round((-nn * c2 + nu * sn) * 127);
      }
    }
    let s2 = N1 * N1;
    const copy = (i, j) => {
      const v = j * N1 + i;
      for (let k = 0; k < 6; k++) {
        mor[s2 * 6 + k] = mor[v * 6 + k];
        morN[s2 * 6 + k] = morN[v * 6 + k];
      }
      s2++;
    };
    for (let i = 0; i <= N; i++) copy(i, 0);
    for (let i = 0; i <= N; i++) copy(i, N);
    for (let j = 0; j <= N; j++) copy(0, j);
    for (let j = 0; j <= N; j++) copy(N, j);
    return { mor, morN };
  }
  function genChunk(q) {
    const { level, ix, iy } = q;
    const s2 = ROOT / (1 << level), mx0 = ix * s2, my0 = iy * s2;
    let N = q.n;
    const reg = level >= 5 ? world.regionAt(mx0 + s2 / 2, my0 + s2 / 2) : null;
    const hasRoads = !!reg && roadsNear(reg, mx0 - 48 - reg.x0, my0 - 48 - reg.y0, mx0 + s2 + 48 - reg.x0, my0 + s2 + 48 - reg.y0);
    let sea = !hasRoads;
    if (sea) {
      for (let b = 0; b <= 4 && sea; b++) for (let a = 0; a <= 4; a++) {
        if (world.sdfAt(mx0 + a * s2 / 4, my0 + b * s2 / 4) > -world.sdfRange * 0.93) {
          sea = false;
          break;
        }
      }
      if (sea && level < 3) {
        for (let b = 0; b <= 32 && sea; b++) for (let a = 0; a <= 32; a++) {
          if (world.sdfAt(mx0 + a * s2 / 32, my0 + b * s2 / 32) > -world.sdfRange * 0.93) {
            sea = false;
            break;
          }
        }
      }
    }
    if (sea) N = Math.max(4, Math.min(N, Math.ceil(s2 / 190)));
    const cell2 = s2 / N, G = N + 3;
    const walls = !sea && cell2 <= 50 && wallsNear(mx0 - cell2, my0 - cell2, s2 + 2 * cell2);
    const carve = cell2 <= 50 && (hasRoads || walls);
    const dams = !sea && cell2 <= 12 && world.damsNear(mx0 - cell2, my0 - cell2, s2 + 2 * cell2);
    let off2 = null, wside = null;
    if ((walls || dams) && cell2 <= 12) {
      off2 = new Float32Array(G * G * 2);
      wside = new Float32Array(G * G * 4);
      for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
        const mx = mx0 + (i - 1) * cell2, my = my0 + (j - 1) * cell2, o = (j * G + i) * 4;
        const wl = walls ? world._wallNear(mx, my, true) : null;
        if (wl && !wl.end && wl.d <= 2 * cell2 && wl.top - wl.foot >= 0.4) {
          wside[o] = wl.sd || -1e-3;
          wside[o + 1] = wl.nx;
          wside[o + 2] = wl.ny;
          wside[o + 3] = 1;
          continue;
        }
        const ds = dams ? world._damStep(mx, my, 2 * cell2) : null;
        if (ds) {
          wside[o] = ds.sd || -1e-3;
          wside[o + 1] = ds.nx;
          wside[o + 2] = ds.ny;
          wside[o + 3] = 1;
        }
      }
      for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
        const o = j * G + i;
        if (!wside[o * 4 + 3]) continue;
        let across3 = false;
        for (let b = -1; b <= 1 && !across3; b++) for (let a = -1; a <= 1; a++) {
          const jj = j + b, ii = i + a;
          if ((a || b) && jj >= 0 && jj < G && ii >= 0 && ii < G && crossesWall(wside, o, jj * G + ii, a * cell2, b * cell2)) {
            across3 = true;
            break;
          }
        }
        if (!across3) continue;
        const sd = wside[o * 4], mv = (sd > 0 ? 0.08 : -0.08) - sd;
        off2[o * 2] = wside[o * 4 + 1] * mv;
        off2[o * 2 + 1] = wside[o * 4 + 2] * mv;
      }
    }
    let rs = null;
    const wallOff = off2 ? off2.slice() : null;
    if (carve && hasRoads && cell2 <= 25) {
      off2 = off2 || new Float32Array(G * G * 2);
      rs = new Int8Array(G * G);
      const re = new Float32Array(G * G), rnx = new Float32Array(G * G), rny = new Float32Array(G * G);
      for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
        const o = j * G + i;
        re[o] = NaN;
        if (off2[o * 2] || off2[o * 2 + 1]) continue;
        const e = world.nearestRoad(mx0 + (i - 1) * cell2, my0 + (j - 1) * cell2), nr = world._nr;
        if (!(e < 40) || nr.road < 0 || nr.reg.rCls[nr.road] >= 18) continue;
        re[o] = e - 0.6;
        rnx[o] = nr.side * nr.ty;
        rny[o] = -nr.side * nr.tx;
        rs[o] = re[o] > 0 ? 1 : -1;
      }
      for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
        const o = j * G + i, e = re[o];
        if (!(Math.abs(e) < 0.71 * cell2)) continue;
        let across3 = false;
        for (let b = -1; b <= 1 && !across3; b++) for (let a = -1; a <= 1; a++) {
          const jj = j + b, ii = i + a, q2 = jj * G + ii;
          if ((a || b) && jj >= 0 && jj < G && ii >= 0 && ii < G && rs[q2] && rs[q2] !== rs[o]) {
            across3 = true;
            break;
          }
        }
        if (!across3) continue;
        const mv = (e > 0 ? 0.02 : -0.02) - e;
        off2[o * 2] = rnx[o] * mv;
        off2[o * 2 + 1] = rny[o] * mv;
      }
    }
    const hs = new Float32Array(G * G);
    let hmin = 1e9, hmax = -1e9;
    for (let j = 0; j < G; j++) {
      const my = my0 + (j - 1) * cell2;
      for (let i = 0; i < G; i++) {
        const o = j * G + i;
        const h = sea ? 0 : off2 ? world.groundH(mx0 + (i - 1) * cell2 + off2[o * 2], my + off2[o * 2 + 1], carve, !realBuildings) : world.groundH(mx0 + (i - 1) * cell2, my, carve, !realBuildings);
        hs[o] = h;
        if (h < hmin) hmin = h;
        if (h > hmax) hmax = h;
      }
    }
    const nv = (N + 1) * (N + 1) + 4 * (N + 1);
    const pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 3), loc = new Float32Array(nv * 2);
    cyl(mx0 + s2 / 2, my0 + s2 / 2, 0, tmp);
    const cx = tmp[0], cy = tmp[1], cz = tmp[2];
    let bx0 = 1e9, by0 = 1e9, bz0 = 1e9, bx1 = -1e9, by1 = -1e9, bz1 = -1e9;
    const put2 = (v2, mx, my, h, nx, ny, nz, lx, ly) => {
      const th = my / R, c2 = Math.cos(th), sn = Math.sin(th), r = R - h;
      const px = mx - L / 2 - cx, py = -r * c2 - cy, pz = -r * sn - cz;
      pos[v2 * 3] = px;
      pos[v2 * 3 + 1] = py;
      pos[v2 * 3 + 2] = pz;
      nor[v2 * 3] = Math.round(nx * 127);
      nor[v2 * 3 + 1] = Math.round((ny * sn + nz * c2) * 127);
      nor[v2 * 3 + 2] = Math.round((-ny * c2 + nz * sn) * 127);
      loc[v2 * 2] = lx;
      loc[v2 * 2 + 1] = ly;
      if (px < bx0) bx0 = px;
      if (px > bx1) bx1 = px;
      if (py < by0) by0 = py;
      if (py > by1) by1 = py;
      if (pz < bz0) bz0 = pz;
      if (pz > bz1) bz1 = pz;
    };
    const skirt = cell2 * 0.4 + 1.5;
    let v = 0;
    const N1 = N + 1;
    const nrm = new Float32Array(N1 * N1 * 3);
    const across2 = (o, p) => wside && wside[o * 4 + 3] && crossesWall(wside, o, p, (p % G - o % G) * cell2, (Math.floor(p / G) - Math.floor(o / G)) * cell2) || rs && rs[o] && rs[p] && rs[o] !== rs[p];
    for (let j = 0; j <= N; j++) {
      const my = my0 + j * cell2;
      for (let i = 0; i <= N; i++) {
        const o = (j + 1) * G + i + 1;
        let dx, dy;
        if (!wside && !rs) {
          dx = (hs[o + 1] - hs[o - 1]) / (2 * cell2);
          dy = (hs[o + G] - hs[o - G]) / (2 * cell2);
        } else {
          const l = across2(o, o - 1), r = across2(o, o + 1), d = across2(o, o - G), u = across2(o, o + G);
          dx = l && r ? 0 : l ? (hs[o + 1] - hs[o]) / cell2 : r ? (hs[o] - hs[o - 1]) / cell2 : (hs[o + 1] - hs[o - 1]) / (2 * cell2);
          dy = d && u ? 0 : d ? (hs[o + G] - hs[o]) / cell2 : u ? (hs[o] - hs[o - G]) / cell2 : (hs[o + G] - hs[o - G]) / (2 * cell2);
        }
        const il = 1 / Math.hypot(dx, dy, 1);
        const k = (j * N1 + i) * 3;
        nrm[k] = -dx * il;
        nrm[k + 1] = -dy * il;
        nrm[k + 2] = il;
        const ox = off2 ? off2[o * 2] : 0, oy = off2 ? off2[o * 2 + 1] : 0;
        put2(v++, mx0 + i * cell2 + ox, my + oy, hs[o], nrm[k], nrm[k + 1], nrm[k + 2], i * cell2 + ox, j * cell2 + oy);
      }
    }
    const edge = (i, j) => {
      const o = (j + 1) * G + i + 1, k = (j * N1 + i) * 3;
      const ox = off2 ? off2[o * 2] : 0, oy = off2 ? off2[o * 2 + 1] : 0;
      put2(v++, mx0 + i * cell2 + ox, my0 + j * cell2 + oy, hs[o] - skirt, nrm[k], nrm[k + 1], nrm[k + 2], i * cell2 + ox, j * cell2 + oy);
    };
    for (let i = 0; i <= N; i++) edge(i, 0);
    for (let i = 0; i <= N; i++) edge(i, N);
    for (let j = 0; j <= N; j++) edge(0, j);
    for (let j = 0; j <= N; j++) edge(N, j);
    const outH = /* @__PURE__ */ new Map();
    const hOut = (i, j) => {
      const k = j * 4096 + i;
      let h = outH.get(k);
      if (h === void 0) {
        h = world.groundH(mx0 + i * cell2, my0 + j * cell2, carve, !realBuildings);
        outH.set(k, h);
      }
      return h;
    };
    const coarseGrid = (st2) => {
      if (sea || N % 4) return null;
      const cc = st2 * cell2, warp = carve && hasRoads && cc <= 25, wl = cc <= 12 ? wallOff : null;
      if (!warp && !rs && !(wallOff && !wl)) return null;
      const M2 = N / st2, W = M2 + 5, ox = new Float32Array(W * W), oy = new Float32Array(W * W), hh = new Float32Array(W * W), sd = new Int8Array(W * W);
      const re = new Float32Array(W * W).fill(NaN), rnx = new Float32Array(W * W), rny = new Float32Array(W * W);
      const childO = (I, J) => {
        const i = I * st2 + 1, j = J * st2 + 1;
        return i >= 0 && j >= 0 && i < G && j < G ? j * G + i : -1;
      };
      for (let J = -2; J <= M2 + 2; J++) for (let I = -2; I <= M2 + 2; I++) {
        const q2 = (J + 2) * W + I + 2, co = childO(I, J);
        if (co >= 0 && wl && (wl[co * 2] || wl[co * 2 + 1])) {
          ox[q2] = wl[co * 2];
          oy[q2] = wl[co * 2 + 1];
          continue;
        }
        if (!warp) continue;
        const e = world.nearestRoad(mx0 + I * cc, my0 + J * cc), nr = world._nr;
        if (!(e < 40) || nr.road < 0 || nr.reg.rCls[nr.road] >= 18) continue;
        re[q2] = e - 0.6;
        rnx[q2] = nr.side * nr.ty;
        rny[q2] = -nr.side * nr.tx;
        sd[q2] = re[q2] > 0 ? 1 : -1;
      }
      if (warp) for (let J = -1; J <= M2 + 1; J++) for (let I = -1; I <= M2 + 1; I++) {
        const q2 = (J + 2) * W + I + 2, e = re[q2];
        if (!(Math.abs(e) < 0.71 * cc)) continue;
        let acr = false;
        for (let b = -1; b <= 1 && !acr; b++) for (let a = -1; a <= 1; a++) {
          const p = q2 + b * W + a;
          if ((a || b) && sd[p] && sd[p] !== sd[q2]) {
            acr = true;
            break;
          }
        }
        if (!acr) continue;
        const mv = (e > 0 ? 0.02 : -0.02) - e;
        ox[q2] = rnx[q2] * mv;
        oy[q2] = rny[q2] * mv;
      }
      const cp = new Float32Array((M2 + 1) * (M2 + 1) * 3);
      for (let J = -1; J <= M2 + 1; J++) for (let I = -1; I <= M2 + 1; I++) {
        const q2 = (J + 2) * W + I + 2, co = childO(I, J);
        const x = mx0 + I * cc + ox[q2], y = my0 + J * cc + oy[q2];
        hh[q2] = co >= 0 && (off2 ? off2[co * 2] : 0) === ox[q2] && (off2 ? off2[co * 2 + 1] : 0) === oy[q2] ? hs[co] : world.groundH(x, y, carve, !realBuildings);
        if (I < 0 || J < 0 || I > M2 || J > M2) continue;
        const th = y / R, r = R - hh[q2], k = (J * (M2 + 1) + I) * 3;
        cp[k] = x - L / 2 - cx;
        cp[k + 1] = -r * Math.cos(th) - cy;
        cp[k + 2] = -r * Math.sin(th) - cz;
      }
      const acrossC = (q2, p, I, J, a, b) => {
        if (sd[q2] && sd[p] && sd[q2] !== sd[p]) return true;
        if (!wl || !wside) return false;
        const o = childO(I, J), o2 = childO(I + a, J + b);
        return o >= 0 && o2 >= 0 && !!wside[o * 4 + 3] && crossesWall(wside, o, o2, a * cc, b * cc);
      };
      const nrm2 = new Float32Array((M2 + 1) * (M2 + 1) * 3);
      for (let J = 0; J <= M2; J++) for (let I = 0; I <= M2; I++) {
        const q2 = (J + 2) * W + I + 2;
        const l = acrossC(q2, q2 - 1, I, J, -1, 0), r = acrossC(q2, q2 + 1, I, J, 1, 0), d = acrossC(q2, q2 - W, I, J, 0, -1), u = acrossC(q2, q2 + W, I, J, 0, 1);
        const dx = l && r ? 0 : l ? (hh[q2 + 1] - hh[q2]) / cc : r ? (hh[q2] - hh[q2 - 1]) / cc : (hh[q2 + 1] - hh[q2 - 1]) / (2 * cc);
        const dy = d && u ? 0 : d ? (hh[q2 + W] - hh[q2]) / cc : u ? (hh[q2] - hh[q2 - W]) / cc : (hh[q2 + W] - hh[q2 - W]) / (2 * cc);
        const il = 1 / Math.hypot(dx, dy, 1), k = (J * (M2 + 1) + I) * 3;
        nrm2[k] = -dx * il;
        nrm2[k + 1] = -dy * il;
        nrm2[k + 2] = il;
      }
      return { cp, nrm: nrm2 };
    };
    const { mor, morN } = morphTargets(N, G, cell2, hs, pos, nor, sea, across2, wside || rs, my0, off2, hOut, [coarseGrid(2), coarseGrid(4)]);
    const bcx = (bx0 + bx1) / 2, bcy = (by0 + by1) / 2, bcz = (bz0 + bz1) / 2;
    const brad = Math.hypot(bx1 - bx0, by1 - by0, bz1 - bz0) / 2;
    let road = null, roadK = null;
    const T = level >= 8 ? 96 : 192;
    const _cx2 = { e: 0, big: false, hw: 0 };
    const junField = (jun, kk, mx, my, hw, JM, cx2) => {
      if (!cx2) cx2 = world.crossingAt(mx, my, _cx2);
      const ej = Math.max(cx2.e, -1.5), tx = world._nr.tx, ty = world._nr.ty;
      let all = -1.5;
      if (ej > -1.5) {
        let stop = cx2.big;
        for (let i = 0; i < JM.sig.length && !stop; i += 2) if (Math.hypot(JM.sig[i] - mx, JM.sig[i + 1] - my) < 30) stop = true;
        if (stop) all = ej;
      }
      for (let i = 0; i < JM.cw.length; i += 4) {
        const ux = JM.cw[i + 2], uy = JM.cw[i + 3];
        if (Math.abs(ux * tx + uy * ty) < 0.8) continue;
        const vx = mx - JM.cw[i], vy = my - JM.cw[i + 1];
        if (Math.abs(vx * uy - vy * ux) < hw + 1) all = Math.max(all, 1.8 - Math.abs(vx * ux + vy * uy));
      }
      jun[kk] = Math.round(clamp2((all + 1.5) / 6, 0, 1) * 255);
      jun[kk + 1] = Math.round(clamp2((ej + 1.5) / 6, 0, 1) * 255);
    };
    const sideByte = (jun, kk, rg, ri, side, hw) => {
      const S = sidesOf(rg, ri);
      if (S) jun[kk + 2] = 1 | (S[2] >> (side > 0 ? 0 : 1) & 1) << 1 | Math.min(side > 0 ? S[0] : S[1], 31) << 2;
      const b = shoulderOf(rg, ri, hw, _shB).b;
      if (b) {
        jun[kk + 3] = b;
        jun[kk + 2] |= shoulderUnpaved(rg, ri, side) << 7;
      }
    };
    const _shB = { r: 0, l: 0, b: 0 };
    const wearBytes = (wear, kk, rg, ri, sAbs) => {
      const pf = passingOf(rg, ri, world);
      if (pf) wear[kk] = pf[clamp2(Math.floor((sAbs - rg.cum[rg.rStart[ri]]) / PASS_STEP), 0, pf.length - 1)];
      wear[kk + 1] = Math.floor((sAbs + dashOff(rg)[ri]) / DASH) & 255;
      wear[kk + 2] = (Math.imul(ri + 1, 2654435761) ^ Math.imul(rg.rx * 31 + rg.ry + 7, 40503)) >>> 24;
    };
    const _ld = [0, 0, 0];
    const laneBytes = (tone, rg, ri, s3, kd, kk) => {
      const st2 = kd & 3;
      if (st2 !== 1 && st2 !== 2) return;
      if (laneCounts(rg)[ri * 4] !== st2) return;
      paintLanesDir(rg, ri, s3, _ld);
      if (_ld[0] !== (kd >> 2 & 7)) tone[kk + 1] = Math.round(_ld[0] * 32);
      if (st2 === 1 && _ld[1] !== _ld[0]) tone[kk + 3] = Math.max(1, Math.round(_ld[1] * 32));
      if (st2 === 1 && _ld[2] > 0) tone[kk + 2] |= Math.round(_ld[2] * 15) << 4;
    };
    if (hasRoads && level >= 6) {
      const data = new Uint16Array(T * T * 4), kind = new Uint8Array(T * T * 4 * 4), tone = kind.subarray(T * T * 4, T * T * 8), jun = kind.subarray(T * T * 8, T * T * 12), wear = kind.subarray(T * T * 12);
      const JM = junctionMarks(reg, mx0, my0, s2);
      let any = false;
      const far = toHalf(60), one = toHalf(1), zero = toHalf(0), none = toHalf(10);
      const cyc = (v2) => toHalf(v2 - Math.floor(v2));
      const BS = 8, step = s2 / (T - 1), rB = (BS - 1) / 2 * step * Math.SQRT2, cols = [];
      for (let i = 0; i < Math.ceil(T / BS); i++) cols.push({ n: 0, e: [] });
      let li = null, ln = 0;
      for (let b = 0; b < T; b++) {
        const my = my0 + b / (T - 1) * s2;
        if (b % BS === 0) for (const col of cols) col.n = 0;
        const qy = my0 + (b - b % BS + (BS - 1) / 2) * step;
        for (let a = 0; a < T; a++) {
          const mx = mx0 + a / (T - 1) * s2, k = (b * T + a) * 4;
          const sr = world.regionAt(mx, my), c2 = sr && sr.nRoads ? world.cellOf(sr, mx, my) : -1;
          if (c2 < 0) li = null;
          else {
            const col = cols[a / BS | 0];
            let h = null;
            for (let i = 0; i < col.n; i++) if (col.e[i].reg === sr && col.e[i].c === c2) {
              h = col.e[i];
              break;
            }
            if (!h) {
              if (col.n === col.e.length) col.e.push({ reg: null, c: -1, li: null, n: 0 });
              h = col.e[col.n++];
              const len = sr.gstart[c2 + 1] - sr.gstart[c2];
              if (!h.li || h.li.length < len) h.li = new Int32Array(Math.max(len, 256));
              h.reg = sr;
              h.c = c2;
              h.n = world.nearCands(sr, c2, mx0 + (a - a % BS + (BS - 1) / 2) * step, qy, 56, 12, rB, h.li);
            }
            li = h.li;
            ln = h.n;
          }
          const e = li ? world.nearestRoadIn(mx, my, sr, li, ln) : world.nearestRoad(mx, my);
          if (sr && sr.streets && streetsCovered(sr.streets, mx - sr.x0, my - sr.y0) && !(e < 3 && world._nr.reg.rCls[world._nr.road] >= 14)) {
            let dd = streetsPaving(sr.streets, mx - sr.x0, my - sr.y0);
            if (e < 0 && world._nr.reg.rCls[world._nr.road] <= 3 && !(world._nr.reg.rFlags[world._nr.road] & 6) && e < dd) {
              dd = e;
              _pave.unpaved = false;
            }
            const nr0 = world._nr;
            const onStreet = e < 4 && dd < 0.5 && nr0.reg.rCls[nr0.road] < 14 && !(nr0.reg.rFlags[nr0.road] & 6);
            const xs0 = onStreet ? xsOf(nr0.reg, nr0.road) : void 0;
            const painted = streetsPainted(sr.streets, mx - sr.x0, my - sr.y0);
            let kb = null;
            if (onStreet && (redone(xs0) || !painted && (roadKindXS(nr0.reg, nr0.road, xs0) & 3 || xs0 && (xs0[1] || xs0[4])))) {
              kb = kerbsAt(nr0.reg, nr0.road, nr0.s - nr0.reg.cum[nr0.reg.rStart[nr0.road]]);
              if (!kb && !painted) {
                _kbOwn.left = -nr0.hw;
                _kbOwn.right = nr0.hw;
                _kbOwn.mid = 0;
                _kbOwn.hw = nr0.hw;
                kb = _kbOwn;
              }
            }
            const tsr = Math.min(nr0.d, 60) * nr0.side;
            if (kb && tsr > kb.left - 0.6 && tsr < kb.right + 0.6) {
              const kk = (b * T + a) * 4;
              data[k] = toHalf(tsr - kb.mid);
              data[k + 1] = toHalf(kb.hw);
              data[k + 2] = cyc((nr0.s + dashOff(nr0.reg)[nr0.road]) / DASH);
              data[k + 3] = toHalf(Math.atan2(nr0.ty, nr0.tx));
              tone[(b * T + a) * 4] = Math.round(toneAt(nr0.reg, nr0.road, nr0.s - nr0.reg.cum[nr0.reg.rStart[nr0.road]]));
              let kd = roadKindXS(nr0.reg, nr0.road, xs0) & ~(64 | 32 | 128);
              if (!(kd & 3)) kd = kd & ~31 | (nr0.reg.rFlags[nr0.road] & 1 ? 2 : 1) | 1 << 2;
              kind[kk] = kd | 32;
              tone[kk + 2] = surfOf(nr0.reg, nr0.road);
              laneBytes(tone, nr0.reg, nr0.road, nr0.s - nr0.reg.cum[nr0.reg.rStart[nr0.road]], kd, kk);
              junField(jun, kk, mx, my, kb.hw, JM, world.crossingAt(mx, my, _cx2, li, ln));
              wearBytes(wear, kk, nr0.reg, nr0.road, nr0.s);
              kind[kk + 1] = Math.round(clamp2((dd + 1.5) / 6, 0, 1) * 255);
              kind[kk + 2] = xs0 ? bikeByte(xs0[1], xs0[2], xs0[3]) : 0;
              kind[kk + 3] = xs0 ? bikeByte(xs0[4], xs0[5], xs0[6]) : 0;
              any = true;
              continue;
            }
            if (dd < 4.5) {
              data[k] = zero;
              data[k + 1] = one;
              data[k + 2] = zero;
              data[k + 3] = none;
              if (e < 4 && nr0.reg.rCls[nr0.road] < 14) {
                tone[(b * T + a) * 4] = Math.round(toneAt(nr0.reg, nr0.road, nr0.s - nr0.reg.cum[nr0.reg.rStart[nr0.road]]));
                tone[(b * T + a) * 4 + 2] = surfOf(nr0.reg, nr0.road);
              }
              kind[(b * T + a) * 4] = 3 | 7 << 2 | (_pave.unpaved ? 32 : 0);
              kind[(b * T + a) * 4 + 1] = Math.round(clamp2((dd + 1.5) / 6, 0, 1) * 255);
              any = true;
            } else {
              data[k] = far;
              data[k + 1] = zero;
              data[k + 2] = zero;
              data[k + 3] = none;
              kind[(b * T + a) * 4 + 1] = 255;
            }
            continue;
          }
          if (e < 56) {
            const nr = world._nr;
            const notSt = nr.reg.rCls[nr.road] >= 14;
            const canon = notSt && (nr.tx < -1e-3 || nr.tx <= 1e-3 && nr.ty < 0) ? -1 : 1;
            const pw = notSt ? nr.hw : paintHw(nr.reg, nr.road, nr.s - nr.reg.cum[nr.reg.rStart[nr.road]]);
            data[k] = toHalf(Math.min(nr.d, 60) * nr.side * canon);
            data[k + 1] = toHalf(notSt && nr.road !== nr.reg.frenchRiver ? nr.hw + 8e-3 * (nr.road & 7) : pw);
            data[k + 2] = cyc(canon * (nr.s + (notSt ? 0 : dashOff(nr.reg)[nr.road])) / DASH);
            data[k + 3] = toHalf(Math.atan2(canon * nr.ty, canon * nr.tx));
            if (!notSt) tone[(b * T + a) * 4] = Math.round(toneAt(nr.reg, nr.road, nr.s - nr.reg.cum[nr.reg.rStart[nr.road]]));
            const kk = (b * T + a) * 4;
            kind[kk] = roadKind(nr.reg, nr.road);
            let ue = Math.abs(nr.u - (nr.d - nr.hw)) < 1e-4 ? nr.d - pw : Math.min(nr.u, nr.d - pw);
            if (notSt) ue = frenchRiverPaint(nr, ue);
            const cxr = !notSt && e < 8 ? world.crossingAt(mx, my, _cx2, li, ln) : null;
            if (cxr && cxr.e > -12) {
              const r = clamp2(3 + 0.5 * Math.min(pw, cxr.hw), 4, 9), a0 = nr.d - pw, b0 = -cxr.e;
              const ru = Math.max(r, Math.min(a0, b0)) - Math.hypot(Math.max(r - a0, 0), Math.max(r - b0, 0));
              if (ru < ue) ue = ru;
            }
            kind[kk + 1] = Math.round(clamp2((ue + 1.5) / 6, 0, 1) * 255);
            if (nr.d < nr.hw + 0.5 && world.outrankedBy(mx, my, li, ln) < 1.6) kind[kk] |= 128;
            const xs = (kind[kk] & 3) !== 3 ? xsOf(nr.reg, nr.road) : void 0;
            if ((kind[kk] & 3) !== 3) kind[kk] = kind[kk] & 128 | roadKindXS(nr.reg, nr.road, xs);
            if (xs) {
              kind[kk + 2] = bikeByte(xs[1], xs[2], xs[3]);
              kind[kk + 3] = bikeByte(xs[4], xs[5], xs[6]);
            }
            if (!notSt) {
              tone[kk + 2] = surfOf(nr.reg, nr.road);
              laneBytes(tone, nr.reg, nr.road, nr.s - nr.reg.cum[nr.reg.rStart[nr.road]], kind[kk], kk);
            }
            if (cxr) junField(jun, kk, mx, my, nr.hw, JM, cxr);
            if (!notSt) {
              sideByte(jun, kk, nr.reg, nr.road, nr.side, pw);
              wearBytes(wear, kk, nr.reg, nr.road, nr.s);
            }
            any = true;
          } else {
            data[k] = far;
            data[k + 1] = zero;
            data[k + 2] = zero;
            data[k + 3] = none;
            kind[(b * T + a) * 4 + 1] = 255;
          }
        }
      }
      if (any) {
        road = data;
        roadK = kind;
      }
    }
    let tun = null, shore = false;
    const wantTun = reg && reg.nTun && level >= 6 && tunnelsNear(reg, mx0, my0, s2), wantShore = level >= 6 && shoreNear(mx0, my0, s2);
    if (wantTun || wantShore) {
      const nc = wantShore ? 4 : 2, data = new Uint16Array(T * T * nc);
      let any = false;
      const far = toHalf(30), none = toHalf(-1e3), zero = toHalf(0), one = toHalf(1);
      for (let b = 0; b < T; b++) {
        const my = my0 + b / (T - 1) * s2;
        for (let a = 0; a < T; a++) {
          const mx = mx0 + a / (T - 1) * s2, k = (b * T + a) * nc;
          const e = wantTun ? world.nearestTunnel(mx, my) : 1e9;
          if (e < 12) {
            data[k] = toHalf(e - TUN_SHELL);
            data[k + 1] = toHalf(world._nt.z + TUN_H + TUN_SHELL);
            any = true;
          } else {
            data[k] = far;
            data[k + 1] = none;
          }
          if (wantShore) {
            if (surveyedAt(mx, my) || seawallAt(mx, my)) {
              data[k + 2] = toHalf(world.sdfAt(mx, my));
              data[k + 3] = one;
              any = true;
            } else {
              data[k + 2] = zero;
              data[k + 3] = zero;
            }
          }
        }
      }
      if (any) {
        tun = data;
        shore = wantShore;
      }
    }
    let lc = null, lcN = 0;
    if (lcPacks.size && level >= 6 && !sea) {
      const t = level >= 7 ? 0 : 1, side = t ? 4096 : 2048, res2 = side / LCQ;
      lcN = level >= 7 ? Math.min(368, Math.round(s2)) : 368;
      const px = s2 / lcN;
      lc = new Uint8Array(lcN * lcN);
      let any = false, tk = -2, td = null, x0 = 0, y0 = 0;
      for (let b = 0; b < lcN; b++) {
        const my = my0 + (b + 0.5) * px;
        for (let a = 0; a < lcN; a++) {
          const mx = mx0 + (a + 0.5) * px, k = quadKey(mx, my, t);
          if (k !== tk) {
            tk = k;
            const c2 = k >= 0 ? quadCache[t].get(k) : null;
            td = c2 ? c2.data : null;
            x0 = Math.floor(mx / side) * side;
            y0 = Math.floor(my / side) * side;
          }
          if (!td) continue;
          const v2 = td[Math.floor((my - y0) / res2) * LCQ + Math.floor((mx - x0) / res2)];
          if (v2) {
            lc[b * lcN + a] = v2;
            any = true;
          }
        }
      }
      if (!any) {
        lc = null;
        lcN = 0;
      }
    }
    if (lc && level >= 6) {
      const reg2 = world.regionAt(mx0 + s2 / 2, my0 + s2 / 2), f = reg2 && reg2.fld;
      if (f) {
        const px = s2 / lcN;
        for (let b = 0; b < lcN; b++) {
          const J = Math.floor((my0 + (b + 0.5) * px) / FLD) - f.J0;
          if (J < 0 || J >= f.h) continue;
          for (let a = 0; a < lcN; a++) {
            const k = b * lcN + a, v2 = lc[k];
            if (v2 < 3 || v2 > 5) continue;
            const I = Math.floor((mx0 + (a + 0.5) * px) / FLD) - f.I0;
            if (I < 0 || I >= f.w) continue;
            const c2 = f.data[J * f.w + I];
            if (c2 >= 64) lc[k] = c2;
          }
        }
      }
    }
    if (level >= 6 && !sea) {
      const reg2 = world.regionAt(mx0 + s2 / 2, my0 + s2 / 2);
      if (reg2 && reg2.feat && reg2.feat.nA) [lc, lcN] = paintAreas(reg2, lc, lcN, mx0, my0, s2);
    }
    let lcAO = false;
    if (lc && level >= 8) {
      const ao = groundAO(world, mx0, my0, s2, lcN);
      if (ao) {
        const two = new Uint8Array(lcN * lcN * 2);
        for (let k = 0; k < lcN * lcN; k++) {
          two[k * 2] = lc[k];
          two[k * 2 + 1] = ao[k];
        }
        lc = two;
        lcAO = true;
      }
    }
    const res = { type: "chunk", id: q.id, key: q.key, level, ix, iy, n: N, sea, pos, nor, loc, mor, morN, center: [cx, cy, cz], sphere: [bcx, bcy, bcz, brad], hmin, hmax, road, roadK, roadT: T, roadsChecked: level >= 6 && !!reg, tun, shore, lc, lcN, lcAO, size: s2, mx0, my0 };
    const tr = [pos.buffer, nor.buffer, loc.buffer, mor.buffer, morN.buffer];
    if (road) tr.push(road.buffer, roadK.buffer);
    if (tun) tr.push(tun.buffer);
    if (lc) tr.push(lc.buffer);
    postMessage(res, tr);
  }
  function plants(kind, s2, mx0, my0, reg, cx, cy, cz, out, order, under2, axes) {
    const p32 = new Float64Array(3);
    const bank = () => reg?.frenchRiver && world._nr.road === reg.frenchRiver && world._nr.reg === reg && world._nr.d < world._nr.hw + 2.5;
    const sp = kind === "trees" ? 8.5 : 30;
    const n = Math.round(s2 / sp), cell2 = s2 / n;
    const cs = RS2 / 32;
    const near = (kind === "trees" || kind === "under") && realBuildings && reg && reg.nBld ? cellBuildings(reg, Math.floor((mx0 + s2 / 2 - reg.x0) / cs), Math.floor((my0 + s2 / 2 - reg.y0) / cs)) : null;
    const tr = kind === "trees" && reg && reg.trees ? reg.trees : null;
    let tI = -1;
    if (tr) {
      const tx = Math.floor((mx0 + s2 / 2 - reg.x0) / s2), ty = Math.floor((my0 + s2 / 2 - reg.y0) / s2);
      if (tx >= 0 && ty >= 0 && tx < tr.T && ty < tr.T && tr.mode[ty * tr.T + tx] === 1) tI = ty * tr.T + tx;
    }
    const cg = reg && reg.trees && reg.trees.cn ? reg.trees : null, can = [0, 0];
    const canopy = (mx, my) => {
      if (!cg) return false;
      const lx = mx - reg.x0, ly = my - reg.y0, ts = RS2 / cg.T;
      const tx = Math.floor(lx / ts), ty = Math.floor(ly / ts);
      if (tx < 0 || ty < 0 || tx >= cg.T || ty >= cg.T || cg.mode[ty * cg.T + tx] !== 1) return false;
      const k = Math.min(cg.cn - 1, Math.floor(ly / RS2 * cg.cn)) * cg.cn + Math.min(cg.cn - 1, Math.floor(lx / RS2 * cg.cn));
      can[0] = cg.cov[k] / 255;
      can[1] = cg.ch[k] * 0.25;
      return true;
    };
    const byBridge = (mx, my, h, d) => reg && reg.nDeck > 0 && world.nearestDeck(mx, my) < d && world._nd.z - h > 5;
    const inWall = (mx, my, h, radius) => {
      if (!world.walls) return false;
      const w = world._wallNear(mx, my, true);
      if (!w || w.end || w.top - w.foot < 1.25) return false;
      return w.d < 0.55 || h < w.top - 0.35 && w.d < Math.min(4.25, radius + 0.35);
    };
    if (kind !== "under") for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const gi = Math.round(mx0 / cell2) + i, gj = Math.round(my0 / cell2) + j;
      const r1 = hash2(gi * 3 + 1, gj * 3 + 7), r2 = hash2(gi * 5 + 11, gj * 5 + 3), r3 = hash2(gi * 7 + 5, gj * 7 + 13), r4 = hash2(gi + 91, gj + 17);
      const mx = mx0 + (i + 0.15 + 0.7 * r1) * cell2, my = my0 + (j + 0.15 + 0.7 * r2) * cell2;
      let forest = world.coverBilinear(mx, my, 1), tall = 0;
      const dev = world.coverBilinear(mx, my, 0), seen = canopy(mx, my);
      if (seen) {
        forest = can[0];
        tall = can[1];
      }
      let p;
      if (kind === "trees") p = world.cover2 || seen ? forest * 0.95 : forest * 0.9 + (1 - forest) * (0.03 + 0.1 * dev);
      else p = smoothstep(0.35, 0.8, forest);
      const lcv = kind === "trees" ? lcAt(mx, my) : -1;
      if (lcv >= 0) {
        p = lcv >= 6 && lcv <= 8 || lcv === 10 ? 0.92 : lcv === 9 || lcv === 11 || lcv === 16 || lcv === 17 ? 0.45 : 0;
      }
      if (r3 > p || inMemorial(mx, my)) continue;
      if (seen && tall < 2.5) continue;
      if (world.sdfAt(mx, my) < (kind === "trees" ? 5 : 22)) continue;
      const h = world.groundH(mx, my, true);
      const g = world.g;
      if (g.water || g.edge < (kind === "trees" ? 2.5 : 16) || g.deck > -1e8 || bank()) continue;
      if (inWall(mx, my, h, 2.6)) continue;
      if (seen && byBridge(mx, my, h, kind === "trees" ? 7 : 14)) continue;
      if (overMouth(reg, mx, my, h)) continue;
      if (inRightOfWay(reg, mx, my)) continue;
      const sand = world.coverBilinear(mx, my, 2);
      if (sand > 0.5) continue;
      if (tI >= 0 && world.nearestRoad(mx, my) < 28 && world._nr.reg.rCls[world._nr.road] < 14) continue;
      if (near) {
        let hit = false;
        for (let k = 0; k < near.length; k += 16) {
          const dx = mx - near[k], dy = my - near[k + 1], rr = tI >= 0 ? Math.max(near[k + 2], near[k + 3]) * 0.5 + 38 : Math.max(near[k + 2], near[k + 3]) * 0.6 + 3;
          if (dx * dx + dy * dy < rr * rr) {
            hit = true;
            break;
          }
        }
        if (hit) continue;
      }
      let pc = world.cover2 ? 0.04 + 0.92 * world.coverBilinear(mx, my, 1, true) : 0.22 + 0.4 * smoothstep(380, 850, h) + 0.45 * sand;
      if (lcv >= 0) pc = lcv === 7 || lcv === 17 ? 0.97 : lcv === 8 ? 0.5 : lcv === 10 ? 0.35 : lcv === 6 || lcv === 16 ? 0.03 : pc;
      const conifer = r4 < pc ? 1 : 0;
      const r5 = hash2(gi * 11 + 3, gj * 13 + 1), yard = lcv === 16 || lcv === 1 || lcv === 2;
      const sp2 = kind === "trees" ? pickSpecies(conifer, mx, my, h, lcv, yard && r5 < 0.5, hash2(gi * 17 + 9, gj * 19 + 4)) : -1;
      cyl(mx, my, h, p32);
      const wide = 0.75 + 0.65 * hash2(gi + 3, gj + 29), measuredClump = seen && kind === "clumps";
      const sc = measuredClump ? tall / 16 : seen && kind === "trees" ? clamp2(tall * 1.15 * (0.82 + 0.36 * hash2(gi + 3, gj + 29)) / SPECIES[sp2].H, 0.25, 2.9) : wide;
      out.push(p32[0] - cx, p32[1] - cy, p32[2] - cz, sc, r1 * 6.2832, conifer, hash2(gi + 57, gj + 5), measuredClump ? wide : 0, sp2);
      order.push(hash2(gi * 13 + 1, gj * 17 + 5));
    }
    if (kind === "under") {
      const nu = Math.round(s2 / 5), cu = s2 / nu;
      for (let j = 0; j < nu; j++) for (let i = 0; i < nu; i++) {
        const gi = Math.round(mx0 / cu) + i, gj = Math.round(my0 / cu) + j;
        const u1 = hash2(gi * 7 + 3, gj * 5 + 11), u2 = hash2(gi * 3 + 17, gj * 11 + 2), u3 = hash2(gi * 13 + 5, gj * 7 + 23);
        const mx = mx0 + (i + 0.1 + 0.8 * u1) * cu, my = my0 + (j + 0.1 + 0.8 * u2) * cu;
        const lcv = lcAt(mx, my);
        let p = lcv === 6 || lcv === 8 ? 0.28 : lcv === 10 ? 0.36 : lcv === 7 ? 0.1 : lcv === 9 || lcv === 11 ? 0.5 : lcv < 0 ? 0.25 * smoothstep(0.5, 0.9, world.coverBilinear(mx, my, 1)) : 0;
        if (canopy(mx, my) && can[1] < 2.5 && can[0] > 0.3 && lcv !== 1 && lcv !== 2 && lcv < 12) p = Math.max(p, 0.5);
        if (u3 > p * 1.8) continue;
        const h = world.groundH(mx, my, true), g = world.g;
        if (g.water || g.edge < 1.5 || g.deck > -1e8 || bank()) continue;
        if (u3 > (g.edge < 14 ? p * 1.8 : p) || inWall(mx, my, h, 1.55)) continue;
        if (world.sdfAt(mx, my) < 3 || overMouth(reg, mx, my, h) || inRightOfWay(reg, mx, my)) continue;
        if (near) {
          let hit = false;
          for (let k = 0; k < near.length; k += 16) {
            const dx = mx - near[k], dy = my - near[k + 1], rr = Math.max(near[k + 2], near[k + 3]) * 0.6 + 2;
            if (dx * dx + dy * dy < rr * rr) {
              hit = true;
              break;
            }
          }
          if (hit) continue;
        }
        cyl(mx, my, h, p32);
        under2.push(p32[0] - cx, p32[1] - cy, p32[2] - cz, 0.5 + 1.1 * hash2(gi + 41, gj + 3), u1 * 6.2832, 0, hash2(gi + 9, gj + 77), 0, 16 + 7);
      }
    }
    if (tI >= 0) {
      const q0 = tr.off[tI], q1 = tr.off[tI + 1], nn = new Float32Array(q1 - q0).fill(99), cell3 = 8, gw = Math.ceil(s2 / cell3) + 1, grid = /* @__PURE__ */ new Map();
      for (let q = q0; q < q1; q++) {
        const k = Math.floor((tr.rec[q * 4 + 1] + 0.5) * s2 / 256 / cell3) * gw + Math.floor((tr.rec[q * 4] + 0.5) * s2 / 256 / cell3);
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(q);
      }
      for (let q = q0; q < q1; q++) {
        const x = (tr.rec[q * 4] + 0.5) * s2 / 256, y = (tr.rec[q * 4 + 1] + 0.5) * s2 / 256, ci = Math.floor(x / cell3), cj = Math.floor(y / cell3);
        let best = 99;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          const L2 = grid.get((cj + dj) * gw + ci + di);
          if (L2) {
            for (const p of L2) if (p !== q) best = Math.min(best, Math.hypot((tr.rec[p * 4] + 0.5) * s2 / 256 - x, (tr.rec[p * 4 + 1] + 0.5) * s2 / 256 - y));
          }
        }
        nn[q - q0] = best;
      }
      for (let q = tr.off[tI]; q < tr.off[tI + 1]; q++) {
        let mx = mx0 + (tr.rec[q * 4] + 0.5) * s2 / 256, my = my0 + (tr.rec[q * 4 + 1] + 0.5) * s2 / 256;
        if (inMemorial(mx, my)) continue;
        const topX = mx, topY = my;
        const tall = tr.rec[q * 4 + 2] * 0.25;
        const e = world.nearestRoad(mx, my);
        if (e < 1.5 && world._nr.reg.rCls[world._nr.road] >= 14 && world._nr.reg.rCls[world._nr.road] <= 15) continue;
        if (e < -1 && world._nr.reg.rCls[world._nr.road] <= 3) continue;
        if (e < 1 && world._nr.reg.rCls[world._nr.road] < 14) {
          const nr = world._nr, k = (1.3 - e) * nr.side;
          mx += nr.ty * k;
          my -= nr.tx * k;
        }
        const h = world.groundH(mx, my, true);
        if (world.g.water || world.g.deck > -1e8 || bank() || byBridge(mx, my, h, 7) || overMouth(reg, mx, my, h)) continue;
        const gi = Math.round(mx * 2), gj = Math.round(my * 2);
        const sand = world.coverBilinear(mx, my, 2);
        const pc = world.cover2 ? 0.04 + 0.92 * world.coverBilinear(mx, my, 1, true) : 0.22 + 0.4 * smoothstep(380, 850, h) + 0.45 * sand;
        const conifer = tr.kinds ? tr.rec[q * 4 + 3] >> 7 : hash2(gi + 91, gj + 17) < pc ? 1 : 0;
        cyl(mx, my, h, p32);
        const rad = (tr.kinds ? tr.rec[q * 4 + 3] & 127 : tr.rec[q * 4 + 3]) * 0.1;
        const crown2 = clamp2(Math.min(rad || 3, Math.max(1, 0.6 * nn[q - tr.off[tI]])), 0.8, 12.7);
        if (inWall(mx, my, h, crown2)) continue;
        const lcv = lcAt(mx, my), yard = lcv === 16 || lcv === 1 || lcv === 2, r5 = hash2(gi * 11 + 3, gj * 13 + 1);
        const open = yard ? r5 < 0.65 : crown2 > 0.4 * tall && nn[q - tr.off[tI]] > 1.6 * crown2;
        let sp2 = pickSpecies(conifer, mx, my, h, lcv, open, hash2(gi * 17 + 9, gj * 19 + 4));
        const root = axes && tr.roots?.get(q);
        if (root && reg.streets && Math.hypot(root.dx, root.dy) <= Math.min(0.16 * tall, 0.55 * crown2) + 8e-3) {
          const x = topX + root.dx, y = topY + root.dy;
          const rh = world.groundH(x, y, true), g = world.g;
          if (!g.water && g.deck <= -1e8 && Math.abs(rh - h) < 0.65 && !byBridge(x, y, rh, 7) && !overMouth(reg, x, y, rh) && !inWall(x, y, rh, crown2) && !inRightOfWay(reg, x, y) && streetsCovered(reg.streets, x - reg.x0, y - reg.y0) && streetsPaving(reg.streets, x - reg.x0, y - reg.y0) > 0.22 && awayFromBuildings(near, x, y)) {
            if (root.species >= 0 && SPECIES[root.species].conifer === conifer) sp2 = root.species;
            cyl(x, y, rh, p32);
            const tip = cyl(topX, topY, rh + tall, []), height = SPECIES[sp2].H;
            axes.set(order.length, tip.map((a, i) => (a - p32[i]) / height));
          }
        }
        out.push(
          p32[0] - cx,
          p32[1] - cy,
          p32[2] - cz,
          clamp2(tall / SPECIES[sp2].H, 0.22, 2.9),
          hash2(gi * 3 + 1, gj * 3 + 7) * 6.2832,
          conifer,
          hash2(gi + 57, gj + 5),
          crown2 / SPECIES[sp2].R,
          sp2
        );
        order.push(hash2(gi * 13 + 1, gj * 17 + 5));
      }
    }
  }
  function sendSolid(msg, trim2) {
    const h = msg.house, buffers = [];
    if (h && h.n) {
      h.sphere = solidSphere(h);
      if (msg.kind === "houses") {
        h.extents = houseExtents(h);
        if (trim2) h.trim = facadeInstances(h);
      }
      for (const key2 of ["pos", "nor", "uv", "w", "m", "c", "k", "idx", "j", "t", "l", "dd", "extents", "trim"]) {
        if (h[key2]) buffers.push(h[key2].buffer);
      }
    }
    postMessage(msg, buffers);
  }
  function sendStreet(msg) {
    const { data, kind, stride } = msg;
    if (data.length && (stride >= 9 || kind === "wires" || kind === "pwires")) {
      msg.sphere = streetSphere(data, stride === 6 ? 3 : stride);
    }
    postMessage(msg, [data.buffer]);
  }
  function genScatter(q) {
    const { kind, level, ix, iy } = q;
    const s2 = ROOT / (1 << level), mx0 = ix * s2, my0 = iy * s2;
    cyl(mx0 + s2 / 2, my0 + s2 / 2, 0, tmp);
    const cx = tmp[0], cy = tmp[1], cz = tmp[2];
    const out = [];
    const p32 = new Float64Array(3);
    const reg = world.regionAt(mx0 + s2 / 2, my0 + s2 / 2);
    if (kind === "poles" || kind === "wires" || kind === "cars") {
      const arr2 = streetItems(world, reg, kind, mx0, my0, s2, cx, cy, cz, kind === "cars" ? lcAt : null);
      sendStreet({ type: "scatter", id: q.id, key: q.key, kind, center: [cx, cy, cz], my: my0 + s2 / 2, data: arr2, stride: kind === "wires" ? 6 : 5 });
      return;
    }
    if (kind === "streets") {
      let arr2 = reg && reg.streets ? streetTris(world, reg, mx0, my0, s2, cx, cy, cz, lcAt) : new Float32Array(0);
      const ia = islandTris(world, mx0, my0, s2, cx, cy, cz, lcAt);
      if (ia.length) {
        const nI = ia.length / 9, both2 = new Float32Array(arr2.length + nI * 13);
        both2.set(arr2);
        for (let i = 0; i < nI; i++) {
          both2.set(ia.subarray(i * 9, i * 9 + 9), arr2.length + i * 13);
          both2[arr2.length + i * 13 + 11] = 1;
          both2[arr2.length + i * 13 + 12] = -1;
        }
        arr2 = both2;
      }
      sendStreet({ type: "scatter", id: q.id, key: q.key, kind, center: [cx, cy, cz], my: my0 + s2 / 2, data: arr2, stride: 13 });
      return;
    }
    if (kind === "kerbs") {
      const arr2 = kerbTris(world, mx0, my0, s2, cx, cy, cz, lcAt);
      sendStreet({ type: "scatter", id: q.id, key: q.key, kind, center: [cx, cy, cz], my: my0 + s2 / 2, data: arr2, stride: 13 });
      return;
    }
    if (kind === "boards") {
      const arr2 = reg ? boardItems(world, reg, mx0, my0, s2, cx, cy, cz) : new Float32Array(0);
      sendStreet({ type: "scatter", id: q.id, key: q.key, kind, center: [cx, cy, cz], my: my0 + s2 / 2, data: arr2, stride: 7 });
      return;
    }
    if (kind === "signs" || kind === "paint" || kind === "gpaint" || kind === "rails" || kind === "power" || kind === "pwires") {
      const fn = kind === "signs" ? signItems : kind === "paint" ? paintTris : kind === "gpaint" ? groundPaint : kind === "rails" ? railTris : kind === "power" ? powerItems : powerWires;
      const arr2 = reg ? fn(world, reg, mx0, my0, s2, cx, cy, cz, kind === "rails" && lcPacks.size ? lcAt : void 0) : new Float32Array(0);
      const stride = kind === "signs" ? 7 : kind === "paint" || kind === "gpaint" || kind === "rails" ? 9 : kind === "power" ? 5 : 6;
      sendStreet({ type: "scatter", id: q.id, key: q.key, kind, center: [cx, cy, cz], my: my0 + s2 / 2, data: arr2, stride });
      return;
    }
    if (kind === "grass") {
      const f = reg && reg.fld, cell3 = s2 / Math.round(s2 / 0.8);
      const n2 = Math.round(s2 / cell3);
      for (let j = 0; j < n2; j++) for (let i = 0; i < n2; i++) {
        const gi = Math.round(mx0 / cell3) + i, gj = Math.round(my0 / cell3) + j;
        const u1 = hash2(gi * 7 + 3, gj * 5 + 11), u2 = hash2(gi * 3 + 17, gj * 11 + 2), u3 = hash2(gi * 13 + 5, gj * 7 + 23);
        const mx = mx0 + (i + u1) * cell3, my = my0 + (j + u2) * cell3;
        const lcv = lcAt(mx, my);
        if ((lcv < 3 || lcv > 5) && lcv !== 12 && lcv !== 14) continue;
        let type = lcv === 5 ? 0 : 1;
        const I = f ? Math.floor(mx / FLD) - f.I0 : -1, J = f ? Math.floor(my / FLD) - f.J0 : -1;
        const c2 = f && I >= 0 && J >= 0 && I < f.w && J < f.h ? f.data[J * f.w + I] : 0;
        if (c2 >= 64) {
          const g2 = c2 - 64 >> 4;
          type = lcv === 12 || lcv === 14 ? -1 : g2 === 0 ? 1 : g2 === 1 ? 2 : g2 === 7 ? 3 : -1;
        } else if (c2 > 0) {
          type = c2 === 1 ? lcv === 12 || lcv >= 4 && lcv <= 5 ? 5 : -1 : c2 === 2 || c2 === 4 ? lcv === 12 || lcv === 5 ? 7 : lcv === 4 ? 1 : -1 : c2 === 3 ? lcv === 12 || lcv === 5 ? 9 : -1 : c2 === 6 ? lcv === 5 ? 8 : -1 : c2 === 7 || c2 === 8 ? lcv === 5 || lcv === 14 ? 8 : -1 : -1;
        } else if (lcv === 3 || lcv === 14) type = -1;
        else if (lcv === 12) type = -2;
        if (type === -1) continue;
        const h = world.groundH(mx, my, true), g = world.g;
        if (g.water || g.edge < 1.2 || g.deck > -1e8) continue;
        if (type === -2) type = h < 2.4 && world.levelAt(mx, my) < 1.2 ? 5 : 7;
        if (type === 5 && world.sdfAt(mx, my) < 7) type = 6;
        const patch = type === 8 ? smoothstep(0.42, 0.62, vnoise(mx / 9 + 31.7, my / 9 + 7.3)) : 1;
        const p = [0.85, 0.9, 0.8, 0.6, 0, 0.95, 0.8, 0.6, 0.75, 0.55][type] * patch;
        const hgt = [0.62, 0.5, 0.26, 0.45, 0, 0.42, 0.9, 1, 0.72, 2.2][type];
        if (u3 > p) continue;
        cyl(mx, my, h, p32);
        out.push(p32[0] - cx, p32[1] - cy, p32[2] - cz, hgt * (0.65 + 0.7 * hash2(gi + 41, gj + 3)), u1 * 6.2832, type, hash2(gi + 9, gj + 77), type === 8 ? 0.75 + 0.4 * u3 : type === 6 || type === 7 || type === 9 ? 1.35 + 0.5 * u3 : 1.1 + 0.5 * u3, -1);
      }
      const arr2 = new Float32Array(out);
      postMessage({ type: "scatter", id: q.id, key: q.key, kind, center: [cx, cy, cz], my: my0 + s2 / 2, data: arr2, stride: 9 }, [arr2.buffer]);
      return;
    }
    if (kind === "corn") {
      const f = reg && reg.fld, code = (x, y) => {
        const I = Math.floor(x / FLD) - f.I0, J = Math.floor(y / FLD) - f.J0;
        return I >= 0 && J >= 0 && I < f.w && J < f.h ? f.data[J * f.w + I] : 0;
      };
      const dirs = /* @__PURE__ */ new Set();
      if (f) for (let y = my0 + FLD / 2; y < my0 + s2; y += FLD) for (let x = mx0 + FLD / 2; x < mx0 + s2; x += FLD) {
        const c2 = code(x, y);
        if (c2 >= 64 && c2 - 64 >> 4 === 2) dirs.add(c2 - 64 & 15);
      }
      for (const a of dirs) {
        const an = a * Math.PI / 16, dx = Math.cos(an), dy = Math.sin(an), nx = -dy, ny = dx;
        let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
        for (const [x, y] of [[mx0, my0], [mx0 + s2, my0], [mx0, my0 + s2], [mx0 + s2, my0 + s2]]) {
          const u = x * nx + y * ny, v = x * dx + y * dy;
          u0 = Math.min(u0, u);
          u1 = Math.max(u1, u);
          v0 = Math.min(v0, v);
          v1 = Math.max(v1, v);
        }
        for (let k = Math.ceil(u0 / 0.76); k * 0.76 <= u1; k++) {
          const u = k * 0.76, ok = hash2(k * 5 + 3, 17);
          for (let j = Math.floor(v0 / 1.5) - 1; (j + ok) * 1.5 <= v1 + 0.3; j++) {
            const h12 = hash2(k * 7 + 13, j * 11 + 5), v = (j + ok) * 1.5 + (h12 - 0.5) * 0.4;
            const mx = u * nx + v * dx, my = u * ny + v * dy;
            if (mx < mx0 || mx >= mx0 + s2 || my < my0 || my >= my0 + s2) continue;
            const c2 = code(mx, my);
            if (c2 < 64 || c2 - 64 >> 4 !== 2 || (c2 - 64 & 15) !== a) continue;
            const lcv = lcAt(mx, my);
            if (lcv < 3 || lcv > 5) continue;
            const h = world.groundH(mx, my, true), g = world.g;
            if (g.water || g.edge < 1.5 || g.deck > -1e8) continue;
            cyl(mx, my, h, p32);
            out.push(p32[0] - cx, p32[1] - cy, p32[2] - cz, 2.12 + 0.3 * hash2(k * 3 + 1, j * 5 + 9), an, 4, h12, 1, -1);
          }
        }
      }
      const arr2 = new Float32Array(out);
      postMessage({ type: "scatter", id: q.id, key: q.key, kind, center: [cx, cy, cz], my: my0 + s2 / 2, data: arr2, stride: 9 }, [arr2.buffer]);
      return;
    }
    if (kind === "trees" || kind === "clumps" || kind === "under") {
      const order = [], under2 = [];
      const axes = kind === "trees" && reg?.trees?.roots?.size ? /* @__PURE__ */ new Map() : null;
      plants(kind, s2, mx0, my0, reg, cx, cy, cz, out, order, under2, axes);
      const nT = order.length, perm = Array.from({ length: nT }, (_, i) => i).sort((a, b) => order[a] - order[b]);
      const arr2 = new Float32Array(nT * 9 + under2.length);
      for (let i = 0; i < nT; i++) for (let k = 0; k < 9; k++) arr2[i * 9 + k] = out[perm[i] * 9 + k];
      arr2.set(under2, nT * 9);
      postMessage({ type: "scatter", id: q.id, key: q.key, kind, axes: stemAxes(axes, perm), center: [cx, cy, cz], my: my0 + s2 / 2, data: arr2, stride: 9 }, [arr2.buffer]);
      return;
    }
    if (kind === "ftrees") {
      const order = [], s8 = ROOT / 256;
      const axes = reg?.trees?.roots?.size ? /* @__PURE__ */ new Map() : null;
      for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) {
        const x0 = (ix * 4 + a) * s8, y0 = (iy * 4 + b) * s8;
        plants("trees", s8, x0, y0, world.regionAt(x0 + s8 / 2, y0 + s8 / 2), cx, cy, cz, out, order, null, axes);
      }
      const nT = order.length, perm = Array.from({ length: nT }, (_, i) => i).sort((a, b) => order[a] - order[b]);
      const arr2 = new Float32Array(nT * 10);
      for (let i = 0; i < nT; i++) {
        for (let k = 0; k < 9; k++) arr2[i * 10 + k] = out[perm[i] * 9 + k];
        arr2[i * 10 + 9] = order[perm[i]];
      }
      postMessage({ type: "scatter", id: q.id, key: q.key, kind, axes: stemAxes(axes, perm), center: [cx, cy, cz], my: my0 + s2 / 2, data: arr2, stride: 10 }, [arr2.buffer]);
      return;
    }
    if (kind === "decks") {
      const t = buildDeckTile(world, reg, ix, iy, s2, cx, cy, cz, (my0 + s2 / 2) / R, NBI);
      const msg = { type: "scatter", id: q.id, key: q.key, kind, center: [cx, cy, cz], my: my0 + s2 / 2, house: t, data: new Float32Array(0), stride: 1 };
      sendSolid(msg, q.trim);
      return;
    }
    if (kind === "houses") {
      const cs = RS2 / 32;
      const list = reg ? cellBuildings(reg, Math.floor((mx0 + s2 / 2 - reg.x0) / cs), Math.floor((my0 + s2 / 2 - reg.y0) / cs)) : null;
      const sel = [];
      if (list) for (let k = 0; k < list.length; k += 16) {
        const mx = list[k], my = list[k + 1];
        if (mx >= mx0 && mx < mx0 + s2 && my >= my0 && my < my0 + s2) sel.push(k);
      }
      const t = sel.length ? buildHouseTile(world, list, sel, cx, cy, cz, (my0 + s2 / 2) / R, reg) : null;
      const msg = { type: "scatter", id: q.id, key: q.key, kind, center: [cx, cy, cz], my: my0 + s2 / 2, house: t, data: new Float32Array(0), stride: 1 };
      sendSolid(msg, q.trim);
      return;
    }
    if (realBuildings) {
      const cs = RS2 / 32;
      const list = reg ? cellBuildings(reg, Math.round((mx0 - reg.x0) / cs), Math.round((my0 - reg.y0) / cs)) : null;
      if (list) for (let k = 0; k < list.length; k += 16) farBoxes(world, list, k, reg, cx, cy, cz, out, 0, "planes", true);
      const arr2 = new Float32Array(out);
      postMessage({ type: "scatter", id: q.id, key: q.key, kind, center: [cx, cy, cz], my: my0 + s2 / 2, data: arr2, stride: 24 }, [arr2.buffer]);
      return;
    }
    const sp = 27, n = Math.round(s2 / sp), cell2 = s2 / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const gi = Math.round(mx0 / cell2) + i, gj = Math.round(my0 / cell2) + j;
      const r1 = hash2(gi * 3 + 2, gj * 3 + 9), r2 = hash2(gi * 5 + 4, gj * 5 + 1), r3 = hash2(gi * 7 + 8, gj * 7 + 3), r4 = hash2(gi + 41, gj + 77), r5 = hash2(gi + 5, gj + 141);
      const mx = mx0 + (i + 0.25 + 0.5 * r1) * cell2, my = my0 + (j + 0.25 + 0.5 * r2) * cell2;
      const dev = world.coverBilinear(mx, my, 0);
      const p = clamp2((dev - 0.1) * 1.2, 0, 0.9);
      if (r3 > p) continue;
      if (world.sdfAt(mx, my) < 14) continue;
      const e = world.nearestRoad(mx, my);
      if (e < 7) continue;
      let yaw = r2 * 3.1416;
      if (e < 50) yaw = Math.atan2(world._nr.ty, world._nr.tx);
      const h = world.groundH(mx, my, true), g = world.g;
      if (g.water) continue;
      const core = world.coreAt(mx, my);
      let w, d, ht, roof;
      if (core < 0.1) {
        w = 8 + 5 * r4;
        d = 7 + 4 * r5;
        ht = 5.2 + 2.6 * r1;
        roof = 1;
      } else if (core < 0.35) {
        w = 9 + 8 * r4;
        d = 8 + 7 * r5;
        ht = 7 + 6 * r1 * r1;
        roof = r2 < 0.5 ? 1 : 0;
      } else if (core < 0.7) {
        w = 10 + 9 * r4;
        d = 9 + 9 * r5;
        ht = 9 + 8 * r1;
        roof = r2 < 0.2 ? 1 : 0;
      } else {
        w = 11 + 9 * r4;
        d = 10 + 9 * r5;
        ht = 12 + 14 * r1;
        roof = 0;
      }
      let nearT = 1e9;
      for (const t of towers) {
        const dd = Math.hypot(t.x - mx, t.y - my);
        if (dd < nearT) nearT = dd;
      }
      if (nearT < 750) {
        const b = 1 - nearT / 750;
        ht += b * (18 + 95 * r5 * r5 * r1);
        roof = 0;
        if (nearT < 30) continue;
      }
      cyl(mx, my, h - 0.4, p32);
      out.push(p32[0] - cx, p32[1] - cy, p32[2] - cz, yaw, w, d, ht, roof, Math.floor(r3 * 255), roof ? 0 : 7, roof ? 0 : 1);
    }
    const arr = new Float32Array(out);
    postMessage({ type: "scatter", id: q.id, key: q.key, kind, center: [cx, cy, cz], my: my0 + s2 / 2, data: arr, stride: 11 }, [arr.buffer]);
  }
  function farExport(reg) {
    const rec = [], out = [], P2 = new Float64Array(3), M2 = [0, 0, 0];
    if (reg && reg.nBld) for (let cy = 0; cy < reg.cells; cy++) for (let cx = 0; cx < reg.cells; cx++) {
      const list = cellBuildings(reg, cx, cy);
      if (!list) continue;
      for (let k = 0; k < list.length; k += 16) {
        out.length = 0;
        const n = farBoxes(world, list, k, reg, 0, 0, 0, out);
        if (!n) continue;
        for (let i = 0; i < n; i++) {
          const o = i * 17;
          P2[0] = out[o];
          P2[1] = out[o + 1];
          P2[2] = out[o + 2];
          uncyl(P2, M2);
          const fx = M2[0], fy = M2[1], fz = M2[2];
          P2[0] = out[o + 12];
          P2[1] = out[o + 13];
          P2[2] = out[o + 14];
          uncyl(P2, M2);
          rec.push(list[k + 14], n, fx, fy, fz, out[o + 3], out[o + 4], out[o + 5], out[o + 6], out[o + 7], out[o + 8], out[o + 9], out[o + 10], out[o + 11], M2[0], M2[1], M2[2], out[o + 15], out[o + 16]);
        }
      }
    }
    return new Float32Array(rec);
  }
  function genWebster(m) {
    const raw = m.raw, meta = m.meta, wb = world.meta.webster;
    const q = meta.quantization, ox = wb.ox, oy = wb.oy;
    cyl(ox, oy, 100, tmp);
    const cx = tmp[0], cy = tmp[1], cz = tmp[2];
    const p32 = new Float64Array(3);
    const layers = [], tr = [];
    for (const Lr of meta.layers) {
      const nv = Lr.vertexCount, a = Lr.attributes;
      const src = new Uint16Array(raw, a.position.byteOffset, nv * 3);
      const sn = new Int8Array(raw, a.normal.byteOffset, nv * 3);
      const col = new Uint8Array(raw.slice(a.color.byteOffset, a.color.byteOffset + nv * 3));
      const idx = new Uint32Array(raw.slice(Lr.index.byteOffset, Lr.index.byteOffset + Lr.index.count * 4));
      const pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 3);
      let bx0 = 1e9, by0 = 1e9, bz0 = 1e9, bx1 = -1e9, by1 = -1e9, bz1 = -1e9;
      for (let i = 0; i < nv; i++) {
        const x = q.origin[0] + src[i * 3] * q.scale[0], y = q.origin[1] + src[i * 3 + 1] * q.scale[1], z = q.origin[2] + src[i * 3 + 2] * q.scale[2];
        const my = oy - z;
        cyl(ox + x, my, y + 100, p32);
        const px = p32[0] - cx, py = p32[1] - cy, pz = p32[2] - cz;
        pos[i * 3] = px;
        pos[i * 3 + 1] = py;
        pos[i * 3 + 2] = pz;
        const th = my / R, c2 = Math.cos(th), s2 = Math.sin(th);
        const ne = sn[i * 3], nu = sn[i * 3 + 1], nn = -sn[i * 3 + 2];
        nor[i * 3] = ne;
        nor[i * 3 + 1] = clamp2(Math.round(nn * s2 + nu * c2), -127, 127);
        nor[i * 3 + 2] = clamp2(Math.round(-nn * c2 + nu * s2), -127, 127);
        if (px < bx0) bx0 = px;
        if (px > bx1) bx1 = px;
        if (py < by0) by0 = py;
        if (py > by1) by1 = py;
        if (pz < bz0) bz0 = pz;
        if (pz > bz1) bz1 = pz;
      }
      layers.push({ kind: Lr.kind, pos, nor, col, idx, sphere: [(bx0 + bx1) / 2, (by0 + by1) / 2, (bz0 + bz1) / 2, Math.hypot(bx1 - bx0, by1 - by0, bz1 - bz0) / 2] });
      tr.push(pos.buffer, nor.buffer, col.buffer, idx.buffer);
    }
    postMessage({ type: "webster", center: [cx, cy, cz], layers }, tr);
  }
  onmessage = async (ev) => {
    const m = ev.data;
    try {
      if (m.type === "init") {
        init(m);
        postMessage({ type: "ready" });
        return;
      }
      if (m.type === "webster") {
        genWebster(m);
        return;
      }
      if (m.type === "prefetch") {
        if (m.firstPacks) {
          firstPacks = m.firstPacks;
          setTimeout(() => {
            firstPacks = null;
          }, 3e4);
        }
        for (const [rx, ry] of m.regions) {
          const r = world.regions.get(regionKey(rx, ry));
          if (r) r.used = world.tick;
          else ensureRegion(rx, ry);
        }
        if (lcPacks.size) for (const [x, y] of (m.points || []).slice(1, 4)) lcPromises(x - 250, y - 250, 500, 0);
        return;
      }
      if (m.type === "farbox") {
        for (const p of [wallsReady, liftedReady, stationsReady, landmarksReady, xsReady, surfReady, sidesReady, shouldersReady]) if (p) await p;
        const pr = ensureRegion(m.rx, m.ry);
        if (pr) await pr;
        const reg = world.regions.get(regionKey(m.rx, m.ry));
        world.pinned = reg || EMPTY_REGION;
        const out = farExport(reg);
        world.pinned = null;
        postMessage({ type: "farbox", rx: m.rx, ry: m.ry, data: out }, [out.buffer]);
        return;
      }
      world.tick++;
      let deg = false, retry = 0;
      if (m.type === "scatter" || m.level >= 5) {
        const s3 = ROOT / (1 << m.level);
        const rx = Math.floor((m.ix + 0.5) * s3 / RS2), ry = Math.floor((m.iy + 0.5) * s3 / RS2), k = regionKey(rx, ry);
        const pr = ensureRegion(rx, ry);
        if (pr) await pr;
        const reg = world.regions.get(k);
        if (reg && reg.partial && Date.now() >= reg.partial.next) await readParts(reg, rx, ry, reg.partial.which);
        const gu = givenUp.get(k), rf = regionFails.get(k), now = Date.now();
        deg = world.have.has(k) && (!reg || !!reg.partial || gu !== void 0);
        retry = Math.max(0, gu !== void 0 ? gu - now : reg && reg.partial ? reg.partial.next - now : rf ? rf.next - now : 0);
      }
      const s2 = ROOT / (1 << m.level);
      const lcMiss = (mx0, my0, sz, t) => {
        const r = lcRetryIn(mx0, my0, sz, t);
        if (r) {
          retry = deg ? Math.min(retry, r) : r;
          deg = true;
        }
      };
      if (m.type === "chunk" && m.level >= 6 && lcPacks.size) {
        for (let tries = 0; tries < 4; tries++) {
          const prs = lcPromises(m.ix * s2, m.iy * s2, s2, m.level >= 7 ? 0 : 1);
          if (!prs.length) break;
          await Promise.all(prs);
        }
        lcMiss(m.ix * s2, m.iy * s2, s2, m.level >= 7 ? 0 : 1);
      }
      if (m.type === "scatter" && (m.kind === "houses" || m.kind === "trees" || m.kind === "ftrees" || m.kind === "under" || m.kind === "grass" || m.kind === "corn" || m.kind === "streets" || m.kind === "kerbs" || m.kind === "cars" || m.kind === "rails") && lcPacks.size) {
        const pad = m.kind === "houses" ? 40 : m.kind === "cars" ? 12 : m.kind === "rails" ? 20 : 0;
        for (let tries = 0; tries < 4; tries++) {
          const prs = lcPromises(m.ix * s2 - pad, m.iy * s2 - pad, s2 + 2 * pad, 0);
          if (!prs.length) break;
          await Promise.all(prs);
        }
        if (lcPacks.size) lcMiss(m.ix * s2 - pad, m.iy * s2 - pad, s2 + 2 * pad, 0);
      }
      if (m.type === "scatter" && m.kind === "decks" && nbiReady) await nbiReady;
      if (m.type === "scatter" && m.kind === "decks" && piersReady) await piersReady;
      if (m.type === "scatter" && (m.kind === "streets" || m.kind === "kerbs") && rbtReady) await rbtReady;
      if (m.type === "scatter" && m.kind === "signs" && townxReady) await townxReady;
      if (m.type === "scatter" && m.kind === "signs" && msignsReady) await msignsReady;
      if (m.type === "scatter" && m.kind === "signs" && mobjsReady) await mobjsReady;
      if (m.type === "scatter" && m.kind === "signs" && mfurnReady) await mfurnReady;
      if (m.type === "scatter" && m.kind === "houses" && storesReady) await storesReady;
      if (m.type === "scatter" && m.kind === "paint" && mmarkReady) await mmarkReady;
      if (wallsReady) await wallsReady;
      if (liftedReady) await liftedReady;
      if (stationsReady) await stationsReady;
      if (landmarksReady) await landmarksReady;
      if (xsReady) await xsReady;
      if (surfReady) await surfReady;
      if (sidesReady) await sidesReady;
      if (shouldersReady) await shouldersReady;
      jobDegraded = deg;
      jobRetryIn = retry;
      world.pinned = m.type === "scatter" || m.level >= 5 ? world.regionAt((m.ix + 0.5) * s2, (m.iy + 0.5) * s2) || EMPTY_REGION : EMPTY_REGION;
      if (m.type === "chunk") genChunk(m);
      else if (m.type === "scatter") genScatter(m);
      world.pinned = null;
    } catch (err) {
      world.pinned = null;
      postMessage({ type: "error", id: m.id, key: m.key, what: m.type, message: String(err && err.stack || err) });
    }
  };
})();
