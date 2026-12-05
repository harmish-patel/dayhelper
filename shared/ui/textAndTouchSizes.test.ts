/// <reference types="node" />
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

import { tabBarOptions } from './tabBar';

const ROOT = join(__dirname, '..', '..');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      return name === '__snapshots__' ? [] : sourceFiles(path);
    }
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)
      ? [path]
      : [];
  });
}

const files = [
  // Both flavors' root.
  join(ROOT, 'App.connected.tsx'),
  join(ROOT, 'App.local.tsx'),
  ...sourceFiles(join(ROOT, 'features')),
  ...sourceFiles(join(ROOT, 'shared')),
];

describe('text and touch sizes (story 63)', () => {
  it('criterion 1: no style in the app declares a font size under 14', () => {
    const small: string[] = [];
    for (const file of files) {
      readFileSync(file, 'utf8')
        .split('\n')
        .forEach((line, i) => {
          const m = line.match(/fontSize(?::|=\{?)\s*(\d+(?:\.\d+)?)/);
          if (m && Number(m[1]) < 14) small.push(`${file}:${i + 1} ${m[1]}`);
        });
    }
    expect(small).toEqual([]);
  });

  it('criterion 4: the bottom tab labels are 14 sp', () => {
    expect(tabBarOptions.tabBarLabelStyle).toMatchObject({ fontSize: 14 });
  });

  it('criterion 7: tab labels follow the phone text size (scaling is not switched off)', () => {
    expect(tabBarOptions.tabBarAllowFontScaling).not.toBe(false);
  });

  it('criterion 2: no screen uses react-native TouchableOpacity directly except the dose chip', () => {
    const direct = files
      .filter(
        (f) => !f.endsWith('Touchable.tsx') && !f.endsWith('DoseChip.tsx'),
      )
      .filter((f) => /\bTouchableOpacity\b/.test(readFileSync(f, 'utf8')));
    expect(direct).toEqual([]);
  });

  it('criterion 2: files using Pressable or other touchables declare a 44 dp minimum size', () => {
    const missing = files
      // Touchable.tsx applies touchableStyle (MIN_TOUCH_SIZE) to its Pressable too; DoseChip
      // reaches 44 dp with hitSlop (checked in DoseChip.test).
      .filter(
        (f) => !f.endsWith('Touchable.tsx') && !f.endsWith('DoseChip.tsx'),
      )
      .map((f) => ({ f, src: readFileSync(f, 'utf8') }))
      .filter(({ src }) =>
        /\b(Pressable|TouchableHighlight|TouchableWithoutFeedback)\b/.test(src),
      )
      .filter(({ src }) => !/min(Width|Height):\s*44/.test(src))
      .map(({ f }) => f);
    expect(missing).toEqual([]);
  });
});
