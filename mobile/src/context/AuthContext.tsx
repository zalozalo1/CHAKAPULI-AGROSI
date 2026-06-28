import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { AccountSettings, User } from "@/types";
import { ApiError, apiRequest } from "@/config/api";

const STORAGE_KEY = "agrosi.user";
const DEFAULT_ACCOUNT_SETTINGS: AccountSettings = {
  pushNotifications: true,
  weatherAlerts: true,
  newsUpdates: false,
  themeMode: "light",
  language: "en",
};

interface AuthTokens {
  access_token: string;
  refresh_token: string;
  token_type: string;
}

interface BackendAccountSettings {
  push_notifications: boolean;
  weather_alerts: boolean;
  news_updates: boolean;
  theme_mode: "light" | "dark";
  language: "en" | "ka";
}

interface BackendUser {
  id: string;
  email: string | null;
  name: string;
  phone?: string | null;
  avatar_url?: string | null;
  is_guest: boolean;
  bio?: string | null;
  experience_years?: number | null;
  current_location?: string | null;
  date_of_birth?: string | null;
  settings?: BackendAccountSettings;
}

interface AuthResponse {
  user: BackendUser;
  tokens: AuthTokens;
}

interface StoredAuth {
  user: User;
  tokens?: AuthTokens;
}

interface AuthContextValue {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  accessToken?: string;
  signIn: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  verifyRegistration: (email: string, code: string) => Promise<void>;
  resendVerification: (email: string) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  resetPassword: (
    email: string,
    code: string,
    password: string,
  ) => Promise<void>;
  authRequest: <T>(path: string, options?: RequestInit) => Promise<T>;
  continueAsGuest: () => Promise<void>;
  signOut: () => Promise<void>;
  updateUser: (patch: Partial<User>) => Promise<void>;
  updateAvatar: (uri: string) => Promise<void>;
  updateSettings: (patch: Partial<AccountSettings>) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function mapBackendSettings(
  settings?: BackendAccountSettings,
): AccountSettings {
  if (!settings) return DEFAULT_ACCOUNT_SETTINGS;
  return {
    pushNotifications: settings.push_notifications,
    weatherAlerts: settings.weather_alerts,
    newsUpdates: settings.news_updates,
    themeMode: settings.theme_mode,
    language: settings.language,
  };
}

function mapBackendUser(user: BackendUser): User {
  return {
    id: user.id,
    name: user.name,
    email: user.email ?? "",
    phone: user.phone ?? undefined,
    avatar: user.avatar_url ?? undefined,
    isGuest: user.is_guest,
    bio: user.bio ?? undefined,
    experience:
      user.experience_years !== null && user.experience_years !== undefined
        ? String(user.experience_years)
        : undefined,
    currentLocation: user.current_location ?? undefined,
    dateOfBirth: user.date_of_birth ?? undefined,
    settings: mapBackendSettings(user.settings),
  };
}

function parseExperienceYears(value: string | undefined): number | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  const years = Number.parseInt(trimmed, 10);
  return Number.isFinite(years) ? years : null;
}

function buildProfilePayload(patch: Partial<User>, current: User) {
  const payload: {
    name?: string;
    phone?: string;
    bio?: string;
    experience_years?: number | null;
    current_location?: string | null;
    date_of_birth?: string | null;
  } = {};

  if ("name" in patch)
    payload.name = patch.name?.trim() || current.name || "Farmer";
  if ("phone" in patch) payload.phone = patch.phone?.trim() ?? "";
  if ("bio" in patch) payload.bio = patch.bio?.trim() ?? "";
  if ("experience" in patch)
    payload.experience_years = parseExperienceYears(patch.experience);
  if ("currentLocation" in patch)
    payload.current_location = patch.currentLocation?.trim() || null;
  if ("dateOfBirth" in patch)
    payload.date_of_birth = patch.dateOfBirth?.trim() || null;

  return payload;
}

function buildSettingsPayload(patch: Partial<AccountSettings>) {
  const payload: {
    push_notifications?: boolean;
    weather_alerts?: boolean;
    news_updates?: boolean;
    theme_mode?: "light" | "dark";
    language?: "en" | "ka";
  } = {};

  if ("pushNotifications" in patch)
    payload.push_notifications = patch.pushNotifications;
  if ("weatherAlerts" in patch) payload.weather_alerts = patch.weatherAlerts;
  if ("newsUpdates" in patch) payload.news_updates = patch.newsUpdates;
  if ("themeMode" in patch) payload.theme_mode = patch.themeMode;
  if ("language" in patch) payload.language = patch.language;

  return payload;
}

