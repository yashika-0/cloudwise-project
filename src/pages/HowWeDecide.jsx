import { RATES, SYSTEM } from '../../shared/config.js'
import { RULES } from '../../shared/recommend.js'
import { inr } from '../lib/format.js'

const usable = (capacity) => capacity * SYSTEM.targetUtilisation

export default function HowWeDecide() {
  const onPremPerServer = RATES.onPrem.upfront / RATES.onPrem.months + RATES.onPrem.upkeepPerMonth

  return (
    <>
      <div className="card">
        <h1>How we decide</h1>
        <p>
          Every recommendation and every cost on CloudWise comes from the rules and formulas on this page.
          All prices come from the ABES Cloud rate card (a fictional provider). Nothing is really charged.
        </p>
      </div>

      <section className="card">
        <h2>Decision rules</h2>
        <p className="muted">Rules are checked in the order shown. The first rule that matches the inputs decides.</p>
        <div className="table-wrap">
          <table>
            <thead><tr><th>#</th><th>Decides</th><th>Rule</th><th>Why</th></tr></thead>
            <tbody>
              {RULES.map((r) => (
                <tr key={r.id}><td>{r.id}</td><td>{r.area}</td><td>{r.rule}</td><td>{r.why}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted">
          Community cloud is never recommended: the form has no input (such as "shared with other startups") that would point to it.
        </p>
      </section>

      <section className="card">
        <h2>System parameters</h2>
        <ul>
          <li>Target utilisation: {SYSTEM.targetUtilisation * 100}% of each instance's capacity (also used for on-premise servers).</li>
          <li>Minimum instances: {SYSTEM.minInstances}, at every hour.</li>
          <li>Scale-up delay: {SYSTEM.scaleUpDelayHours} hour. A new instance serves traffic only from the next hour.</li>
          <li>Month: {SYSTEM.daysPerMonth} days x {SYSTEM.hoursPerDay} hours = {SYSTEM.hoursPerMonth} hours.</li>
        </ul>
        <p>
          Instances needed in an hour = <code>ceiling(requests per second / (instance capacity x {SYSTEM.targetUtilisation}))</code>, never below {SYSTEM.minInstances}.
        </p>
      </section>

      <section className="card">
        <h2>Rate card and usable capacity</h2>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Option</th><th>Price</th><th className="num">Capacity</th><th className="num">Usable at {SYSTEM.targetUtilisation * 100}%</th></tr></thead>
            <tbody>
              {RATES.iaasSizes.map((s) => (
                <tr key={s.key}><td>IaaS VM {s.name}</td><td>{inr(s.pricePerHour)} per hour</td><td className="num">{s.capacity} req/s</td><td className="num">{usable(s.capacity)} req/s</td></tr>
              ))}
              <tr><td>Reserved IaaS (any size)</td><td>{RATES.reservedDiscount * 100}% off, billed all {SYSTEM.hoursPerMonth} hours</td><td className="num">as on-demand</td><td className="num">as on-demand</td></tr>
              <tr><td>PaaS app instance</td><td>{inr(RATES.paas.pricePerHour)} per hour</td><td className="num">{RATES.paas.capacity} req/s</td><td className="num">{usable(RATES.paas.capacity)} req/s</td></tr>
              <tr><td>SaaS subscription</td><td>{inr(RATES.saasPerUserPerMonth)} per user per month</td><td className="num">unlimited</td><td className="num">unlimited</td></tr>
              <tr><td>On-premise server (= VM Large)</td><td>{inr(RATES.onPrem.upfront)} over {RATES.onPrem.months} months + {inr(RATES.onPrem.upkeepPerMonth)} per month</td><td className="num">{RATES.onPrem.capacity} req/s</td><td className="num">{usable(RATES.onPrem.capacity)} req/s</td></tr>
              <tr><td>Storage</td><td>{inr(RATES.storagePerGbMonth)} per GB-month</td><td></td><td></td></tr>
              <tr><td>Data transfer out</td><td>{inr(RATES.transferPerGb)} per GB</td><td></td><td></td></tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h2>How each monthly cost is calculated</h2>
        <ul>
          <li><strong>On-demand IaaS:</strong> the elasticity simulation is run for each VM size. Cost = instance-hours actually running in a day x hourly price x {SYSTEM.daysPerMonth} days. The cheapest size is shown (ties go to the smaller VM).</li>
          <li><strong>Reserved IaaS:</strong> a fixed fleet sized for the peak hour, billed all {SYSTEM.hoursPerMonth} hours at {(1 - RATES.reservedDiscount) * 100}% of the on-demand price. The cheapest size is shown.</li>
          <li><strong>PaaS:</strong> like on-demand, with one instance type ({RATES.paas.capacity} req/s, {inr(RATES.paas.pricePerHour)}/h) that grows and shrinks one instance at a time.</li>
          <li><strong>SaaS:</strong> users x {inr(RATES.saasPerUserPerMonth)}. Capacity is unlimited, so traffic does not matter.</li>
          <li><strong>On-premise:</strong> servers needed for the peak = ceiling(peak / {usable(RATES.onPrem.capacity)}). Each server costs {inr(RATES.onPrem.upfront)} / {RATES.onPrem.months} + {inr(RATES.onPrem.upkeepPerMonth)} = {inr(Math.round(onPremPerServer * 100) / 100)} per month. Servers run all the time.</li>
          <li><strong>Storage and transfer:</strong> GB x price, added to on-demand IaaS, reserved IaaS and PaaS.</li>
        </ul>
      </section>

      <section className="card">
        <h2>How the elasticity simulation works</h2>
        <ul>
          <li><strong>Needed</strong> at hour h = instances required by that hour's traffic (formula above).</li>
          <li><strong>Running</strong> at hour h = <code>min(needed[h], needed[h - {SYSTEM.scaleUpDelayHours}])</code>. Scale-up is late by {SYSTEM.scaleUpDelayHours} hour; scale-down is immediate.</li>
          <li><strong>SLA breach</strong> = an hour where running is less than needed.</li>
          <li><strong>Fixed provisioning</strong> = peak needed, running all 24 hours.</li>
          <li><strong>Waste %</strong> = (fixed instance-hours &minus; needed instance-hours) / fixed instance-hours x 100.</li>
          <li><strong>Saved by scaling</strong> = monthly cost of the fixed fleet &minus; monthly cost of the running (elastic) fleet.</li>
        </ul>
      </section>

      <section className="card">
        <h2>Assumptions (where the specification is open)</h2>
        <ol>
          <li>The 24-hour curve repeats every day, so hour 0 looks back at hour 23 of the previous day. This avoids a fake breach every midnight.</li>
          <li>Elastic options are billed for the instances actually running, not the ones that were needed but late. Breach hours are reported separately.</li>
          <li>"PaaS scales one instance at a time" is modelled as one fixed instance type added or removed in steps of one, with the same 1-hour scale-up delay.</li>
          <li>SaaS includes storage and data transfer in the per-user price, so they cost nothing extra.</li>
          <li>On-premise upkeep ({inr(RATES.onPrem.upkeepPerMonth)}) is per server. Own storage and own bandwidth carry no provider charge.</li>
          <li>The simulator uses the cheapest on-demand IaaS VM size.</li>
          <li>Amounts are rounded to the paisa.</li>
        </ol>
      </section>
    </>
  )
}
