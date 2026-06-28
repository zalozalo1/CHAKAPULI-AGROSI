import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  ImageBackground,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppHeader, Screen, ThemedText } from '@/components';
import { useTheme } from '@/context/ThemeContext';
import {
  ExploreArticle,
  exploreArticles,
  featuredExploreReports,
} from '@/data/exploreArticles';
import { useLanguage } from '@/context/LanguageContext';
import { Language, Theme } from '@/types';

const ITEMS_BATCH = 6;
const ALL_CATEGORY = '__all__';

const CATEGORY_EN: Record<string, string> = {
  კალენდარი: 'Calendar',
  ჩითილი: 'Seedlings',
  ბოსტნეული: 'Vegetables',
  მებაღეობა: 'Gardening',
  მემცენარეობა: 'Crop production',
  მევენახეობა: 'Viticulture',
  რეგიონი: 'Region',
  ნიადაგი: 'Soil',
  მორწყვა: 'Irrigation',
  დაცვა: 'Protection',
};

function normalize(value: string) {
  return value.trim().toLocaleLowerCase('ka-GE');
}

function articleText(article: ExploreArticle) {
  return normalize(
    [
      article.title,
      article.category,
      CATEGORY_EN[article.category] ?? '',
      article.season,
      article.region,
      article.summary,
      ...article.details,
      ...article.tags,
    ].join(' '),
  );
}

function matchesQuery(article: ExploreArticle, query: string) {
  if (!query) return true;
  return articleText(article).includes(query);
}

function openSource(url: string) {
  Linking.openURL(url).catch(() => {});
}

function categoryLabel(category: string, lang: Language, allLabel: string) {
  if (category === ALL_CATEGORY) return allLabel;
  if (lang === 'en') return CATEGORY_EN[category] ?? category;
  return category;
}

function ReportSlide({
  article,
  width,
  theme,
  lang,
  allLabel,
}: {
  article: ExploreArticle;
  width: number;
  theme: Theme;
  lang: Language;
  allLabel: string;
}) {
  return (
    <Pressable
      onPress={() => openSource(article.sourceUrl)}
      style={({ pressed }) => [styles.report, { width, opacity: pressed ? 0.86 : 1 }]}
    >
      <ImageBackground
        source={{ uri: article.image }}
        imageStyle={styles.reportImageRadius}
        style={styles.reportImage}
      >
        <View style={styles.reportOverlay}>
          <ThemedText variant="caption" color="#FFFFFF" weight="700" style={styles.reportMeta}>
            {categoryLabel(article.category, lang, allLabel)} · {article.region}
          </ThemedText>
          <ThemedText variant="heading" color="#FFFFFF" style={styles.reportTitle}>
            {article.title}
          </ThemedText>
        </View>
      </ImageBackground>
      <ThemedText variant="muted" color={theme.colors.textMuted} style={styles.reportSummary}>
        {article.summary}
      </ThemedText>
    </Pressable>
  );
}

function CategorySlide({
  label,
  selected,
  onPress,
  theme,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  theme: Theme;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.categorySlide,
        {
          backgroundColor: selected ? theme.colors.primary : theme.colors.surfaceAlt,
          borderColor: selected ? theme.colors.primary : theme.colors.border,
          opacity: pressed ? 0.78 : 1,
        },
      ]}
    >
      <ThemedText
        variant="label"
        color={selected ? theme.colors.onPrimary : theme.colors.text}
        weight="700"
      >
        {label}
      </ThemedText>
    </Pressable>
  );
}

function ArticleItem({
  article,
  theme,
  lang,
  allLabel,
  sourceLabel,
}: {
  article: ExploreArticle;
  theme: Theme;
  lang: Language;
  allLabel: string;
  sourceLabel: string;
}) {
  return (
    <View style={[styles.article, { borderColor: theme.colors.border }]}>
      <View style={styles.articleTop}>
        <Image source={{ uri: article.image }} style={styles.articleImage} />
        <View style={styles.articleCopy}>
          <View style={styles.metaLine}>
            <ThemedText variant="caption" color={theme.colors.primary} weight="700">
              {categoryLabel(article.category, lang, allLabel)}
            </ThemedText>
            <ThemedText variant="caption" color={theme.colors.textMuted}>
              {article.season}
            </ThemedText>
          </View>
          <ThemedText variant="subtitle" style={styles.articleTitle}>
            {article.title}
          </ThemedText>
          <ThemedText variant="caption" color={theme.colors.textMuted}>
            {article.region}
          </ThemedText>
        </View>
      </View>

      <ThemedText variant="body" color={theme.colors.textMuted} style={styles.summary}>
        {article.summary}
      </ThemedText>

      <View style={styles.details}>
        {article.details.map((detail) => (
          <View key={detail} style={styles.detailRow}>
            <View style={[styles.dot, { backgroundColor: theme.colors.primary }]} />
            <ThemedText variant="muted" style={styles.detailText}>
              {detail}
            </ThemedText>
          </View>
        ))}
      </View>

      <Pressable
        onPress={() => openSource(article.sourceUrl)}
        style={({ pressed }) => [styles.source, { opacity: pressed ? 0.7 : 1 }]}
      >
        <Ionicons name="open-outline" size={15} color={theme.colors.primary} />
        <ThemedText variant="caption" color={theme.colors.primary} weight="700">
          {sourceLabel}: {article.sourceName}
        </ThemedText>
      </Pressable>
    </View>
  );
}

