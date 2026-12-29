# Reef Life

Reef Life is a browser-based 3D aquarium game built with Vite and Three.js. Feed and care for fish as they grow, reproduce, and evolve.

## Requirements

- Node.js v20.19+ with npm

## Getting Started

From the repository root, open PowerShell and run:

```powershell
cd artifacts\reef-life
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
reef-life/
├── index.html             # App page and entry point
├── .gitignore             # Local dependencies, build output, and env files
├── package.json           # npm scripts and dependencies
├── package-lock.json      # Locked npm dependency versions
├── vite.config.ts         # Local development and preview settings
├── public/                # Static files served as-is
└── src/
    ├── main.js            # Three.js scene and app startup
    ├── styles.css         # App styles
    ├── game/              # Simulation, fish, and evolution rules
    ├── render/            # 3D world, fish, items, and particles
    └── ui/                # Lobby, HUD, overlays, and interactions
```

The app runs independently from the repository's shared `lib/` packages.
