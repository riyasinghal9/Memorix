const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');
const fs = require('fs');

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

// Watch monorepo root so hoisted packages (react-native, etc.) are found
config.watchFolders = [monorepoRoot];

// Search mobile's node_modules first, then root for hoisted deps
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(monorepoRoot, 'node_modules'),
];

// The monorepo root has react@18.3.1 (for dashboard) while mobile needs react@19.1.0.
// When react-native (in root node_modules) does require('react'), Node resolution
// finds root's react@18 causing "Cannot read property 'S' of undefined" crash.
//
// This custom resolver intercepts ALL 'react' imports and returns the exact file
// from mobile's react@19.1.0 installation.
const mobileReactDir = path.resolve(projectRoot, 'node_modules/react');

function resolveReactFile(moduleName) {
  if (moduleName === 'react') {
    // Main entry - read package.json to find the right entry point
    return path.join(mobileReactDir, 'index.js');
  }
  // Subpath like 'react/jsx-runtime', 'react/jsx-dev-runtime', 'react/package.json'
  const subpath = moduleName.slice('react/'.length);
  const candidate = path.join(mobileReactDir, subpath);

  // Try exact path, then with .js extension
  if (fs.existsSync(candidate)) return candidate;
  if (fs.existsSync(candidate + '.js')) return candidate + '.js';
  if (fs.existsSync(path.join(candidate, 'index.js'))) return path.join(candidate, 'index.js');

  return null;
}

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'react' || moduleName.startsWith('react/')) {
    const filePath = resolveReactFile(moduleName);
    if (filePath) {
      return { type: 'sourceFile', filePath };
    }
  }
  // Default resolution for everything else
  return context.resolveRequest(
    { ...context, resolveRequest: undefined },
    moduleName,
    platform,
  );
};

module.exports = config;

