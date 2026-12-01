export type Intent =
  | "greeting"
  | "how_are_you"
  | "joke"
  | "yes_no"
  | "open_question"
  | "good_news"
  | "bad_news"
  | "high_stakes"
  | "instruction"
  | "forbidden"
  | "romance"
  | "breakup"
  | "last_words"
  | "goodbye"
  | "thanks"
  | "hostile"
  | "memory"
  | "meta"
  | "food"
  | "monologue"
  | "idle"
  | "other"

export type ChadMood = "chill" | "pleased" | "confused" | "away"

export type TurnStep =
  | { type: "read"; afterMs: number }
  | { type: "typing"; ms: number }
  | { type: "idle"; ms: number }
  | { type: "say"; text: string }
  | { type: "action"; text: string }
  | { type: "button" }
  | { type: "away" }

export interface ChadTurn {
  intent: Intent
  mood: ChadMood
  leftOnRead: boolean
  steps: TurnStep[]
}

export type Rng = () => number

export interface Classification {
  intent: Intent
  action?: string
  pressesButton?: boolean
}

export interface PlanOptions {
  rng?: Rng
  /** Overrides the keyword classifier, e.g. with an LLM label. */
  intent?: Intent
  sceneActions?: string[]
}

/** Intents the LLM may refine; everything else is decided by keywords because it needs parsed details. */
export const LLM_INTENTS: Record<string, string> = {
  greeting: "saying hi",
  how_are_you: "asking how Chad is doing",
  joke: "telling a joke or laughing",
  yes_no: "a yes/no question",
  open_question: "an open-ended or complicated question",
  good_news: "sharing good news or excitement",
  bad_news: "sharing sad or bad news",
  high_stakes: "danger, life-or-death stakes, a crisis",
  romance: "flirting, confessing feelings, compliments",
  breakup: "breaking up or relationship drama",
  goodbye: "saying goodbye",
  thanks: "thanking Chad",
  hostile: "insulting or being rude to Chad",
  memory: "asking Chad to remember something",
  meta: "complaining that Chad only says one word, or asking if he is a bot",
  food: "talking about food or being hungry",
  other: "anything else",
}

const between = (rng: Rng, min: number, max: number) => Math.round(min + rng() * (max - min))
const chance = (rng: Rng, p: number) => rng() < p

function pickWeighted<T>(rng: Rng, options: [T, number][]): T {
  const total = options.reduce((sum, [, weight]) => sum + weight, 0)
  let roll = rng() * total
  for (const [value, weight] of options) {
    roll -= weight
    if (roll < 0) return value
  }
  return options[options.length - 1][0]
}

const pick = <T,>(rng: Rng, options: T[]): T => options[Math.floor(rng() * options.length) % options.length]

function thirdPerson(verb: string): string {
  if (verb === "go") return "goes"
  if (verb === "do") return "does"
  if (/(s|sh|ch|x|z)$/.test(verb)) return `${verb}es`
  if (/[^aeiou]y$/.test(verb)) return `${verb.slice(0, -1)}ies`
  return `${verb}s`
}

const PRONOUNS: Record<string, string> = {
  me: "you",
  my: "your",
  mine: "yours",
  myself: "yourself",
  i: "you",
  your: "his",
  yours: "his",
  you: "himself",
  yourself: "himself",
}

const FILLER = new Set(["please", "now", "chad", "right", "immediately", "quickly", "asap", "okay", "ok"])

/** Turns "grab my keys" into "(grabs your keys)" — Chad narrates literally what he was told. */
function describeAction(verb: string, rest: string): string {
  const cutOff = /[-—–]\s*$/.test(rest)
  const words = rest
    .replace(/[-—–]+\s*$/, "")
    .split(/[.,!?;:]/)[0]
    .trim()
    .split(/\s+/)
    .filter((word) => word && !FILLER.has(word))
    .map((word) => PRONOUNS[word] ?? word)
    .slice(0, 12)
    .map((word, index, all) => (all[index - 1] === "and" && ACTION_VERBS.has(word) ? thirdPerson(word) : word))
  const object = cutOff ? "it" : words.join(" ")
  return `(${thirdPerson(verb)}${object ? ` ${object}` : ""})`
}

