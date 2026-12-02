# Ugly sweater: the knitter asks

Day 2 of [Advent of AI Slop](https://advent-of-slop.quesma.com): https://p.migdal.pl/advent-of-slop-02-ugly-sweater/

A sweater knits itself, stitch by stitch, and the knitter keeps asking mathematical questions about it: when two
leaning lines cross, whether a repeat comes out whole at the seam, how many holes a sweater has. The answers are
computed from the sweater on the screen. Some questions are rhetorical.

After a story in _Surely You're Joking, Mr. Feynman!_, where talk overheard as analytic geometry turns out to be
about knitting argyle socks.

- `src/patterns.ts`: the pattern bands and the questions that come with them.
- `src/main.ts`: the shape of the sweater, the knitting and the page.
- `?seed=7` gives the same sweater again; `?instant&rows=60` shows it half knitted, without animation.

```sh
pnpm install
pnpm dev      # http://localhost:5173/
pnpm build    # typecheck and build to dist/
```

Vite and TypeScript, published by GitHub Actions on every push to `main`. For agents: [AGENTS.md](AGENTS.md).
