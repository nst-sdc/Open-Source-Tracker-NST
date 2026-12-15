/**
 * lib/org-themes.ts
 *
 * "GSoC for fun": GSoC organisations grouped by what you would enjoy making
 * (art, editing tools, music, robots, tools that teach coding), for the
 * themes view of the organisations page. Picked by hand from the official
 * 2025 and 2026 organisation lists; years, logos and project counts come from
 * data/gsoc-orgs.json at render time. One organisation can sit in several themes.
 */

export type ThemeKey = 'arts' | 'edit' | 'music' | 'robot' | 'learn';

export interface OrgTheme {
  key: ThemeKey;
  title: string;
  /** One line that sells the theme to a student. */
  hook: string;
  /** Solid colour, the gradient's second stop, and the ink used on light ground. */
  from: string;
  to: string;
  ink: string;
  orgs: Array<{ slug: string; note: string }>;
}

export const ORG_THEMES: OrgTheme[] = [
  {
    key: 'arts', title: 'Arts & animation', hook: 'Paint, draw, model in 3D and animate. Build the tools artists use.',
    from: '#e11d48', to: '#f97316', ink: '#be123c',
    orgs: [
      { slug: 'blender-foundation', note: '3D modelling, animation and rendering' },
      { slug: 'synfig', note: '2D vector animation' },
      { slug: 'gnu-image-manipulation-program', note: 'GIMP: image editing and digital painting' },
      { slug: 'inkscape', note: 'Vector illustration and drawing' },
      { slug: 'graphite', note: 'Node-based art and design editor' },
      { slug: 'kde-community', note: 'Krita for painting, Kdenlive for video' },
      { slug: 'processing-foundation', note: 'p5.js and Processing: art with code' },
      { slug: 'society-for-arts-and-technology-sat', note: 'Immersive art and telepresence' },
      { slug: 'humanai', note: 'AI for the arts and humanities' },
      { slug: 'freecad', note: '3D parametric modelling' },
      { slug: 'brl-cad', note: '3D CAD and ray-traced rendering' },
      { slug: 'tiled', note: '2D map and level editor for games' },
      { slug: 'scummvm', note: 'Keeps classic adventure games alive' },
    ],
  },
  {
    key: 'edit', title: 'Editing tools', hook: 'Photo, video, vector and text editors used by millions every day.',
    from: '#2563eb', to: '#06b6d4', ink: '#1d4ed8',
    orgs: [
      { slug: 'gnu-image-manipulation-program', note: 'Photo and image editor' },
      { slug: 'inkscape', note: 'Vector graphics editor' },
      { slug: 'kde-community', note: 'Kdenlive video editor, Krita, Kate' },
      { slug: 'blender-foundation', note: 'Has its own video sequence editor' },
      { slug: 'graphite', note: 'Graphics editor in Rust' },
      { slug: 'synfig', note: 'Animation editor' },
      { slug: 'ffmpeg', note: 'The engine behind most video editing' },
      { slug: 'videolan', note: 'VLC and its media libraries' },
      { slug: 'ccextractor-development', note: 'Subtitles and video processing' },
      { slug: 'tiled', note: 'Game level editor' },
      { slug: 'neovim', note: 'Text and code editor' },
      { slug: 'libreoffice', note: 'Documents, spreadsheets and slides' },
      { slug: 'moganlab', note: 'Editor for academic and maths writing' },
      { slug: 'joplin', note: 'Notes and Markdown editor' },
      { slug: 'jabref-ev', note: 'Reference and bibliography editor' },
    ],
  },
  {
    key: 'music', title: 'Music & audio', hook: 'DJ apps, synths, sound engines and music discovery.',
    from: '#7c3aed', to: '#ec4899', ink: '#6d28d9',
    orgs: [
      { slug: 'mixxx', note: 'DJ mixing app' },
      { slug: 'grame', note: 'Faust: build audio effects and synths' },
      { slug: 'metabrainz-foundation-inc', note: 'MusicBrainz and ListenBrainz' },
      { slug: 'sugar-labs', note: 'Music Blocks: learn music and code together' },
      { slug: 'pharo-consortium', note: 'Live-coding music among its projects' },
      { slug: 'society-for-arts-and-technology-sat', note: 'Spatial audio tools' },
      { slug: 'ffmpeg', note: 'Audio encoding, filters and streaming' },
      { slug: 'videolan', note: 'Audio and video playback' },
    ],
  },
  {
    key: 'robot', title: 'Robotics & hardware', hook: 'Drones, rovers, robot arms, chips and the code that moves them.',
    from: '#f59e0b', to: '#ef4444', ink: '#b45309',
    orgs: [
      { slug: 'open-robotics', note: 'ROS and the Gazebo simulator' },
      { slug: 'ardupilot', note: 'Autopilot for drones, rovers and boats' },
      { slug: 'jderobot', note: 'Robotics apps and Robotics Academy' },
      { slug: 'dora-rs-tb', note: 'Dataflow framework for AI robots' },
      { slug: 'pal-robotics', note: 'Humanoid and service robots' },
      { slug: 'kornia', note: 'Computer vision for robots' },
      { slug: 'opencv', note: 'Computer vision library' },
      { slug: 'librecube-initiative', note: 'Open source space robotics' },
      { slug: 'mbdyn', note: 'Multibody dynamics simulation' },
      { slug: 'open-technologies-alliance-gfoss', note: 'Robotics and open hardware' },
      { slug: 'eclipse-foundation', note: 'Robotics, automotive and IoT' },
      { slug: 'beagleboardorg', note: 'Open hardware boards for makers' },
      { slug: 'fossasia-bg', note: 'PSLab: a pocket science lab' },
      { slug: 'free-and-open-source-silicon-foundation', note: 'Open chip design tools' },
      { slug: 'the-openroad-initiative', note: 'Open chip design flow' },
      { slug: 'micro-electronics-research-lab-uitu', note: 'RISC-V processors and embedded' },
      { slug: 'rtems-project', note: 'Real-time OS for spacecraft' },
    ],
  },
  {
    key: 'learn', title: 'Learn-to-code tools', hook: 'Build the apps that teach the next kid to code.',
    from: '#16a34a', to: '#84cc16', ink: '#15803d',
    orgs: [
      { slug: 'sugar-labs', note: 'Music Blocks and Turtle Blocks for children' },
      { slug: 'processing-foundation', note: 'p5.js: learn to program through art' },
      { slug: 'mit-app-inventor', note: 'Build apps with blocks' },
      { slug: 'international-catrobat-association', note: 'Pocket Code: visual coding on phones' },
      { slug: 'circuitverseorg', note: 'Build and learn logic circuits' },
      { slug: 'omegaup', note: 'Competitive programming practice' },
      { slug: 'jderobot', note: 'Robotics Academy: learn robot programming' },
      { slug: 'submitty', note: 'Autograding for programming classes' },
      { slug: 'oppia-foundation', note: 'Interactive, tutor-like lessons' },
      { slug: 'learning-equality', note: 'Kolibri: offline learning platform' },
      { slug: 'learning-unlimited', note: 'Platform for student-run teaching' },
      { slug: 'scala-center', note: 'Scala tooling and education' },
      { slug: 'ankidroid', note: 'Flashcards for learning anything' },
      { slug: 'sagemath', note: 'Maths software used in teaching' },
      { slug: 'kiwix', note: 'Offline Wikipedia and learning content' },
    ],
  },
];

export const THEME_KEYS: ReadonlySet<string> = new Set(ORG_THEMES.map((t) => t.key));
