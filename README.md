# OS Simulator

Interactive visualization and simulation of operating system algorithms — CPU Scheduling, Memory Allocation, Page Replacement, Disk Scheduling and Deadlock Avoidance.

**Live demo (GitHub Pages):** https://alrayed.github.io/os-simulator/

**Also hosted on Muse:** https://muse.ai/s/os-simulator-xkx076f6pxn1xfxw/rkbmVdshsU2jw1fkJutmq671dl0FrmUhzeWSCZtGd-s

## Pages

The site is a multi-page static site. The home page shows only the hero and the module cards — clicking a card opens that module on its own dedicated page.

| Page | Module | Algorithms |
| --- | --- | --- |
| `index.html` | Home | Hero, stats and module cards |
| `cpu.html` | CPU Scheduling | FCFS, SJF, SRTF, Priority (preemptive / non-preemptive), Round Robin |
| `memory.html` | Memory Allocation | First Fit, Best Fit, Worst Fit |
| `page.html` | Page Replacement | FIFO, LRU, Optimal |
| `disk.html` | Disk Scheduling | FCFS, SSTF, SCAN, C-SCAN, LOOK, C-LOOK |
| `banker.html` | Deadlock Avoidance | Banker's Algorithm (safety check + resource-request test) |

18 algorithms in total. Only HTML, CSS and JavaScript — no frameworks, no build step.

## Features

- **White theme, black text** — green for primary buttons / selected options, blue for the playhead and disk movement, yellow / orange / purple patterned process bars.
- **Animated Gantt chart** — the CPU chart sweeps continuously left to right with a thin blue playhead. The active block grows with the playhead, completed blocks stay full width, the timeline below is fixed, and the caption reads `t = N — Px runs`, ending with `All processes finished`.
- **Animation controls** — Pause, Restart, Skip to End, and speed (Very slow / Slow / Normal / Fast, Slow by default) on every module page.
- **Random inputs on open** — every module is filled with random values when its page opens. Type your own values, or use Randomize / Clear.
- **Compare All** — on the CPU page, compare average waiting / turnaround time for every CPU algorithm on the same input.
- **Memory Allocation** splits holes like the reference site: a process takes the left part of a hole and the remainder stays as a smaller free hole that later processes can use. Each block is drawn as its own bar, its width proportional to its size, with hatched occupied segments filling left to right and the free remainder on the right.
- **Disk Scheduling** — a checkbox controls whether the return jump is counted in the total seek for C-SCAN / C-LOOK.

## Run locally

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8000
# then open http://localhost:8000/
```

## Textbook checks

These are verified against the classic examples:

- **Round Robin**, P1(0,5) P2(1,3) P3(2,8), quantum 2 — P1 0–2, P2 2–4, P3 4–6, P1 6–8, P2 8–9, P3 9–11, P1 11–12, P3 12–16
- **Disk Scheduling**, requests `98, 183, 37, 122, 14, 124, 65, 67`, head 53 — FCFS total seek 640, SSTF 236, LOOK 299
- **Page Replacement**, reference `7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2, 1, 2, 0, 1, 7, 0, 1`, 3 frames — FIFO 15 faults, LRU 12, Optimal 9
- **Memory Allocation**, blocks `100, 500, 200, 300, 600`, processes `212, 417, 112, 426` — First Fit: 212→Block 2 (288 KB left), 417→Block 5 (183 KB left), 112→Block 2 again (176 KB left), 426 not allocated
- **Banker's Algorithm**, Available `3, 3, 2` with the classic Allocation / Maximum tables — safe, sequence P1 → P3 → P4 → P0 → P2

## Project structure

```
index.html      Home page
cpu.html        CPU Scheduling page
memory.html     Memory Allocation page
page.html       Page Replacement page
disk.html       Disk Scheduling page
banker.html     Deadlock Avoidance page
style.css       Shared styles (white theme)
script.js       Shared logic — all 18 algorithms + animations
README.md       This file
```

## Hosting

This repository is a static site, hosted free on **GitHub Pages** from the `main` branch (`/` root). Any push to `main` redeploys it automatically.
