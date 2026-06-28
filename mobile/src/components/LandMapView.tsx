import React from "react";
import { StyleProp, ViewStyle } from "react-native";
import { InteractiveMap } from "./InteractiveMap";

interface LandMapViewProps {
  x: number;
  y: number;
  latitude?: number;
  longitude?: number;
  boundary?: { longitude: number; latitude: number }[];
  zoom?: number;
  pinSize?: "small" | "large";
  interactive?: boolean;
  allowFullscreen?: boolean;
  showInlineControls?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function LandMapView({
  x,
  y,
  latitude,
  longitude,
  boundary,
  zoom = 18,
  pinSize = "small",
  interactive = true,
  allowFullscreen = true,
  showInlineControls = true,
  style,
}: LandMapViewProps) {
  return (
    <InteractiveMap
      pins={[{ id: "selected-land", x, y, latitude, longitude }]}
      boundary={boundary}
      initialX={x}
      initialY={y}
      initialLatitude={latitude}
      initialLongitude={longitude}
      initialZoom={zoom}
      pinSize={pinSize}
      interactive={interactive}
      allowFullscreen={allowFullscreen}
      showInlineControls={showInlineControls}
      style={style}
    />
  );
}
