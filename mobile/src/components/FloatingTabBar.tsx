import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type {
  BottomTabBarProps,
  BottomTabNavigationOptions,
} from '@react-navigation/bottom-tabs';
import { useTheme } from '@/context/ThemeContext';
import type { ThemeColors } from '@/types';

const BAR_HEIGHT = 62;
const ICON_BOX = 28;
const PILL_WIDTH = 50;
const PILL_HEIGHT = 32;

type TabItemProps = {
  options: BottomTabNavigationOptions;
  focused: boolean;
  colors: ThemeColors;
  label?: string;
  onPress: () => void;
  onLongPress: () => void;
};

/**
 * A single tab. It lives in a fixed, equal-width slot and never moves
 * sideways. Focus only animates *in place*: a soft pill fades/scales in
 * behind the icon, the icon cross-fades from muted to the brand colour and
 * lifts a couple of pixels, and the label brightens.
 */
function TabItem({
  options,
  focused,
  colors,
  label,
  onPress,
  onLongPress,
}: TabItemProps) {
  const anim = useRef(new Animated.Value(focused ? 1 : 0)).current;

  useEffect(() => {
    Animated.spring(anim, {
      toValue: focused ? 1 : 0,
      useNativeDriver: true,
      damping: 15,
      stiffness: 170,
      mass: 0.8,
    }).start();
  }, [focused, anim]);

  const pillScale = anim.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] });
  const iconLift = anim.interpolate({ inputRange: [0, 1], outputRange: [0, -2] });
  const flatOpacity = anim.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });

  const flatIcon = options.tabBarIcon?.({ focused: false, color: colors.textFaint, size: 24 });
  const activeIcon = options.tabBarIcon?.({ focused: true, color: colors.primary, size: 24 });

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="button"
      accessibilityState={focused ? { selected: true } : {}}
      accessibilityLabel={label}
      style={styles.item}
    >
      <View style={styles.iconWrap}>
        <Animated.View
          style={[
            styles.pill,
            {
              backgroundColor: colors.primarySoft,
              opacity: anim,
              transform: [{ scale: pillScale }],
            },
          ]}
        />
        <Animated.View style={[styles.iconBox, { transform: [{ translateY: iconLift }] }]}>
          <Animated.View style={[styles.iconLayer, { opacity: flatOpacity }]}>{flatIcon}</Animated.View>
          <Animated.View style={[styles.iconLayer, { opacity: anim }]}>{activeIcon}</Animated.View>
        </Animated.View>
      </View>
      <Text
        numberOfLines={1}
        style={[styles.label, { color: focused ? colors.primary : colors.textFaint }]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * Full-width bottom navigation bar. It spans the entire screen, sits flush
 * to the bottom edge (respecting the safe-area inset) and gives every tab a
 * fixed equal-width slot, so the icons never shuffle when you change tabs.
 */
export function FloatingTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: theme.colors.tabBar,
          borderTopColor: theme.colors.border,
          shadowColor: theme.colors.shadow,
          paddingBottom: insets.bottom > 0 ? insets.bottom : 10,
        },
      ]}
    >
      <View style={styles.row}>
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const focused = state.index === index;

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!focused && !event.defaultPrevented) {
              navigation.navigate(route.name, route.params);
            }
          };

          const onLongPress = () => {
            navigation.emit({ type: 'tabLongPress', target: route.key });
          };

          return (
            <TabItem
              key={route.key}
              options={options}
              focused={focused}
              colors={theme.colors}
              label={options.tabBarAccessibilityLabel ?? options.title}
              onPress={onPress}
              onLongPress={onLongPress}
            />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    width: '100%',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 12,
  },
  row: {
    flexDirection: 'row',
    height: BAR_HEIGHT,
    alignItems: 'center',
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: BAR_HEIGHT,
  },
  iconWrap: {
    width: PILL_WIDTH,
    height: PILL_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    position: 'absolute',
    width: PILL_WIDTH,
    height: PILL_HEIGHT,
    borderRadius: PILL_HEIGHT / 2,
  },
  iconBox: {
    width: ICON_BOX,
    height: ICON_BOX,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconLayer: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    marginTop: 3,
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
});
