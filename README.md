# Turf ⚽

<img src="./src/assets/Turf.png" alt="Turf" width="180" />


A small desktop pet for the football fan who can't watch the match right now.

*This is a submission for [Weekend Challenge: Passion Edition](https://dev.to/challenges/weekend-2026-07-09)*

## What I Built

Turf is a macOS desktop pet, a little soccer ball headed mascot that lives on your desktop and reacts to what's happening around it. It's not just decoration though. Turf follows live football match data, and when the team you're watching scores, Turf reacts in real time with animation and commentary, so you can get the update without pulling out your phone or tabbing away from work.

On top of that, Turf reacts to your desktop itself. Create a file or folder and it celebrates like a goal. Delete something and it pulls out a red card. It also tracks your mouse to turn and face you, and dribbles when you're typing, so it feels alive even when there's no match going on.

The goal was simple: build something that captures how football fans experience the game, that constant pull to check the score, and turn it into a small companion that does that checking for you.

## Demo

[Watch the demo on YouTube](https://www.youtube.com/watch?v=0_ISQAbIaxc)

## Code

[github.com/apk-official/turf](https://github.com/apk-official/turf)

## How I Built It

Turf is built with Electron, React, TypeScript, and Vite. The window is a transparent, frameless overlay that sits on top of your desktop, so the pet feels like it's actually there rather than living inside a normal app window.

A few pieces I'm proud of:

- **Sprite animation system**: all animations (idle, dribble, talk, yellow card, red card, goal) are rendered on canvas frame by frame, with per-frame timing control so nothing feels laggy or robotic.
- **File system awareness**: Turf watches your Desktop folder with chokidar. Creating, deleting, or bulk deleting files triggers the matching football reaction.
- **Live match tracking**: match data comes from football-data.org, polled with rate limit handling so Turf never gets throttled mid match.
- **Voice commentary with ElevenLabs**: when a goal happens, Turf doesn't just show an animation, it says something. ElevenLabs text to speech generates short commentary lines, giving Turf an actual voice instead of just a sprite reacting silently.
- **Presence**: Turf tracks your mouse position to turn and face you, and detects global keystrokes to trigger a dribble animation while you type, so it reacts to you even when you're not directly interacting with it.

The hardest part honestly wasn't the football logic, it was making the pet feel alive. Getting the timing of animations right, making the transparent window behave properly on macOS, and keeping state in sync between the main process and the renderer took more iteration than I expected.

## Menu & Features
 
Right-click (or two-finger click on trackpad) on Turf to bring up the menu:
 
- **Mute Action Sounds**: turns off the one-shot sound effects for goal, and red card reactions, without touching the voice commentary.
- **Mute Goal Commentary**: turns off the ElevenLabs spoken goal announcements specifically, independent from the action sounds toggle above. You can mute either one on its own.
- **Match**: a submenu to pick which competition Turf follows, World Cup, Champions League, Premier League, and the rest of the leagues football-data.org supports. Leave it on "Auto" and Turf follows whichever supported match is live, or lock it to one specific competition.
- **Simulate Goal**: the real goal reaction, animation, sound, and ElevenLabs commentary, only fires when there's an actual live match happening. This menu item triggers that same full reaction on demand, so you can try the feature out anytime without waiting for a real match.
- **Close Turf**: quits the app.

The score bubble above Turf also shows which competition the current match is from, so you always know what you're looking at.

## Tools I Used 🙂

- ChatGPT, for generating the sprite sheets.
- Figma, for manually cleaning up and arranging the generated sprites into proper animation frames.
- Claude, as my coding assistant, helped me build the Electron/React side, debug the sprite rendering and window issues, and also put this README together.
- VS Code, where all the actual code came together.


## Motivation

Around the time I first started using a computer, it was a desktop PC running Windows XP, with a few Adobe Flash games installed on it. One of them had Felix the Cat in it. I really liked him, and every now and then over the years, that little character would randomly cross my mind.

Recently I started seeing people build desktop pets, things like Codex pets and similar projects, and that memory came right back. So when I saw this challenge, a desktop pet was the first thing that came to mind.

But I wanted to build it around football, and I wanted the pet to actually be useful, not just cute. I thought about the kind of person who's a football fan but is stuck working, can't watch the match, and just wants a quick update without constantly checking their phone. That's where Turf came from, a small pet that quietly tells you the score, so you can stay in the moment of the match even when you can't stay in front of a screen.

## Installation

Turf currently runs in dev mode, and it's built for macOS since it relies on the transparent window behavior and the Desktop folder watcher. You'll need Node 18 or later.

Clone it and install the dependencies:

```bash
git clone https://github.com/apk-official/turf.git
cd turf
npm install
```

Turf needs a couple of keys to run with live data and commentary, one from football-data.org for match scores and two from ElevenLabs for voice commentary. Both are free to sign up for.

Copy the example env file:

```bash
cp .env.example .env
```

and fill it in:

```
ELEVENLABS_API_KEY=
ELEVENLABS_VOICE_ID=
FOOTBALL_DATA_API_KEY=
```

- `ELEVENLABS_API_KEY` comes from your [ElevenLabs API keys page](https://elevenlabs.io/app/settings/api-keys).
- `ELEVENLABS_VOICE_ID` comes from picking a voice in the [ElevenLabs voice library](https://elevenlabs.io/app/voice-library) and copying its ID.
- `FOOTBALL_DATA_API_KEY` comes from your dashboard after registering at [football-data.org](https://www.football-data.org/client/register).

Then just run:

```bash
npm run dev
```

This starts Vite and launches Electron, with hot reload on both the UI and the main process.

First time you run it, macOS will ask for Files and Folders access so Turf can watch your Desktop. Grant it, otherwise the file reactions won't work.

---

Thanks for checking out Turf!