import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  Animated,
  GestureResponderEvent,
  Image,
  LayoutChangeEvent,
  Modal,
  PanResponder,
  Pressable,
  SafeAreaView,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Svg, { Polygon } from "react-native-svg";
import { useTheme } from "@/context/ThemeContext";
import {
  getTileUrl,
  landToLatLon,
  latLonToLandPosition,
  latLonToTileFloat,
  MAP_ATTRIBUTION,
  tileFloatToLatLon,
} from "@/utils/mapTiles";
import { radius } from "@/theme/themes";
import { ThemedText } from "./Themed";

const TILE_SIZE = 256;
const MIN_PINCH_SCALE = 0.5;
const MAX_PINCH_SCALE = 2;

export interface MapPin {
  id: string;
  x?: number;
  y?: number;
  latitude?: number;
  longitude?: number;
  label?: string;
}

export interface MapBoundaryPoint {
  longitude: number;
  latitude: number;
}

interface InteractiveMapProps {
  pins?: MapPin[];
  boundary?: MapBoundaryPoint[];
  initialX?: number;
  initialY?: number;
  initialLatitude?: number;
  initialLongitude?: number;
  initialZoom?: number;
  minZoom?: number;
  maxZoom?: number;
  editablePins?: boolean;
  /** Shows a fixed center crosshair + "drop pin" button instead of tap-to-add. */
  centerPicker?: boolean;
  addPinLabel?: string;
  interactive?: boolean;
  allowFullscreen?: boolean;
  showInlineControls?: boolean;
  pinSize?: "small" | "large";
  style?: StyleProp<ViewStyle>;
  onAddPin?: (x: number, y: number) => void;
  onRemovePin?: (id: string) => void;
}

function hasCoordinates(latitude?: number, longitude?: number) {
  return typeof latitude === "number" && typeof longitude === "number";
}

function pinToLatLon(pin: MapPin) {
  if (hasCoordinates(pin.latitude, pin.longitude)) {
    return { lat: pin.latitude as number, lon: pin.longitude as number };
  }
  return landToLatLon(pin.x ?? 0.5, pin.y ?? 0.5);
}

function getInitialCenter(
  x: number,
  y: number,
  zoom: number,
  latitude?: number,
  longitude?: number,
) {
  if (hasCoordinates(latitude, longitude)) {
    return latLonToTileFloat(latitude as number, longitude as number, zoom);
  }
  const point = landToLatLon(x, y);
  return latLonToTileFloat(point.lat, point.lon, zoom);
}

function touchDistance(touches: GestureResponderEvent["nativeEvent"]["touches"]) {
  const [first, second] = touches;
  return Math.hypot(first.pageX - second.pageX, first.pageY - second.pageY);
}

type MapCenter = { x: number; y: number };
type MapSize = { width: number; height: number };
type MapTile = { x: number; y: number; left: number; top: number };

function visibleTiles(center: MapCenter, size: MapSize) {
  if (!size.width || !size.height) return [];

  const minX = Math.floor(center.x - size.width / 2 / TILE_SIZE) - 1;
  const maxX = Math.ceil(center.x + size.width / 2 / TILE_SIZE) + 1;
  const minY = Math.floor(center.y - size.height / 2 / TILE_SIZE) - 1;
  const maxY = Math.ceil(center.y + size.height / 2 / TILE_SIZE) + 1;
  const list: MapTile[] = [];

  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      list.push({
        x,
        y,
        left: (x - center.x) * TILE_SIZE + size.width / 2,
        top: (y - center.y) * TILE_SIZE + size.height / 2,
      });
    }
  }

  return list;
}

