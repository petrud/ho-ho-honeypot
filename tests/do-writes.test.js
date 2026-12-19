import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { publicStats, statsFromState } from "../src/worker/counter.js";
import { applyOracleEvent, emptyOracle, oracleStats } from "./oracle.js";
import { createTrapHarness, makeEvent } from "./do-harness.js";

const admitBase = {
  visitorHash: "hash-a",
  day: "2026-12-19",
  minute: 1,
  rateLimit: 30,
  maxFloors: 1000,
  dailyCap: 150000,
  hourlyCap: 18750,
  campaignCap: 800000,
};

function comparable(stats) {
  const copy = { ...stats };
  delete copy.updated_at;
  return copy;
}

async function writesFor(setup, run) {
  const harness = await createTrapHarness();
  if (setup) await setup(harness);
  const before = harness.trap.writeStats().do_sql_rows_written;
  await run(harness);
  return harness.trap.writeStats().do_sql_rows_written - before;
}

describe("durable object writes", () => {
  it("keeps a trap request, a 429, a closed attempt and a repeat floor on the cheap path", async () => {
    const trapWrites = await writesFor(null, async ({ trap }) => {
      await trap.admit({ ...admitBase, floor: 1 });
      await trap.record(
        makeEvent({ id: "t1", visitor: true, naughty: true, floor: 1 }),
      );
    });
    const repeatWrites = await writesFor(
      async ({ trap }) => {
        await trap.admit({ ...admitBase, floor: 1 });
        await trap.record(
          makeEvent({ id: "t1", visitor: true, naughty: true, floor: 1 }),
        );
      },
      async ({ trap }) => {
        await trap.admit({ ...admitBase, floor: 1 });
        await trap.record(
          makeEvent({ id: "t2", visitor: true, naughty: true, floor: 1 }),
        );
      },
    );
    const limitedWrites = await writesFor(
      async ({ trap }) => {
        for (let i = 0; i < 30; i += 1) {
          await trap.admit({ ...admitBase, floor: null });
        }
      },
      async ({ trap }) => {
        await trap.admit({ ...admitBase, floor: null });
        await trap.record(
          makeEvent({
            id: "r1",
            rate_limited: true,
            naughty: true,
            floor: null,
            path: "/santa-admin",
          }),
        );
      },
    );
    const closedWrites = await writesFor(
      async ({ trap }) => {
        await trap.admit({ ...admitBase, floor: 1, maxFloors: 1 });
        await trap.record(
          makeEvent({ id: "c1", visitor: true, naughty: true, floor: 1 }),
        );
      },
      async ({ trap }) => {
        await trap.admit({ ...admitBase, floor: 2, maxFloors: 1 });
        await trap.record(
          makeEvent({ id: "c2", closed: true, naughty: true, floor: 2 }),
        );
      },
    );

    assert.equal(trapWrites, 6);
    assert.equal(repeatWrites, 6);
    assert.equal(limitedWrites, 4);
    assert.equal(closedWrites, 5);
  });

  it("keeps unique counts identical to the oracle across many synthetic visitor hashes", async () => {
    const harness = await createTrapHarness();
    const oracle = emptyOracle();
    const events = [];
    for (let i = 0; i < 40; i += 1) {
      const event = makeEvent({
        id: `v-${i}`,
        visitor: true,
        naughty: true,
        floor: 1,
        visitor_hash: `hash-${i}`,
      });
      events.push(event);
      applyOracleEvent(oracle, event);
      await harness.trap.admit({
        ...admitBase,
        visitorHash: event.visitor_hash,
        floor: 1,
      });
      await harness.trap.record(event);
    }
    await harness.trap.flush();
    const stats = publicStats(
      statsFromState(harness.trap.loadCounter()),
      "lab",
    );
    assert.equal(stats.tiers.visitor.count, 40);
    assert.equal(stats.tiers.naughty.count, 40);
    assert.deepEqual(
      comparable(stats),
      comparable(publicStats(oracleStats(oracle), "lab")),
    );
    assert.equal(harness.memory.snapshot().events.length, events.length);
  });
});
