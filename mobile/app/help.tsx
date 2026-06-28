import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Screen, ThemedText, DetailHeader, Card } from '@/components';
import { useTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';

interface Faq {
  q: string;
  qKa: string;
  a: string;
  aKa: string;
}

const faqs: Faq[] = [
  {
    q: 'How does the AI assistant work?',
    qKa: 'როგორ მუშაობს AI ასისტენტი?',
    a: 'Tap the flying robot or the assistant card on the home screen, then ask anything about crops, weather, soil or pests. The assistant gives helpful farming guidance.',
    aKa: 'შეეხე მფრინავ რობოტს ან ასისტენტის ბარათს მთავარ ეკრანზე და იკითხე ნებისმიერი რამ მცენარეების, ამინდის, ნიადაგის ან მავნებლების შესახებ.',
  },
  {
    q: 'How do I save news articles?',
    qKa: 'როგორ შევინახო სიახლეები?',
    a: 'Tap the Save button on any news card, or the bookmark icon inside an article. Saved items appear in your profile under Saved news.',
    aKa: 'შეეხე „შენახვა“ ღილაკს სიახლის ბარათზე ან სანიშნის ხატულას სტატიაში. შენახული ნივთები პროფილში გამოჩნდება.',
  },
  {
    q: 'Can I change the language and theme?',
    qKa: 'შემიძლია ენისა და თემის შეცვლა?',
    a: 'Yes. Open Profile and use the Language and Theme options, or use the three-dot menu in the header. The app supports English, Georgian, and light & dark themes.',
    aKa: 'დიახ. გახსენი პროფილი და გამოიყენე ენისა და თემის პარამეტრები, ან ჰედერის სამწერტილიანი მენიუ.',
  },
  {
    q: 'Is my data stored online?',
    qKa: 'ჩემი მონაცემები ონლაინ ინახება?',
    a: 'No. This is a demo app. Your saved items and settings are stored locally on your device only.',
    aKa: 'არა. ეს სადემონსტრაციო აპლიკაციაა. შენახული მონაცემები მხოლოდ შენს მოწყობილობაზე ინახება.',
  },
];

export default function Help() {
  const { theme } = useTheme();
  const { t, lang } = useLanguage();
  const [open, setOpen] = useState<number | null>(0);

  return (
    <Screen scroll>
      <DetailHeader title={t('helpTitle')} />

      <Card style={styles.intro}>
        <ThemedText style={styles.introEmoji}>🌾</ThemedText>
        <ThemedText variant="subtitle">{t('helpIntro')}</ThemedText>
        <ThemedText variant="muted" color={theme.colors.textMuted} style={styles.introText}>
          {t('aiRole')}
        </ThemedText>
      </Card>

      <ThemedText variant="heading" style={styles.sectionTitle}>
        {t('faq')}
      </ThemedText>

      <View style={styles.list}>
        {faqs.map((faq, i) => {
          const isOpen = open === i;
          return (
            <Card key={i} padded={false}>
              <Pressable
                onPress={() => setOpen(isOpen ? null : i)}
                style={styles.faqHeader}
              >
                <ThemedText variant="subtitle" style={styles.faqQ}>
                  {lang === 'ka' ? faq.qKa : faq.q}
                </ThemedText>
                <Ionicons
                  name={isOpen ? 'chevron-up' : 'chevron-down'}
                  size={18}
                  color={theme.colors.textMuted}
                />
              </Pressable>
              {isOpen && (
                <ThemedText variant="body" color={theme.colors.textMuted} style={styles.faqA}>
                  {lang === 'ka' ? faq.aKa : faq.a}
                </ThemedText>
              )}
            </Card>
          );
        })}
      </View>

      <ThemedText variant="heading" style={styles.sectionTitle}>
        {t('contactUs')}
      </ThemedText>
      <Card>
        <ContactRow icon="mail-outline" label="support@agrosi.app" />
        <ContactRow icon="call-outline" label="+995 32 200 2000" />
        <ContactRow icon="globe-outline" label="www.agrosi.app" last />
      </Card>
    </Screen>
  );
}

function ContactRow({
  icon,
  label,
  last,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  last?: boolean;
}) {
  const { theme } = useTheme();
  return (
    <View
      style={[
        styles.contactRow,
        !last && { borderBottomColor: theme.colors.border, borderBottomWidth: StyleSheet.hairlineWidth },
      ]}
    >
      <Ionicons name={icon} size={20} color={theme.colors.primary} />
      <ThemedText variant="body">{label}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  intro: { alignItems: 'flex-start', gap: 6 },
  introEmoji: { fontSize: 36 },
  introText: { lineHeight: 21 },
  sectionTitle: { marginTop: 26, marginBottom: 14 },
  list: { gap: 12 },
  faqHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    gap: 12,
  },
  faqQ: { flex: 1 },
  faqA: { paddingHorizontal: 16, paddingBottom: 16, lineHeight: 22 },
  contactRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
});
