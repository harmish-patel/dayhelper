// The app flavor for Metro and Jest (metro.config.js, jest.config.js, jest.local.config.js).
// app.config.js reads APP_FLAVOR too; TypeScript gets it from tsconfig.json / tsconfig.local.json.
const FLAVORS = ['connected', 'local'];

function currentFlavor() {
  const flavor = process.env.APP_FLAVOR || 'connected';
  if (!FLAVORS.includes(flavor)) {
    throw new Error(
      `Invalid APP_FLAVOR "${flavor}". Expected one of: ${FLAVORS.join(', ')}`,
    );
  }
  return flavor;
}

// ['ts', 'tsx'] -> ['local.ts', 'local.tsx'] for the local flavor. Resolvers try these before
// the plain extensions, so `./App` finds App.local.tsx first.
function flavorExtensions(extensions, flavor = currentFlavor()) {
  return extensions
    .filter((ext) => ['ts', 'tsx', 'js', 'jsx'].includes(ext))
    .map((ext) => `${flavor}.${ext}`);
}

// Jest's default list, which jest-expo does not change.
const JEST_DEFAULT_EXTENSIONS = [
  'js',
  'mjs',
  'cjs',
  'jsx',
  'ts',
  'tsx',
  'json',
  'node',
];

// The Jest config both flavors share (jest.config.js, jest.local.config.js). The flavor's
// extensions come first, as in metro.config.js: `./App` finds App.<flavor>.tsx.
function jestConfigFor(flavor) {
  return {
    preset: 'jest-expo',
    setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
    moduleFileExtensions: [
      ...flavorExtensions(JEST_DEFAULT_EXTENSIONS, flavor),
      ...JEST_DEFAULT_EXTENSIONS,
    ],
    testPathIgnorePatterns: ['/node_modules/', '/.expo/'],
  };
}

module.exports = { FLAVORS, currentFlavor, flavorExtensions, jestConfigFor };
