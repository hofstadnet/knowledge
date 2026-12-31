// Kurset i nettleseren med oppdiktet innhold: oversikten, en leksjon med tegning lag for lag, bilde av tegningen,
// storskjerm og svarene som vises først når man trykker.
import { test, expect } from '@playwright/test';
import { ITEMS } from '../support/innhold.mjs';

test.beforeAll(async ({ request, baseURL }) => {
  for (const { kind, id, parent = null, sort = 0, published = false, body } of ITEMS) {
    const r = await request.put(`${baseURL}/api/admin/items/${kind}/${id}`, { data: { parent, sort, published, body }, headers: { Origin: baseURL } });
    expect(r.ok(), `${kind}/${id}`).toBeTruthy();
  }
});

test('oversikten viser faget, og leksjonen bygger tegningen lag for lag', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/konto\//.test(m.text())) errors.push(m.text()); });
  await page.goto('/#/');
  await expect(page.getByText('Prøvefag').first()).toBeVisible();
  // Planlagte fag vises som «Kommer», uten lenke, og nivåene har egne rader
  const soon = page.locator('.kn-subject.is-soon');
  await expect(soon).toContainText('Neste fag');
  await expect(soon).toContainText('Kommer');
  await expect(soon.locator('a')).toHaveCount(0);
  await expect(page.locator('.kn-level-row').first()).toBeVisible();
  await page.goto('/#/leksjon/prove-a');
  await expect(page.getByRole('heading', { name: 'Leksjon A' })).toBeVisible();
  const caption = page.locator('.fig-caption');
  await expect(caption).toContainText('1/2');
  await expect(caption).toContainText('Først kommer boksen.');
  await expect(page.locator('[data-layer="sirkel"]')).not.toHaveClass(/is-on/);
  await page.getByRole('button', { name: 'Neste lag' }).click();
  await expect(caption).toContainText('Så kommer sirkelen.');
  await expect(page.locator('[data-layer="sirkel"]')).toHaveClass(/is-on/);
  // Et lag kan slås av for seg
  await page.locator('.fig-chip', { hasText: 'Boksen' }).click();
  await expect(page.locator('[data-layer="boks"]')).toHaveClass(/is-on/);
  expect(errors).toEqual([]);
});

test('faget etter tema, og samme tema på et annet nivå fra leksjonen', async ({ page }) => {
  await page.goto('/#/fag/prove-fag');
  await page.getByRole('link', { name: 'Etter tema' }).click();
  const card = page.locator('.kn-topic-card', { hasText: 'Prøvetema' });
  await expect(card.getByRole('link', { name: 'Leksjon A' })).toBeVisible();
  await expect(card.getByRole('link', { name: 'Leksjon B' })).toBeVisible();
  // Testbrukeren er eieren og ser utkastet, merket (elevene ser det ikke: routes.test.mjs)
  await expect(card.locator('.kn-topic-lessons').nth(1)).toContainText('Utkast');
  await expect(page.locator('.kn-topic-card', { hasText: 'Tomt tema' }).locator('.kn-topic-row')).toHaveCount(1);
  await card.getByRole('link', { name: 'Leksjon A' }).click();
  const depth = page.getByRole('navigation', { name: 'Prøvetema på andre nivåer' });
  await expect(depth.locator('[aria-current="true"]')).toContainText('Første nivå');
  await depth.getByRole('link', { name: 'Andre nivå' }).click();
  await expect(page.getByRole('heading', { name: 'Leksjon B' })).toBeVisible();
});

