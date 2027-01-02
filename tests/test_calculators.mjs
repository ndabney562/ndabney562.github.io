import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = path.resolve(import.meta.dirname, "..");

function readPage(rel) {
  return fs.readFileSync(path.join(ROOT, rel, "index.html"), "utf8");
}

function countCanonical(html) {
  return (html.match(/<link\s+rel=["']canonical["']/gi) || []).length;
}

const failures = [];
function test(name, fn) {
  try {
    fn();
    console.log(`PASS: ${name}`);
  } catch (err) {
    failures.push({ name, err });
    console.error(`FAIL: ${name}\n  ${err.message}`);
  }
}

// 1. seller-1099k-tax-calculator-2027
test("seller-1099k-tax-calculator-2027", () => {
  const html = readPage("seller-1099k-tax-calculator-2027");
  assert.equal(countCanonical(html), 1, "expected exactly 1 canonical link");
  assert.ok(
    html.includes('<link rel="canonical" href="https://ndabney562.github.io/seller-1099k-tax-calculator-2027/">'),
    "missing seller-1099k canonical URL"
  );
  // Preserve PR #34 direct Gumroad CTAs
  assert.ok(html.includes("https://grumpster21.gumroad.com/l/seller-1099k-tax-workbook-2027"), "missing workbook Gumroad CTA");
  assert.ok(html.includes("https://grumpster21.gumroad.com/l/seller-1099k-checklist-2027"), "missing checklist Gumroad CTA");
  // IRS IR-2026-155 (Dec 28, 2026): 76.5 cents for 2027
  assert.match(html, /id="rate2027"[^>]*value="76\.5"/, "2027 mileage rate must be the IRS 76.5 cents");
  assert.ok(!html.includes("not yet announced"), "stale 2027 mileage placeholder");
  assert.ok(html.includes("no standard deduction"), "tax estimate must state what it leaves out");
  assert.ok(html.includes("Wages from a job are not counted either"), "tax estimate must say wages are not counted");
  assert.ok(html.includes("Social Security wages plus 92.35% of this profit"), "wage-base note must use net SE earnings, not profit");
  assert.ok(html.includes("$1,000+: check if 1040-ES payments apply") && !html.includes("1040-ES Required"), "1040-ES text must not state a requirement");
  assert.ok(html.includes("5-Tab Excel Workbook"), "must preserve 5-Tab Excel Workbook copy");
  assert.ok(html.includes("2027 IRS Mileage Rate (cents/mi, IRS IR-2026-155)"), "rate2027 must cite the IRS 2027 notice");
  assert.ok(html.includes("Line 4c") || html.includes("92.35%"), "note must mention statutory SE floor basis");
  const noteMatch = html.match(/<div class="note">([\s\S]*?)<\/div>/);
  assert.ok(noteMatch, "tax disclaimer note must exist");
  assert.ok(noteMatch[1].includes("192,300") && noteMatch[1].includes("184,500") && noteMatch[1].includes("0.9%"), "tax note must document 2026/2027 OASDI caps and Addl Medicare");
  assert.ok(html.includes('id="taxYear"'), "must include taxYear selector");
  assert.ok(html.includes("required to issue Form 1099-K") && html.includes("$20,000 AND 200 transactions") && html.includes("P.L. 119-21") && html.includes("below those thresholds"), "must describe federal 1099-K filing requirement and voluntary issuance");
  assert.ok(html.includes("MA ($600)") && html.includes("NJ ($1,000)") && html.includes("VT ($2,000)") && html.includes("MD ($2,000"), "must include lower state 1099-K thresholds");
  assert.ok(html.includes("February 1, 2027") && html.includes("90%") && html.includes("110%") && html.includes("$75,000 if married filing separately"), "must include Form 1040-ES safe harbor (incl. $75,000 MFS) and Feb 1 exception");
  assert.ok(html.includes("utm_source=ghpages&amp;utm_medium=calc&amp;utm_campaign=seller_1099k_2027"), "must include UTM params on 1099-K Gumroad CTAs");
  assert.ok(html.includes("not affiliated with the IRS, Etsy, or eBay"), "must include non-affiliation trust line");

  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch, "inline script must exist");

  function runCalc(inputs) {
    const values = {
      taxYear: "2026",
      gross: 0, fees: 0, refunds: 0, salestax: 0, cogs: 0,
      milesH1: 0, milesH2: 0, miles2027: 0, rate2027: 76.5, bracket: 22,
      ...inputs,
    };
    const out = {};
    const document = {
      getElementById(id) {
        if (id in values) return { value: String(values[id]) };
        if (!out[id]) out[id] = { textContent: "", innerHTML: "", hidden: false };
        return out[id];
      },
      querySelectorAll() { return []; },
    };
    vm.runInNewContext(scriptMatch[1], { document, Date, Math, Number, parseFloat });
    return {
      net: out.outNet.textContent,
      mileage: out.outMileage.textContent,
      tax: out.outTax.textContent,
      quarterly: out.outQuarterly.textContent,
      quarterlyLabel: out.outQuarterlyLabel ? out.outQuarterlyLabel.textContent : "",
      oasdiNote: out.activeOasdiNote ? out.activeOasdiNote.textContent : "",
    };
  }

  assert.deepEqual(runCalc({}), { net: "$0", mileage: "$0", tax: "$0", quarterly: "$0", quarterlyLabel: "Est. 2026 Quarterly (1/4 Tax)", oasdiNote: "$184,500 for 2026" });
  // Cross-year mileage isolation: 2026 ignores miles2027; 2027 ignores milesH1/milesH2
  assert.deepEqual(
    runCalc({ taxYear: "2026", gross: 48000, fees: 5800, refunds: 1900, salestax: 2600, cogs: 16500, milesH1: 650, milesH2: 850, miles2027: 1000, bracket: 22 }),
    { net: "$20,083", mileage: "$1,117", tax: "$6,944", quarterly: "$1,736", quarterlyLabel: "Est. 2026 Quarterly (1/4 Tax)", oasdiNote: "$184,500 for 2026" }
  );
  assert.deepEqual(
    runCalc({ taxYear: "2027", gross: 48000, fees: 5800, refunds: 1900, salestax: 2600, cogs: 16500, milesH1: 650, milesH2: 850, miles2027: 1000, rate2027: 76.5, bracket: 22 }),
    { net: "$20,435", mileage: "$765", tax: "$7,065", quarterly: "$1,766", quarterlyLabel: "Est. 2027 Quarterly 1040-ES", oasdiNote: "$192,300 for 2027" }
  );
  // Schedule SE Line 4c floor: net * 0.9235 < 400 -> $0 SE tax
  assert.equal(runCalc({ gross: 399, bracket: 10 }).tax, "$40");
  assert.equal(runCalc({ gross: 400, bracket: 10 }).tax, "$40");
  assert.equal(runCalc({ gross: 433, bracket: 10 }).tax, "$43");
  assert.equal(runCalc({ gross: 434, bracket: 10 }).tax, "$102");
  // OASDI cap & Addl Medicare: 2026 ($184,500 cap) vs 2027 ($192,300 cap)
  assert.deepEqual(runCalc({ taxYear: "2026", gross: 210000, bracket: 32 }), { net: "$210,000", mileage: "$0", tax: "$91,142", quarterly: "$22,785", quarterlyLabel: "Est. 2026 Quarterly (1/4 Tax)", oasdiNote: "$184,500 for 2026" });
  assert.deepEqual(runCalc({ taxYear: "2027", gross: 210000, bracket: 32 }), { net: "$210,000", mileage: "$0", tax: "$91,954", quarterly: "$22,989", quarterlyLabel: "Est. 2027 Quarterly 1040-ES", oasdiNote: "$192,300 for 2027" });
  assert.deepEqual(runCalc({ taxYear: "2027", gross: 300000, bracket: 32 }), { net: "$300,000", mileage: "$0", tax: "$123,472", quarterly: "$30,868", quarterlyLabel: "Est. 2027 Quarterly 1040-ES", oasdiNote: "$192,300 for 2027" });
  assert.deepEqual(runCalc({ taxYear: "2027", gross: 500000, bracket: 32 }), { net: "$500,000", mileage: "$0", tax: "$193,634", quarterly: "$48,408", quarterlyLabel: "Est. 2027 Quarterly 1040-ES", oasdiNote: "$192,300 for 2027" });
  assert.deepEqual(runCalc({ taxYear: "2027", gross: 1000000, bracket: 32 }), { net: "$1,000,000", mileage: "$0", tax: "$369,038", quarterly: "$92,259", quarterlyLabel: "Est. 2027 Quarterly 1040-ES", oasdiNote: "$192,300 for 2027" });
});

// 2. freelancer-1099nec-2027-calculator
test("freelancer-1099nec-2027-calculator", () => {
  const html = readPage("freelancer-1099nec-2027-calculator");
  assert.equal(countCanonical(html), 1, "expected exactly 1 canonical link");
  assert.ok(
    html.includes('<link rel="canonical" href="https://ndabney562.github.io/freelancer-1099nec-2027-calculator/">'),
    "missing freelancer canonical URL"
  );
  assert.ok(html.includes('id="qtr">$6,051<'), "static fallback must be $6,051");

  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch, "inline script must exist");

  function runCalc(inc, exp, rate) {
    const values = { inc, exp, rate };
    const out = {};
    const document = {
      getElementById(id) {
        if (id in values) return { value: String(values[id]) };
        if (!out[id]) out[id] = { textContent: "" };
        return out[id];
      },
    };
    vm.runInNewContext(scriptMatch[1], { document, Math, Number });
    return { net: out.net.textContent, se: out.se.textContent, qtr: out.qtr.textContent };
  }

  assert.deepEqual(runCalc(399, 0, 12), { net: "$399", se: "$0", qtr: "$12" });
  assert.deepEqual(runCalc(400, 0, 12), { net: "$400", se: "$0", qtr: "$12" });
  assert.deepEqual(runCalc(434, 0, 12), { net: "$434", se: "$61", qtr: "$27" });
  assert.deepEqual(runCalc(85000, 15000, 22), { net: "$70,000", se: "$9,891", qtr: "$6,051" });
  assert.deepEqual(runCalc(210000, 0, 32), { net: "$210,000", se: "$29,469", qtr: "$22,989" });
  assert.deepEqual(runCalc(250000, 0, 32), { net: "$250,000", se: "$30,818", qtr: "$26,483" });
  assert.deepEqual(runCalc(500000, 0, 35), { net: "$500,000", se: "$39,592", qtr: "$52,019" });
  assert.deepEqual(runCalc(1000000, 0, 37), { net: "$1,000,000", se: "$57,138", qtr: "$104,443" });
});

// 2b. freelancer page: January 15 federal safe harbor (tax year 2026)
test("freelancer-safe-harbor", () => {
  const html = readPage("freelancer-1099nec-2027-calculator");
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  for (const id of ["sh-current", "sh-prior", "sh-highagi", "sh-paid"]) {
    assert.ok(html.includes(`id="${id}"`), `missing input ${id}`);
    assert.ok(html.includes(`<label for="${id}">`), `missing label for ${id}`);
  }

  const els = {};
  const document = {
    getElementById(id) {
      return (els[id] ??= { value: "", checked: false, textContent: "" });
    },
  };
  const ctx = { document, Math, Number, String };
  vm.runInNewContext(script, ctx);
  assert.equal(els["sh-result"].textContent, "\u2014", "blank form shows no amount");

  function run(current, prior, paid, high = false) {
    document.getElementById("sh-current").value = current;
    document.getElementById("sh-prior").value = prior;
    document.getElementById("sh-paid").value = paid;
    document.getElementById("sh-highagi").checked = high;
    ctx.calcSafeHarbor();
    return [els["sh-result"].textContent, els["sh-note"].textContent];
  }
  function check(args, amount, notePattern) {
    const [result, note] = run(...args);
    assert.equal(result, amount, `amount for ${JSON.stringify(args)}`);
    assert.match(note, notePattern, `note for ${JSON.stringify(args)}`);
  }

  check(["20000", "15000", "10000"], "$5,000", /^The 100% of 2025 tax/);
  check(["20000", "15000", "10000", true], "$6,500", /^The 110% of 2025 tax/);
  check(["20000", "30000", "10000"], "$8,000", /^The 90% of 2026 tax.*smaller than 100%/);
  check(["20000", "", "10000"], "$8,000", /2025 tax is blank/);
  check(["20000", "", "10000", true], "$8,000", /2025 tax is blank/);
  check(["20000", "0", "0"], "$0", /^The 100% of 2025 tax rule \(\$0\)/);
  check(["20000", "15000", ""], "$15,000", /100% of 2025/);
  check(["20000", "15000", "15000"], "$0", /already reach/);
  check(["20000", "15000", "99000"], "$0", /already reach/);
  check(["10000", "9000", "0"], "$9,000", /are equal/);
  check(["0", "15000", "0"], "$0", /90% of 2026/);
  check(["1000.60", "", "0"], "$901", /90%/);
  check(["-500", "", "-100"], "$0", /90%/);
  check(["2000000", "1000000", "250000", true], "$850,000", /110%/);
  check(["", "15000", "0"], "\u2014", /Enter your expected 2026 tax/);
});

// 3. dotdue-usdot-calculator
test("dotdue-usdot-calculator", () => {
  const html = readPage("dotdue-usdot-calculator");
  assert.equal(countCanonical(html), 1, "expected exactly 1 canonical link");

  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch, "inline script must exist");
  const body = scriptMatch[1].replace(/\(function init\(\)[\s\S]*$/, "return { computeDeadlines, yyyymmdd };");

  function runCompute(inputs, refIso) {
    const els = {
      usdot: { value: inputs.usdot ?? "394810" },
      firstUseMonth: { value: String(inputs.firstUseMonth ?? 7) },
      iftaToggle: { checked: inputs.ifta ?? true },
      lastInsp: { value: inputs.lastInsp ?? "" },
      medExp: { value: inputs.medExp ?? "" },
      results: { innerHTML: "" },
    };
    const document = { getElementById: (id) => els[id] };
    const { computeDeadlines, yyyymmdd } = vm.runInNewContext(`(function(document){${body}})`, {
      Date, Math, Number, String,
    })(document);
    return computeDeadlines(refIso ? new Date(refIso) : undefined).map((x) => ({
      id: x.id,
      due: yyyymmdd(x.due),
      summary: x.summary,
      penalty: x.penalty,
      url: x.url,
    }));
  }

  const d2030 = runCompute({ firstUseMonth: 7 }, "2030-07-15T00:00:00Z");
  assert.equal(d2030.find((x) => x.id.startsWith("form2290-")).due, "20300903");

  const dYearBoundary = runCompute({ firstUseMonth: 11 }, "2028-01-02T00:00:00Z");
  assert.equal(dYearBoundary.find((x) => x.id.startsWith("form2290-")).due, "20280103");

  const dMemDay = runCompute({ firstUseMonth: 4 }, "2027-05-01T00:00:00Z");
  assert.equal(dMemDay.find((x) => x.id.startsWith("form2290-")).due, "20270601");

  const dLeap = runCompute({ lastInsp: "2024-02-29" }, "2024-06-01T00:00:00Z");
  assert.equal(dLeap.find((x) => x.id === "dot-inspection").due, "20250228");

  const mcs = dLeap.find((x) => x.id.startsWith("mcs150-"));
  assert.ok(mcs.summary.includes("Motus"), "MCS-150 summary must mention Motus");
  assert.ok(mcs.penalty.includes("temporarily suspended"), "MCS-150 penalty must mention temporarily suspended");
  assert.ok(mcs.url.includes("temporary-suspension-biennial-update-requirement"));
});

// 4. owner-operator-2027-calculator
test("owner-operator-2027-calculator", () => {
  const html = readPage("owner-operator-2027-calculator");
  assert.equal(countCanonical(html), 1, "expected exactly 1 canonical link");
  assert.ok(html.includes("temporary-suspension-biennial-update-requirement"), "must link FMCSA Motus notice");

  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch, "inline script must exist");

  function runMcs(usdot) {
    const els = {
      zone: { value: "80" }, fullDays: { value: "210" }, partialDays: { value: "70" }, taxRate: { value: "30" },
      entityType: { value: "carrier" }, powerUnits: { value: "1" }, usdot: { value: usdot },
      pdGross: { textContent: "" }, pdDed: { textContent: "" }, pdSave: { textContent: "" },
      ucr2027: { textContent: "" }, ucr2026: { textContent: "" }, ucrDiff: { textContent: "" },
      mcsMonth: { textContent: "" }, mcsYear: { textContent: "" },
    };
    const document = { getElementById: (id) => els[id], querySelectorAll: () => [] };
    vm.runInNewContext(scriptMatch[1], { document, Math, Number, parseFloat, parseInt });
    return { month: els.mcsMonth.textContent, year: els.mcsYear.textContent };
  }

  assert.deepEqual(runMcs("5"), { month: "Enter 2+ digits", year: "—" });
  assert.deepEqual(runMcs("3456712"), { month: "February", year: "Odd Years (2027, 2029)" });
  assert.deepEqual(runMcs("123420"), { month: "October", year: "Even Years (2028, 2030)" });
});

