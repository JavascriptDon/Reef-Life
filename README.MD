# Reef Life

Reef Life is a browser-based 3D aquarium game built with Vite and Three.js.

Build a thriving reef by feeding fish, following generations, and guiding life from a newly hatched fry to a Skyfin that can fly out of the sea. You can either watch over the reef or enter the world as one of the fish.

![Reef](./reef.png)

## Features

- **Choose the conditions:** Play in a calm lagoon, a shark-inhabited wild reef, or lean waters where food is scarce.
- **Raise fish:** Eggs hatch after a short time, while fed fish gain growth and advance through Egg, Fry, Juvenile, Adult, Elder, Radiant, and Skyfin stages.
- **Create new generations:** Well-fed adults lay eggs. Each young fish inherits a mix of body colour, fin colour, pattern, size, speed, senses, and fin length from its parent, with small variations.
- **Manage energy:** Food restores energy and growth. A fish that runs out of energy or reaches the end of its natural lifespan dies.
- **Meet individual fish:** Inspect a selected fish's stage, growth, energy, age, generation, young, traits, and colours.
- **Follow the reef leader:** Focus the camera on the fish closest to reaching Skyfin, or select and follow any fish.
- **Change the pace:** Pause the reef or run it at 1x, 2x, or 4x speed.
- **Switch day and night:** Turn the reef between day and night lighting.
- **Face different challenges:** Sharks hunt smaller fish in wild and lean waters, while calm lagoons have no predator.
- **Complete challenges:** Earn 9 reef goals, including raising generations, laying eggs, surviving shark waters, hunting as the shark, flying, catching sky moths, and visiting islands.
- **Play as the shark:** Take control of the predator in Wild Reef or Lean Waters, chase prey, manage hunger, and hunt for a new challenge.
- **Explore the sky:** Skyfin fish can leave the water, visit 3 ringed islands, and catch 16 moving sky moths.
- **Save your reef:** Continue a saved reef between visits, or disable saving from the lobby.
- **Hear the reef:** Ambient water, eating, evolution, and shark-alert sounds can be toggled on or off.
- **Use compact cards:** Hide all game cards on small screens to keep the view and controls clear.
- **Finish the story:** Reach the final Skyfin stage and send a fish, or yourself, out of the sea and into the sky.

## Challenges

The help panel tracks completed challenges and the game HUD shows the next relevant goal. Challenge progress is saved in the browser:

- Welcome 20 young
- Raise a third-generation Elder
- Lay 3 eggs as a fish
- Raise a Radiant in shark waters
- Catch 10 fish in one shark hunt
- Survive 3 minutes as the shark
- Fly out of the sea as a fish
- Catch 10 sky moths
- Visit all 3 islands

The challenge list is filtered to goals that fit the selected waters and play mode. Hunting challenges become the priority while you control the shark.

## Food

| Food | Energy restored | Growth gained | Behaviour |
| --- | ---: | ---: | --- |
| Plankton | 14 | 1 | Naturally generated; it drifts down slowly |
| Flake | 24 | 1.5 | Created by the **Feed** action or `F` |
| Pearl | 40 | 8 | A powerful but limited action |

In watch mode, feed a selected fish by dropping food near it. With no fish selected, Reef Life aims the action near the centre of the camera view. Plankton is found naturally throughout the reef.

## Controls

### Camera and pointer

- Drag on the reef to look around.
- Scroll or pinch to zoom in and out.
- Click or tap a fish to inspect it.
- Click or tap open water to scatter flakes.
- Use **Follow** in the fish inspector to keep the camera focused on a fish.

### Watch controls

| Action | Mouse or button | Keyboard |
| --- | --- | --- |
| Feed flakes | **Feed** | `F` |
| Drop a pearl | **Pearl** | `P` |
| Add a new fry | **Add fish** | `A` |
| Pause or resume | **Pause** | `Space` |
| Change speed | `1x`, `2x`, or `4x` | `1`, `2`, or `4` |
| Toggle follow for the selected fish | **Follow** | `C` |
| Reset the camera | Camera button | `R` |
| Change day/night | Dial button | `N` |
| Toggle sound | Speaker button | `M` |
| Open help | **How to play** | `H` |
| Deselect the current fish | Close inspector | `Esc` |

In Wild Reef or Lean Waters, you can also **Follow shark** or **Play as shark** from the HUD. You can leave shark control with **Just watch**.

