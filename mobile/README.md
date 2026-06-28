# 🌿 AGROSI — Smart Farming for Georgia

A **frontend-only** mobile agriculture app built with **React Native + Expo + TypeScript**.
It uses **Expo Router**, reusable components, mock data and local state only — there is **no backend** and **no real API**.

> Mock everything: authentication, AI chat, weather and news are all simulated on-device.

---

## ✨ Features

### 🔐 Authentication (mock)
- Welcome screen with the friendly flying robot
- Sign in
- Registration (with Georgian region picker)
- Forgot password
- Phone / email **verification code** screen (4-digit OTP, any code works)
- **Continue as guest**

### 🧭 Main navigation
- Bottom tab bar (Home · Explore · Profile) with **outlined icons**; the selected tab turns **green**
- Top header with a **profile icon** and a **three-dot menu** (profile, theme, language, log out)

### 🏠 Home
- Personalized greeting (morning / afternoon / evening + name)
- Current location
- Compact **weather card** with a 5-day forecast
- Short **agricultural weather advice**
- **Agriculture news feed** with a **Save** button on every card
- A **friendly flying AI robot** in the top-right corner → tap it to open the AI chat

### 🔎 Explore
- Search bar
- Three categories: **Plants**, **Regions**, **Advice**
- Plant cards, Georgian **region** cards and farming **tips**
- Tap any card to open its **details page**

### 👤 Profile
- User photo (initials avatar) and name
- Region
- Saved news, favorite plants
- Notification settings (toggles)
- Language switcher (English / ქართული)
- Theme switcher (dark / light)
- Help & support
- Log out

### 🤖 AI Assistant ("Mtsvane")
- Flying robot icon
- Chat messages with a typing indicator
- Text input
- Suggested questions
- Keyword-based **mock AI responses** (crops, water, pests, weather, regions…)

### 🎨 Themes
- **Dark** — black & green
- **Light** — white & green
- Plus full **English / Georgian** localization

---

## 🚀 Getting started

### Prerequisites
- **Node.js 18+**
- The **Expo Go** app on your phone (iOS App Store / Google Play), or an Android/iOS emulator

> This project targets **Expo SDK 54 / React Native 0.81 / React 19**, which matches the current Expo Go in the app stores.

### 1. Install dependencies
```bash
npm install
```

> If Expo reports version mismatches, align them automatically:
> ```bash
> npx expo install --fix
> ```

### 2. Start the dev server
```bash
npm start
```
Then:
- **Phone:** scan the QR code with **Expo Go** (Android) or the **Camera** app (iOS)
- **Android emulator:** press `a`
- **iOS simulator (macOS):** press `i`
- **Web:** press `w` (or run `npm run web`)

---

## 🧪 Try it out
1. On **Welcome**, tap **Get started** → fill the form → enter **any 4 digits** on the verification screen.
   (Or just tap **Continue as guest**.)
2. On **Home**, tap the **flying robot** (top-right) to chat with the assistant.
3. Tap **Save** on a news card, then open **Profile → Saved news**.
4. In **Explore**, switch between Plants / Regions / Advice and open a details page.
5. In **Profile**, flip the **Theme** and **Language** switches — the whole app updates live.

All data persists locally via `AsyncStorage`, so your saved items, theme and language survive app restarts.

---

## 📁 Project structure

```
AGROSI/
├── app/                          # Expo Router routes
│   ├── _layout.tsx               # Root providers + auth gate
│   ├── index.tsx                 # Auth-based redirect
│   ├── (auth)/                   # Welcome, sign-in, register, forgot, verify
│   ├── (tabs)/                   # Bottom tabs: Home, Explore, Profile
│   ├── plant/[id].tsx            # Plant details
│   ├── region/[id].tsx           # Region details
│   ├── advice/[id].tsx           # Tip details
│   ├── news/[id].tsx             # News article
│   ├── saved-news.tsx            # Saved news list
│   ├── favorite-plants.tsx       # Favorite plants list
│   ├── help.tsx                  # Help & FAQ
│   └── chat.tsx                  # AI assistant (modal)
├── src/
│   ├── components/               # Reusable UI (Button, Card, FlyingRobot, …)
│   ├── context/                  # Theme, Language, Auth, AppData providers
│   ├── data/                     # Mock data (plants, regions, tips, news, weather, ai)
│   ├── i18n/                     # English + Georgian translations
│   ├── theme/                    # Color tokens, spacing, radius
│   └── types/                    # Shared TypeScript types
├── app.json
├── tsconfig.json                 # Path alias: @/* -> src/*
└── package.json
```

## 🛠️ Tech notes
- **State:** React Context + `@react-native-async-storage/async-storage` (no backend).
- **Routing:** file-based with Expo Router; auth gating lives in `app/_layout.tsx`.
- **Imports:** use the `@/` alias (e.g. `import { Button } from '@/components'`).
- **Icons:** `@expo/vector-icons` (Ionicons), outlined style.

Built for demonstration — swap the mock functions in `src/context` and `src/data` for real APIs whenever you're ready.
