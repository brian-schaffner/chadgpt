"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { RotateCcw, Send, Volume2, VolumeX, X } from "lucide-react"
import { ChadAvatar, MOOD_LABELS, type Utterance } from "@/components/chad-avatar"
import { idleTurn, isOkay, planTurn, type ChadMood, type ChadTurn } from "@/lib/chad-brain"
import { SCENES, findScene, type Scene } from "@/lib/scenes"

type Item =
  | { id: string; kind: "user"; text: string; readAt?: Date }
  | { id: string; kind: "chad"; text: string }
  | { id: string; kind: "action"; text: string }
  | { id: string; kind: "scene"; scene: Scene }

interface Stats {
  okays: number
  sent: number
  longestShrugged: number
  buttons: number
  leftOnRead: number
}

const EMPTY_STATS: Stats = { okays: 0, sent: 0, longestShrugged: 0, buttons: 0, leftOnRead: 0 }
const STATS_KEY = "chadgpt-stats"
const IDLE_MS = 45_000
const ALARM_MS = 2800

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const formatTime = (date: Date) => date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })

let nextId = 0
const newId = () => `${Date.now()}-${nextId++}`

function playSiren() {
  const AudioCtx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  if (!AudioCtx) return
  const ctx = new AudioCtx()
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = "sawtooth"
  gain.gain.value = 0.06
  for (let i = 0; i < 5; i++) {
    osc.frequency.setValueAtTime(520, ctx.currentTime + i * 0.5)
    osc.frequency.linearRampToValueAtTime(880, ctx.currentTime + i * 0.5 + 0.25)
    osc.frequency.linearRampToValueAtTime(520, ctx.currentTime + i * 0.5 + 0.5)
  }
  osc.connect(gain).connect(ctx.destination)
  osc.start()
  osc.stop(ctx.currentTime + ALARM_MS / 1000)
  osc.onended = () => ctx.close()
}

