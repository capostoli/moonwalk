// Crater positions: IAU/USGS Gazetteer of Planetary Nomenclature (0.01 degree, then snapped to the feature in the DTM).
// Lander and ALSEP: LROC 2016 coordinates. Sample facts: Apollo 15 Preliminary Science Report / Lunar Sample Compendium.
export const SITES = [
  { id: 'elbow', name: 'Elbow Crater', lat: 26.03, lon: 3.60, off: [170, 40], text: 'The first stop anyone ever drove to on the Moon. Scott and Irwin sampled a line of points out from the rim, where Hadley Rille bends below the mountain.', mass: 1.6 },
  { id: 'george', name: 'St. George flank', lat: 25.985, lon: 3.575, off: [0, 0], text: 'A lone boulder on the slope of Mons Hadley Delta. The crew looked underneath it for soil that had been shielded from sunlight and cosmic rays.', mass: 5.0 },
  { id: 'spur', name: 'Spur Crater', lat: 25.98, lon: 3.67, off: [0, -70], text: 'Sample 15415, the Genesis Rock, came from this rim: nearly pure anorthosite about 4.1 billion years old, a piece of early lunar crust.', mass: 0.27 },
  { id: 'dune', name: 'Dune Crater', lat: 26.04, lon: 3.66, off: [-250, 100], text: 'Part of the South Cluster, a chain of secondary craters. Basalt boulders on the rim are full of vesicles left by gas escaping from the lava.', mass: 4.7 },
  { id: 'rille', name: 'Hadley Rille rim', rille: true, text: 'A lava channel about 1.5 km wide and 300 m deep. The layers in the far wall are the only bedrock outcrop any Apollo crew saw in place.', mass: 9.6 },
];
