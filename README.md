# CC Inspo Sites (scroll edition)

Scroll-driven presentation of the CC web design references, styled with the Roar Media brand guidelines.

Video version: the skyline is a background video and only the site is 3D. A tower crane lifts one floor per reference as you scroll. Each time a floor goes up, the panel on the left shows that site's screenshot with the copy below it. After the roof is placed the camera rises to a top-down site plan. Built with Three.js, GSAP ScrollTrigger and Lenis. No build step.

## Run it locally

Needs Node 18 or newer. No install step, no dependencies.

```
cd CC-inspo-sites-3d
npm start
```

This starts a local server at http://localhost:3000 and opens it in the browser. Stop it with Ctrl+C.

- Other port: `npm start -- --port 4000`
- Without opening the browser: `npm run serve`

Everything (Three.js, GSAP, Lenis and the Instrument fonts) is bundled in `vendor/` and `fonts/`, so the presentation works offline.

## Editing

- Site copy, tags and links: `js/sites.js`
- Screenshots: `assets/shots/` (1440 x 900 JPG, named by site id)
- Scene and scroll choreography: `js/main.js` (scale and positions are constants near the top of section 4)
- 3D models: tower and crane in `assets/sketchfab/`, background video in `assets/video/`
- Sky HDRI: `assets/env/`, ground textures: `assets/textures/`
- Brand tokens and layout: `css/style.css`

On screens narrower than 900px, or with reduced motion turned on, the sites section becomes a simple scrolling list.

## Asset credits

All CC-BY credits are also shown in the page footer.

- Tower: "MetLife Building" (https://sketchfab.com/3d-models/metlife-building-32d3a4a1810a4d64abb9547bb661f7f3) by NanoRay, CC-BY 4.0. Modified: logo lettering removed, cut into floors.
- Background video: "A Footage of a River with a City Background" (https://www.pexels.com/video/a-footage-of-a-river-with-a-city-background-5825783/), Pexels License. Re-encoded without audio.
- Tower crane: "Tower crane KB-160" (https://sketchfab.com/3d-models/tower-crane-kb-160-b473c900833648ee937646989f4e00a4) by Randonavt, CC-BY 4.0.
- Lighting HDRI "Kloofendal 48d Partly Cloudy (Pure Sky)" and ground texture "Sandy Gravel 02": Poly Haven, CC0.
