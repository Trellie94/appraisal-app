// Checks the engine against the 1 Deburgh Road reference report. Run: npm test
const assert = require('assert');
const E = require('../src/engine.js'), S = require('../src/samples.js');
const a = require('../server/deburgh.js').deburgh(), C = E.compute(a), r = Math.round;
const L = Object.values(C.loans)[0];
const exact = { gdv: [C.gdv, 4479740], salesFees: [C.salesFees, 89595], construction: [C.construction, 1276000],
  buildCost: [C.buildCost, 1403600], profFees: [C.profFees, 105000], otherCosts: [C.otherCosts, 316000],
  land: [C.land.total, 1564500], netLoan: [L.net, 2687844], equity: [C.equityRequired, 701256] };
for (const [k, [got, want]] of Object.entries(exact)) assert.strictEqual(r(got), want, k);
// Interest uses a calibrated S-curve: within 0.5% of the reference figure
assert.ok(Math.abs(L.interest - 226245) / 226245 < 0.005, 'interest ' + r(L.interest));
assert.ok(Math.abs(C.profit - 701948) < 1500, 'profit ' + r(C.profit));
// Land + development cost sizing
a.funding.loans[0].basis = 'split'; a.funding.loans[0].landPct = 70; a.funding.loans[0].devPct = 100;
assert.strictEqual(r(Object.values(E.compute(a).loans)[0].net), 2919750, 'split sizing');
// South African transfer duty: SARS scale from 1 April 2025 (band edges match the fixed amounts in the SARS table)
const td = v => r(E.transferDutyZA(v));
for (const [price, want] of [[0, 0], [1210000, 0], [1210001, 0], [1500000, 8700], [1663800, 13614], [2329300, 53544], [2994800, 106784],
  [5000000, 327356], [13310000, 1241456], [20000000, 2111156]]) assert.strictEqual(td(price), want, 'transfer duty on ' + price);
const b = S.blank('t'); b.land.price = 5000000;
assert.strictEqual(r(E.compute(b).land.duty), 327356, 'new appraisals use the SA scale');
b.land.dutyMode = 'vat'; assert.strictEqual(E.compute(b).land.duty, 0, 'VAT vendor: no duty');
b.land.dutyMode = 'manual'; b.land.dutyPct = 2; assert.strictEqual(r(E.compute(b).land.duty), 100000, 'manual %');
delete b.land.dutyMode; assert.strictEqual(r(E.compute(b).land.duty), 100000, 'older appraisals stay on manual %');
console.log('engine tests passed');
