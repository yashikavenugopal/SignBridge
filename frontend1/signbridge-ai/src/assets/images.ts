const svgUri = (svg: string) => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;

const LOGO_SVG = svgUri(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">` +
    `<rect width="64" height="64" rx="16" fill="#FAF3E8"/>` +
    `<path d="M18 39c0-9 6-16 14-16s14 7 14 16" stroke="#BC6C4C" stroke-width="4.5" stroke-linecap="round"/>` +
    `<circle cx="22" cy="21" r="4" fill="#344E41"/>` +
    `<circle cx="42" cy="21" r="4" fill="#D4A373"/>` +
    `<path d="M23 44h18" stroke="#573D32" stroke-width="4" stroke-linecap="round"/>` +
  `</svg>`
);

const AVATAR_SVG = svgUri(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">` +
    `<rect width="64" height="64" rx="32" fill="#EADBC8"/>` +
    `<circle cx="32" cy="24" r="11" fill="#BC6C4C"/>` +
    `<path d="M14 54c3-10 10-15 18-15s15 5 18 15" fill="#573D32"/>` +
  `</svg>`
);

const TRAINING_THUMB_SVG = svgUri(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200" fill="none">` +
    `<rect width="320" height="200" rx="20" fill="#EADBC8"/>` +
    `<circle cx="160" cy="100" r="64" fill="#FAF3E8" stroke="#D4A373" stroke-width="2" stroke-dasharray="6 6"/>` +
    `<path d="M135 128v-28c0-6 5-10 10-10s10 4 10 10v18m0-34v-16c0-5 5-9 10-9s10 4 10 9v26m0-18v-10c0-5 5-9 10-9s10 4 10 9v38c0 18-12 30-28 30h-10c-12 0-22-9-22-22v-14" stroke="#BC6C4C" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>` +
  `</svg>`
);

const MAP_GRID_SVG = svgUri(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260" fill="none">` +
    `<rect width="400" height="260" fill="#3A2820"/>` +
    `<path d="M0 60h400M0 130h400M0 200h400M80 0v260M200 0v260M320 0v260" stroke="#D4A373" stroke-opacity="0.16" stroke-width="1.5"/>` +
    `<path d="M20 220 Q150 140 220 130 T380 45" stroke="#BC6C4C" stroke-opacity="0.5" stroke-width="4" stroke-dasharray="8 6"/>` +
    `<circle cx="200" cy="130" r="38" fill="#BC6C4C" fill-opacity="0.14"/>` +
  `</svg>`
);

export const IMAGES = {
  logo: LOGO_SVG,
  heroBanner: '/images/hero-sign-vision.jpg',
  userAvatar: AVATAR_SVG,
  trainingThumb: TRAINING_THUMB_SVG,
  mapBackground: MAP_GRID_SVG,
  userAvatarAlt: AVATAR_SVG,
};
