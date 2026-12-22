import { Ionicons } from '@expo/vector-icons';

import type { CareRoutineCategory } from '../types';
import { colors } from '../ui';

// The one place that says which icon stands for a task's category (Tasks and Journal).
export const CATEGORY_ICONS = {
  HEALTH: 'heart-outline',
  HOME: 'home-outline',
  ERRANDS: 'cart-outline',
  PERSONAL: 'person-outline',
} as const satisfies Record<CareRoutineCategory, string>;

// Decoration only: the card says the category in words, so a screen reader skips the icon.
export default function CategoryIcon({
  category,
  size,
}: {
  category: CareRoutineCategory;
  size: number;
}) {
  return (
    <Ionicons
      testID={`category-icon-${category}`}
      name={CATEGORY_ICONS[category]}
      size={size}
      color={colors.primary}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}
