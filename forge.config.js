/**
 * @file forge.config.js
 * @description Electron Forge configuration for packaging and building
 * the Radix-Trie Dictionary application into distributable formats.
 *
 * This configuration defines:
 * - packagerConfig: Options for electron-packager (app name, icon, etc.)
 * - makers: Build targets (Squirrel for Windows .exe, ZIP for portable)
 */
module.exports = {
  packagerConfig: {
    name: 'RadixTrieDictionary',
    executableName: 'RadixTrieDictionary',
    asar: true,
    icon: './assets/icon'
  },
  makers: [
    {
      name: '@electron-forge/maker-squirrel',
      config: {
        name: 'RadixTrieDictionary',
        setupExe: 'RadixTrieDictionary-Setup.exe'
      }
    },
    {
      name: '@electron-forge/maker-zip',
      platforms: ['win32']
    }
  ]
};