// 5. nclex-2027-study-calculator
test("nclex-2027-study-calculator", () => {
  const html = readPage("nclex-2027-study-calculator");
  assert.equal(countCanonical(html), 1, "expected exactly 1 canonical link");
  assert.ok(!html.includes("Map your daily NGN case studies"), "must drop unimplemented meta claim");
  assert.ok(html.includes("$350 USD") && html.includes("$570 CAD") && html.includes("February 1, 2027"), "must include Feb 1, 2027 fee hike alert");
  assert.ok(html.includes("85–150 items") && html.includes("5 hours") && html.includes("0.00-logit"), "must include official NCLEX-RN exam specs");
  assert.ok(html.includes("https://www.nclex.com/test-plans.page") && html.includes("https://www.nclex.com/fees-payment.page"), "must link official NCSBN sources");
  assert.ok(html.includes("utm_campaign=nclex_2027&amp;utm_content=paid") && html.includes("utm_campaign=nclex_2027&amp;utm_content=free"), "must include split dual-CTA UTMs");
  for (const name of [
    "Management of Care",
    "Safety and Infection Prevention and Control",
    "Health Promotion and Maintenance",
    "Psychosocial Integrity",
    "Basic Care and Comfort",
    "Pharmacological and Parenteral Therapies",
    "Reduction of Risk Potential",
    "Physiological Adaptation",
  ]) {
    assert.ok(html.includes(name), `missing Client Needs category: ${name}`);
  }

  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
  const body = scriptMatch[1].replace(/\['hours','weeks','days'[\s\S]*$/, "return { SECTIONS, update };");

  function run(hours, weeks, days, qbank = 2000) {
    const els = {
      hours: { value: String(hours) },
      weeks: { value: String(weeks) },
      days: { value: String(days) },
      qbank: { value: String(qbank) },
      wkHrs: { textContent: "" },
      dayHrs: { textContent: "" },
      qDay: { textContent: "" },
      pace: { textContent: "" },
      breakdown: { innerHTML: "" },
    };
    const document = { getElementById: (id) => els[id] };
    const { SECTIONS, update } = vm.runInNewContext(`(function(document){${body}})`, { Math, Number, String })(document);
    update();
    return { SECTIONS, wkHrs: els.wkHrs.textContent, dayHrs: els.dayHrs.textContent, qDay: els.qDay.textContent, pace: els.pace.textContent };
  }

  const r1 = run(180, 8, 6);
  assert.equal(r1.SECTIONS.length, 8);
  assert.equal(Math.round(r1.SECTIONS.reduce((a, [, w]) => a + w, 0) * 100), 100);
  assert.equal(r1.wkHrs, "22.5h");
  assert.equal(r1.qDay, "42 Qs");
  assert.equal(r1.pace, "Intensive");
  const rZero = run(0, 0, 0, 0);
  assert.equal(rZero.wkHrs, "20.0h");
  assert.equal(rZero.dayHrs, "20.0h");
  assert.equal(rZero.qDay, "100 Qs");
  const rBlank = run("  ", "", "", "");
  assert.equal(rBlank.wkHrs, "22.5h");
  assert.equal(run(1200, 2, 7).pace, "Impossible (>24h/day)");
  const rClamp = run(5000, 100, 7, 50000);
  assert.equal(rClamp.wkHrs, "23.1h");
  assert.equal(rClamp.qDay, "28 Qs");
  assert.equal(run(180, 52, 7, 2000).qDay, "6 Qs", "must round up daily Q-bank target so candidates reach goal");
});

// 6. security-plus-sy0-801-cutoff-calculator
test("security-plus-sy0-801-cutoff-calculator", () => {
  const html = readPage("security-plus-sy0-801-cutoff-calculator");
  assert.equal(countCanonical(html), 1, "expected exactly 1 canonical link");
  assert.ok(
    html.includes('<link rel="canonical" href="https://ndabney562.github.io/security-plus-sy0-801-cutoff-calculator/">'),
    "missing security-plus canonical URL"
  );
  assert.ok(!html.includes("334 to 106"), "must remove unverified acronym claim");
  assert.ok(html.includes("Threats, Vulnerabilities, and Mitigations"), "must include V7 Domain 2.0 footnote");
  assert.ok(html.includes("90 questions") && html.includes("90 minutes") && html.includes("750"), "must include official Security+ exam specs");
  assert.ok(html.includes("https://www.comptia.org/en-us/certifications/security/v7/") && html.includes("https://www.comptia.org/en-us/certifications/security/v8/"), "must link official CompTIA sources");
  assert.ok(html.includes("utm_campaign=security_plus_2027&amp;utm_content=paid") && html.includes("utm_campaign=security_plus_2027&amp;utm_content=free"), "must include split dual-CTA UTMs");

  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>\s*<\/body>/);
  assert.ok(scriptMatch, "inline script must exist");
  assert.ok(scriptMatch[1].includes("calc();"), "must auto-run calc() on load");
  const body = scriptMatch[1] + "\nreturn { calc };";

  function run(cfg, refDate = new Date(2026, 11, 28, 17, 0, 0)) {
    const els = {
      lang: { value: cfg.lang ?? "en" },
      progress: { value: String(cfg.progress ?? 0) },
      hours: { value: String(cfg.hours ?? 10) },
      target: { value: cfg.target ?? "2027-04-15" },
      result: { style: { display: "" }, className: "" },
      verdict: { textContent: "" },
      detail: { textContent: "" },
    };
    const document = { getElementById: (id) => els[id] };
    const { calc } = vm.runInNewContext(`(function(document){${body}})`, { Date, Math, Number, String })(document);
    calc(refDate);
    return { verdict: els.verdict.textContent, detail: els.detail.textContent, cls: els.result.className };
  }

  assert.ok(!run({ lang: "en", progress: 30, hours: 10, target: "2026-12-28" }).verdict.includes("Past"));
  assert.ok(run({ lang: "en", progress: 30, hours: 10, target: "" }).verdict.includes("Enter a Target Exam Date"));
  assert.ok(run({ lang: "en", progress: 30, hours: 10, target: "not-a-date" }).verdict.includes("Enter a Target Exam Date"));
  assert.ok(run({ lang: "en", progress: 40, hours: 10, target: "2026-01-01" }).verdict.includes("Past"));
  assert.ok(run({ lang: "en", progress: 30, hours: 10, target: "2027-04-30" }).verdict.includes("Finish SY0-701"));
  assert.ok(run({ lang: "en", progress: 30, hours: 1, target: "2027-04-15" }).verdict.includes("Start Fresh on SY0-801"));
  assert.ok(run({ lang: "en", progress: 50, hours: 0, target: "2027-04-15" }).detail.includes("1 hrs/week"));
  assert.ok(run({ lang: "en", progress: 50, hours: 200, target: "2027-04-15" }).detail.includes("50 hrs/week"), "must clamp hours to 50");
  const sLowProgFast = run({ lang: "en", progress: 20, hours: 15, target: "2027-04-15" });
  assert.ok(sLowProgFast.verdict.includes("Start Fresh on SY0-801"));
  assert.ok(sLowProgFast.detail.includes("still mathematically feasible"), "must include nuance note for <30% fast-pace candidates");
  const sLowProgMissTarget = run({ lang: "en", progress: 20, hours: 10, target: "2027-01-15" }, new Date(2027, 0, 1, 12, 0, 0));
  assert.ok(sLowProgMissTarget.verdict.includes("Start Fresh on SY0-801"));
  assert.ok(sLowProgMissTarget.detail.includes("after your target date") && sLowProgMissTarget.detail.includes("increase weekly hours or shift your target date"), "must flag when SY0-701 alternative misses target exam date");
  const s9 = run({ lang: "en", progress: 100, hours: 10, target: "2027-06-01" });
  assert.ok(s9.verdict.includes("Start Fresh on SY0-801"));
  assert.ok(s9.detail.includes("~9 weeks"));
  assert.ok(run({ lang: "intl", progress: 0, hours: 10, target: "2027-07-02" }).verdict.includes("Translated Track"));
  assert.ok(run({ lang: "intl", progress: 0, hours: 3, target: "2027-06-01" }).verdict.includes("Misses Translated SY0-701 Buffer"));
  const sLate = run({ lang: "en", progress: 30, hours: 10, target: "2026-12-29" });
  assert.ok(sLate.detail.includes("after your target date"));
  assert.ok(sLate.cls.includes("warn"));
});

