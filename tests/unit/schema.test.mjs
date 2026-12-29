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

test('eksempeldagen sjekker dato, stasjon og punktene i sporene', () => {
  const ok = { title: 'Dag', date: '2025-06-15', place: 'Start', lat: 60, lon: 10, tracks: [{ label: 'Pilot 1', pts: [[60, 10, 500, 100], [60.1, 10.1, 900, 200]] }] };
  const b = checkBody('day', ok);
  assert.equal(b.tracks[0].me, false);
  assert.equal(b.station, null);
  assert.throws(() => checkBody('day', { ...ok, date: '15.06.2025' }), /date/);
  assert.throws(() => checkBody('day', { ...ok, station: 'https://example.invalid' }), /station/);
  assert.throws(() => checkBody('day', { ...ok, tracks: [{ label: 'Pilot 1', pts: [[60, 10, 500, 100]] }] }), /minst to/);
  assert.throws(() => checkBody('day', { ...ok, tracks: [{ label: 'Pilot 1', pts: [[95, 10, 500, 100], [60, 10, 500, 200]] }] }), /utenfor/);
  assert.throws(() => checkBody('day', { ...ok, lat: 'nord' }), /lat/);
});

test('temaene i faget har unike id-er, og leksjonen peker på et tema', () => {
  assert.throws(() => checkBody('subject', { title: 'F', topics: [{ id: 'a', label: 'A' }, { id: 'a', label: 'B' }] }), /topics/);
  assert.throws(() => checkBody('subject', { title: 'F', topics: [{ id: 'Ugyldig id', label: 'A' }] }), /topics/);
  assert.throws(() => checkBody('lesson', { title: 'L', text: [], topic: '../x' }), /topic/);
  assert.equal(checkBody('lesson', { title: 'L', text: [] }).topic, null);
  assert.equal(checkBody('lesson', { title: 'L', text: [], topic: 'termikk' }).topic, 'termikk');
});

test('andre piloter på en eksempeldag heter bare Pilot 2, Pilot 3 …', async () => {
  const pts = [[60, 10, 500, 100], [60.1, 10.1, 900, 200]];
  const b = checkBody('day', { title: 'Dag', date: '2025-06-15', place: 'Start', lat: 60, lon: 10, tracks: [
    { label: 'Meg', me: true, pts }, { label: 'Ola Nordmann', pts }, { label: 'Pilot 7', pts }, { label: 'Kari', pts }] });
  assert.deepEqual(b.tracks.map((t) => t.label), ['Meg', 'Pilot 2', 'Pilot 7', 'Pilot 4']);
});
