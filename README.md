# Advent of AI Slop [day 2] Ugly sweater

Day 2 of [Advent of AI Slop](https://advent-of-slop.quesma.com): https://p.migdal.pl/advent-of-slop-02-ugly-sweater/

One thread, two needles, loop after loop: an ugly sweater knits itself, and the knitter asks short mathematical
questions about what is on the needles. Where two leaning lines meet, whether a repeat fits around the body, how
many holes a sweater has. The answers are computed from the sweater being knitted. Some questions are rhetorical.

Click a yarn ball and the spare balls roll out; the one you pick is used from the next stitch on. Click a pattern swatch and the band on the needles is unravelled and
knitted again in that pattern.

Pick who it is for: an elf, a male body, a female body, someone tall, a dog, an octopus or a crab.

After a story in _Surely You're Joking, Mr. Feynman!_, where talk overheard as analytic geometry turns out to be
about knitting argyle socks.

- `src/patterns.ts`: the pattern bands and the questions that come with them.
- `src/forms.ts`: the shapes: who the sweater is for.
- `src/main.ts`: the thread, the needles, the yarn shelf and the timing.
- `?seed=7` gives the same sweater again; `?form=crab` starts with that shape.

```sh
pnpm install
pnpm dev      # http://localhost:5173/
pnpm build    # typecheck and build to dist/
```

Vite and TypeScript, published by GitHub Actions on every push to `main`. For agents: [AGENTS.md](AGENTS.md).