// 7. nextgen-ube-2027-study-calculator
test("nextgen-ube-2027-study-calculator", () => {
  const html = readPage("nextgen-ube-2027-study-calculator");
  assert.equal(countCanonical(html), 1, "expected exactly 1 canonical link");
  assert.ok(html.includes("NextGen UBE 2027 Study OS — Updating for v5"), "must preserve v5 CTA copy");
  assert.ok(html.includes("$149 technology fee"), "must list $149 tech fee");
  assert.ok(html.includes("system compatibility check"), "must list system compatibility check");
  assert.ok(html.includes("approximately equal numbers"), "must note equal standalone MCQ weighting");

  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>\s*<\/body>/);
  const body = scriptMatch[1].replace(/\[jurisdiction,[\s\S]*$/, "return { update };");

  function run(cfg, refIso = "2026-12-28T12:00:00Z") {
    const els = {
      jurisdiction: { value: cfg.jurisdiction ?? "j26" },
      examWindow: { value: cfg.examWindow ?? "2027-07-27" },
      customDateWrap: { style: { display: "" } },
      customDate: { value: cfg.customDate ?? "2027-07-27" },
      targetHours: { value: String(cfg.targetHours ?? 400) },
      weeklyHours: { value: String(cfg.weeklyHours ?? 40) },
      mcqPct: { value: String(cfg.mcqPct ?? 70) },
      iqsPct: { value: String(cfg.iqsPct ?? 70) },
      ptPct: { value: String(cfg.ptPct ?? 70) },
      legacyToggle: { checked: true },
      targetHoursVal: { textContent: "" },
      weeklyHoursVal: { textContent: "" },
      mcqPctVal: { textContent: "" },
      iqsPctVal: { textContent: "" },
      ptPctVal: { textContent: "" },
      weeksLeft: { textContent: "" },
      daysLeft: { textContent: "" },
      reqPace: { textContent: "" },
      weightedPct: { textContent: "" },
      cutoffDate: { textContent: "" },
      cohortStatus: { textContent: "" },
      scoreBand: { textContent: "" },
      cohortWarning: { style: { display: "" }, textContent: "" },
      statusPill: { className: "", textContent: "" },
      subjectTable: { innerHTML: "" },
      legacyNote: { style: { display: "" } },
    };
    const document = { getElementById: (id) => els[id] };
    const { update } = vm.runInNewContext(`(function(document){${body}})`, { Date, Math, Number, String, Boolean })(document);
    update(new Date(refIso));
    return {
      pillClass: els.statusPill.className,
      pillText: els.statusPill.textContent,
      warnDisplay: els.cohortWarning.style.display,
      warnText: els.cohortWarning.textContent,
      reqPace: els.reqPace.textContent,
      daysLeft: els.daysLeft.textContent,
    };
  }

  const u8 = run({ jurisdiction: "j28", examWindow: "2027-02-23", weeklyHours: 55, mcqPct: 75, iqsPct: 75, ptPct: 75 });
  assert.equal(u8.warnDisplay, "block");
  assert.ok(u8.warnText.includes("Legacy UBE"));
  assert.ok(u8.pillClass.includes("warn"));

  const u9 = run({ jurisdiction: "j26", examWindow: "custom", customDate: "2026-01-01" });
  assert.ok(u9.pillClass.includes("bad"));
  assert.ok(u9.pillText.includes("Past Exam Date"));
  assert.equal(u9.reqPace, "—");

  const uBlank = run({ jurisdiction: "j26", examWindow: "custom", customDate: "" });
  assert.equal(uBlank.reqPace, "");
  assert.equal(uBlank.daysLeft, "");

  const u2 = run({ jurisdiction: "j27", examWindow: "2027-07-27", weeklyHours: 20, mcqPct: 70, iqsPct: 70, ptPct: 70 });
  assert.equal(u2.warnDisplay, "none");
  assert.ok(u2.pillClass.includes("ok"));
});