function avatarFormFile(uri: string) {
  const name =
    uri.split(/[\\/]/).pop()?.split("?")[0] || `avatar_${Date.now()}.jpg`;
  const lower = name.toLowerCase();
  const type = lower.endsWith(".png")
    ? "image/png"
    : lower.endsWith(".webp")
      ? "image/webp"
      : "image/jpeg";
  return { uri, name, type };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [tokens, setTokens] = useState<AuthTokens | undefined>();
  const [isLoading, setIsLoading] = useState(true);

  const persist = useCallback(
    async (next: User | null, nextTokens?: AuthTokens) => {
      setUser(next);
      setTokens(nextTokens);
      if (next) {
        await AsyncStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ user: next, tokens: nextTokens }),
        );
      } else {
        await AsyncStorage.removeItem(STORAGE_KEY);
      }
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;

    (async () => {
      let storedUser: User | null = null;
      let storedTokens: AuthTokens | undefined;

      try {
        try {
          const stored = await AsyncStorage.getItem(STORAGE_KEY);
          if (stored) {
            const parsed = JSON.parse(stored) as StoredAuth | User;
            if ("user" in parsed) {
              storedUser = parsed.user;
              storedTokens = parsed.tokens;
            } else {
              storedUser = parsed;
            }
          }
        } catch {
          // ignore
        }

        if (storedUser && storedTokens?.refresh_token && !storedUser.isGuest) {
          try {
            const response = await apiRequest<AuthResponse>("/auth/refresh", {
              method: "POST",
              body: JSON.stringify({
                refresh_token: storedTokens.refresh_token,
                device_platform: Platform.OS,
              }),
            });
            storedUser = { ...storedUser, ...mapBackendUser(response.user) };
            storedTokens = response.tokens;
            await AsyncStorage.setItem(
              STORAGE_KEY,
              JSON.stringify({ user: storedUser, tokens: storedTokens }),
            );
          } catch (error) {
            if (error instanceof ApiError && error.status === 401) {
              storedUser = null;
              storedTokens = undefined;
              await AsyncStorage.removeItem(STORAGE_KEY);
            }
          }
        }
      } catch {
        storedUser = null;
        storedTokens = undefined;
      }

      if (!cancelled) {
        setUser(storedUser);
        setTokens(storedTokens);
        setIsLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [persist]);

  const authenticatedRequest = useCallback(
    async <T,>(
      path: string,
      options: RequestInit,
    ): Promise<{ data: T; activeTokens: AuthTokens }> => {
      if (!tokens?.access_token) throw new Error("Sign in required.");

      try {
        const data = await apiRequest<T>(path, options, tokens.access_token);
        return { data, activeTokens: tokens };
      } catch (error) {
        if (
          !(error instanceof ApiError) ||
          error.status !== 401 ||
          !tokens.refresh_token
        ) {
          throw error;
        }

        const response = await apiRequest<AuthResponse>("/auth/refresh", {
          method: "POST",
          body: JSON.stringify({
            refresh_token: tokens.refresh_token,
            device_platform: Platform.OS,
          }),
        });
        const account = mapBackendUser(response.user);
        const refreshedUser = user
          ? { ...user, ...account, avatar: account.avatar ?? user.avatar }
          : account;
        await persist(refreshedUser, response.tokens);

        const data = await apiRequest<T>(
          path,
          options,
          response.tokens.access_token,
        );
        return { data, activeTokens: response.tokens };
      }
    },
    [persist, tokens, user],
  );

  const authRequest = useCallback(
    async <T,>(path: string, options: RequestInit = {}) => {
      const { data } = await authenticatedRequest<T>(path, options);
      return data;
    },
    [authenticatedRequest],
  );

  const signIn = useCallback(
    async (email: string, password: string) => {
      const response = await apiRequest<AuthResponse>("/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email,
          password,
          device_platform: Platform.OS,
        }),
      });
      await persist(mapBackendUser(response.user), response.tokens);
    },
    [persist],
  );

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      await apiRequest("/auth/register", {
        method: "POST",
        body: JSON.stringify({
          name: name || "Farmer",
          email,
          password,
          preferred_language: "en",
        }),
      });
    },
    [],
  );

  const verifyRegistration = useCallback(
    async (email: string, code: string) => {
      const response = await apiRequest<AuthResponse>(
        "/auth/verify-registration",
        {
          method: "POST",
          body: JSON.stringify({ email, code }),
        },
      );
      await persist(mapBackendUser(response.user), response.tokens);
    },
    [persist],
  );

  const resendVerification = useCallback(async (email: string) => {
    await apiRequest("/auth/resend-verification", {
      method: "POST",
      body: JSON.stringify({ email }),
    });
  }, []);

  const requestPasswordReset = useCallback(async (email: string) => {
    await apiRequest("/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ email }),
    });
  }, []);

  const resetPassword = useCallback(
    async (email: string, code: string, password: string) => {
      await apiRequest("/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ email, code, password }),
      });
    },
    [],
  );

  const continueAsGuest = useCallback(async () => {
    await persist({
      id: "guest",
      name: "Guest",
      email: "",
      isGuest: true,
    });
  }, [persist]);

  const signOut = useCallback(async () => {
    const refreshToken = tokens?.refresh_token;
    if (refreshToken) {
      await apiRequest("/auth/logout", {
        method: "POST",
        body: JSON.stringify({ refresh_token: refreshToken }),
      }).catch(() => {});
    }
    await persist(null);
  }, [persist, tokens]);

  const updateUser = useCallback(
    async (patch: Partial<User>) => {
      if (!user) return;

      if (!tokens?.access_token || user.isGuest) {
        await persist({ ...user, ...patch }, tokens);
        return;
      }

      const { data, activeTokens } = await authenticatedRequest<BackendUser>(
        "/users/me/profile",
        {
          method: "PATCH",
          body: JSON.stringify(buildProfilePayload(patch, user)),
        },
      );
      const account = mapBackendUser(data);
      await persist(
        { ...user, ...account, avatar: account.avatar ?? user.avatar },
        activeTokens,
      );
    },
    [authenticatedRequest, persist, tokens, user],
  );

  const updateAvatar = useCallback(
    async (uri: string) => {
      if (!user) return;

      if (!tokens?.access_token || user.isGuest) {
        await persist({ ...user, avatar: uri }, tokens);
        return;
      }

      const formData = new FormData();
      formData.append("avatar", avatarFormFile(uri) as unknown as Blob);

      const { data, activeTokens } = await authenticatedRequest<BackendUser>(
        "/users/me/avatar",
        {
          method: "POST",
          body: formData as unknown as BodyInit,
        },
      );
      const account = mapBackendUser(data);
      await persist({ ...user, ...account }, activeTokens);
    },
    [authenticatedRequest, persist, tokens, user],
  );

  const updateSettings = useCallback(
    async (patch: Partial<AccountSettings>) => {
      if (!user) return;
      const nextSettings = {
        ...(user.settings ?? DEFAULT_ACCOUNT_SETTINGS),
        ...patch,
      };

      if (!tokens?.access_token || user.isGuest) {
        await persist({ ...user, settings: nextSettings }, tokens);
        return;
      }

      const { data, activeTokens } = await authenticatedRequest<BackendUser>(
        "/users/me/settings",
        {
          method: "PATCH",
          body: JSON.stringify(buildSettingsPayload(patch)),
        },
      );
      const account = mapBackendUser(data);
      await persist(
        { ...user, ...account, avatar: account.avatar ?? user.avatar },
        activeTokens,
      );
    },
    [authenticatedRequest, persist, tokens, user],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: !!user,
      isLoading,
      accessToken: tokens?.access_token,
      signIn,
      register,
      verifyRegistration,
      resendVerification,
      requestPasswordReset,
      resetPassword,
      authRequest,
      continueAsGuest,
      signOut,
      updateUser,
      updateAvatar,
      updateSettings,
    }),
    [
      user,
      isLoading,
      tokens,
      signIn,
      register,
      verifyRegistration,
      resendVerification,
      requestPasswordReset,
      resetPassword,
      authRequest,
      continueAsGuest,
      signOut,
      updateUser,
      updateAvatar,
      updateSettings,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
