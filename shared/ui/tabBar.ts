import type { BottomTabNavigationOptions } from '@react-navigation/bottom-tabs';

import { colors, fonts } from './theme';

// Tab bar styling: white bar, hairline top border, monospace labels, highlighted open tab.
export const tabBarOptions: BottomTabNavigationOptions = {
  tabBarActiveTintColor: colors.accent,
  tabBarInactiveTintColor: colors.mutedForeground,
  tabBarLabelStyle: { fontFamily: fonts.mono, fontSize: 14 },
  tabBarAllowFontScaling: false,
  tabBarStyle: {
    backgroundColor: colors.card,
    borderTopColor: colors.border,
  },
  sceneStyle: { backgroundColor: colors.background },
};