// 8. cissp-2027-cutoff-calculator
test("cissp-2027-cutoff-calculator", () => {
  const html = readPage("cissp-2027-cutoff-calculator");
  assert.equal(countCanonical(html), 1, "expected exactly 1 canonical link");
  assert.ok(
    html.includes('<link rel="canonical" href="https://ndabney562.github.io/cissp-2027-cutoff-calculator/">'),
    "missing cissp canonical URL"
  );
  assert.ok(html.includes("@media (max-width: 480px)"), "missing 480px responsive CSS");
  assert.ok(html.includes('tabindex="0"') && html.includes('role="region"'), "missing keyboard-scrollable table region");
  assert.ok(html.includes("https://www.isc2.org/Insights/2026/11/cissp-exam-outline-update") && html.includes("https://www.isc2.org/certifications/cissp/cissp-certification-exam-outline"), "must link official ISC2 sources");
  assert.ok(html.includes("utm_campaign=cissp_2027&amp;utm_content=paid") && html.includes("utm_campaign=cissp_2027&amp;utm_content=free"), "must include split dual-CTA UTMs");

  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch, "inline script must exist");
  assert.ok(scriptMatch[1].includes("runCalc();"), "must auto-run runCalc() on load");

  function sumHrs(cells) {
    return cells.reduce((acc, c) => acc + parseInt(c.textContent, 10), 0);
  }

  function runCase(examDateVal, totalHrsVal, refDate = new Date(2027, 0, 1, 12, 0, 0)) {
    const rowCells = [
      { dataset: { w24: "0.16", w27: "0.136" }, textContent: "" },
      { dataset: { w24: "0.10", w27: "0.120" }, textContent: "" },
      { dataset: { w24: "0.13", w27: "0.128" }, textContent: "" },
      { dataset: { w24: "0.13", w27: "0.128" }, textContent: "" },
      { dataset: { w24: "0.13", w27: "0.136" }, textContent: "" },
      { dataset: { w24: "0.12", w27: "0.112" }, textContent: "" },
      { dataset: { w24: "0.13", w27: "0.128" }, textContent: "" },
      { dataset: { w24: "0.10", w27: "0.112" }, textContent: "" },
    ];
    const els = {
      examDate: { value: String(examDateVal) },
      totalHrs: { value: String(totalHrsVal) },
      result: { style: { display: "none" }, className: "card result" },
      verdict: { textContent: "" },
      detail: { textContent: "" },
    };
    const ctx = {
      document: {
        getElementById: (id) => els[id],
        querySelectorAll: (sel) => (sel === "#rows td[data-w27]" ? rowCells : []),
      },
      Date, Math, Number, String, Array,
      __refDate: refDate,
    };
    vm.runInNewContext(scriptMatch[1] + "\nrunCalc(__refDate);", ctx);
    return { els, rowCells };
  }

  const preCutoff = runCase("2027-04-14", 140);
  assert.equal(preCutoff.rowCells[0].textContent, "23 hrs");
  assert.equal(sumHrs(preCutoff.rowCells), 140, "2024 outline domain hours must sum exactly to 140");
  assert.ok(preCutoff.els.verdict.textContent.includes("Retake Crossover Warning"), "Mar 16–Apr 14 must trigger 30-day retake crossover warning");

  const safePreCutoff = runCase("2027-03-10", 140);
  assert.ok(!safePreCutoff.els.verdict.textContent.includes("Retake Crossover"), "dates before Mar 16 must not trigger retake crossover warning");

  const past = runCase("2026-12-01", 140);
  assert.ok(past.els.verdict.textContent.includes("Past"), "past exam date must trigger past-date warning");

  const onCutoff = runCase("2027-04-15", 140);
  assert.equal(onCutoff.rowCells[0].textContent, "19 hrs");
  assert.equal(onCutoff.rowCells[1].textContent, "17 hrs");
  assert.equal(sumHrs(onCutoff.rowCells), 140, "2027 outline domain hours must sum exactly to 140 (fixing 141h drift)");

  const zero = runCase("2027-04-15", 0);
  assert.equal(zero.rowCells[0].textContent, "5 hrs");
  assert.equal(zero.rowCells[1].textContent, "5 hrs");
  assert.equal(sumHrs(zero.rowCells), 40, "clamped min 40h must sum exactly to 40");
  assert.equal(sumHrs(runCase("2027-04-15", 900).rowCells), 400, "clamped max 400h must sum exactly to 400");
  assert.equal(runCase("2027-04-15", " ").rowCells[0].textContent, "19 hrs");
});

