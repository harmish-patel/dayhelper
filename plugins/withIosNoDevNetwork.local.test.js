/* global describe, it, expect */
const plugin = require('./withIosNoDevNetwork');

describe('withIosNoDevNetwork', () => {
  it('criterion 4: drops the dev launcher local-network keys and keeps the rest', () => {
    const plist = {
      CFBundleDisplayName: 'DayHelper',
      NSCameraUsageDescription: 'DayHelper uses the camera.',
      NSLocalNetworkUsageDescription: 'Expo Dev Launcher uses the network',
      NSBonjourServices: ['_expo._tcp'],
      NSAppTransportSecurity: { NSAllowsLocalNetworking: true },
    };
    plugin.removeDevNetworkKeys(plist);
    expect(plist).toEqual({
      CFBundleDisplayName: 'DayHelper',
      NSCameraUsageDescription: 'DayHelper uses the camera.',
    });
  });
});