test('scenarioet byttes, og et lag kan erstatte et annet', async ({ page }) => {
  await page.goto('/#/leksjon/prove-a');
  await expect(page.locator('.fig-chip')).toHaveCount(2);
  await page.getByRole('button', { name: 'Bakke' }).click();
  await expect(page.getByRole('button', { name: 'Bakke' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.fig-chip')).toHaveCount(3);
  await page.getByRole('button', { name: 'Vis alle lagene' }).click();
  await expect(page.locator('[data-layer="trekant"]')).toHaveClass(/is-on/);
  await expect(page.locator('[data-layer="boks"]')).not.toHaveClass(/is-on/);
  await page.getByRole('button', { name: 'Bilde av dette' }).click();
  const [png] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Last ned bilde' }).click()]);
  expect(png.suggestedFilename()).toBe('kunnskap-prove-tegning-bakke-3.png');
});

test('svaret vises først når man trykker', async ({ page }) => {
  await page.goto('/#/leksjon/prove-a');
  const q = page.locator('.kn-q').first();
  await expect(q.getByText('Boksen.')).toBeHidden();
  await q.locator('summary').click();
  await expect(q.getByText('Boksen.')).toBeVisible();
});

test('tegningen kan lastes ned som bilde og GIF', async ({ page }) => {
  await page.goto('/#/leksjon/prove-a');
  await page.getByRole('button', { name: 'Bilde av dette' }).click();
  const [png] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Last ned bilde' }).click()]);
  expect(png.suggestedFilename()).toBe('kunnskap-prove-tegning-flat-1.png');
  await page.getByRole('button', { name: 'GIF av alle lagene' }).click();
  await expect(page.locator('.fig-share-status')).toContainText('GIF-en er klar', { timeout: 20e3 });
  const [gif] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Last ned GIF' }).click()]);
  expect(gif.suggestedFilename()).toBe('kunnskap-prove-tegning-flat.gif');
});

test('utkast er merket for eieren, og øvelsen og kildene har egne sider', async ({ page }) => {
  await page.goto('/#/leksjon/prove-utkast');
  await expect(page.getByText(/utkast/i).first()).toBeVisible();
  await page.goto('/#/side/prove-kilder');
  await expect(page.getByRole('link', { name: 'Eksempel' })).toHaveAttribute('href', 'https://example.invalid/kilde');
});

test('storskjerm viser leksjonen som lysbilder uten å rulle, og blar med piltastene', async ({ page, isMobile }) => {
  test.skip(isMobile, 'storskjerm er for PC og projektor');
  for (const size of [{ width: 1920, height: 1080 }, { width: 1024, height: 768 }]) {
    await page.setViewportSize(size);
    await page.goto('about:blank');
    await page.goto('/#/leksjon/prove-a');
    await page.getByRole('button', { name: /Storskjerm/ }).click();
    await expect(page.locator('body')).toHaveClass(/kn-big/);
    await expect(page.locator('.kn-slide-title')).toHaveText('Leksjon A');
    const fits = () => page.evaluate(() => document.scrollingElement.scrollHeight <= innerHeight && [...document.querySelectorAll('.kn-slide-body, .fig-caption')].every((b) => b.scrollHeight <= b.clientHeight + 1));
    expect(await fits()).toBe(true);
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('.fig-caption')).toContainText('1/2');
    expect(await fits()).toBe(true);
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('.fig-caption')).toContainText('2/2');
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('.kn-question')).toHaveText('Hva kommer først?');
    await expect(page.locator('.kn-answer')).toBeHidden();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('.kn-answer')).toHaveText('Boksen.');
    expect(await fits()).toBe(true);
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('.kn-slide-title')).toHaveText('Leksjon B');
    await page.keyboard.press('Escape');
    await expect(page.locator('body')).not.toHaveClass(/kn-big/);
    await expect(page.getByRole('heading', { name: 'Leksjon B' })).toBeVisible();
  }
});