export function InteractiveMap({
  pins = [],
  boundary,
  initialX = 0.5,
  initialY = 0.5,
  initialLatitude,
  initialLongitude,
  initialZoom = 10,
  minZoom = 7,
  maxZoom = 18,
  editablePins = false,
  centerPicker = false,
  addPinLabel,
  interactive = true,
  allowFullscreen = true,
  showInlineControls = true,
  pinSize = "small",
  style,
  onAddPin,
  onRemovePin,
}: InteractiveMapProps) {
  const [fullScreen, setFullScreen] = useState(false);
  const [showBoundary, setShowBoundary] = useState(true);
  const sharedProps = {
    pins,
    boundary,
    initialX,
    initialY,
    initialLatitude,
    initialLongitude,
    initialZoom,
    minZoom,
    maxZoom,
    editablePins,
    centerPicker,
    addPinLabel,
    interactive,
    pinSize,
    showInlineControls,
    showBoundary,
    onToggleBoundary: () => setShowBoundary((value) => !value),
    onAddPin,
    onRemovePin,
  };

  return (
    <>
      <MapSurface
        {...sharedProps}
        allowFullscreen={allowFullscreen}
        onOpenFullscreen={() => setFullScreen(true)}
        style={style}
      />

      <Modal
        visible={fullScreen}
        animationType="slide"
        onRequestClose={() => setFullScreen(false)}
      >
        <SafeAreaView style={styles.modal}>
          <MapSurface
            {...sharedProps}
            interactive
            fullScreen
            allowFullscreen={false}
            onCloseFullscreen={() => setFullScreen(false)}
            style={styles.fullscreenSurface}
          />
        </SafeAreaView>
      </Modal>
    </>
  );
}

