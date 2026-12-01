import { NextRequest, NextResponse } from "next/server"
import { classify, planTurn, LLM_INTENTS, type Intent } from "@/lib/chad-brain"
import { findScene } from "@/lib/scenes"

const OLLAMA_URL = process.env.OLLAMA_URL ?? "http://localhost:11434"
const OLLAMA_MODEL = process.env.OLLAMA_MODEL ?? "phi3:mini"
const OLLAMA_RETRY_MS = 30_000

/** Keyword results that are guesses rather than certain, so worth asking the LLM about. */
const AMBIGUOUS: Intent[] = ["other", "yes_no", "open_question"]

let ollamaDownUntil = 0

interface HistoryEntry {
  from: "user" | "chad"
  text: string
}

async function classifyWithLlm(message: string, history: HistoryEntry[], sceneSetup?: string): Promise<Intent | null> {
  if (Date.now() < ollamaDownUntil) return null

  const labels = Object.entries(LLM_INTENTS)
    .map(([label, description]) => `- ${label}: ${description}`)
    .join("\n")
  const context = history
    .slice(-4)
    .map((entry) => `${entry.from === "user" ? "Them" : "Chad"}: ${entry.text}`)
    .join("\n")

  const prompt = `Classify the LAST message someone sent to Chad. Reply with exactly one label and nothing else.

Labels:
${labels}
${sceneSetup ? `\nScene: ${sceneSetup}\n` : ""}
${context ? `Recent conversation:\n${context}\n` : ""}
Last message: ${message}
Label:`

  try {
    const res = await fetch(`${OLLAMA_URL}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        prompt,
        stream: false,
        options: { temperature: 0, num_predict: 8 },
      }),
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) throw new Error(`Ollama responded ${res.status}`)
    const data = await res.json()
    const label = String(data.response ?? "")
      .toLowerCase()
      .match(/[a-z_]+/)?.[0]
    return label && label in LLM_INTENTS ? (label as Intent) : null
  } catch {
    ollamaDownUntil = Date.now() + OLLAMA_RETRY_MS
    return null
  }
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null)
  const message = typeof body?.message === "string" ? body.message.trim().slice(0, 4000) : ""
  if (!message) {
    return NextResponse.json({ error: "Message is required" }, { status: 400 })
  }

  const history: HistoryEntry[] = Array.isArray(body.history) ? body.history.slice(-6) : []
  const scene = findScene(body.sceneId)

  const keywordIntent = classify(message).intent
  const llmIntent = AMBIGUOUS.includes(keywordIntent) ? await classifyWithLlm(message, history, scene?.setup) : null

  const turn = planTurn(message, {
    intent: llmIntent ?? undefined,
    sceneActions: scene?.actions,
  })

  return NextResponse.json({ turn, classifiedBy: llmIntent ? "llm" : "keywords" })
}
