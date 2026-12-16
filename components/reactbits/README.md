# React Bits components (vendored)

Copied verbatim from [React Bits](https://reactbits.dev) (TypeScript + Tailwind variants, from the
`https://reactbits.dev/r/<Name>-TS-TW.json` registry). React Bits is published under MIT + Commons Clause.

To update one, re-download its registry entry and replace the file. Don't edit these in place:
wrap or configure them from `components/home/` instead. They are excluded from ESLint
(`eslint.config.mjs`) because upstream intentionally updates refs during render.

| Component | Used for | Dependencies |
|---|---|---|
| Aurora | soft animated light behind the hero | none (WebGL) |
| BlurText | hero headline, section headings | motion |
| SplitText | the giant "Healthcare" word | gsap, @gsap/react |
| RotatingText | rotating role in the hero subtitle | motion |
| CountUp | figures in the showcase chips | motion |
| ShinyText | call-to-action label | none |
| Magnet | call-to-action buttons | none |
| SpotlightCard | service cards | none |
| AnimatedContent | scroll-in reveals | gsap |