function MapSurface({
  pins,
  boundary,
  initialX,
  initialY,
  initialLatitude,
  initialLongitude,
  initialZoom,
  minZoom,
  maxZoom,
  editablePins,
  centerPicker,
  addPinLabel,
  interactive,
  allowFullscreen,
  showInlineControls,
  showBoundary,
  fullScreen = false,
  pinSize,
  style,
  onAddPin,
  onRemovePin,
  onToggleBoundary,
  onOpenFullscreen,
  onCloseFullscreen,
}: Required<
  Pick<
    InteractiveMapProps,
    | "pins"
    | "initialX"
    | "initialY"
    | "initialZoom"
    | "minZoom"
    | "maxZoom"
    | "editablePins"
    | "centerPicker"
    | "interactive"
    | "pinSize"
    | "showInlineControls"
  >
> &
  Pick<
    InteractiveMapProps,
    "boundary" | "initialLatitude" | "initialLongitude"
  > &
  Pick<
    InteractiveMapProps,
    "style" | "addPinLabel" | "onAddPin" | "onRemovePin"
  > & {
    allowFullscreen: boolean;
    showBoundary: boolean;
    fullScreen?: boolean;
    onToggleBoundary: () => void;
    onOpenFullscreen?: () => void;
    onCloseFullscreen?: () => void;
  }) {
  const { theme } = useTheme();
  const [zoom, setZoom] = useState(initialZoom);
  const zoomRef = useRef(initialZoom);
  const pinchScale = useRef(new Animated.Value(1)).current;
  const pinchScaleRef = useRef(1);
  const frozenOpacity = useRef(new Animated.Value(0)).current;
  const [frozenLayer, setFrozenLayer] = useState<{
    zoom: number;
    center: MapCenter;
    scale: number;
  } | null>(null);
  const [zooming, setZooming] = useState(false);
  const [center, setCenter] = useState(() =>
    getInitialCenter(
      initialX,
      initialY,
      initialZoom,
      initialLatitude,
      initialLongitude,
    ),
  );
  const centerRef = useRef(center);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const dragStart = useRef(center);
  const pinchStart = useRef<{
    distance: number;
    zoom: number;
    center: { lat: number; lon: number };
    nextZoom: number;
  } | null>(null);

  const setMapCenter = (nextCenter: { x: number; y: number }) => {
    centerRef.current = nextCenter;
    setCenter(nextCenter);
  };

  const setMapZoom = (nextZoom: number) => {
    zoomRef.current = nextZoom;
    setZoom(nextZoom);
  };

  const setPinchScale = useCallback((value: number) => {
    pinchScaleRef.current = value;
    pinchScale.setValue(value);
  }, [pinchScale]);

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize({ width, height });
  };

  const zoomTo = (nextZoom: number) => {
    const clampedZoom = Math.min(maxZoom, Math.max(minZoom, nextZoom));
    const currentPoint = tileFloatToLatLon(
      centerRef.current.x,
      centerRef.current.y,
      zoomRef.current,
    );
    setMapZoom(clampedZoom);
    setMapCenter(
      latLonToTileFloat(currentPoint.lat, currentPoint.lon, clampedZoom),
    );
  };

  const reset = () => {
    setMapZoom(initialZoom);
    setMapCenter(
      getInitialCenter(
        initialX,
        initialY,
        initialZoom,
        initialLatitude,
        initialLongitude,
      ),
    );
  };

  const panResponder = useMemo(() => {
    // Drag past a small threshold so taps still reach pins, but once dragging
    // starts we capture and hold the gesture so a parent ScrollView can't
    // steal it (the inline map lives inside a scrolling screen).
    const shouldPan = (
      event: GestureResponderEvent,
      gesture: { dx: number; dy: number },
    ) =>
      interactive &&
      !isControlHit(event) &&
      (event.nativeEvent.touches.length > 1 ||
        Math.abs(gesture.dx) > 3 ||
        Math.abs(gesture.dy) > 3);
    const isControlHit = (event: GestureResponderEvent) => {
      const { locationX, locationY } = event.nativeEvent;
      const onLeftControls =
        showInlineControls && locationX <= 58 && locationY <= 138;
      const onRightControls = locationX >= size.width - 58 && locationY <= 58;
      const onCenterPickerButton =
        centerPicker && Boolean(onAddPin) && locationY >= size.height - 72;
      return onLeftControls || onRightControls || onCenterPickerButton;
    };
    const finishPinch = () => {
      const pinch = pinchStart.current;
      if (!pinch) {
        dragStart.current = centerRef.current;
        return;
      }

      const nextZoom = pinch.nextZoom;
      const zoomDelta = nextZoom - pinch.zoom;
      const releaseScale = pinchScaleRef.current / 2 ** zoomDelta;
      pinchStart.current = null;
      frozenOpacity.stopAnimation();
      frozenOpacity.setValue(1);
      setFrozenLayer({
        zoom: zoomRef.current,
        center: centerRef.current,
        scale: pinchScaleRef.current,
      });

      if (nextZoom !== zoomRef.current) {
        setMapZoom(nextZoom);
        setMapCenter(
          latLonToTileFloat(pinch.center.lat, pinch.center.lon, nextZoom),
        );
      }

      pinchScaleRef.current = releaseScale;
      pinchScale.setValue(releaseScale);
      Animated.parallel([
        Animated.timing(pinchScale, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
        Animated.timing(frozenOpacity, {
          toValue: 0,
          duration: 180,
          useNativeDriver: true,
        }),
      ]).start(() => {
        pinchScaleRef.current = 1;
        setFrozenLayer(null);
        setZooming(false);
      });
      dragStart.current = centerRef.current;
    };

    return PanResponder.create({
      onStartShouldSetPanResponderCapture: (event) =>
        interactive &&
        !isControlHit(event) &&
        (!editablePins || centerPicker || event.nativeEvent.touches.length > 1),
      onMoveShouldSetPanResponder: shouldPan,
      onMoveShouldSetPanResponderCapture: shouldPan,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: () => {
        dragStart.current = centerRef.current;
        pinchStart.current = null;
      },
      onPanResponderMove: (event, gesture) => {
        const touches = event.nativeEvent.touches;
        if (touches.length > 1 && size.width && size.height) {
          const distance = touchDistance(touches);

          if (!pinchStart.current) {
            pinchScale.stopAnimation();
            setZooming(true);
            pinchStart.current = {
              distance,
              zoom: zoomRef.current,
              center: tileFloatToLatLon(
                centerRef.current.x,
                centerRef.current.y,
                zoomRef.current,
              ),
              nextZoom: zoomRef.current,
            };
          }

          const ratio = Math.min(
            MAX_PINCH_SCALE,
            Math.max(
              MIN_PINCH_SCALE,
              distance / Math.max(1, pinchStart.current.distance),
            ),
          );
          const zoomDelta = Math.round(Math.log2(ratio));
          const nextZoom = Math.min(
            maxZoom,
            Math.max(minZoom, pinchStart.current.zoom + zoomDelta),
          );
          pinchStart.current.nextZoom = nextZoom;
          setPinchScale(ratio);
          return;
        }

        if (pinchStart.current) {
          finishPinch();
          return;
        }

        setMapCenter({
          x: dragStart.current.x - gesture.dx / TILE_SIZE,
          y: dragStart.current.y - gesture.dy / TILE_SIZE,
        });
      },
      onPanResponderRelease: () => {
        finishPinch();
      },
      onPanResponderTerminate: () => {
        finishPinch();
      },
    });
  }, [
    centerPicker,
    editablePins,
    frozenOpacity,
    interactive,
    maxZoom,
    minZoom,
    onAddPin,
    pinchScale,
    setPinchScale,
    showInlineControls,
    size.height,
    size.width,
  ]);

  const tiles = useMemo(() => visibleTiles(center, size), [center, size]);

  const addPin = (event: GestureResponderEvent) => {
    if (
      !editablePins ||
      centerPicker ||
      !onAddPin ||
      !size.width ||
      !size.height
    )
      return;
    const tileX =
      center.x + (event.nativeEvent.locationX - size.width / 2) / TILE_SIZE;
    const tileY =
      center.y + (event.nativeEvent.locationY - size.height / 2) / TILE_SIZE;
    const point = tileFloatToLatLon(tileX, tileY, zoom);
    const nextPin = latLonToLandPosition(point.lat, point.lon);
    onAddPin(nextPin.x, nextPin.y);
  };

  const addPinAtCenter = () => {
    if (!onAddPin) return;
    const point = tileFloatToLatLon(center.x, center.y, zoom);
    const nextPin = latLonToLandPosition(point.lat, point.lon);
    onAddPin(nextPin.x, nextPin.y);
  };

  const largePin = pinSize === "large" || fullScreen;

  const showControls = fullScreen || showInlineControls;
  const renderMapLayer = (
    layerZoom: number,
    layerCenter: MapCenter,
    layerTiles: MapTile[],
    blur: boolean,
  ) => {
    const layerBoundaryPoints =
      showBoundary && boundary && boundary.length >= 3 && size.width && size.height
        ? boundary
            .map((point) => {
              const tile = latLonToTileFloat(
                point.latitude,
                point.longitude,
                layerZoom,
              );
              const left = (tile.x - layerCenter.x) * TILE_SIZE + size.width / 2;
              const top = (tile.y - layerCenter.y) * TILE_SIZE + size.height / 2;
              return `${left},${top}`;
            })
            .join(" ")
        : "";

    return (
      <>
        {layerTiles.map((tile) => (
          <Image
            key={`${layerZoom}:${tile.x}:${tile.y}`}
            source={{ uri: getTileUrl(layerZoom, tile.x, tile.y) }}
            blurRadius={blur ? 1.2 : 0}
            fadeDuration={140}
            style={[styles.tile, { left: tile.left, top: tile.top }]}
          />
        ))}

        {layerBoundaryPoints ? (
          <Svg
            pointerEvents="none"
            width={size.width}
            height={size.height}
            style={styles.boundaryLayer}
          >
            <Polygon
              points={layerBoundaryPoints}
              fill="rgba(255,255,255,0.42)"
              stroke={theme.colors.primary}
              strokeWidth={2}
            />
          </Svg>
        ) : null}

        {pins.map((pin, index) => {
          const point = pinToLatLon(pin);
          const tile = latLonToTileFloat(point.lat, point.lon, layerZoom);
          const left = (tile.x - layerCenter.x) * TILE_SIZE + size.width / 2;
          const top = (tile.y - layerCenter.y) * TILE_SIZE + size.height / 2;

          return (
            <Pressable
              key={pin.id}
              onPress={(event) => {
                event.stopPropagation?.();
                if (editablePins) onRemovePin?.(pin.id);
              }}
              hitSlop={8}
              style={[
                styles.pin,
                largePin ? styles.pinOffsetLarge : styles.pinOffsetSmall,
                { left, top },
              ]}
            >
              <View
                style={[
                  styles.pinHead,
                  largePin ? styles.pinHeadLarge : styles.pinHeadSmall,
                  { backgroundColor: theme.colors.primary },
                ]}
              >
                {editablePins ? (
                  <ThemedText
                    variant="caption"
                    weight="800"
                    color={theme.colors.onPrimary}
                  >
                    {index + 1}
                  </ThemedText>
                ) : (
                  <Ionicons
                    name="location"
                    size={largePin ? 18 : 12}
                    color={theme.colors.onPrimary}
                  />
                )}
              </View>
              <View
                style={[
                  styles.pinTip,
                  largePin ? styles.pinTipLarge : styles.pinTipSmall,
                  { borderTopColor: theme.colors.primary },
                ]}
              />
            </Pressable>
          );
        })}
      </>
    );
  };
  const mapContent = (
    <>
      <Animated.View
        pointerEvents="box-none"
        style={[styles.mapLayer, { transform: [{ scale: pinchScale }] }]}
      >
        {renderMapLayer(zoom, center, tiles, zooming)}
      </Animated.View>

      {frozenLayer ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.mapLayer,
            {
              opacity: frozenOpacity,
              transform: [{ scale: frozenLayer.scale }],
            },
          ]}
        >
          {renderMapLayer(
            frozenLayer.zoom,
            frozenLayer.center,
            visibleTiles(frozenLayer.center, size),
            true,
          )}
        </Animated.View>
      ) : null}

      {centerPicker ? (
        <View style={styles.crosshair} pointerEvents="none">
          <View
            style={[
              styles.crosshairRing,
              { borderColor: theme.colors.primary },
            ]}
          />
          <View
            style={[
              styles.crosshairDot,
              { backgroundColor: theme.colors.primary },
            ]}
          />
        </View>
      ) : null}

      {showControls ? (
        <View style={styles.zoomControls} pointerEvents="box-none">
          <MapButton
            icon="add"
            disabled={zoom >= maxZoom}
            onPress={() => zoomTo(zoom + 1)}
          />
          <MapButton
            icon="remove"
            disabled={zoom <= minZoom}
            onPress={() => zoomTo(zoom - 1)}
          />
          <MapButton icon="locate-outline" onPress={reset} />
          {boundary && boundary.length >= 3 ? (
            <MapButton
              icon={showBoundary ? "layers" : "layers-outline"}
              onPress={onToggleBoundary}
            />
          ) : null}
        </View>
      ) : null}

      {centerPicker && onAddPin ? (
        <View style={styles.addAtCenter} pointerEvents="box-none">
          <Pressable
            onPress={addPinAtCenter}
            style={({ pressed }) => [
              styles.addAtCenterBtn,
              {
                backgroundColor: theme.colors.primary,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <Ionicons
              name="location"
              size={16}
              color={theme.colors.onPrimary}
            />
            <ThemedText
              variant="label"
              weight="800"
              color={theme.colors.onPrimary}
            >
              {addPinLabel ?? "Drop pin here"}
            </ThemedText>
          </Pressable>
        </View>
      ) : null}

      <View style={styles.topControls} pointerEvents="box-none">
        {allowFullscreen ? (
          <MapButton icon="expand-outline" onPress={onOpenFullscreen} />
        ) : null}
        {fullScreen ? (
          <MapButton icon="close" onPress={onCloseFullscreen} />
        ) : null}
      </View>

      <ThemedText
        variant="caption"
        color="rgba(255,255,255,0.82)"
        style={styles.attribution}
      >
        {MAP_ATTRIBUTION}
      </ThemedText>
    </>
  );

  const surfaceStyle = [
    styles.surface,
    { backgroundColor: theme.colors.surfaceAlt },
    style,
  ];

  if (editablePins && !centerPicker) {
    return (
      <Pressable
        onPress={addPin}
        onLayout={onLayout}
        style={surfaceStyle}
        {...panResponder.panHandlers}
      >
        {mapContent}
      </Pressable>
    );
  }

  return (
    <View
      onLayout={onLayout}
      style={surfaceStyle}
      {...panResponder.panHandlers}
    >
      {mapContent}
    </View>
  );
}

function MapButton({
  icon,
  disabled,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  disabled?: boolean;
  onPress?: () => void;
}) {
  return (
    <Pressable
      disabled={disabled}
      onPress={(event) => {
        event.stopPropagation?.();
        onPress?.();
      }}
      hitSlop={6}
      style={({ pressed }) => [
        styles.mapButton,
        {
          opacity: disabled ? 0.45 : pressed ? 0.7 : 1,
        },
      ]}
    >
      <Ionicons name={icon} size={18} color="#0F2418" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  modal: { flex: 1, backgroundColor: "#050805" },
  fullscreenSurface: { flex: 1, borderRadius: 0 },
  surface: {
    flex: 1,
    overflow: "hidden",
    borderRadius: radius.lg,
  },
  tile: {
    position: "absolute",
    width: TILE_SIZE,
    height: TILE_SIZE,
  },
  mapLayer: {
    ...StyleSheet.absoluteFillObject,
  },
  boundaryLayer: {
    position: "absolute",
    left: 0,
    top: 0,
  },
  pin: { position: "absolute", alignItems: "center" },
  pinOffsetSmall: { marginLeft: -11, marginTop: -28 },
  pinOffsetLarge: { marginLeft: -17, marginTop: -43 },
  pinHead: {
    alignItems: "center",
    justifyContent: "center",
    borderColor: "#fff",
  },
  pinHeadSmall: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
  },
  pinHeadLarge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
  },
  pinTip: {
    width: 0,
    height: 0,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    marginTop: -1,
  },
  pinTipSmall: {
    borderLeftWidth: 4,
    borderRightWidth: 4,
    borderTopWidth: 6,
  },
  pinTipLarge: {
    borderLeftWidth: 7,
    borderRightWidth: 7,
    borderTopWidth: 10,
  },
  crosshair: {
    position: "absolute",
    left: "50%",
    top: "50%",
    width: 32,
    height: 32,
    marginLeft: -16,
    marginTop: -16,
    alignItems: "center",
    justifyContent: "center",
  },
  crosshairRing: {
    position: "absolute",
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    backgroundColor: "rgba(255,255,255,0.25)",
  },
  crosshairDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: "#fff",
  },
  addAtCenter: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 12,
    alignItems: "center",
  },
  addAtCenterBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: radius.pill,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 4,
  },
  zoomControls: {
    position: "absolute",
    left: 10,
    top: 10,
    gap: 7,
  },
  topControls: {
    position: "absolute",
    right: 10,
    top: 10,
    gap: 7,
  },
  mapButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.92)",
  },
  attribution: {
    position: "absolute",
    right: 8,
    bottom: 7,
    paddingHorizontal: 5,
    borderRadius: 4,
    backgroundColor: "rgba(0,0,0,0.45)",
    fontSize: 9,
    lineHeight: 12,
  },
});
