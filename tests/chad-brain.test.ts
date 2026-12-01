import { test } from "node:test"
import assert from "node:assert/strict"
import { classify, idleTurn, planTurn, type ChadTurn, type Intent, type Rng } from "../lib/chad-brain.ts"

function seeded(seed: number): Rng {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }
}

const lines = (turn: ChadTurn) =>
  turn.steps.flatMap((step) => (step.type === "say" || step.type === "action" ? [step.text] : []))

const cases: [string, Intent][] = [
  ["hey chad", "greeting"],
  ["how are you?", "how_are_you"],
  ["Chad, you won't survive this mission, but hundreds will.", "high_stakes"],
  ["We're done, Chad.", "breakup"],
  ["I wrote this song about you.", "romance"],
  ["Any last words?", "last_words"],
  ["my dog died", "bad_news"],
  ["I got the job!!", "good_news"],
  ["do you agree?", "yes_no"],
  ["what do you think about quantum physics?", "open_question"],
  ["is that all you can say?", "meta"],
  ["you're so stupid", "hostile"],
  ["Whatever you do, don't press the big red button.", "forbidden"],
  ["grab the wrench", "instruction"],
  ["I don't eat meat", "food"],
  ["the weather is nice", "other"],
]

for (const [message, intent] of cases) {
  test(`classifies "${message}" as ${intent}`, () => {
    assert.equal(classify(message).intent, intent)
  })
}

test("long messages count as a monologue and get a tiny reply", () => {
  const message = "So I've been thinking a lot about where we are in life, ".repeat(6)
  const turn = planTurn(message, { rng: seeded(1) })
  assert.equal(turn.intent, "monologue")
  const said = lines(turn)
  assert.ok(said.every((text) => text.split(" ").length <= 2), said.join(" | "))
})

test("Chad presses the forbidden button and sets off the alarm", () => {
  const turn = planTurn("Whatever you do, don't press the big red button!", { rng: seeded(2) })
  assert.equal(lines(turn)[0], "(presses the big red button)")
  assert.ok(turn.steps.some((step) => step.type === "button"))
})

test("an interrupted warning still gets pressed", () => {
  const { action } = classify("Whatever you do, don't touch the big red—")
  assert.equal(action, "(touches it)")
})

test("instructions are narrated literally with pronouns swapped", () => {
  assert.equal(classify("Bring me my keys").action, "(brings you your keys)")
  assert.equal(classify("look behind you").action, "(looks behind himself)")
  assert.equal(classify("Grab the wrench and get in the airlock.").action, "(grabs the wrench and gets in the airlock)")
})

test("instructions without a parsable verb fall back to a generic action", () => {
  const turn = planTurn("the weather is nice", { rng: seeded(3), intent: "instruction" })
  assert.ok(lines(turn).includes("(does it)"))
})

test("Chad is never mean: hostile messages get a shrug", () => {
  for (let seed = 0; seed < 50; seed++) {
    const said = lines(planTurn("you're useless", { rng: seeded(seed) }))
    assert.ok(said.every((text) => ["Okay.", "All good."].includes(text)), said.join(" | "))
  }
})

test('Chad says "Okay." most of the time for everyday messages', () => {
  let okays = 0
  const runs = 1000
  const rng = seeded(42)
  for (let i = 0; i < runs; i++) {
    if (lines(planTurn("the weather is nice", { rng })).includes("Okay.")) okays++
  }
  assert.ok(okays / runs > 0.55 && okays / runs < 0.85, `okay rate ${okays / runs}`)
})

test("every reply starts with a read receipt and contains at least one line", () => {
  for (const [message] of cases) {
    for (let seed = 0; seed < 20; seed++) {
      const turn = planTurn(message, { rng: seeded(seed) })
      assert.equal(turn.steps[0].type, "read")
      assert.ok(lines(turn).length > 0, message)
    }
  }
})

test("idle turns never send a read receipt", () => {
  for (let seed = 0; seed < 20; seed++) {
    assert.ok(idleTurn(seeded(seed)).steps.every((step) => step.type !== "read"))
  }
})
