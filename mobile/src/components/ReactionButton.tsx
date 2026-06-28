import React, { useRef, useState } from 'react';
import {
  Animated,
  Pressable,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ReactionCounts, ReactionType } from '@/types';
import { useTheme } from '@/context/ThemeContext';
import { radius } from '@/theme/themes';
import { getReactionTotal, REACTIONS, REACTION_TYPES } from '@/utils/reactions';
import { ThemedText } from './Themed';

const REACTION_ICONS: Record<ReactionType, keyof typeof Ionicons.glyphMap> = {
  like: 'thumbs-up-outline',
  love: 'heart-outline',
  laugh: 'happy-outline',
  care: 'heart-circle-outline',
  wow: 'sparkles-outline',
};

interface ReactionButtonProps {
  counts?: ReactionCounts;
  selected?: ReactionType;
  onSelect: (reaction: ReactionType) => void;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function ReactionButton({
  counts,
  selected,
  onSelect,
  compact = false,
  style,
}: ReactionButtonProps) {
  const { theme } = useTheme();
  const [pickerOpen, setPickerOpen] = useState(false);
  const pickerAnim = useRef(new Animated.Value(0)).current;
  const popAnim = useRef(new Animated.Value(1)).current;
  const total = getReactionTotal(counts);
  const selectedReaction = selected ? REACTIONS[selected] : undefined;

  const openPicker = () => {
    setPickerOpen(true);
    Animated.spring(pickerAnim, {
      toValue: 1,
      useNativeDriver: true,
      friction: 7,
      tension: 130,
    }).start();
  };

  const closePicker = () => {
    Animated.timing(pickerAnim, {
      toValue: 0,
      duration: 120,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) setPickerOpen(false);
    });
  };

  const runReactionAnimation = () => {
    popAnim.setValue(0.85);
    Animated.spring(popAnim, {
      toValue: 1,
      useNativeDriver: true,
      friction: 3,
      tension: 220,
    }).start();
  };

  const choose = (reaction: ReactionType) => {
    closePicker();
    runReactionAnimation();
    onSelect(reaction);
  };

  const tapDefault = () => {
    if (pickerOpen) {
      closePicker();
      return;
    }
    choose(selected ?? 'like');
  };

  return (
    <View style={[styles.root, style]}>
      {pickerOpen && (
        <Animated.View
          style={[
            styles.picker,
            compact && styles.compactPicker,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
              shadowColor: theme.colors.shadow,
              opacity: pickerAnim,
              transform: [
                {
                  translateY: pickerAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [10, 0],
                  }),
                },
                {
                  scale: pickerAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.9, 1],
                  }),
                },
              ],
            },
          ]}
        >
          {REACTION_TYPES.map((type) => {
            const reaction = REACTIONS[type];
            return (
              <Pressable
                key={type}
                onPress={() => choose(type)}
                accessibilityLabel={reaction.label}
                style={({ pressed }) => [
                  styles.pickerItem,
                  compact && styles.compactPickerItem,
                  {
                    opacity: pressed ? 0.7 : 1,
                  },
                ]}
              >
                <Ionicons
                  name={REACTION_ICONS[type]}
                  size={compact ? 24 : 28}
                  color={reaction.color}
                />
              </Pressable>
            );
          })}
        </Animated.View>
      )}

      <Pressable
        onPress={tapDefault}
        onLongPress={openPicker}
        delayLongPress={260}
        style={({ pressed }) => [
          styles.button,
          compact && styles.compactButton,
          {
            opacity: pressed ? 0.72 : 1,
          },
        ]}
        hitSlop={6}
      >
        <Animated.View style={[styles.buttonIcon, { transform: [{ scale: popAnim }] }]}>
          {selectedReaction ? (
            <Ionicons
              name={REACTION_ICONS[selected as ReactionType]}
              size={compact ? 16 : 19}
              color={selectedReaction.color}
            />
          ) : (
            <Ionicons
              name="thumbs-up-outline"
              size={compact ? 15 : 18}
              color={theme.colors.textMuted}
            />
          )}
        </Animated.View>
        {total > 0 && (
          <ThemedText
            variant="caption"
            weight="700"
            color={selectedReaction ? selectedReaction.color : theme.colors.textFaint}
          >
            {total}
          </ThemedText>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'relative',
    alignSelf: 'flex-start',
    overflow: 'visible',
  },
  picker: {
    position: 'absolute',
    left: 0,
    bottom: 42,
    zIndex: 20,
    flexDirection: 'row',
    gap: 7,
    padding: 8,
    borderRadius: radius.pill,
    borderWidth: 1,
    shadowOpacity: 0.16,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 16,
    elevation: 8,
  },
  compactPicker: {
    bottom: 34,
    padding: 6,
    gap: 5,
  },
  pickerItem: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  compactPickerItem: {
    width: 40,
    height: 40,
  },
  button: {
    minHeight: 36,
    paddingHorizontal: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  compactButton: {
    minHeight: 30,
    paddingHorizontal: 0,
    gap: 5,
  },
  buttonIcon: {
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
});
