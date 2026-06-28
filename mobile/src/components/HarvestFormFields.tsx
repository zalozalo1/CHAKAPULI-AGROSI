import React, { useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useLanguage } from "@/context/LanguageContext";
import { useTheme } from "@/context/ThemeContext";
import { radius } from "@/theme/themes";
import { Plant } from "@/types";
import { Card } from "./Card";
import { useKeyboardAwareScroll } from "./Screen";
import { ThemedText } from "./Themed";

interface CropSelectFieldProps {
  label: string;
  plants: Plant[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  placeholder: string;
}

interface DatePickerFieldProps {
  label: string;
  value: string;
  onChangeDate: (value: string) => void;
  placeholder: string;
  icon: keyof typeof Ionicons.glyphMap;
}

interface NotesFieldProps {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function toISODate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseISODate(value: string) {
  if (!value) return null;
  const parsed = new Date(`${value}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function monthTitle(date: Date) {
  return date.toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

function calendarDays(month: Date) {
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const first = new Date(year, monthIndex, 1);
  const startOffset = first.getDay();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells: (Date | null)[] = [];

  for (let i = 0; i < startOffset; i += 1) cells.push(null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(new Date(year, monthIndex, day));
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export function CropSelectField({
  label,
  plants,
  selectedId,
  onSelect,
  placeholder,
}: CropSelectFieldProps) {
  const { theme } = useTheme();
  const { lang } = useLanguage();
  const [open, setOpen] = useState(false);
  const selected = plants.find((plant) => plant.id === selectedId);

  return (
    <View style={styles.wrapper}>
      <ThemedText variant="label" color={theme.colors.textMuted} style={styles.label}>
        {label}
      </ThemedText>
      <Pressable
        onPress={() => setOpen((current) => !current)}
        style={({ pressed }) => [
          styles.selectField,
          {
            backgroundColor: theme.colors.inputBackground,
            borderColor: selected ? theme.colors.primary : theme.colors.border,
            opacity: pressed ? 0.8 : 1,
          },
        ]}
      >
        <View style={styles.cropSwatch}>
          {selected ? (
            <ThemedText style={styles.cropEmoji}>{selected.emoji}</ThemedText>
          ) : (
            <Ionicons name="leaf-outline" size={19} color={theme.colors.textMuted} />
          )}
        </View>
        <ThemedText
          variant="body"
          color={selected ? theme.colors.text : theme.colors.textFaint}
          numberOfLines={1}
          style={styles.selectText}
        >
          {selected ? (lang === "ka" ? selected.nameKa : selected.name) : placeholder}
        </ThemedText>
        <Ionicons
          name={open ? "chevron-up" : "chevron-down"}
          size={20}
          color={theme.colors.textMuted}
        />
      </Pressable>

      {open ? (
        <View
          style={[
            styles.dropdown,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <ScrollView
            style={styles.optionScroller}
            contentContainerStyle={styles.optionList}
            nestedScrollEnabled
            showsVerticalScrollIndicator={false}
          >
            {plants.map((plant) => {
              const active = plant.id === selectedId;
              const name = lang === "ka" ? plant.nameKa : plant.name;
              return (
                <Pressable
                  key={plant.id}
                  onPress={() => {
                    onSelect(plant.id);
                    setOpen(false);
                  }}
                  style={({ pressed }) => [
                    styles.cropOption,
                    {
                      backgroundColor: "transparent",
                      opacity: pressed ? 0.75 : 1,
                    },
                  ]}
                >
                  <View style={styles.cropSwatch}>
                    <ThemedText style={styles.cropEmoji}>{plant.emoji}</ThemedText>
                  </View>
                  <View style={styles.optionCopy}>
                    <ThemedText
                      variant="label"
                      color={active ? theme.colors.primary : theme.colors.text}
                      numberOfLines={1}
                    >
                      {name}
                    </ThemedText>
                    <ThemedText variant="caption" color={theme.colors.textMuted} numberOfLines={1}>
                      {plant.category}
                    </ThemedText>
                  </View>
                  {active ? (
                    <Ionicons name="checkmark-circle" size={21} color={theme.colors.primary} />
                  ) : null}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}

export function DatePickerField({
  label,
  value,
  onChangeDate,
  placeholder,
  icon,
}: DatePickerFieldProps) {
  const { theme } = useTheme();
  const selectedDate = parseISODate(value);
  const [open, setOpen] = useState(false);
  const [visibleMonth, setVisibleMonth] = useState(
    () => selectedDate ?? new Date(),
  );

  const days = useMemo(() => calendarDays(visibleMonth), [visibleMonth]);
  const selectedISO = selectedDate ? toISODate(selectedDate) : "";

  const shiftMonth = (amount: number) => {
    setVisibleMonth(
      (current) => new Date(current.getFullYear(), current.getMonth() + amount, 1),
    );
  };

  const chooseDate = (date: Date) => {
    onChangeDate(toISODate(date));
    setOpen(false);
  };

  return (
    <View style={styles.wrapper}>
      <ThemedText variant="label" color={theme.colors.textMuted} style={styles.label}>
        {label}
      </ThemedText>
      <Pressable
        onPress={() => {
          setVisibleMonth(selectedDate ?? new Date());
          setOpen(true);
        }}
        style={({ pressed }) => [
          styles.selectField,
          {
            backgroundColor: theme.colors.inputBackground,
            borderColor: value ? theme.colors.primary : theme.colors.border,
            opacity: pressed ? 0.8 : 1,
          },
        ]}
      >
        <Ionicons name={icon} size={20} color={value ? theme.colors.primary : theme.colors.textMuted} />
        <ThemedText
          variant="body"
          color={value ? theme.colors.text : theme.colors.textFaint}
          numberOfLines={1}
          style={styles.selectText}
        >
          {value || placeholder}
        </ThemedText>
        <Ionicons name="calendar-outline" size={20} color={theme.colors.textMuted} />
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={[styles.backdrop, { backgroundColor: theme.colors.overlay }]}>
          <Card style={styles.calendarSheet}>
            <View style={styles.sheetHeader}>
              <ThemedText variant="heading">{label}</ThemedText>
              <Pressable onPress={() => setOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={theme.colors.textMuted} />
              </Pressable>
            </View>

            <View style={styles.monthHeader}>
              <Pressable onPress={() => shiftMonth(-1)} hitSlop={8} style={styles.monthButton}>
                <Ionicons name="chevron-back" size={22} color={theme.colors.text} />
              </Pressable>
              <ThemedText variant="subtitle">{monthTitle(visibleMonth)}</ThemedText>
              <Pressable onPress={() => shiftMonth(1)} hitSlop={8} style={styles.monthButton}>
                <Ionicons name="chevron-forward" size={22} color={theme.colors.text} />
              </Pressable>
            </View>

            <View style={styles.weekRow}>
              {WEEKDAYS.map((day) => (
                <ThemedText key={day} variant="caption" color={theme.colors.textMuted} center style={styles.weekCell}>
                  {day}
                </ThemedText>
              ))}
            </View>

            <View style={styles.dayGrid}>
              {days.map((date, index) => {
                const iso = date ? toISODate(date) : "";
                const selected = iso === selectedISO;
                return (
                  <Pressable
                    key={`${iso}_${index}`}
                    disabled={!date}
                    onPress={() => date && chooseDate(date)}
                    style={({ pressed }) => [
                      styles.dayCell,
                      {
                        backgroundColor: selected ? theme.colors.primary : "transparent",
                        opacity: pressed ? 0.75 : date ? 1 : 0,
                      },
                    ]}
                  >
                    <ThemedText
                      variant="label"
                      center
                      color={selected ? theme.colors.onPrimary : theme.colors.text}
                    >
                      {date?.getDate() ?? ""}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.calendarActions}>
              <Pressable
                onPress={() => {
                  onChangeDate("");
                  setOpen(false);
                }}
                style={({ pressed }) => [
                  styles.calendarAction,
                  { backgroundColor: theme.colors.surfaceAlt, opacity: pressed ? 0.75 : 1 },
                ]}
              >
                <ThemedText variant="label" color={theme.colors.textMuted}>
                  Clear
                </ThemedText>
              </Pressable>
              <Pressable
                onPress={() => chooseDate(new Date())}
                style={({ pressed }) => [
                  styles.calendarAction,
                  { backgroundColor: theme.colors.primary, opacity: pressed ? 0.75 : 1 },
                ]}
              >
                <ThemedText variant="label" color={theme.colors.onPrimary}>
                  Today
                </ThemedText>
              </Pressable>
            </View>
          </Card>
        </View>
      </Modal>
    </View>
  );
}

export function NotesField({
  label,
  value,
  onChangeText,
  placeholder,
}: NotesFieldProps) {
  const { theme } = useTheme();
  const protectFocusedField = useKeyboardAwareScroll();
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.wrapper}>
      <ThemedText variant="label" color={theme.colors.textMuted} style={styles.label}>
        {label}
      </ThemedText>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={theme.colors.textFaint}
        multiline
        textAlignVertical="top"
        onFocus={() => {
          setFocused(true);
          protectFocusedField?.();
        }}
        onBlur={() => setFocused(false)}
        style={[
          styles.notesInput,
          {
            backgroundColor: theme.colors.inputBackground,
            borderColor: focused ? theme.colors.primary : theme.colors.border,
            color: theme.colors.text,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { marginBottom: 16 },
  label: { marginBottom: 8, marginLeft: 2 },
  selectField: {
    minHeight: 54,
    borderRadius: radius.md,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  selectText: { flex: 1 },
  cropSwatch: {
    width: 34,
    height: 34,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  cropEmoji: { fontSize: 20 },
  backdrop: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 18,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  dropdown: {
    marginTop: 8,
    borderRadius: radius.md,
    borderWidth: 1,
    overflow: "hidden",
  },
  optionScroller: { maxHeight: 300 },
  optionList: { paddingVertical: 6 },
  cropOption: {
    minHeight: 58,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  optionCopy: { flex: 1, minWidth: 0 },
  calendarSheet: { gap: 14 },
  monthHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  monthButton: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
  },
  weekRow: { flexDirection: "row" },
  weekCell: { width: `${100 / 7}%` },
  dayGrid: { flexDirection: "row", flexWrap: "wrap" },
  dayCell: {
    width: `${100 / 7}%`,
    aspectRatio: 1,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  calendarActions: { flexDirection: "row", gap: 10 },
  calendarAction: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  notesInput: {
    minHeight: 96,
    borderRadius: radius.md,
    borderWidth: 1.5,
    padding: 14,
    fontSize: 16,
    lineHeight: 22,
  },
});