export default function Explore() {
  const { theme } = useTheme();
  const { t, lang } = useLanguage();
  const { width } = useWindowDimensions();
  const [draftQuery, setDraftQuery] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(ALL_CATEGORY);
  const [visibleCount, setVisibleCount] = useState(ITEMS_BATCH);
  const [loadingMore, setLoadingMore] = useState(false);
  const loadingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const query = normalize(appliedQuery);
  const reportWidth = Math.min(Math.max(width * 0.78, 270), 350);

  const categories = useMemo(
    () => [
      ALL_CATEGORY,
      ...Array.from(new Set(exploreArticles.map((article) => article.category))).sort((a, b) =>
        categoryLabel(a, lang, t('allCategories')).localeCompare(
          categoryLabel(b, lang, t('allCategories')),
        ),
      ),
    ],
    [lang, t],
  );

  const filteredArticles = useMemo(
    () =>
      exploreArticles.filter(
        (article) =>
          (selectedCategory === ALL_CATEGORY || article.category === selectedCategory) &&
          matchesQuery(article, query),
      ),
    [query, selectedCategory],
  );

  const visibleArticles = useMemo(
    () => filteredArticles.slice(0, visibleCount),
    [filteredArticles, visibleCount],
  );

  const carouselReports = useMemo(() => {
    if (selectedCategory === ALL_CATEGORY && !query) return featuredExploreReports;

    const featuredMatches = filteredArticles.filter((article) => article.featured);
    return (featuredMatches.length > 0 ? featuredMatches : filteredArticles).slice(0, 8);
  }, [filteredArticles, query, selectedCategory]);

  const canLoadMore = visibleCount < filteredArticles.length;

  useEffect(() => {
    setVisibleCount(ITEMS_BATCH);
    setLoadingMore(false);
    if (loadingTimer.current) {
      clearTimeout(loadingTimer.current);
      loadingTimer.current = null;
    }
  }, [appliedQuery, selectedCategory]);

  useEffect(
    () => () => {
      if (loadingTimer.current) clearTimeout(loadingTimer.current);
    },
    [],
  );

  const applySearch = () => {
    setAppliedQuery(draftQuery);
  };

  const resetSearch = () => {
    setDraftQuery('');
    setAppliedQuery('');
  };

  const loadMore = () => {
    if (!canLoadMore || loadingMore) return;
    setLoadingMore(true);
    loadingTimer.current = setTimeout(() => {
      setVisibleCount((current) => Math.min(current + ITEMS_BATCH, filteredArticles.length));
      setLoadingMore(false);
      loadingTimer.current = null;
    }, 420);
  };

  const header = (
    <View style={styles.headerWrap}>
      <AppHeader title={t('exploreTitle')} subtitle={t('exploreSubtitle')} />

      <View style={styles.header}>
        <ThemedText variant="heading" style={styles.kicker} color={theme.colors.primary}>
          {t('exploreKicker')}
        </ThemedText>
        <ThemedText variant="heading" style={styles.title}>
          {t('exploreHeroTitle')}
        </ThemedText>
        <ThemedText variant="muted" color={theme.colors.textMuted} style={styles.headerText}>
          {t('exploreHeroText')}
        </ThemedText>
      </View>

      <View style={styles.searchBlock}>
        <View
          style={[
            styles.searchInputWrap,
            { borderColor: theme.colors.border, backgroundColor: theme.colors.surfaceAlt },
          ]}
        >
          <Ionicons name="search-outline" size={19} color={theme.colors.textMuted} />
          <TextInput
            value={draftQuery}
            onChangeText={setDraftQuery}
            onSubmitEditing={applySearch}
            placeholder={t('exploreSearchPlaceholder')}
            placeholderTextColor={theme.colors.textFaint}
            autoCapitalize="none"
            autoCorrect={false}
            style={[styles.input, { color: theme.colors.text }]}
          />
        </View>
        <Pressable
          onPress={applySearch}
          style={({ pressed }) => [
            styles.searchButton,
            { backgroundColor: theme.colors.primary, opacity: pressed ? 0.84 : 1 },
          ]}
        >
          <Ionicons name="search" size={17} color={theme.colors.onPrimary} />
          <ThemedText variant="label" color={theme.colors.onPrimary} weight="700">
            {t('searchLabel')}
          </ThemedText>
        </Pressable>
      </View>

      {appliedQuery.trim().length > 0 && (
        <View style={styles.appliedRow}>
          <ThemedText variant="caption" color={theme.colors.textMuted}>
            {t('searchResultsLabel')}: {appliedQuery.trim()}
          </ThemedText>
          <Pressable onPress={resetSearch} hitSlop={8}>
            <ThemedText variant="caption" color={theme.colors.primary} weight="700">
              {t('seeAll')}
            </ThemedText>
          </Pressable>
        </View>
      )}

      <View style={styles.sectionHeader}>
        <ThemedText variant="subtitle" style={styles.sectionTitle}>
          {t('categoriesLabel')}
        </ThemedText>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.categories}
      >
        {categories.map((category) => (
          <CategorySlide
            key={category}
            label={categoryLabel(category, lang, t('allCategories'))}
            selected={selectedCategory === category}
            onPress={() => setSelectedCategory(category)}
            theme={theme}
          />
        ))}
      </ScrollView>

      {carouselReports.length > 0 && (
        <>
          <View style={styles.sectionHeader}>
            <ThemedText variant="subtitle" style={styles.sectionTitle}>
              {t('featuredReports')}
            </ThemedText>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.reports}
          >
            {carouselReports.map((article) => (
              <ReportSlide
                key={article.id}
                article={article}
                width={reportWidth}
                theme={theme}
                lang={lang}
                allLabel={t('allCategories')}
              />
            ))}
          </ScrollView>
        </>
      )}

      <View style={styles.listHeader}>
        <View>
          <ThemedText variant="subtitle" style={styles.sectionTitle}>
            {selectedCategory === ALL_CATEGORY
              ? t('articlesLabel')
              : categoryLabel(selectedCategory, lang, t('allCategories'))}
          </ThemedText>
          <ThemedText variant="caption" color={theme.colors.textMuted}>
            {filteredArticles.length} {t('materialsLabel')}
          </ThemedText>
        </View>
      </View>
    </View>
  );

  const footer = (
    <View style={styles.footer}>
      {loadingMore ? (
        <ActivityIndicator color={theme.colors.primary} />
      ) : null}
    </View>
  );

  return (
    <Screen padded={false}>
      <FlatList
        data={visibleArticles}
        keyExtractor={(article) => article.id}
        renderItem={({ item }) => (
          <ArticleItem
            article={item}
            theme={theme}
            lang={lang}
            allLabel={t('allCategories')}
            sourceLabel={t('sourceLabel')}
          />
        )}
        ListHeaderComponent={header}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="document-text-outline" size={34} color={theme.colors.textMuted} />
            <ThemedText variant="body" color={theme.colors.textMuted} center>
              {t('exploreEmpty')}
            </ThemedText>
          </View>
        }
        ListFooterComponent={footer}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        onEndReached={loadMore}
        onEndReachedThreshold={0.35}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  listContent: { paddingHorizontal: 18, paddingBottom: 32 },
  headerWrap: { paddingTop: 4 },
  header: { gap: 8, marginBottom: 18 },
  kicker: { fontSize: 15, letterSpacing: 0 },
  title: { lineHeight: 29, letterSpacing: 0 },
  headerText: { lineHeight: 21 },
  searchBlock: { flexDirection: 'row', gap: 10, alignItems: 'center', marginBottom: 10 },
  searchInputWrap: {
    flex: 1,
    minHeight: 50,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  input: { flex: 1, minHeight: 48, fontSize: 15 },
  searchButton: {
    minHeight: 50,
    borderRadius: 8,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  appliedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 16,
  },
  sectionHeader: { marginTop: 16, marginBottom: 10 },
  sectionTitle: { letterSpacing: 0 },
  reports: { gap: 14, paddingRight: 10, paddingBottom: 6 },
  report: { gap: 8 },
  reportImage: { height: 210, justifyContent: 'flex-end' },
  reportImageRadius: { borderRadius: 8 },
  reportOverlay: {
    minHeight: 104,
    justifyContent: 'flex-end',
    padding: 14,
    borderRadius: 8,
    backgroundColor: 'rgba(0,0,0,0.32)',
  },
  reportMeta: { marginBottom: 5, letterSpacing: 0 },
  reportTitle: { lineHeight: 27, letterSpacing: 0 },
  reportSummary: { lineHeight: 20 },
  categories: { gap: 10, paddingRight: 10, paddingBottom: 2 },
  categorySlide: {
    minWidth: 96,
    minHeight: 44,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listHeader: {
    marginTop: 22,
    marginBottom: 4,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    gap: 12,
  },
  article: { paddingVertical: 18, borderBottomWidth: StyleSheet.hairlineWidth },
  articleTop: { flexDirection: 'row', gap: 13, alignItems: 'flex-start' },
  articleImage: { width: 104, height: 92, borderRadius: 8, backgroundColor: '#E5E7EB' },
  articleCopy: { flex: 1, gap: 5 },
  metaLine: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' },
  articleTitle: { lineHeight: 23, letterSpacing: 0 },
  summary: { marginTop: 12, lineHeight: 22 },
  details: { gap: 8, marginTop: 12 },
  detailRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 9 },
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: 8 },
  detailText: { flex: 1, lineHeight: 20 },
  source: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 12 },
  empty: { alignItems: 'center', gap: 12, paddingVertical: 52 },
  footer: { minHeight: 52, alignItems: 'center', justifyContent: 'center' },
});