// 9. cpa-2027-study-calculator
test("cpa-2027-study-calculator", () => {
  const html = readPage("cpa-2027-study-calculator");
  assert.equal(countCanonical(html), 1, "expected exactly 1 canonical link");
  assert.ok(html.includes("Jan 1, 2027"), "must reference Jan 1, 2027 blueprints");
  assert.ok(html.includes("75 passing score"), "must note 75 passing score");
  assert.ok(html.includes("July 1–11, 2027") && html.includes("Oct 19, 2027") && html.includes("Dec 28, 2027"), "must include 2027 blackout and quarterly Core score releases");
  assert.ok(html.includes("cpa-exam-platform-transition-what-candidates-need-to-know") && html.includes("learn-what-is-tested-on-the-cpa-exam") && html.includes("learn-more-about-cpa-exam-scoring-and-pass-rates"), "must link official AICPA sources");
  assert.ok(html.includes("utm_campaign=cpa_2027&amp;utm_content=paid") && html.includes("utm_campaign=cpa_2027&amp;utm_content=free"), "must include split dual-CTA UTMs");

  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
  const body = scriptMatch[1].replace(/\['hours','weeks','days'\][\s\S]*$/, "return { DISCIPLINE_SPLITS, update };");

  function run(hours, weeks, days, discipline = "ISC") {
    const els = {
      hours: { value: String(hours) },
      weeks: { value: String(weeks) },
      days: { value: String(days) },
      discipline: { value: discipline },
      wkHrs: { textContent: "" },
      dayHrs: { textContent: "" },
      pace: { textContent: "" },
      breakdown: { innerHTML: "" },
    };
    const document = { getElementById: (id) => els[id] };
    const { DISCIPLINE_SPLITS, update } = vm.runInNewContext(`(function(document){${body}})`, { Math, Number, String })(document);
    update();
    return { DISCIPLINE_SPLITS, wkHrs: els.wkHrs.textContent, dayHrs: els.dayHrs.textContent, pace: els.pace.textContent, breakdown: els.breakdown.innerHTML };
  }

  const rDefault = run(400, 20, 6);
  assert.equal(rDefault.wkHrs, "20.0h");
  assert.equal(rDefault.pace, "Intensive");
  for (const key of ["ISC", "BAR", "TCP"]) {
    const total = Math.round(rDefault.DISCIPLINE_SPLITS[key].reduce((s, [, w]) => s + w, 0) * 100);
    assert.equal(total, 100, `CPA ${key} split must sum to 100%`);
  }
  assert.ok(run(400, 20, 6, "BAR").breakdown.includes("BAR (Business Analysis & Reporting — 43.9% pass)") && run(400, 20, 6, "BAR").breakdown.includes("(24%)"));
  assert.ok(run(400, 20, 6, "TCP").breakdown.includes("TCP (Tax Compliance & Planning — 79.8% pass)") && run(400, 20, 6, "TCP").breakdown.includes("(18%)"));
  assert.equal(run(0, 0, 0).wkHrs, "20.0h");
  assert.equal(run(0, 0, 0).dayHrs, "20.0h");
  assert.equal(run(1200, 2, 7).pace, "Impossible (>24h/day)");
  assert.equal(run(5000, 100, 7).wkHrs, "23.1h", "must clamp hours <= 1200 and weeks <= 52");
});

