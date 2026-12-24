// Controlla le regole di classificazione: node test.mjs
import assert from 'node:assert';
import fs from 'node:fs';

const html = fs.readFileSync(new URL('index.html', import.meta.url), 'utf8');
const rules = html.slice(html.indexOf('const escapeHtml'), html.indexOf('function popupContent'));
const LANGS = new Function(html.slice(html.indexOf('const LANGS'), html.indexOf('// Lingua scelta')) + 'return LANGS;')();
const { HGV_KEY, classify, tagAdvice, signsFor } = new Function('lang', rules + 'return { HGV_KEY, classify, tagAdvice, signsFor };')(LANGS.it);
const found = t => Object.keys(t).filter(k => HGV_KEY.test(k));

for (const [tags, kind] of [
    [{}, 'missing'],
    [{ goods: 'no' }, 'missing'],
    [{ 'hgv:source': 'sign' }, 'missing'],
    [{ hgv: 'no' }, 'forbidden'],
    [{ 'maxweightrating:hgv': '3.5t' }, 'forbidden'],
    [{ 'maxweightrating:hgv': '3.5', hgv: 'destination' }, 'local'],
    [{ 'maxweightrating:hgv': '7.5' }, 'limits'],
    [{ 'maxweightrating:hgv': '3500 kg' }, 'forbidden'],
    [{ 'maxweightrating:hgv': '7000 lbs' }, 'forbidden'],
    [{ 'maxweightrating:hgv': '7500 kg' }, 'limits'],
    [{ maxweight: '3.5' }, 'limits'],
    [{ hgv: 'local;delivery' }, 'local'],
    [{ maxheight: '3', access: 'private' }, 'local'],
    [{ maxheight: '3', motor_vehicle: 'no' }, 'forbidden'],
    [{ maxheight: '3', motor_vehicle: 'no', hgv: 'yes' }, 'limits'],
    [{ hgv: 'yes', maxheight: 'default' }, 'allowed'],
    [{ hgv: 'designated' }, 'designated'],
    [{ 'hgv:backward': 'no' }, 'limits'],
    [{ 'hazmat:water': 'no' }, 'limits'],
    [{ maxheight: 'default' }, 'checked'],
    [{ maxheight: 'below_default' }, 'limits'],
    [{ 'maxweight:signed': 'no' }, 'checked'],
]) assert.equal(classify(tags, found(tags)), kind, JSON.stringify(tags));

const advice = t => tagAdvice(t, found(t)).length;
for (const t of [{ maxweight: '3,5' }, { maxweight: '3.5t' }, { 'maxweight:hgv': '5' }, { 'hgv:conditional': 'no @ (weight>7.5)' }]) assert.equal(advice(t), 1, JSON.stringify(t));
for (const t of [{ maxweight: '3.5' }, { maxweight: '5 t' }, { maxheight: `6'7"` }, { maxheight: 'default' }, { 'maxweightrating:hgv': '7.5' }]) assert.equal(advice(t), 0, JSON.stringify(t));

// L'avviso parla di metri e piedi per le misure, di tonnellate per i pesi
for (const [k, v, text] of [['maxlength', '33 ft', 'badSize'], ['maxheight', '3 t', 'badSize'], ['maxaxleload', '5t', 'badWeight'], ['maxweightrating:hgv', '7,5', 'badWeight']]) {
    assert.deepEqual(tagAdvice({ [k]: v }, [k]), [LANGS.it[text].replace('{key}', k)]);
}
assert.equal(advice({ maxlength: `33'0"` }), 0);

assert.match(signsFor({ maxheight: '3.8 m' }), />3<.*>,8<.*>m</);
for (const [tags, text] of [[{ maxheight: `12'1"` }, `>12'1"<`], [{ maxlength: '33 ft' }, `>33'<`], [{ maxweight: '10 st' }, '>st<'], [{ 'maxweightrating:hgv': '7500 kg' }, '>7500kg<'], [{ maxweight: '7.5 st' }, '>.5<']]) {
    assert.ok(signsFor(tags).includes(text), JSON.stringify(tags));
}
assert.match(signsFor({ maxheight: `12'1"` }), /aria-label="maxheight 12&#39;1&#34;"/);
for (const v of ['<b>', '3 t', 'default', `12'1"<b>`]) assert.equal(signsFor({ maxheight: v }), '');
assert.match(signsFor({ hgv: 'local;delivery' }), /traffico.*scarico/);
assert.equal(signsFor({ hgv: 'yes' }), '');

// Ogni lingua ha gli stessi testi, e la pagina non chiede chiavi che non esistono
const keys = (o, p = '') => Object.entries(o).flatMap(([k, v]) => typeof v === 'object' && !Array.isArray(v) ? keys(v, `${p}${k}.`) : v ? [p + k] : []);
for (const l of Object.values(LANGS)) assert.deepEqual(keys(l), keys(LANGS.it));
for (const [, key] of html.matchAll(/data-i18n(?:-label)?="([^"]+)"/g)) assert.ok(keys(LANGS.it).includes(key), key);
for (const [, key] of html.matchAll(/\blang\.(\w+)/g)) assert.ok(key in LANGS.it, key);
console.log('ok');
