const { execFile } = require('node:child_process');
const path = require('node:path');
const { copyFile, mkdir } = require('node:fs/promises');
const { promisify } = require('node:util');
const { version } = require('./package.json');
const { bundleSotnRando, bundlePath } = require('./scripts/bundle-sotnrando.cjs');

const execFileAsync = promisify(execFile);
const windowsIcon = path.join(__dirname, 'assets/icons/castle-moon.ico');
const [owner, name] = (process.env.GITHUB_REPOSITORY || 'ndsmith201/SOTNPresetGenerator').split('/');

// Allow only runtime inputs. In particular, out/ contains local database
// backups, and dist/ may contain development screenshots and test reports.
const runtimeFiles = new Set([
  '/dist/domain/constants.js',
  '/dist/domain/item-initialization.js',
  '/dist/domain/json.js',
  '/dist/domain/option-writes.js',
  '/dist/domain/preset-names.js',
  '/dist/domain/preset-submission.js',
  '/dist/domain/starting-relics.js',
  '/dist/domain/template-options.js',
  '/dist/domain/write-anchors.js',
  '/dist/main.js',
  '/dist/main/community/community-auth.js',
  '/dist/main/community/community-client.js',
  '/dist/main/community/community-service.js',
  '/dist/main/community/setup.js',
  '/dist/main/options/option-ipc.js',
  '/dist/main/options/option-store.js',
  '/dist/main/options/options-database.js',
  '/dist/main/presets/bundled-randomizer.js',
  '/dist/main/presets/installed-presets.js',
  '/dist/main/presets/preset-export.js',
  '/dist/main/presets/preset-generation.js',
  '/dist/main/presets/preset-ipc.js',
  '/dist/main/presets/randomizer-repository.js',
  '/dist/main/presets/randotools-export.js',
  '/dist/main/shell-ipc.js',
  '/dist/main/updates/app-updater.js',
  '/dist/preload.js',
  '/dist/renderer/index.html',
  '/dist/renderer/renderer.js',
  '/dist/renderer/styles.css',
  '/dist/shared/community-options.js',
  '/dist/shared/community-types.js',
  '/dist/shared/update-types.js',
  '/package.json',
  '/database/schema.sql', '/database/options-dump.sql', '/templates/preset-template.json',
  '/database/bundled-options-baseline.json',
  '/database/migrations/001-built-in-option-descriptions.sql',
  '/assets/icons/castle-moon.ico', '/assets/icons/castle-moon.png'
]);
const runtimeDirectories = new Set(['', '/', '/node_modules']);
for (const file of runtimeFiles) {
  for (let dir = path.posix.dirname(file); dir !== '/'; dir = path.posix.dirname(dir)) {
    runtimeDirectories.add(dir);
  }
}

/** @type {import('@electron-forge/shared-types').ForgeConfig} */
module.exports = {
  packagerConfig: {
    asar: true,
    extraResource: [bundlePath],
    icon: windowsIcon,
    executableName: 'SOTNPresetGenerator',
    appBundleId: 'io.github.ndsmith201.sotnpresetgenerator',
    ignore: (filePath) => {
      const normalized = filePath.replaceAll('\\', '/');
      return !runtimeDirectories.has(normalized) && !runtimeFiles.has(normalized) && !normalized.startsWith('/node_modules/');
    }
  },
  rebuildConfig: {},
  makers: [
    {
      name: '@electron-forge/maker-squirrel',
      platforms: ['win32'],
      config: (arch) => ({
        name: 'SOTNPresetGenerator',
        authors: 'ndsmith201',
        exe: 'SOTNPresetGenerator.exe',
        setupIcon: windowsIcon,
        setupExe: `SOTNPresetGenerator-${version}-win32-${arch}-Setup.exe`,
        noMsi: true
      })
    },
    { name: '@electron-forge/maker-zip', platforms: ['win32'], config: {} }
  ],
  publishers: [{
    name: '@electron-forge/publisher-github',
    config: {
      repository: { owner, name },
      draft: true,
      prerelease: version.includes('-'),
      generateReleaseNotes: true,
      tagPrefix: 'v'
    }
  }],
  hooks: {
    prePackage: async () => {
      // Refresh explicitly with npm run options:dump; packaging only validates.
      const { stdout } = await execFileAsync(process.execPath, [path.join(__dirname, 'scripts/export-options.cjs'), '--check'], {
        cwd: __dirname, windowsHide: true, maxBuffer: 10 * 1024 * 1024
      });
      console.log(stdout.trim());
      await bundleSotnRando();
    },
    postMake: async (_config, results) => {
      if (results.length) {
        const destination = path.join(__dirname, 'out/make/options-dump.sql');
        await mkdir(path.dirname(destination), { recursive: true });
        await copyFile(path.join(__dirname, 'database/options-dump.sql'), destination);
        results[0].artifacts.push(destination);
      }
      return results;
    },
    generateAssets: async () => {
      await execFileAsync(process.execPath, [path.join(__dirname, 'scripts/build.mjs')], {
        cwd: __dirname, windowsHide: true, maxBuffer: 10 * 1024 * 1024
      });
    }
  }
};
