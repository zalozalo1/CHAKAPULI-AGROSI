import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  NativeScrollEvent,
  NativeSyntheticEvent,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import {
  Screen,
  ThemedText,
  AppHeader,
  Card,
  WeatherCard,
  NewsCard,
  SectionHeader,
  FlyingRobot,
} from "@/components";
import { useTheme } from "@/context/ThemeContext";
import { useLanguage } from "@/context/LanguageContext";
import { useAuth } from "@/context/AuthContext";
import { useAppData } from "@/context/AppDataContext";
import { news } from "@/data/news";
import { fetchNews } from "@/api/news";
import { NewsItem } from "@/types";
import { fetchWeatherForLand, weatherForLand } from "@/utils/weather";

const ROBOT_SIZE = 100;
const TAB_BAR_HEIGHT = 80;
const NEWS_PAGE_SIZE = 10;

function useGreeting() {
  const { t } = useLanguage();
  const [hour, setHour] = useState(() => new Date().getHours());

  useEffect(() => {
    const interval = setInterval(() => setHour(new Date().getHours()), 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  if (hour < 12) return t("goodMorning");
  if (hour < 18) return t("goodAfternoon");
  return t("goodEvening");
}

export default function Home() {
  const { theme } = useTheme();
  const { t } = useLanguage();
  const { user } = useAuth();
  const { lands } = useAppData();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [weatherIndex, setWeatherIndex] = useState(0);
  const [remoteWeather, setRemoteWeather] = useState<
    Record<string, ReturnType<typeof weatherForLand>>
  >({});
  const [newsItems, setNewsItems] = useState<NewsItem[]>(news);
  const [newsLoading, setNewsLoading] = useState(false);
  const [newsHasMore, setNewsHasMore] = useState(true);
  const [showTopButton, setShowTopButton] = useState(false);
  const scrollRef = React.useRef<ScrollView>(null);
  const showTopButtonRef = React.useRef(false);
  const hideTopButtonUntilTopRef = React.useRef(false);
  const newsOffsetRef = React.useRef(0);
  const newsLoadingRef = React.useRef(false);
  const greeting = useGreeting();
  const robotPosition = React.useRef(
    new Animated.ValueXY({ x: width - ROBOT_SIZE - 10, y: insets.top + 168 }),
  ).current;
  const robotPos = React.useRef({ x: width - ROBOT_SIZE - 10, y: insets.top + 168 });
  const robotBounds = useMemo(
    () => ({
      minX: 0,
      maxX: Math.max(0, width - ROBOT_SIZE),
      minY: insets.top,
      maxY: Math.max(
        insets.top,
        height - ROBOT_SIZE - TAB_BAR_HEIGHT - insets.bottom,
      ),
    }),
    [height, insets.bottom, insets.top, width],
  );
  const clampRobot = React.useCallback(
    (x: number, y: number) => ({
      x: Math.min(robotBounds.maxX, Math.max(robotBounds.minX, x)),
      y: Math.min(robotBounds.maxY, Math.max(robotBounds.minY, y)),
    }),
    [robotBounds],
  );
  const robotPan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, gesture) =>
          Math.abs(gesture.dx) > 3 || Math.abs(gesture.dy) > 3,
        onPanResponderGrant: () => {
          robotPosition.stopAnimation((value) => {
            robotPos.current = clampRobot(value.x, value.y);
          });
        },
        onPanResponderMove: (_, gesture) => {
          const next = clampRobot(
            robotPos.current.x + gesture.dx,
            robotPos.current.y + gesture.dy,
          );
          robotPosition.setValue(next);
        },
        onPanResponderRelease: (_, gesture) => {
          const next = clampRobot(
            robotPos.current.x + gesture.dx,
            robotPos.current.y + gesture.dy,
          );
          robotPos.current = next;
          robotPosition.setValue(next);

          if (Math.abs(gesture.dx) < 5 && Math.abs(gesture.dy) < 5) {
            router.push({ pathname: "/chat", params: { new: Date.now().toString() } });
          }
        },
      }),
    [clampRobot, robotPosition, router],
  );

  const firstName = user?.isGuest
    ? t("farmer")
    : (user?.name?.split(" ")[0] ?? t("farmer"));
  const landWeather = useMemo(
    () =>
      lands.map((land) => ({
        land,
        weather: remoteWeather[land.id] ?? weatherForLand(land),
      })),
    [lands, remoteWeather],
  );
  const selectedLand =
    landWeather[Math.min(weatherIndex, Math.max(landWeather.length - 1, 0))]
      ?.land;
  const weatherLocation = selectedLand
    ? selectedLand.region || selectedLand.name
    : t("fieldWeatherLocation");
  // A single land gets the full content width; with several lands we shrink
  // each card slightly and centre it so the neighbouring cards peek in on
  // both sides, signalling the carousel.
  const PEEK = 20;
  const GAP = 10;
  const singleLand = landWeather.length <= 1;
  const weatherCardWidth = singleLand ? width - 36 : width - 2 * (PEEK + GAP);
  const weatherSidePad = singleLand ? 18 : PEEK + GAP;
  const weatherSnap = weatherCardWidth + GAP;

  useEffect(() => {
    let cancelled = false;

    lands.forEach((land) => {
      fetchWeatherForLand(land)
        .then((weather) => {
          if (!cancelled) {
            setRemoteWeather((prev) => ({ ...prev, [land.id]: weather }));
          }
        })
        .catch(() => {});
    });

    return () => {
      cancelled = true;
    };
  }, [lands]);

  useEffect(() => {
    if (weatherIndex >= lands.length) {
      setWeatherIndex(Math.max(0, lands.length - 1));
    }
  }, [lands.length, weatherIndex]);

  const visibleNewsItems = useMemo(() => {
    const seen = new Set<string>();
    return newsItems.filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  }, [newsItems]);

  const loadMoreNews = useCallback(async () => {
    if (newsLoadingRef.current || !newsHasMore) return;
    newsLoadingRef.current = true;
    setNewsLoading(true);
    const offset = newsOffsetRef.current;
    try {
      const items = await fetchNews(NEWS_PAGE_SIZE, offset);
      if (items.length) {
        setNewsItems((prev) => {
          if (offset === 0) return items;
          const seen = new Set(prev.map((item) => item.id));
          return [...prev, ...items.filter((item) => !seen.has(item.id))];
        });
        const nextOffset = offset + items.length;
        newsOffsetRef.current = nextOffset;
      }
      if (items.length < NEWS_PAGE_SIZE) setNewsHasMore(false);
    } catch {
      if (offset === 0) setNewsHasMore(false);
    } finally {
      newsLoadingRef.current = false;
      setNewsLoading(false);
    }
  }, [newsHasMore]);

  useEffect(() => {
    let cancelled = false;

    setNewsLoading(true);
    newsLoadingRef.current = true;
    fetchNews(NEWS_PAGE_SIZE, 0)
      .then((items) => {
        if (cancelled) return;
        if (items.length) {
          setNewsItems(items);
          newsOffsetRef.current = items.length;
        }
        if (items.length < NEWS_PAGE_SIZE) setNewsHasMore(false);
      })
      .catch(() => {
        if (!cancelled) setNewsHasMore(false);
      })
      .finally(() => {
        if (!cancelled) {
          newsLoadingRef.current = false;
          setNewsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
      if (contentOffset.y < 500) hideTopButtonUntilTopRef.current = false;
      const shouldShowTopButton =
        !hideTopButtonUntilTopRef.current && contentOffset.y > 500;
      const distanceFromBottom =
        contentSize.height - (contentOffset.y + layoutMeasurement.height);
      if (shouldShowTopButton !== showTopButtonRef.current) {
        showTopButtonRef.current = shouldShowTopButton;
        setShowTopButton(shouldShowTopButton);
      }
      if (distanceFromBottom < 280) void loadMoreNews();
    },
    [loadMoreNews],
  );

  const scrollToTop = useCallback(() => {
    hideTopButtonUntilTopRef.current = true;
    showTopButtonRef.current = false;
    setShowTopButton(false);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  }, []);

  useEffect(() => {
    const next = clampRobot(robotPos.current.x, robotPos.current.y);
    robotPos.current = next;
    robotPosition.setValue(next);
  }, [clampRobot, robotPosition]);

  return (
    <View style={styles.root}>
      <Screen
        scroll
        scrollRef={scrollRef}
        onScroll={handleScroll}
        scrollEventThrottle={300}
      >
      <AppHeader
        leftContent={
          <View>
            <ThemedText variant="muted" color={theme.colors.textMuted}>
              {greeting},
            </ThemedText>
            <ThemedText variant="heading">{firstName}</ThemedText>
            <View style={styles.locationRow}>
              <Ionicons
                name="location-outline"
                size={14}
                color={theme.colors.primary}
              />
              <ThemedText
                variant="caption"
                color={theme.colors.primary}
                weight="600"
              >
                {weatherLocation}
              </ThemedText>
            </View>
          </View>
        }
      />

      {landWeather.length ? (
        <>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            decelerationRate="fast"
            snapToInterval={weatherSnap}
            snapToAlignment="center"
            contentContainerStyle={{ paddingHorizontal: weatherSidePad }}
            onMomentumScrollEnd={(event) => {
              const nextIndex = Math.round(
                event.nativeEvent.contentOffset.x / weatherSnap,
              );
              setWeatherIndex(
                Math.min(landWeather.length - 1, Math.max(0, nextIndex)),
              );
            }}
            style={styles.weatherCarousel}
          >
            {landWeather.map(({ land, weather }, index) => (
              <View
                key={land.id}
                style={{
                  width: weatherCardWidth,
                  marginRight: index === landWeather.length - 1 ? 0 : GAP,
                }}
              >
                <WeatherCard weatherData={weather} />
              </View>
            ))}
          </ScrollView>
          {landWeather.length > 1 ? (
            <View style={styles.weatherDots}>
              {landWeather.map(({ land }, index) => (
                <View
                  key={land.id}
                  style={[
                    styles.weatherDot,
                    {
                      backgroundColor:
                        index === weatherIndex
                          ? theme.colors.primary
                          : theme.colors.border,
                    },
                  ]}
                />
              ))}
            </View>
          ) : null}
        </>
      ) : (
        <Pressable onPress={() => router.push("/land-map")}>
          <Card style={styles.emptyWeatherCard}>
            <Ionicons
              name="partly-sunny-outline"
              size={24}
              color={theme.colors.primary}
            />
            <View style={styles.emptyWeatherText}>
              <ThemedText variant="subtitle">{t("fieldWeatherTitle")}</ThemedText>
              <ThemedText variant="muted" color={theme.colors.textMuted}>
                {t("fieldWeatherEmpty")}
              </ThemedText>
            </View>
            <Ionicons
              name="chevron-forward"
              size={18}
              color={theme.colors.textMuted}
            />
          </Card>
        </Pressable>
      )}

      <View style={styles.newsSection}>
        <SectionHeader title={t("agriNews")} />
        <View style={styles.newsList}>
          {visibleNewsItems.map((item) => (
            <NewsCard
              key={item.id}
              item={item}
              onPress={() => router.push(`/news/${item.id}`)}
            />
          ))}
          {newsLoading ? (
            <View style={styles.newsLoader}>
              <ActivityIndicator color={theme.colors.primary} />
            </View>
          ) : null}
        </View>
      </View>
      </Screen>

      {showTopButton ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("toTop")}
          onPress={scrollToTop}
          style={[
            styles.topButton,
            {
              bottom: TAB_BAR_HEIGHT + insets.bottom - 8,
              backgroundColor: theme.colors.primary,
            },
          ]}
        >
          <Ionicons name="arrow-up" size={20} color="#fff" />
          <ThemedText variant="caption" weight="700" color="#fff">
            {t("toTop")}
          </ThemedText>
        </Pressable>
      ) : null}

      <Animated.View
        {...robotPan.panHandlers}
        pointerEvents="box-none"
        style={[styles.robotFab, robotPosition.getLayout()]}
      >
        <FlyingRobot size={ROBOT_SIZE} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  robotFab: {
    position: "absolute",
    zIndex: 50,
    elevation: 50,
  },
  locationRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    marginTop: 4,
  },
  weatherCarousel: { marginHorizontal: -18 },
  weatherDots: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 6,
    marginTop: 10,
  },
  weatherDot: { width: 7, height: 7, borderRadius: 3.5 },
  emptyWeatherCard: { flexDirection: "row", alignItems: "center", gap: 12 },
  emptyWeatherText: { flex: 1, gap: 2 },
  newsSection: { marginTop: 24 },
  newsList: { gap: 12 },
  newsLoader: { paddingVertical: 12 },
  topButton: {
    position: "absolute",
    alignSelf: "center",
    minWidth: 96,
    height: 42,
    borderRadius: 21,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 14,
    zIndex: 20,
  },
});