Pearl, feeding, and adding fish have short cooldowns. The pearl and feed actions cannot create more than the reef's food limits.
On small screens or short windows, use **Hide cards** to remove the reef cards and leave just the toolbar and touch controls; choose **Show cards** to restore them.

### Playing as a fish

Choose **Play as a fish** at the lobby to hatch and control a fry. You can also select a fish in watch mode and press **Play as**.

| Action | Keyboard | Touch |
| --- | --- | --- |
| Swim forward | `W` or `Up Arrow` | **Swim** |
| Slow down | `S` or `Down Arrow` | **Slow** |
| Turn left | `A` or `Left Arrow` | **Left** |
| Turn right | `D` or `Right Arrow` | **Right** |
| Rise | `Space` | **Up** |
| Dive | `C` or `Q` | **Down** |
| Dash | `Shift` | **Dash** |
| Lay an egg | `E` | **Lay egg** |
| Pause or resume direct play | `Esc` | **Just watch** |
| Change day/night | `N` | — |
| Toggle sound | `M` | — |
| Open help | `H` | — |

W, A, S, D, arrow keys, Space, C, Q, Shift, and E can all control the fish. On-screen touch pads provide the equivalent swim, steer, depth, and dash controls.

Swimming into food restores energy and growth. You may dash for extra movement, but dashing drains energy. Once an adult or elder has enough energy, `Lay egg (E)` becomes available. The egg adds a new generation and consumes energy from the parent.

At Skyfin, hold up to burst out of the water. The flight goal is to reach the upper sky. If your fish dies, you can continue with one of its young or hatch a fresh fry.
While flying, 3 islands provide landing areas and restore energy. Flying through an island registers your visit. Sky moths drift above the water and refill energy and growth when caught. Reaching the flight goal completes the finale; from there you can keep flying or watch the reef.

### Playing as the shark

Choose **Play as the shark** on the lobby when Wild Reef or Lean Waters is selected. You can also switch to the shark from the watch HUD.

The shark uses the same swim, steer, depth, and dash controls as a fish: `W` or **Swim** moves forward, `A` / `D` or **Left** / **Right** turn, `S` or **Slow** reduces speed, `Space` or **Up** rises, `C` / `Q` or **Down** dives, and `Shift` or **Dash** provides a faster burst. `Esc` or **Just watch** ends shark control.

The shark continuously loses hunger, with an extra drain while dashing. Move the jaws close to fry, juveniles, and adults to bite them and refill hunger. Larger prey restores more hunger, but the shark rests briefly after each catch. If hunger reaches zero, the hunt ends; `Just watch` or starting another hunt resets and restarts the shark.

While hunting, the reef supplies small newcomer fish so prey does not run out completely. The shark's **Fish caught** and reef population are shown on its card, and the HUD tracks `Catch 10 fish in one shark hunt` and `Survive 3 minutes as the shark`.

## Saving and sound

Reef Life stores one reef and its completion history in the browser's local storage. A saved reef appears on the lobby as **Continue your reef**. Starting a new reef replaces the save after a confirmation tap, and the **Save my reef between visits** option disables future saves. Challenge completion is stored separately.

Sound is synthesized with Web Audio and starts after your first browser interaction. It includes a quiet ambient water loop plus eating, evolution, and shark alerts. Use `M` or the speaker button to mute or restore it; the setting is remembered between visits.

## Requirements

- Node.js v20.19+ with npm

## Getting Started

From the repository root, open PowerShell and run:

```powershell
npm.cmd install
npm.cmd run dev
```

Open [http://localhost:5173](http://localhost:5173) in your browser. In PowerShell, use `npm.cmd` if the `npm` command is blocked by the script execution policy.

To create and preview a production build:

```powershell
npm.cmd run build
npm.cmd run preview
```

## Project Structure

```text
Reef-Life/
├── index.html             # App page and entry point
├── .gitignore             # Local dependencies, build output, and env files
├── package.json           # npm scripts and dependencies
├── package-lock.json      # Locked npm dependency versions
├── vite.config.ts         # Local development and preview settings
├── public/                # Static files served as-is
└── src/
    ├── main.js            # Three.js scene, app startup, and save lifecycle
    ├── save.js            # Browser reef-save persistence
    ├── sound.js           # Web Audio ambient and event sounds
    ├── styles.css         # App styles
    ├── game/              # Simulation, fish, and evolution rules
    ├── render/            # 3D world, fish, items, and particles
    └── ui/                # Lobby, HUD, overlays, and interactions
```