// 10. mcat-2027-study-calculator
test("mcat-2027-study-calculator", () => {
  const html = readPage("mcat-2027-study-calculator");
  assert.equal(countCanonical(html), 1, "expected exactly 1 canonical link");
  assert.ok(html.includes("https://grumpster21.gumroad.com/l/pkisnyi?utm_source=ghpages&amp;utm_medium=calc&amp;utm_campaign=mcat_2027"), "must include MCAT Planner Gumroad CTA with UTMs");
  assert.ok(html.includes("https://grumpster21.gumroad.com/l/ooacjd?utm_source=ghpages&amp;utm_medium=calc&amp;utm_campaign=mcat_2027"), "must include free Mistake Log Gumroad CTA with UTMs");
  assert.ok(!html.includes("bqhccj") && !html.includes("$18"), "must not reference undercut $18 bundle");
  assert.ok(!html.includes("AAMC full-length buffer"), "must remove outdated AAMC full-length buffer copy");
  const mcatNoteMatch = html.match(/<p class="note">([\s\S]*?)<\/p>/);
  assert.ok(mcatNoteMatch, "MCAT equal-weight scoring note must exist");
  assert.ok(mcatNoteMatch[1].includes("equal scoring weight") && mcatNoteMatch[1].includes("118–132") && mcatNoteMatch[1].includes("472–528"), "study-hour note must explain equal scoring weight and 118–132 / 472–528 ranges");
  assert.ok(html.includes("35 U.S.") && html.includes("230 Total Questions") && html.includes("60-day, 30-day"), "must include verified AAMC 2027 facts");
  assert.ok(html.includes("Notion&rsquo;s Free Plan") && html.includes("Not affiliated with, endorsed by, or sponsored by the AAMC or MCAT&reg;"), "must include Notion Free Plan badge and AAMC disclaimer");

  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
  const body = scriptMatch[1].replace(/\['hours','weeks','days'\][\s\S]*$/, "return { update };");

  function run(hours, weeks, days) {
    const els = {
      hours: { value: String(hours) },
      weeks: { value: String(weeks) },
      days: { value: String(days) },
      wkHrs: { textContent: "" },
      dayHrs: { textContent: "" },
      pace: { textContent: "" },
      breakdown: { innerHTML: "" },
    };
    const document = { getElementById: (id) => els[id] };
    const { update } = vm.runInNewContext(`(function(document){${body}})`, { Math, Number, String })(document);
    update();
    return { wkHrs: els.wkHrs.textContent, dayHrs: els.dayHrs.textContent, pace: els.pace.textContent };
  }

  assert.deepEqual(run(350, 16, 6), { wkHrs: "21.9h", dayHrs: "3.6h", pace: "Intensive" });
  assert.deepEqual(run(0, 0, 0), { wkHrs: "20.0h", dayHrs: "20.0h", pace: "Intensive" });
  assert.equal(run(1200, 2, 7).pace, "Impossible (>24h/day)");
});