export default function ChadGPTPage() {
  const [items, setItems] = useState<Item[]>([])
  const [draft, setDraft] = useState("")
  const [mood, setMood] = useState<ChadMood>("chill")
  const [isTyping, setIsTyping] = useState(false)
  const [isAway, setIsAway] = useState(false)
  const [utterance, setUtterance] = useState<Utterance | null>(null)
  const [muted, setMuted] = useState(false)
  const [alarm, setAlarm] = useState(false)
  const [scene, setScene] = useState<Scene | null>(null)
  const [stats, setStats] = useState<Stats>(EMPTY_STATS)
  const [startedAt] = useState(() => new Date())
  const [lastActivity, setLastActivity] = useState(() => Date.now())

  const queueRef = useRef<Promise<void>>(Promise.resolve())
  const generationRef = useRef(0)
  const pendingRef = useRef(0)
  const awayRef = useRef(false)
  const idleFiredRef = useRef(false)
  const mutedRef = useRef(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STATS_KEY)
      if (saved) setStats({ ...EMPTY_STATS, ...JSON.parse(saved) })
    } catch {}
  }, [])

  useEffect(() => {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats))
  }, [stats])

  useEffect(() => {
    mutedRef.current = muted
  }, [muted])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [items, isTyping])

  const push = (item: Item) => setItems((prev) => [...prev, item])

  const setAway = (away: boolean) => {
    awayRef.current = away
    setIsAway(away)
  }

  const triggerAlarm = () => {
    setAlarm(true)
    if (!mutedRef.current) playSiren()
    setTimeout(() => setAlarm(false), ALARM_MS)
  }

  /** Plays out a planned turn step by step; abandons it if the chat is reset meanwhile. */
  const performTurn = useCallback(async (turn: ChadTurn, replyingTo?: { id: string; length: number }) => {
    const generation = generationRef.current
    const stale = () => generation !== generationRef.current
    const said: string[] = []

    for (const step of turn.steps) {
      if (stale()) return
      switch (step.type) {
        case "read": {
          await sleep(step.afterMs)
          if (stale()) return
          const readAt = new Date()
          setItems((prev) => prev.map((item) => (item.kind === "user" && !item.readAt ? { ...item, readAt } : item)))
          if (awayRef.current) {
            await sleep(1200)
            push({ id: newId(), kind: "action", text: "(comes back)" })
            setAway(false)
            setMood("chill")
          }
          break
        }
        case "idle":
          await sleep(step.ms)
          break
        case "typing":
          setIsTyping(true)
          await sleep(step.ms)
          setIsTyping(false)
          break
        case "say":
          setMood(turn.mood === "away" ? "chill" : turn.mood)
          push({ id: newId(), kind: "chad", text: step.text })
          setUtterance({ id: newId(), text: step.text })
          said.push(step.text)
          break
        case "action":
          setMood(turn.mood === "away" ? "chill" : turn.mood)
          push({ id: newId(), kind: "action", text: step.text })
          break
        case "button":
          triggerAlarm()
          setStats((s) => ({ ...s, buttons: s.buttons + 1 }))
          break
        case "away":
          await sleep(800)
          setAway(true)
          setMood("away")
          break
      }
    }

    if (stale()) return
    const words = said.join(" ").split(/\s+/).filter(Boolean).length
    setStats((s) => ({
      ...s,
      okays: s.okays + said.filter(isOkay).length,
      leftOnRead: s.leftOnRead + (turn.leftOnRead ? 1 : 0),
      longestShrugged:
        replyingTo && words > 0 && words <= 2 ? Math.max(s.longestShrugged, replyingTo.length) : s.longestShrugged,
    }))
    if (!awayRef.current) setTimeout(() => !stale() && !awayRef.current && setMood("chill"), 4000)
  }, [])

  const enqueue = (work: () => Promise<void>) => {
    pendingRef.current++
    queueRef.current = queueRef.current
      .then(work)
      .catch((error) => console.error("Chad turn failed:", error))
      .finally(() => {
        pendingRef.current--
        setLastActivity(Date.now())
      })
  }

  const send = (raw: string) => {
    const text = raw.trim()
    if (!text) return

    const id = newId()
    const history = items
      .filter((item): item is Extract<Item, { kind: "user" | "chad" }> => item.kind === "user" || item.kind === "chad")
      .slice(-6)
      .map((item) => ({ from: item.kind, text: item.text }))

    push({ id, kind: "user", text })
    setDraft("")
    setStats((s) => ({ ...s, sent: s.sent + 1 }))
    setLastActivity(Date.now())
    idleFiredRef.current = false

    const turnPromise: Promise<ChadTurn> = fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: text, history, sceneId: scene?.id }),
    })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data) => data.turn as ChadTurn)
      .catch(() => planTurn(text, { sceneActions: findScene(scene?.id)?.actions }))

    enqueue(async () => performTurn(await turnPromise, { id, length: text.length }))
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      const hasChatted = items.some((item) => item.kind === "user")
      if (!hasChatted || idleFiredRef.current || pendingRef.current > 0 || awayRef.current) return
      idleFiredRef.current = true
      enqueue(() => performTurn(idleTurn()))
    }, IDLE_MS)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastActivity, items.length])

  const startScene = (next: Scene) => {
    setScene(next)
    push({ id: newId(), kind: "scene", scene: next })
  }

  const reset = () => {
    generationRef.current++
    queueRef.current = Promise.resolve()
    pendingRef.current = 0
    idleFiredRef.current = false
    setItems([])
    setScene(null)
    setIsTyping(false)
    setAway(false)
    setMood("chill")
  }

  const lastUserId = [...items].reverse().find((item) => item.kind === "user")?.id
  const suggestions = scene ? scene.prompts : []

  return (
    <div className={`h-dvh bg-gray-100 flex overflow-hidden ${alarm ? "chad-shake" : ""}`}>
      <style jsx global>{`
        @keyframes chad-shake {
          0%,
          100% {
            transform: translate(0, 0);
          }
          20% {
            transform: translate(-6px, 3px);
          }
          40% {
            transform: translate(5px, -4px);
          }
          60% {
            transform: translate(-4px, -2px);
          }
          80% {
            transform: translate(4px, 4px);
          }
        }
        @keyframes chad-alarm {
          0%,
          100% {
            opacity: 0;
          }
          50% {
            opacity: 0.45;
          }
        }
        .chad-shake {
          animation: chad-shake 0.25s linear infinite;
        }
        .chad-alarm {
          animation: chad-alarm 0.5s ease-in-out infinite;
        }
      `}</style>

      {alarm && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center">
          <div className="chad-alarm absolute inset-0 bg-red-600" />
          <div className="relative rounded-xl bg-black/80 px-6 py-4 text-center font-mono text-red-400 shadow-2xl">
            <p className="text-2xl font-bold tracking-widest">WARNING</p>
            <p className="text-sm">The big red button has been pressed.</p>
          </div>
        </div>
      )}

      {/* Sidebar */}
      <aside className="hidden md:flex w-80 flex-shrink-0 border-r border-gray-200 flex-col items-center gap-6 p-6 bg-white overflow-y-auto">
        <div className="mt-6 flex flex-col items-center">
          <ChadAvatar mood={mood} isTyping={isTyping} utterance={utterance} muted={muted} />
          <h2 className="mt-4 text-xl font-semibold text-gray-800">Chad</h2>
          <p className="text-sm text-gray-500">Vibe: {MOOD_LABELS[mood]}</p>
        </div>

        <div className="w-full rounded-xl bg-gray-50 border border-gray-200 p-4 text-sm">
          <h3 className="font-semibold text-gray-700 mb-2">Lifetime stats</h3>
          <dl className="space-y-1 text-gray-600">
            <StatRow label="Messages sent" value={stats.sent} />
            <StatRow label={'"Okay"s received'} value={stats.okays} />
            <StatRow label="Longest shrug-off" value={`${stats.longestShrugged} chars`} />
            <StatRow label="Buttons pressed" value={stats.buttons} />
            <StatRow label="Times left on read" value={stats.leftOnRead} />
          </dl>
        </div>

        <div className="w-full">
          <h3 className="font-semibold text-gray-700 mb-2 text-sm">Start a scene</h3>
          <div className="grid grid-cols-2 gap-2">
            {SCENES.map((option) => (
              <button
                key={option.id}
                onClick={() => startScene(option)}
                className={`rounded-lg border px-2 py-2 text-xs text-left transition-colors ${
                  scene?.id === option.id
                    ? "border-blue-500 bg-blue-50 text-blue-700"
                    : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
                }`}
              >
                {option.title}
              </button>
            ))}
          </div>
        </div>
      </aside>

      {/* Chat */}
      <main className="flex-1 flex flex-col bg-white min-w-0">
        <header className="bg-gray-50/90 backdrop-blur border-b border-gray-200 px-4 md:px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <ChadAvatar mood={mood} size="sm" />
            <div>
              <h1 className="text-base font-semibold text-gray-800 leading-tight">Chad</h1>
              <p className="text-xs text-gray-500">{isAway ? "Away" : "Online"}</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setMuted((m) => !m)}
              className="p-2 rounded-full text-gray-500 hover:bg-gray-200"
              aria-label={muted ? "Unmute" : "Mute"}
            >
              {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
            </button>
            <button onClick={reset} className="p-2 rounded-full text-gray-500 hover:bg-gray-200" aria-label="New chat">
              <RotateCcw className="w-5 h-5" />
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto bg-white px-4 py-4">
          <p className="text-center text-xs text-gray-400 mb-4">
            <span className="font-medium">Today</span> {formatTime(startedAt)}
          </p>

          {items.length === 0 && (
            <div className="text-center text-gray-500 py-10 space-y-4">
              <p className="text-lg">Text Chad. He'll get back to you.</p>
              <p className="text-sm">Or put him in a scene and watch him handle it.</p>
              <div className="flex flex-wrap justify-center gap-2 max-w-md mx-auto">
                {SCENES.map((option) => (
                  <button
                    key={option.id}
                    onClick={() => startScene(option)}
                    className="rounded-full border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-100"
                  >
                    {option.title}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            {items.map((item, index) => {
              const prev = items[index - 1]
              const grouped = prev && prev.kind === item.kind
              switch (item.kind) {
                case "scene":
                  return (
                    <div key={item.id} className="my-6 mx-auto max-w-md rounded-2xl border border-amber-200 bg-amber-50 p-4 text-center">
                      <p className="text-xs uppercase tracking-wider text-amber-700 font-semibold">
                        Scene: {item.scene.title}
                      </p>
                      <p className="mt-1 text-sm text-amber-900">{item.scene.setup}</p>
                      <p className="mt-2 text-xs text-amber-700">You are the {item.scene.role}.</p>
                    </div>
                  )
                case "action":
                  return (
                    <p key={item.id} className="text-center text-sm italic text-gray-400 py-1">
                      Chad {item.text.replace(/^\(|\)$/g, "")}
                    </p>
                  )
                case "user":
                  return (
                    <div key={item.id} className={`flex flex-col items-end ${grouped ? "" : "pt-2"}`}>
                      <div className="max-w-[75%] px-4 py-2 rounded-2xl rounded-br-md bg-blue-500 text-white whitespace-pre-wrap break-words">
                        {item.text}
                      </div>
                      {item.id === lastUserId && (
                        <p className="text-[11px] text-gray-400 mt-0.5 mr-1">
                          {item.readAt ? (
                            <>
                              <span className="font-semibold">Read</span> {formatTime(item.readAt)}
                            </>
                          ) : (
                            "Delivered"
                          )}
                        </p>
                      )}
                    </div>
                  )
                case "chad":
                  return (
                    <div key={item.id} className={`flex justify-start ${grouped ? "" : "pt-2"}`}>
                      <div className="max-w-[75%] px-4 py-2 rounded-2xl rounded-bl-md bg-gray-200 text-gray-900">
                        {item.text}
                      </div>
                    </div>
                  )
              }
            })}

            {isTyping && (
              <div className="flex justify-start pt-2">
                <div className="px-4 py-3 rounded-2xl rounded-bl-md bg-gray-200 flex items-center gap-1" aria-label="Chad is typing">
                  {[0, 150, 300].map((delay) => (
                    <span
                      key={delay}
                      className="w-2 h-2 bg-gray-500 rounded-full animate-bounce"
                      style={{ animationDelay: `${delay}ms` }}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          <div ref={messagesEndRef} />
        </div>

        <div className="border-t border-gray-200 bg-white px-4 pt-3 pb-4">
          {scene && (
            <div className="flex md:flex-wrap gap-2 overflow-x-auto pb-3 max-w-4xl mx-auto">
              {suggestions.map((prompt) => (
                <button
                  key={prompt}
                  onClick={() => send(prompt)}
                  className="flex-shrink-0 rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-sm text-blue-700 hover:bg-blue-100"
                >
                  {prompt}
                </button>
              ))}
              <button
                onClick={() => setScene(null)}
                className="flex-shrink-0 flex items-center gap-1 rounded-full border border-gray-200 px-3 py-1.5 text-sm text-gray-500 hover:bg-gray-100"
              >
                <X className="w-3.5 h-3.5" /> End scene
              </button>
            </div>
          )}
          <form
            onSubmit={(event) => {
              event.preventDefault()
              send(draft)
            }}
            className="flex gap-2 items-center max-w-4xl mx-auto"
          >
            <input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={scene ? `Say something as the ${scene.role}...` : "iMessage"}
              className="flex-1 h-11 px-4 rounded-full border border-gray-300 bg-gray-50 focus:bg-white focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 transition-colors"
              aria-label="Message"
            />
            <button
              type="submit"
              disabled={!draft.trim()}
              className="h-11 w-11 flex items-center justify-center rounded-full bg-blue-500 text-white hover:bg-blue-600 disabled:opacity-40"
              aria-label="Send"
            >
              <Send className="w-5 h-5" />
            </button>
          </form>
        </div>
      </main>
    </div>
  )
}

function StatRow({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="flex justify-between gap-2">
      <dt>{label}</dt>
      <dd className="font-medium text-gray-800 tabular-nums">{value}</dd>
    </div>
  )
}
