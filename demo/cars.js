// The engines as the page shows them: ten layouts of three cars, colours, and where each cylinder or rotor stands in the drawing.
// The first car in each group is the general example. banks and slots are in firing order, slot 1 at the front.
import { cars } from '../dist/glasspack.js'
const alternate = (n) => Array.from({ length: n }, (_, i) => i % 2)
export const groups = [
  { id: 'inline-4', name: 'Inline four', cars: ['inline-4', 'inline-4-cam', 'inline-4-rally'], draw: 'Inline', banks: [0, 0, 0, 0], slots: [1, 3, 4, 2] },
  { id: 'boxer-4', name: 'Boxer four', cars: ['boxer-4', 'boxer-4-aircooled', 'boxer-4-even'], draw: 'Flat', banks: [0, 0, 1, 1], slots: [1, 2, 1, 2] },
  { id: 'inline-6', name: 'Straight six', cars: ['inline-6', 'inline-6-classic', 'inline-6-race'], draw: 'Inline', banks: [0, 0, 0, 0, 0, 0], slots: [1, 5, 3, 6, 2, 4] },
  { id: 'v6', name: 'V6', cars: ['v6', 'v6-sport', 'v6-oddfire'], draw: 'V', banks: alternate(6), slots: [1, 1, 2, 2, 3, 3] },
  { id: 'flat-6', name: 'Flat six', cars: ['flat-6', 'flat-6-aircooled', 'flat-6-race'], draw: 'Flat', banks: alternate(6), slots: [1, 3, 2, 1, 3, 2] },
  { id: 'v8', name: 'Cross-plane V8', cars: ['v8', 'v8-truck', 'v8-race'], draw: 'V', banks: [0, 1, 0, 0, 1, 0, 1, 1], slots: [1, 3, 3, 4, 2, 2, 4, 1] },
  { id: 'v8-flat', name: 'Flat-plane V8', cars: ['v8-flat', 'v8-flat-tourer', 'v8-flat-race'], draw: 'V', banks: alternate(8), slots: [1, 1, 3, 3, 4, 4, 2, 2] },
  { id: 'v10', name: 'V10', cars: ['v10-sport', 'v10-highrev', 'v10-truck'], draw: 'V', banks: alternate(10), slots: [1, 3, 5, 2, 3, 5, 2, 4, 4, 1] },
  { id: 'v12', name: 'V12', cars: ['v12', 'v12-classic', 'v12-race'], draw: 'V', banks: alternate(12), slots: [1, 1, 5, 5, 3, 3, 6, 6, 2, 2, 4, 4] },
  { id: 'rotary', name: 'Rotary', cars: ['rotary-2', 'rotary-2-race', 'rotary-4-race'], draw: 'Rotary', banks: [0, 0, 0, 0], slots: [1, 2, 3, 4] },
]
// Page colour and ink.
const colours = {
  'inline-4': ['#2f7a33', '#ffffff'],
  'inline-4-cam': ['#a6d86c', '#12240a'],
  'inline-4-rally': ['#1a451b', '#ffffff'],
  'boxer-4': ['#ff6426', '#1c0a02'],
  'boxer-4-aircooled': ['#ffbd85', '#2a1000'],
  'boxer-4-even': ['#963500', '#ffffff'],
  'inline-6': ['#1540b8', '#ffffff'],
  'inline-6-classic': ['#0f1f57', '#ffffff'],
  'inline-6-race': ['#82b4ff', '#07112b'],
  'v6': ['#5b3a9c', '#ffffff'],
  'v6-sport': ['#bda3f5', '#170a2e'],
  'v6-oddfire': ['#2e1a4e', '#ffffff'],
  'flat-6': ['#c2185b', '#ffffff'],
  'flat-6-aircooled': ['#ff9fc2', '#2e0616'],
  'flat-6-race': ['#6b0a33', '#ffffff'],
  'v8': ['#c4201b', '#ffffff'],
  'v8-truck': ['#6b1212', '#ffffff'],
  'v8-race': ['#ff6558', '#1c0503'],
  'v8-flat': ['#0b6e6e', '#ffffff'],
  'v8-flat-tourer': ['#083f42', '#ffffff'],
  'v8-flat-race': ['#55d3ca', '#04201f'],
  'v10-sport': ['#ffc800', '#141414'],
  'v10-highrev': ['#fff08a', '#1f1b00'],
  'v10-truck': ['#7a5c00', '#ffffff'],
  'v12': ['#565664', '#ffffff'],
  'v12-classic': ['#cfcfd9', '#17171d'],
  'v12-race': ['#18181d', '#ffffff'],
  'rotary-2': ['#d3e234', '#1c2000'],
  'rotary-2-race': ['#5d6a08', '#ffffff'],
  'rotary-4-race': ['#2c3303', '#ffffff'],
}
export const specs = Object.fromEntries(Object.values(cars).map((c) => [c.id, { ...c.engine, cylinders: c.cylinders }]))
export const engines = groups.flatMap((g) => g.cars.map((id) => {
  const s = specs[id], [ground, ink] = colours[id]
  return { id, group: g.id, name: cars[id].name, ground, ink, layout: g.draw, count: s.cylinders.length, idle: s.idleRpm, redline: s.redlineRpm, camRpm: s.camRpm,
    cylinders: s.cylinders.map((c, i) => [c.angle, g.banks[i], g.slots[i], c.headerM]) }
}))
