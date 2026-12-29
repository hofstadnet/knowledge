// Hva innholdet kan inneholde: tegningene får bare trygge tagger og attributter, og lenkene er relative eller https.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkBody, checkEl, relHref } from '../../src/schema.js';
import { ITEMS } from '../support/innhold.mjs';

test('prøveinnholdet er gyldig', () => {
  for (const it of ITEMS) assert.doesNotThrow(() => checkBody(it.kind, it.body), it.id);
});

test('tegningene stopper skript, lenker, bilder og hendelser', () => {
  assert.throws(() => checkEl(['script', {}, 'alert(1)']), /ukjent tag/);
  assert.throws(() => checkEl(['a', { href: 'https://example.invalid' }]), /ukjent tag/);
  assert.throws(() => checkEl(['image', { href: 'x.png' }]), /ukjent tag/);
  assert.throws(() => checkEl(['foreignObject', {}]), /ukjent tag/);
  assert.throws(() => checkEl(['rect', { onclick: 'x()' }]));
  assert.throws(() => checkEl(['rect', { style: 'fill:red' }]));
  assert.throws(() => checkEl(['rect', { class: 'Bad"class' }]));
  assert.throws(() => checkEl(['path', { d: 'M0 0 url(javascript:x)' }]));
  assert.throws(() => checkEl(['rect', { x: '1e9' }]));
  assert.throws(() => checkEl(['rect', {}, 'tekst utenfor text']));
});

test('tegningene har en grense for størrelse og dybde', () => {
  let deep = ['g', {}];
  for (let i = 0; i < 10; i++) deep = ['g', {}, deep];
  assert.throws(() => checkEl(deep), /for stor/);
  const many = ['g', {}, ...Array.from({ length: 3001 }, () => ['rect', { x: 1 }])];
  assert.throws(() => checkEl(many), /for stor/);
});

test('lenkene i leksjonene er relative, og kildene er https', () => {
  assert.equal(relHref('../vaeret/termikk'), '../vaeret/termikk');
  assert.equal(relHref('#/leksjon/hang'), '#/leksjon/hang');
  for (const bad of ['https://example.invalid', 'javascript:alert(1)', '//example.invalid', 'a b', 'x\\y']) assert.throws(() => relHref(bad), bad);
  const page = (url) => checkBody('page', { title: 'K', text: ['t'], links: [{ label: 'l', url }] });
  assert.equal(page('https://example.invalid/a').links[0].url, 'https://example.invalid/a');
  assert.throws(() => page('http://example.invalid/a'), /https/);
  assert.throws(() => page('https://bruker:passord@example.invalid/'), /https/);
});

test('ukjente felt følger ikke med', () => {
  const l = checkBody('lesson', { title: 'T', text: ['a'], extra: 'nei' });
  assert.equal('extra' in l, false);
  assert.throws(() => checkBody('ukjent', {}), /ukjent type/);
  assert.throws(() => checkBody('lesson', []), /objekt/);
});

test('scenarioer og lag som skjuler andre lag', () => {
  const fig = (layers, scenes = [{ id: 'a', label: 'A', base: [['rect', { x: 0 }]] }, { id: 'b', label: 'B' }]) => checkBody('fig', { title: 'F', alt: 'a', viewBox: '0 0 10 10', scenes, layers });
  const ok = fig([{ id: 'l1', label: 'L', text: 't', scene: 'a' }, { id: 'l2', label: 'L', text: 't', hide: ['l1'] }]);
  assert.deepEqual(ok.scenes.map((s) => s.id), ['a', 'b']);
  assert.equal(ok.layers[0].scene, 'a');
  assert.deepEqual(ok.layers[1].hide, ['l1']);
  assert.throws(() => fig([{ id: 'l1', label: 'L', text: 't', scene: 'c' }]), /ukjent scenario/);
  assert.throws(() => fig([{ id: 'l1', label: 'L', text: 't', hide: ['Ugyldig id'] }]), /hide/);
  assert.throws(() => fig([], [{ id: 'a', label: 'A', base: [['script', {}]] }]), /ukjent tag/);
});
