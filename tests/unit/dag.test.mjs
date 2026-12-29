// Utregningene i eksempeldagen (public/dag.js): posisjon ved en tid, norsk tid og målestokken.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { at, tzOffset, clock, niceKm } from '../../public/dag.js';

test('posisjonen mellom to punkter er lineær, og mangler før start og etter landing', () => {
  const pts = [[60, 10, 500, 100], [61, 11, 1500, 200]];
  assert.deepEqual(at(pts, 150), [60.5, 10.5, 1000]);
  assert.equal(at(pts, 50), null);
  assert.equal(at(pts, 250), null);
});

test('norsk tid følger sommertid', () => {
  assert.equal(tzOffset('2025-06-15'), 7200);
  assert.equal(tzOffset('2025-01-15'), 3600);
  assert.equal(clock(36000 + 7200), '12:00');
});

test('målestokken er en rund lengde', () => {
  assert.equal(niceKm(50), 10);
  assert.equal(niceKm(8), 2);
  assert.equal(niceKm(120), 20);
});