// 11-13. Mobile 375px overflow CSS on cfa, lsat, usmle-step1
for (const slug of [
  "cfa-2027-study-calculator",
  "lsat-2027-study-calculator",
  "usmle-step1-2027-study-calculator",
]) {
  test(`${slug} 375px CSS`, () => {
    const html = readPage(slug);
    assert.ok(
      html.includes("@media (max-width: 860px) { .grid { grid-template-columns: minmax(0, 1fr); } }"),
      `${slug}: missing minmax(0, 1fr) mobile grid rule`
    );
    assert.ok(
      /\.card\s*\{[^}]*overflow-x:\s*auto/s.test(html),
      `${slug}: .card missing overflow-x: auto`
    );
    assert.ok(
      html.includes('tabindex="0"') && html.includes('role="region"'),
      `${slug}: table wrapper missing keyboard-scrollable region attributes`
    );
  });
}

// 14. KitLedger 5-page math & competitor-pricing audit fixes (GQ-2026-12-30-23)
test("kitledger-5-page-audit-fixes", () => {
  // 14a. kitledger-stocksmith-savings
  const ssHtml = readPage("kitledger-stocksmith-savings");
  assert.ok(!ssHtml.includes("Inventora Hobby") && !ssHtml.includes("inventora_hobby"), "must rename Inventora Hobby -> Starter");
  assert.ok(ssHtml.includes("inventora_starter") && ssHtml.includes("Inventora Starter"), "missing Inventora Starter");
  assert.ok(ssHtml.includes("Prediko Core") && ssHtml.includes("+$20/mo"), "missing Prediko Core +$20/mo BOM add-on");
  assert.ok(ssHtml.includes("Assemblified Essential ($6/mo) / Enhanced ($12/mo)") && ssHtml.includes("monthly: 6"), "missing Assemblified $6/$12 correction");
  assert.ok(ssHtml.includes("Pro $24/mo single-channel") && ssHtml.includes("unlimited users"), "missing Stocksmith Pro $24/mo & Studio unlimited users");

  // 14b. kitledger-candle-batch-calculator
  const cbHtml = readPage("kitledger-candle-batch-calculator");
  assert.ok(cbHtml.includes('id="outBatchCost">$136.96</div>'), "static outBatchCost must match $136.96 recipe sum");
  assert.ok(!cbHtml.includes('id="outBatchCost">$136.93</div>'), "stale $136.93 batch cost still present");

  // 14c. kitledger-margin-calculator (NaN guard + discount clamp + Faire subtitle)
  const mgHtml = readPage("kitledger-margin-calculator");
  assert.ok(mgHtml.includes("After 15% + 2.4% + $0.30 payout (30-day)"), "Faire KPI subtitle must include + $0.30 payout");
  assert.ok(!mgHtml.includes("invoice/ACH or Faire Direct 0%"), "Direct Wholesale comment must not equate Faire Direct to $0 fee");
  assert.ok(mgHtml.includes("Math.min(100, Math.max(0, Number(state.discount) || 0))"), "discount must clamp 0..100 with NaN guard");

  // 14d. kitledger-safety-stock-calculator (dAvg <= 0 -> N/A)
  const safHtml = readPage("kitledger-safety-stock-calculator");
  const safScript = safHtml.match(/<script>([\s\S]*?)<\/script>/)[1];
  const makeSafOut = (vals) => {
    const out = {};
    const document = {
      getElementById(id) {
        if (id in vals) return { value: String(vals[id]), addEventListener() {} };
        if (!out[id]) out[id] = { textContent: "" };
        return out[id];
      },
    };
    vm.runInNewContext(safScript, { document, Math, parseFloat });
    return out;
  };
  const safZero = makeSafOut({ sku: "Jar", z: "1.645", dAvg: "0", dStd: "0", lSup: "14", lCure: "4", lStd: "0", onHand: "100" });
  assert.equal(safZero.outDays.textContent, "N/A", "zero daily usage must display N/A, not 0 d");
  const safZeroEmpty = makeSafOut({ sku: "Jar", z: "1.645", dAvg: "0", dStd: "0", lSup: "14", lCure: "4", lStd: "0", onHand: "0" });
  assert.equal(safZeroEmpty.outDays.textContent, "N/A", "zero daily usage with 0 onHand must display N/A, not ORDER NOW");

  // 14e. kitledger-eoq-calculator (zero/blank inputs -> em-dash, no phantom EOQ)
  const eoqHtml = readPage("kitledger-eoq-calculator");
  const eoqScript = eoqHtml.match(/<script>([\s\S]*?)<\/script>/)[1];
  const makeEoqOut = (vals) => {
    const out = {};
    const document = {
      getElementById(id) {
        if (id in vals) return { value: String(vals[id]), addEventListener() {} };
        if (!out[id]) out[id] = { textContent: "", innerHTML: "", addEventListener() {} };
        return out[id];
      },
    };
    vm.runInNewContext(eoqScript, { document, Math, Number, parseFloat, Object });
    return out;
  };
  const eoqZero = makeEoqOut({ demand: "4800", orderCost: "85", unitCost: "4.50", holdPct: "0", currentQty: "400" });
  assert.equal(eoqZero.eoqVal.textContent, "—", "holdPct=0 must show em-dash, not phantom EOQ");
  assert.equal(eoqZero.daysBetween.textContent, "—", "holdPct=0 must not show phantom 5,162 days");
  const eoqDefault = makeEoqOut({ demand: "4800", orderCost: "85", unitCost: "4.50", holdPct: "25", currentQty: "400" });
  assert.equal(eoqDefault.eoqVal.textContent, "852 units", "default EOQ math must remain 852 units");
});

