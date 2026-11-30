export interface Scene {
  id: string
  title: string
  /** Who the user plays. */
  role: string
  setup: string
  prompts: string[]
  /** Stage directions Chad may do when the stakes get high. */
  actions: string[]
}

export const SCENES: Scene[] = [
  {
    id: "mars",
    title: "Mars Colony",
    role: "Mission Commander",
    setup: "Oxygen is at 3%. The reactor is failing. Someone has to go outside.",
    prompts: [
      "Chad, you won't survive this mission, but hundreds will.",
      "Whatever you do, don't press the big red button.",
      "Grab the wrench and get in the airlock.",
      "Any questions before you go?",
    ],
    actions: ["(walks into the airlock)", "(puts helmet on backwards)", "(waves through the window)"],
  },
  {
    id: "breakup",
    title: "The Breakup",
    role: "Chad's Girlfriend",
    setup: "Kitchen, 11pm. She's been crying. Chad is holding a cereal box.",
    prompts: [
      "We need to talk.",
      "I've been seeing your best friend for six months.",
      "Do you even care about us?",
      "We're done, Chad.",
    ],
    actions: ["(pours cereal)", "(keeps eating)"],
  },
  {
    id: "villain",
    title: "The Villain's Lair",
    role: "Supervillain",
    setup: "Chad is tied to a chair above a shark tank. The laser is warming up.",
    prompts: [
      "So, we finally meet.",
      "Join me and together we'll rule the world.",
      "In ten seconds this laser will kill you.",
      "Any last words?",
    ],
    actions: ["(wiggles out of the ropes by accident)", "(pets the shark)"],
  },
  {
    id: "haunted",
    title: "Haunted House",
    role: "Terrified Friend",
    setup: "Midnight. The candles just blew out. Something is scratching inside the walls.",
    prompts: [
      "Do you hear that whispering?",
      "This house is cursed. We have to leave NOW.",
      "Don't open that door.",
      "Chad, there's a ghost right behind you.",
    ],
    actions: ["(waves at the ghost)", "(turns the lights on)", "(opens the fridge)"],
  },
  {
    id: "popstar",
    title: "Pop Star Crush",
    role: "World-Famous Pop Star",
    setup: "Backstage at a sold-out stadium. She sent security to find Chad specifically.",
    prompts: [
      "I wrote this song about you.",
      "I've loved you since the moment I saw you.",
      "Come on tour with me. Private jet. Forever.",
      "Say something. Anything.",
    ],
    actions: ["(takes a free water bottle)", "(signs her autograph by mistake)"],
  },
  {
    id: "finale",
    title: "Reality Show Finale",
    role: "Show Host",
    setup: "Live television. 40 million viewers. One rose left.",
    prompts: [
      "Chad, America has voted. You just won one million dollars!",
      "Will you accept this rose?",
      "Is there anything you'd like to say to your fans?",
      "Push the golden button to reveal your prize!",
    ],
    actions: ["(looks at the wrong camera)", "(eats the rose)"],
  },
]

export const findScene = (id?: string | null) => SCENES.find((scene) => scene.id === id)
