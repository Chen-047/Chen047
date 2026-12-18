import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SYSTEMS, PARTS, POWER_PATH } from '../js/parts.js';

const ids = new Set(PARTS.map(p => p.id));
const sysIds = new Set(SYSTEMS.map(s => s.id));
const byId = Object.fromEntries(PARTS.map(p => [p.id, p]));

test('系統 id 固定為六個', () => {
  assert.deepEqual([...sysIds].sort(), ['body', 'chassis', 'cooling', 'electric', 'fuel', 'power']);
});
test('零件 id 唯一', () => assert.equal(ids.size, PARTS.length));
test('每個零件的系統存在', () => {
  for (const p of PARTS) assert.ok(sysIds.has(p.system), `${p.id} → ${p.system}`);
});
test('連動零件都存在', () => {
  for (const p of PARTS) for (const l of p.links) assert.ok(ids.has(l), `${p.id} → ${l}`);
});
test('動力路徑零件都存在且從引擎開始', () => {
  assert.equal(POWER_PATH[0], 'engine');
  for (const id of POWER_PATH) assert.ok(ids.has(id), id);
});
test('每個系統至少兩個零件', () => {
  for (const s of SYSTEMS) assert.ok(PARTS.filter(p => p.system === s.id).length >= 2, s.id);
});
test('汽油版：沒有油電高壓零件', () => {
  for (const p of PARTS) assert.doesNotMatch(p.id + p.name, /hybrid|高壓|驅動馬達|動力電池|逆變/i);
});
test('引擎在車頭、油箱在兩軸之間', () => {
  // 前軸 x=1.28、後軸 x=-1.28（軸距 2.56）
  assert.ok(byId.engine.pos[0] > 1);
  assert.ok(byId['fuel-tank'].pos[0] < 1.28 && byId['fuel-tank'].pos[0] > -1.28);
});
test('欄位齊全', () => {
  for (const p of PARTS) {
    assert.ok(['box', 'cyl', 'torus', 'sphere'].includes(p.shape), p.id);
    assert.equal(p.pos.length, 3); assert.equal(p.explode.length, 3);
    assert.ok(p.name && p.desc, p.id);
  }
});

test('冷卻液保養：Toyota 長效冷卻液，首次約 16 萬公里', () => {
  assert.match(byId.radiator.care, /16 萬公里/);
  assert.doesNotMatch(byId.radiator.care, /2～5 年/);
});