test('eksempeldagen viser varselet, så sporene på kart og som høyde over tid', async ({ page }) => {
  // Været er oppdiktet: termikk og målinger for prøvestasjonen
  await page.route('**/vaeret/api/v1/stations/prove-stasjon/thermal*', (r) => r.fulfill({ json: { elevation_m: 500, hours: [10, 11, 12, 13, 14].map((h) => ({ valid: `2025-06-15T${String(h - 2).padStart(2, '0')}:00:00Z`, wind_ms: 3, dir_deg: 200, top_m: 1500, base_m: 1700, cu: true, wstar_ms: 1.8, cape_jkg: 50 })) } }));
  await page.route('**/vaeret/api/v1/stations/prove-stasjon/hours*', (r) => r.fulfill({ json: [] }));
  await page.goto('/#/ovelse/prove-dag');
  await expect(page.getByRole('heading', { name: 'Eksempeldager' })).toBeVisible();
  await page.getByRole('link', { name: /Prøvetur langs dalen/ }).click();
  await expect(page.getByRole('heading', { name: 'Prøvetur langs dalen' })).toBeVisible();
  await expect(page.locator('.kn-table')).toContainText('1500 moh.');
  await page.getByRole('button', { name: 'Vis hvordan det ble' }).click();
  await expect(page.locator('.kn-map .kn-trk')).toHaveCount(2);
  await expect(page.locator('.kn-baro .kn-fc-top')).toHaveCount(1);
  await expect(page.locator('.kn-legend')).toContainText('Pilot 2');
  const slider = page.locator('.kn-time');
  const max = Number(await slider.getAttribute('max')), min = Number(await slider.getAttribute('min'));
  await slider.evaluate((e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, String(Math.round((min + max) / 2)));
  await expect(page.locator('.kn-now').first()).toContainText('moh.');
  await expect(page.getByText('Pilotene fløy langs dalen.')).toBeVisible();
});

test('en eldre eksempeldag uten stasjon sier at varselet mangler, og viser sporene', async ({ page }) => {
  let wx = 0;
  await page.route('**/vaeret/api/v1/stations/**', (r) => { wx++; return r.fulfill({ status: 404, json: {} }); });
  await page.goto('/#/ovelse/prove-dag?dag=prove-gammel-dag');
  await expect(page.getByText('Det finnes ikke lagret varsel eller målinger fra denne dagen.')).toBeVisible();
  await page.getByRole('button', { name: 'Vis hvordan det ble' }).click();
  await expect(page.locator('.kn-map .kn-trk')).toHaveCount(1);
  await expect(page.getByText('Stasjonen har ingen målinger')).toHaveCount(0);
  await expect(page.getByText('Bare sporene.')).toBeVisible();
  expect(wx).toBe(0);
});

// Codex F06: en gammel redigering etter sletting skal gi konflikt, ikke vekke tingen til live
test('Innhold: en gammel redigering av noe som er slettet, lagres bare når eieren ber om det', async ({ page, request, baseURL }) => {
  const headers = { Origin: baseURL };
  const put = await request.put(`${baseURL}/api/admin/items/page/prove-slettes`, { data: { published: true, body: { title: 'Slettes', text: ['a'] } }, headers });
  expect(put.ok()).toBeTruthy();
  await page.goto('/#/innhold');
  await page.locator('select').first().selectOption('page');
  await page.locator('.kn-item', { hasText: 'prove-slettes' }).click();
  await expect(page.getByText(/^Versjon \d+\./)).toBeVisible();
  // Slettes et annet sted mens redigeringen står åpen
  expect((await request.delete(`${baseURL}/api/admin/items/page/prove-slettes`, { headers })).ok()).toBeTruthy();
  await page.getByRole('button', { name: 'Lagre som ny versjon' }).click();
  await expect(page.getByText(/Dette er slettet/)).toBeVisible();
  expect((await request.get(`${baseURL}/api/v1/pages/prove-slettes`)).status()).toBe(404);
  await page.getByRole('button', { name: 'Legg inn igjen' }).click();
  await expect(page.getByText(/Lagt inn igjen som versjon/)).toBeVisible();
});

test('når Konto ikke svarer, sier siden det og kan prøve igjen', async ({ page }) => {
  let down = true;
  await page.route('**/api/me', (r) => (down ? r.fulfill({ status: 503, json: { code: 'access_unavailable' } }) : r.fallback()));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Får ikke sjekket innloggingen akkurat nå' })).toBeVisible();
  await expect(page.getByText('Kontoen svarer ikke. Prøv igjen om litt.')).toBeVisible();
  down = false;
  await page.getByRole('button', { name: 'Prøv igjen' }).click();
  await expect(page.getByRole('heading', { name: 'Kunnskap' })).toBeVisible();
});
