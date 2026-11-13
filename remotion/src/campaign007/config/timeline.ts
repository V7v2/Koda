export const TIMELINE = {
  fps: 30,
  totalDurationFrames: 1200, // 40 seconds @ 30fps
  scenes: {
    scene01: {
      from: 0,
      duration: 150, // 00:00 - 00:05 (5s)
      name: "The Interruption",
    },
    scene02: {
      from: 150,
      duration: 180, // 00:05 - 00:11 (6s)
      name: "The Fragmentation",
    },
    scene03: {
      from: 330,
      duration: 180, // 00:11 - 00:17 (6s)
      name: "The Koda Reveal",
    },
    scene04: {
      from: 510,
      duration: 330, // 00:17 - 00:28 (11s)
      name: "The Product",
    },
    scene05: {
      from: 840,
      duration: 210, // 00:28 - 00:35 (7s)
      name: "The Philosophy",
    },
    scene06: {
      from: 1050,
      duration: 150, // 00:35 - 00:40 (5s)
      name: "The Final Brand Frame",
    },
  },
  motionTest: {
    duration: 180, // 6 seconds @ 30fps
  },
};
