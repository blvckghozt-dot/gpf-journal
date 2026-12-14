// node scripts/test-promo.mjs : when the promo post runs, and the order of posts. No network.
import assert from 'node:assert/strict';
import { skipReason, nextPost } from './post-promo-fb.mjs';
import { POSTS, postText } from '../promos/posts.mjs';
const now = Date.parse('2026-12-12T03:05:00Z'), same = { at: '2026-12-12T03:02:00Z', status: 'same', date: '2569-12-08' };
const ok = { runs: [same], navPosted: { '2569-12-08': {} }, promoPosted: {}, now };
assert.equal(skipReason(ok), '');
for (const [k, v] of [['runs', []], ['runs', [{ ...same, status: 'new' }]], ['runs', [same, { ...same, at: '2026-12-12T01:00:00Z', status: 'new' }]], ['runs', [{ ...same, at: '2026-12-11T03:02:00Z' }]], ['navPosted', {}], ['promoPosted', { '2026-12-12': { post: 'switch' } }], ['now', Date.parse('2026-12-12T16:30:00Z')]]) assert.notEqual(skipReason({ ...ok, [k]: v }), '', k + JSON.stringify(v));
const posted = {}, seq = []; for (let i = 0; i < POSTS.length * 2; i++) { const p = nextPost(posted); seq.push(p.id); posted[`2027-01-${String(i + 1).padStart(2, '0')}`] = { post: p.id }; }
assert.deepEqual(seq, [...POSTS, ...POSTS].map(p => p.id));
const sim = POSTS.find(p => p.id === 'sim');
assert.match(postText(sim, Date.parse('2026-12-31T23:59:00+07:00')), /ฟรีถึง 31 ธ\.ค\./); assert.doesNotMatch(postText(sim, Date.parse('2027-01-01T00:00:00+07:00')), /ฟรีถึง/);
console.log('ผ่านทุกข้อ');