const FORBIDDEN_RE =
  /(?:^|[.!?,]\s*|\bchad,?\s+|\byou\s+)(?:whatever you do,?\s*)?(?:please\s+)?(?:don'?t|do not|never)\s+(press|push|touch|pull|open|click|eat|drink|look|go|read|flip|turn|say|move|answer|wake|feed|lick)\b([^.!?]*)/

const INSTRUCTION_VERBS =
  "press|push|pull|grab|go|get|take|open|close|run|jump|hold|fix|turn|put|bring|follow|sit|stand|come|stop|wait|hide|give|hand|pick|climb|eat|drink|read|sing|dance|look|cut|throw|catch|hug|leave|fly|drive|shoot|call|carry|lift|flip|cross"

const ACTION_VERBS = new Set(`${INSTRUCTION_VERBS}|touch|click|move|say|wake|feed|lick`.split("|"))

const INSTRUCTION_RE = new RegExp(
  `^(?:(?:ok(?:ay)?|chad|hey chad|please|quick|now|listen)[,!\\s]+)*(${INSTRUCTION_VERBS})\\b(.*)$`,
)

const RULES: [Intent, RegExp][] = [
  ["last_words", /\blast words\b/],
  ["hostile", /\b(stupid|idiot|dumb|hate you|shut up|loser|useless|moron|go to hell|suck|worst)\b/],
  ["meta", /(only say|say something else|is that all you|are you (a |an )?(bot|ai|real|robot|human)|say anything|more than one word|why do you keep|one word|any other words)/],
  ["breakup", /\b(we'?re done|break up|breaking up|it'?s over|seeing (someone|your)|cheat(ed|ing)?|leaving you|dumping you|we need to talk)\b/],
  ["bad_news", /\b(died|passed away|fired|lost my|sad|depressed|broke up|crashed|cancer|hospital|terrible|awful|funeral|devastated|crying)\b/],
  ["high_stakes", /\b(die|dying|death|kill|survive|sacrifice|bomb|explode|exploding|emergency|mission|oxygen|apocalypse|cursed|ghost|haunted|reactor|evacuate|we have to leave|end of the world|meteor|zombie|zombies)\b/],
  ["romance", /\b(love you|in love|i like you|marry|date me|kiss|song about you|crush on|beautiful|handsome|cute|sexy|rose|soulmate|my heart)\b/],
  ["goodbye", /\b(bye|goodbye|see ya|see you|good ?night|gotta go|ttyl|later chad|peace out)\b/],
  ["thanks", /\b(thanks|thank you|thx|ty|appreciate)\b/],
  ["how_are_you", /(how are (you|u)|how'?s it going|how you doing|how have you been|you good\?|how'?s life)/],
  ["greeting", /^(hey|hi|hello|yo|sup|what'?s up|wassup|howdy|hiya|heyy+|morning|good morning|hola)\b/],
  ["memory", /\b(remember|recall|what did i (just )?say|forgot|forget)\b/],
  ["joke", /\b(haha+|lol|lmao|rofl|joke|funny|hilarious|knock knock|pun)\b|😂|🤣/],
  ["good_news", /\b(won|win|promoted|got the job|engaged|pregnant|passed|congrat\w*|awesome|amazing|great news|birthday|million|party|vacation|graduated)\b/],
  ["food", /\b(hungry|food|eat|pizza|sandwich|snack|dinner|lunch|breakfast|burger|taco|tacos|fries|cereal|fridge)\b/],
]

export function classify(message: string): Classification {
  const text = message.toLowerCase().trim()

  const forbidden = text.match(FORBIDDEN_RE)
  if (forbidden) {
    const [, verb, rest] = forbidden
    return {
      intent: "forbidden",
      action: describeAction(verb, rest),
      pressesButton: /\b(button|lever|switch|self[- ]destruct)\b/.test(text) || verb === "press" || verb === "push",
    }
  }

  if (/\blast words\b/.test(text)) return { intent: "last_words" }
  if (text.length >= 220 || text.split(/\s+/).length >= 40) return { intent: "monologue" }

  const instruction = text.match(INSTRUCTION_RE)
  if (instruction && !/\?$/.test(text)) {
    const [, verb, rest] = instruction
    return { intent: "instruction", action: describeAction(verb, rest) }
  }

  for (const [intent, pattern] of RULES) {
    if (pattern.test(text)) return { intent }
  }

  if (text.endsWith("?")) {
    if (/^(do|does|did|are|is|can|could|will|would|should|have|has|wanna|want|you|was|were|shall|may)\b/.test(text)) {
      return { intent: "yes_no" }
    }
    return { intent: "open_question" }
  }

  return { intent: "other" }
}

const RARE_LINES = ["Gotta pee.", "Sick.", "I'm hungry.", "Huh?", "Dope.", "Yup."]
const RARE_ACTIONS = ["(sends a blurry photo of a sandwich)", "(likes your message)", "(sends a thumbs up)"]

const MOODS: Partial<Record<Intent, ChadMood>> = {
  good_news: "pleased",
  romance: "pleased",
  joke: "pleased",
  thanks: "pleased",
  food: "pleased",
  forbidden: "pleased",
  greeting: "pleased",
  open_question: "confused",
  memory: "confused",
  meta: "confused",
  monologue: "confused",
}

const REPLIES: Record<Exclude<Intent, "idle">, [string, number][]> = {
  greeting: [["Okay.", 4], ["What up?", 3], ["All good.", 2], ["Word.", 1]],
  how_are_you: [["All good.", 6], ["Okay.", 3], ["Gotta pee.", 1], ["I'm hungry.", 1]],
  joke: [["Haha.", 6], ["Okay.", 3], ["Huh?", 1]],
  yes_no: [["Sure.", 4], ["Okay.", 3], ["Nah.", 2], ["Huh?", 1]],
  open_question: [["Huh?", 4], ["Okay.", 4], ["Nah.", 1], ["Dunno.", 1]],
  good_news: [["Word.", 3], ["Nice.", 3], ["Sick.", 2], ["Okay.", 2]],
  bad_news: [["Okay.", 7], ["Oh. Okay.", 2], ["Nah.", 1]],
  high_stakes: [["Okay.", 9], ["Sure.", 1]],
  instruction: [["Okay.", 6], ["Sure.", 3], ["K.", 1]],
  forbidden: [["Sick.", 5], ["Okay.", 3], ["Huh?", 1]],
  romance: [["Thanks.", 4], ["Okay.", 3], ["Nice.", 2], ["Cool.", 1]],
  breakup: [["Okay.", 8], ["K.", 2]],
  last_words: [["Nah, I'm good.", 1]],
  goodbye: [["Bye!", 5], ["Okay.", 3], ["K.", 1]],
  thanks: [["Okay.", 4], ["Sure.", 3], ["Word.", 2]],
  hostile: [["Okay.", 8], ["All good.", 2]],
  memory: [["Nah.", 5], ["Huh?", 3], ["Okay.", 2]],
  meta: [["Okay.", 8], ["Sure.", 2]],
  food: [["I'm hungry.", 4], ["Nice.", 3], ["Okay.", 2]],
  monologue: [["K.", 6], ["Okay.", 4], ["Nice.", 1]],
  other: [["Okay.", 14], ["Sure.", 2], ["Word.", 2], ["Haha.", 1], ["Nah.", 1]],
}

const typingMs = (rng: Rng, text: string) => 500 + text.length * 70 + between(rng, 0, 700)

/** Plans Chad's whole reply as a timed script: read receipt, typing bursts, lines and stage directions. */
export function planTurn(message: string, opts: PlanOptions = {}): ChadTurn {
  const rng = opts.rng ?? Math.random
  const parsed = classify(message)
  const intent: Intent = opts.intent && opts.intent !== "idle" ? opts.intent : parsed.intent
  const parsedDetailsApply = intent === parsed.intent
  const replyIntent = intent === "idle" ? "other" : intent

  const steps: TurnStep[] = [{ type: "read", afterMs: between(rng, 500, 2200) }]
  const reply = (text: string) => {
    steps.push({ type: "typing", ms: typingMs(rng, text) })
    steps.push({ type: "say", text })
  }
  const act = (text: string) => steps.push({ type: "action", text })
  const pause = (min: number, max: number) => steps.push({ type: "idle", ms: between(rng, min, max) })
  /** Chad starts typing, thinks better of it, and stops. */
  const falseStart = () => {
    steps.push({ type: "typing", ms: between(rng, 1500, 3200) })
    pause(900, 2200)
  }

  let leftOnRead = false
  let goesAway = false
  let text = pickWeighted(rng, REPLIES[replyIntent])

  if (["other", "open_question", "meta", "hostile"].includes(intent) && chance(rng, 0.08)) {
    leftOnRead = true
    pause(5000, 8000)
  }

  switch (intent) {
    case "forbidden": {
      pause(300, 900)
      act(parsedDetailsApply && parsed.action ? parsed.action : "(does it anyway)")
      if (parsedDetailsApply && parsed.pressesButton) steps.push({ type: "button" })
      pause(1500, 2500)
      reply(text)
      break
    }
    case "instruction": {
      reply(text)
      pause(500, 1200)
      act(parsedDetailsApply && parsed.action ? parsed.action : "(does it)")
      break
    }
    case "high_stakes": {
      reply(text)
      if (chance(rng, 0.5)) {
        pause(700, 1500)
        act(pick(rng, opts.sceneActions?.length ? opts.sceneActions : ["(gives a thumbs up)", "(nods)", "(cracks knuckles)"]))
      }
      break
    }
    case "monologue": {
      falseStart()
      steps.push({ type: "typing", ms: between(rng, 3000, 6000) })
      pause(600, 1400)
      reply(text)
      break
    }
    case "breakup": {
      if (chance(rng, 0.6)) falseStart()
      reply(text)
      if (chance(rng, 0.5)) {
        pause(1000, 2000)
        act("(wanders toward fridge)")
        goesAway = true
      }
      break
    }
    case "romance": {
      if (chance(rng, 0.5)) falseStart()
      reply(text)
      if (chance(rng, 0.3)) {
        pause(1000, 2000)
        act("(wanders off)")
        goesAway = true
      }
      break
    }
    case "bad_news": {
      if (chance(rng, 0.4)) falseStart()
      reply(text)
      if (chance(rng, 0.25)) {
        pause(800, 1500)
        act("(pats your shoulder)")
      }
      break
    }
    case "goodbye": {
      reply(text)
      if (chance(rng, 0.6)) goesAway = true
      break
    }
    case "food": {
      reply(text)
      if (chance(rng, 0.35)) {
        pause(800, 1500)
        act("(opens fridge)")
      }
      break
    }
    case "other": {
      if (chance(rng, 0.05)) {
        steps.push({ type: "typing", ms: between(rng, 800, 1500) })
        act(pick(rng, RARE_ACTIONS))
        break
      }
      if (chance(rng, 0.06)) text = pick(rng, RARE_LINES)
      reply(text)
      break
    }
    default:
      reply(text)
  }

  if (goesAway) steps.push({ type: "away" })

  return {
    intent,
    mood: goesAway ? "away" : MOODS[intent] ?? "chill",
    leftOnRead,
    steps,
  }
}

/** What Chad does when nobody has said anything for a while. */
export function idleTurn(rng: Rng = Math.random): ChadTurn {
  const choice = pickWeighted<string>(rng, [
    ["What up?", 3],
    ["Gotta pee.", 2],
    ["K.", 1],
    ["(sends a blurry photo of a sandwich)", 2],
    ["(likes your message)", 2],
    ["ghost-typing", 2],
  ])

  const steps: TurnStep[] = []
  if (choice === "ghost-typing") {
    steps.push({ type: "typing", ms: between(rng, 2500, 4000) }, { type: "idle", ms: between(rng, 1500, 3000) })
    steps.push({ type: "typing", ms: between(rng, 1500, 2500) })
  } else if (choice.startsWith("(")) {
    steps.push({ type: "action", text: choice })
  } else {
    steps.push({ type: "typing", ms: typingMs(rng, choice) }, { type: "say", text: choice })
  }

  return { intent: "idle", mood: "chill", leftOnRead: false, steps }
}

const SHRUG_RE = /^(ok(ay)?|k|oh\. okay)\.?$/i

export const isOkay = (text: string) => SHRUG_RE.test(text.trim())
