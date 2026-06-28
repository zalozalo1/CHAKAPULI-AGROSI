import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/context/ThemeContext';

const robotImage = require('../../assets/flying-robot.png');

interface FlyingRobotProps {
  size?: number;
  onPress?: () => void;
  showSpark?: boolean;
}

/**
 * The Agrosi mascot. Renders the rocket-robot artwork and keeps it gently
 * hovering (a soft vertical bob plus a slight sway), with an optional
 * sparkle to hint at its AI assistant role.
 */
export function FlyingRobot({ size = 58, onPress, showSpark = true }: FlyingRobotProps) {
  const { theme } = useTheme();
  const float = useRef(new Animated.Value(0)).current;
  const spark = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(float, {
          toValue: 1,
          duration: 1600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(float, {
          toValue: 0,
          duration: 1600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    ).start();

    Animated.loop(
      Animated.sequence([
        Animated.timing(spark, {
          toValue: 1,
          duration: 1200,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(spark, {
          toValue: 0,
          duration: 1200,
          easing: Easing.in(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    ).start();
  }, [float, spark]);

  const translateY = float.interpolate({ inputRange: [0, 1], outputRange: [0, -8] });
  const rotate = float.interpolate({ inputRange: [0, 1], outputRange: ['-3deg', '3deg'] });
  const sparkOpacity = spark.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] });
  const sparkScale = spark.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1.1] });

  const robot = (
    <Animated.View style={{ transform: [{ translateY }, { rotate }] }}>
      <Image source={robotImage} style={{ width: size, height: size }} resizeMode="contain" />

      {showSpark && (
        <Animated.View
          style={[styles.sparkWrap, { opacity: sparkOpacity, transform: [{ scale: sparkScale }] }]}
        >
          <Ionicons name="sparkles" size={Math.max(12, size * 0.28)} color={theme.colors.warning} />
        </Animated.View>
      )}
    </Animated.View>
  );

  if (onPress) {
    return (
      <Pressable onPress={onPress} hitSlop={10} style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
        {robot}
      </Pressable>
    );
  }
  return robot;
}

const styles = StyleSheet.create({
  sparkWrap: {
    position: 'absolute',
    top: -2,
    right: -4,
  },
});
