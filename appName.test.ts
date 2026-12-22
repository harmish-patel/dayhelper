// The app is called DayHelper. `npm run check:names` keeps the old names out of the source.
import fs from 'fs';
import path from 'path';

import { BRAND_NAME } from './shared/utils/brand';

describe('the local app is called DayHelper (issue #3)', () => {
  it('criterion 4: the local brand name is DayHelper', () => {
    expect(BRAND_NAME).toBe('DayHelper');
  });

  it('criterion 4: the first-launch screen names the app', () => {
    const source = fs.readFileSync(
      path.join(__dirname, 'features/profile/LocalSetupScreen.tsx'),
      'utf8',
    );
    expect(source).toContain('WELCOME TO DAYHELPER');
    expect(source).toContain('WHO IS SETTING UP DAYHELPER?');
  });
});