// 15. QuarterDue live web calculator LLC rules (GQ-2026-12-29-52)
test("quarterdue-tax-calculator-llc-rules", () => {
  const html = readPage("quarterdue-tax-calculator");
  assert.ok(html.includes("https://apps.ilsos.gov/llcarpt/"), "IL portal URL must match QuarterDue Swift PR #10");
  assert.ok(!html.includes("https://apps.ilsos.gov/llcar/\""), "stale IL /llcar/ URL must be removed");
  assert.ok(html.includes("https://www.nj.gov/treasury/revenue/"), "NJ portal URL must match QuarterDue Swift PR #10");

  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const ids = { countrySelect: "US", taxRefDate: "2027-01-01", stateSelect: "TX", formationDate: "2025-03-10", entityName: "Test LLC" };
  const ctx = {
    document: {
      getElementById(id) {
        return { value: ids[id] ?? "", innerHTML: "", textContent: "", addEventListener() {}, appendChild() {} };
      },
      createElement() { return { value: "", textContent: "", click() {} }; },
      querySelectorAll() { return []; },
    },
    Date, Math, Number, String, Object, URL, Blob,
  };
  vm.runInNewContext(script + "\nthis.__exports = { LLC_RULES, computeLLC, utcDate };", ctx);
  const { LLC_RULES, computeLLC, utcDate } = ctx.__exports;
  const tx = LLC_RULES.find((r) => r.code === "TX");
  assert.ok(tx && tx.rollWeekend === true, "TX rule must enable weekend rollover");
  const tx2027 = computeLLC(tx, utcDate(2025, 3, 10), utcDate(2027, 1, 1));
  assert.equal(tx2027.toISOString().slice(0, 10), "2027-05-17", "TX 2027 May 15 Saturday must roll to Monday May 17");
  // Also confirm ref on Sunday May 16, 2027 still shows Monday May 17, 2027 (not rolling to 2028)
  const txMay16 = computeLLC(tx, utcDate(2025, 3, 10), utcDate(2027, 5, 16));
  assert.equal(txMay16.toISOString().slice(0, 10), "2027-05-17", "TX due date on Sun May 16 must still show Mon May 17, 2027");

  // Colorado (plus2MoEnd): due last day of 2nd month after anniversary month
  const co = LLC_RULES.find((r) => r.code === "CO");
  const iso = (d) => (d ? d.toISOString().slice(0, 10) : null);
  // Reported bug: Nov 10, 2020 LLC checked on Jan 2, 2027 -> due Jan 31, 2027 (not Jan 31, 2028)
  assert.equal(iso(computeLLC(co, utcDate(2020, 11, 10), utcDate(2027, 1, 2))), "2027-01-31", "CO Nov 2020 LLC on Jan 2, 2027 must be due Jan 31, 2027");
  assert.equal(iso(computeLLC(co, utcDate(2020, 11, 10), utcDate(2027, 1, 31))), "2027-01-31", "CO Nov 2020 LLC on due date Jan 31, 2027 must still be due Jan 31, 2027");
  assert.equal(iso(computeLLC(co, utcDate(2020, 11, 10), utcDate(2027, 2, 1))), "2028-01-31", "CO Nov 2020 LLC on Feb 1, 2027 must roll to Jan 31, 2028");
  // Dec formation rolls into Feb of following year
  assert.equal(iso(computeLLC(co, utcDate(2020, 12, 15), utcDate(2027, 1, 2))), "2027-02-28", "CO Dec 2020 LLC on Jan 2, 2027 must be due Feb 28, 2027");
  assert.equal(iso(computeLLC(co, utcDate(2020, 12, 15), utcDate(2027, 3, 1))), "2028-02-29", "CO Dec 2020 LLC on Mar 1, 2027 must roll to leap-year Feb 29, 2028");
  // First report is never shown before first anniversary + 2 months
  assert.equal(iso(computeLLC(co, utcDate(2026, 11, 10), utcDate(2027, 1, 2))), "2028-01-31", "CO Nov 2026 LLC first report must not be due before Jan 31, 2028");
  assert.equal(iso(computeLLC(co, utcDate(2026, 12, 15), utcDate(2027, 1, 2))), "2028-02-29", "CO Dec 2026 LLC first report must not be due before Feb 29, 2028");
  assert.equal(iso(computeLLC(co, utcDate(2025, 11, 10), utcDate(2027, 1, 2))), "2027-01-31", "CO Nov 2025 LLC first report is due Jan 31, 2027");
  assert.equal(iso(computeLLC(co, utcDate(2027, 1, 1), utcDate(2027, 1, 2))), "2028-03-31", "CO Jan 2027 LLC first report is due Mar 31, 2028");
  // Non-rollover Colorado months (Jan-Oct)
  assert.equal(iso(computeLLC(co, utcDate(2020, 1, 15), utcDate(2027, 1, 2))), "2027-03-31", "CO Jan LLC due Mar 31");
  assert.equal(iso(computeLLC(co, utcDate(2020, 3, 15), utcDate(2027, 6, 1))), "2028-05-31", "CO Mar LLC after May 31 rolls to next year");
  assert.equal(iso(computeLLC(co, utcDate(2020, 10, 15), utcDate(2027, 1, 2))), "2027-12-31", "CO Oct LLC due Dec 31");

  // Regression check across the other 14 states
  const ref2027 = utcDate(2027, 1, 2);
  const form2020 = utcDate(2020, 11, 10);
  const expectedOtherStates = {
    DE: "2027-06-01",
    FL: "2027-05-01",
    WY: "2027-11-01",
    CA: "2028-11-30",
    TX: "2027-05-17",
    NY: "2028-11-30",
    NV: "2027-11-30",
    PA: "2027-09-30",
    GA: "2027-04-01",
    MA: "2027-11-10",
    IL: "2027-10-31",
    NJ: "2027-11-30",
    NC: "2027-04-15",
    OH: null,
  };
  for (const [code, expected] of Object.entries(expectedOtherStates)) {
    const rule = LLC_RULES.find((r) => r.code === code);
    assert.ok(rule, `missing rule for ${code}`);
    assert.equal(iso(computeLLC(rule, form2020, ref2027)), expected, `${code} due date mismatch`);
  }
});

if (failures.length > 0) {
  console.error(`\n${failures.length} test group(s) FAILED.`);
  process.exit(1);
}
console.log("\nAll 15 calculator test groups PASSED.");
