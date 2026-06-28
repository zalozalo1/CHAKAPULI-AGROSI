import React, { useEffect, useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/context/ThemeContext';
import { radius } from '@/theme/themes';

interface ZoomableImageProps {
  uri: string;
  height?: number;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
}

export function ZoomableImage({
  uri,
  height,
  borderRadius = radius.md,
  style,
}: ZoomableImageProps) {
  const { theme } = useTheme();
  const { width, height: screenHeight } = useWindowDimensions();
  const [open, setOpen] = useState(false);
  const [aspectRatio, setAspectRatio] = useState<number | null>(null);

  useEffect(() => {
    let mounted = true;

    Image.getSize(
      uri,
      (imageWidth, imageHeight) => {
        if (mounted && imageWidth > 0 && imageHeight > 0) {
          setAspectRatio(imageWidth / imageHeight);
        }
      },
      () => {
        if (mounted) setAspectRatio(4 / 3);
      },
    );

    return () => {
      mounted = false;
    };
  }, [uri]);

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.previewWrap,
          { borderRadius },
          style,
          { opacity: pressed ? 0.92 : 1 },
        ]}
      >
        <Image
          source={{ uri }}
          style={[
            styles.preview,
            height ? { height } : { aspectRatio: aspectRatio ?? 4 / 3 },
            { borderRadius },
          ]}
          resizeMode="cover"
        />
        <View style={styles.expandBadge}>
          <Ionicons name="scan-outline" size={18} color="#fff" />
        </View>
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.modalRoot}>
          <Pressable style={StyleSheet.absoluteFillObject} onPress={() => setOpen(false)} />
          <Pressable
            onPress={() => setOpen(false)}
            style={[styles.closeButton, { backgroundColor: theme.colors.surface }]}
            hitSlop={8}
          >
            <Ionicons name="close" size={24} color={theme.colors.text} />
          </Pressable>
          <ScrollView
            style={styles.zoomScroll}
            contentContainerStyle={styles.zoomContent}
            centerContent
            maximumZoomScale={4}
            minimumZoomScale={1}
            showsHorizontalScrollIndicator={false}
            showsVerticalScrollIndicator={false}
          >
            <Image
              source={{ uri }}
              style={{ width, height: screenHeight * 0.82 }}
              resizeMode="contain"
            />
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  previewWrap: {
    position: 'relative',
    overflow: 'hidden',
  },
  preview: {
    width: '100%',
  },
  expandBadge: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.48)',
  },
  modalRoot: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.94)',
    justifyContent: 'center',
  },
  closeButton: {
    position: 'absolute',
    zIndex: 2,
    top: 54,
    right: 18,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomScroll: { flex: 1 },
  zoomContent: {
    minHeight: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
