import type { BottomTabNavigationOptions } from '@react-navigation/bottom-tabs';

import { colors, fonts } from './theme';

// Tab bar styling: white bar, hairline top border, monospace labels, highlighted open tab.
export const tabBarOptions: BottomTabNavigationOptions = {
  tabBarActiveTintColor: colors.primary,
  tabBarInactiveTintColor: colors.mutedForeground,
  tabBarLabelStyle: { fontFamily: fonts.mono, fontSize: 10 },
  tabBarStyle: {
    backgroundColor: colors.card,
    borderTopColor: colors.border,
  },
  sceneStyle: { backgroundColor: colors.background },
};
