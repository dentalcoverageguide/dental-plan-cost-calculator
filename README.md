# Dental Plan Cost Calculator

A free, open-source calculator that answers one question: **what will a year of dental care actually cost me with dental insurance, a dental discount plan, or paying cash?**

**[Open the calculator](https://dentalcoverageguide.github.io/dental-plan-cost-calculator/)**

Monthly premiums only tell you part of the cost. The bill also depends on the deductible, the coinsurance for each class of care, the waiting periods and the annual maximum, and these combine in ways that are hard to work out by hand. Add the dental work you expect this year and the calculator runs it through a plan's rules, visit by visit, in the order the visits happen.

## What it does

- **Yearly cost:** compares one or two insurance plans, a discount plan and paying cash. It shows premiums and what you pay at the dentist, plus a visit-by-visit breakdown that marks visits inside a waiting period, where the deductible applies and where the annual maximum runs out.
- **Waiting periods:** enter a start date and see the first day preventive, basic and major care are covered, and when the annual maximum resets. Link straight to it with [`?tab=waiting`](https://dentalcoverageguide.github.io/dental-plan-cost-calculator/?tab=waiting).
- **Shareable scenarios:** the whole scenario lives in the URL, so you can send it to someone.
- **Embeddable:** you can put it on your own site with an iframe (see below).
- No accounts, cookies, tracking or server. All calculation runs in your browser.

## How the math works

For each visit, in month order:

1. If the visit falls inside the waiting period for its class of care, you pay the full fee. The visit does not count toward the deductible.
2. Otherwise, you pay the remaining deductible first. Most plans waive it for preventive care, and you can switch this per plan.
3. The plan pays its coinsurance percentage of what is left of the fee.
4. The plan's payment is capped by what remains of the annual maximum.

Premiums are the monthly premium times 12. For a discount plan, the total is the membership fee times 12 plus each fee minus the discount.

The calculator assumes an in-network dentist who charges the fee you enter. It does not model balance billing out of network, frequency limits, missing-tooth clauses or the least-costly-alternative rule. For those, see the guides linked in the app.

The logic is in [`assets/calc.js`](assets/calc.js), and the tests in [`test/calc.test.mjs`](test/calc.test.mjs) include worked examples from Dental Coverage Guide's [root canal cost guide](https://dentalcoverageguide.com/root-canal-cost-with-insurance/).

## Open data: common procedure prices

[`data/procedures.json`](data/procedures.json) (also as [`procedures.csv`](data/procedures.csv)) lists 13 common procedures with:

- the national average cash price, with its source and the date it was accessed;
- the class of care most plans put it in (preventive, basic or major), and a note where plans commonly differ;
- a link to a plain-English guide on how insurance covers it.

The prices come from [CareCredit](https://www.carecredit.com/well-u/health-wellness/) and [Guardian Life](https://www.guardianlife.com/dental-insurance/cost-of-procedures-without-insurance). Procedure names are plain-language descriptions, not official CDT descriptors.

## Embed it

```html
<iframe src="https://dentalcoverageguide.github.io/dental-plan-cost-calculator/?embed=1" title="Dental Plan Cost Calculator" width="100%" height="900" style="border:0;max-width:1100px" loading="lazy"></iframe>
<p style="font-size:14px">Dental cost calculator by <a href="https://dentalcoverageguide.com/">Dental Coverage Guide</a></p>
```

Please keep the credit line.

## Run it locally

No build step and no dependencies. It is plain HTML, CSS and JavaScript modules.

```sh
npm test          # run the calculation tests (Node 20+)
npm run serve     # serve the folder at http://localhost:3000
npm run build:csv # regenerate data/procedures.csv after editing the JSON
```

Opening `index.html` straight from disk will not load the data file, because browsers block `fetch` on `file://`. Serve the folder instead.

## Contributing

Corrections are welcome, especially newer sourced price data or a plan rule the calculator gets wrong. Open an issue or a pull request. Every price in the data file needs a public source URL.

## License

- Code: [MIT](LICENSE)
- Data (`data/`): [CC BY 4.0](data/LICENSE.md). You can reuse it with attribution to [Dental Coverage Guide](https://dentalcoverageguide.com/).

## Disclaimer

This tool gives estimates for planning. It is not a quote, and it is not insurance, medical or financial advice. Plans differ in how they classify procedures, in frequency limits and in exclusions. Ask your dentist for a pre-treatment estimate before major work.

---

Built and maintained by [Dental Coverage Guide](https://dentalcoverageguide.com/), an independent guide for people buying dental insurance on their own.
