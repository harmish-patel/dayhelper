import { Ionicons } from '@expo/vector-icons';
import type { BottomTabNavigationOptions } from '@react-navigation/bottom-tabs';
import { Text } from 'react-native';

import { shownTabs, type TabName } from '../store/prefStore';
import { tabBarOptions } from './tabBar';

// The bottom tabs in order. App.tsx supplies the header and screens.
// The tab bar labels are 14 sp, which does not fit "Medications" or "Appointments" in a fifth of
// the screen width, so those two use a shorter word; the full name stays the accessibility label.
const TAB_LABELS: Record<string, string> = {
  Medications: 'Meds',
  Appointments: 'Appts',
};

const TAB_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  Journal: 'book-outline',
  Medications: 'medkit-outline',
  Tasks: 'clipboard-outline',
  Appointments: 'calendar-outline',
  Profile: 'person-outline',
};

export function tabScreenOptions(
  routeName: string,
): BottomTabNavigationOptions {
  const tabs = shownTabs();
  return {
    ...tabBarOptions,
    // Custom label so the text follows the phone's text size but cannot outgrow its tab.
    tabBarLabel: ({ color }) => (
      <Text
        maxFontSizeMultiplier={1.1}
        numberOfLines={1}
        style={[tabBarOptions.tabBarLabelStyle, { color }]}
      >
        {TAB_LABELS[routeName] ?? routeName}
      </Text>
    ),
    // Keeps the full name and the position ("Tab 3 of 5, Medications"); the e2e selectors
    // '.*, Medications' match it.
    tabBarAccessibilityLabel: `Tab ${tabs.indexOf(routeName as TabName) + 1} of ${tabs.length}, ${routeName}`,
    tabBarIcon: ({ color, size }) => (
      <Ionicons name={TAB_ICONS[routeName]} size={size} color={color} />
    ),
  };
}
