'use client';

import { createContext, useContext, useState, useEffect, useCallback } from 'react';

type Theme = 'dark' | 'neon' | 'midnight';

interface ThemeConfig {
    background: string;
    foreground: string;
    primary: string;
    primaryForeground: string;
    secondary: string;
    muted: string;
    mutedForeground: string;
    accent: string;
    card: string;
    border: string;
    sceneBackground: number; // Three.js hex
}

const THEMES: Record<Theme, ThemeConfig> = {
    dark: {
        background: '222 47% 6%',
        foreground: '210 40% 96%',
        primary: '191 100% 50%',
        primaryForeground: '222 47% 6%',
        secondary: '271 76% 75%',
        muted: '222 30% 14%',
        mutedForeground: '215 20% 55%',
        accent: '271 76% 53%',
        card: '222 38% 9%',
        border: '222 30% 18%',
        sceneBackground: 0x0a0e1a,
    },
    neon: {
        background: '240 20% 4%',
        foreground: '180 100% 95%',
        primary: '180 100% 50%',
        primaryForeground: '240 20% 4%',
        secondary: '300 80% 65%',
        muted: '240 15% 12%',
        mutedForeground: '180 30% 50%',
        accent: '300 80% 50%',
        card: '240 20% 7%',
        border: '240 15% 20%',
        sceneBackground: 0x050510,
    },
    midnight: {
        background: '230 25% 8%',
        foreground: '220 20% 90%',
        primary: '220 90% 60%',
        primaryForeground: '230 25% 8%',
        secondary: '260 60% 70%',
        muted: '230 20% 15%',
        mutedForeground: '220 15% 50%',
        accent: '260 60% 55%',
        card: '230 22% 11%',
        border: '230 20% 20%',
        sceneBackground: 0x0c1020,
    },
};

interface ThemeContextValue {
    theme: Theme;
    setTheme: (theme: Theme) => void;
    config: ThemeConfig;
    themes: Theme[];
}

const ThemeContext = createContext<ThemeContextValue>({
    theme: 'dark',
    setTheme: () => { },
    config: THEMES.dark,
    themes: ['dark', 'neon', 'midnight'],
});

export function useTheme() {
    return useContext(ThemeContext);
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
    const [theme, setThemeState] = useState<Theme>('dark');

    const applyTheme = useCallback((t: Theme) => {
        const config = THEMES[t];
        const root = document.documentElement;
        root.style.setProperty('--background', config.background);
        root.style.setProperty('--foreground', config.foreground);
        root.style.setProperty('--primary', config.primary);
        root.style.setProperty('--primary-foreground', config.primaryForeground);
        root.style.setProperty('--secondary', config.secondary);
        root.style.setProperty('--muted', config.muted);
        root.style.setProperty('--muted-foreground', config.mutedForeground);
        root.style.setProperty('--accent', config.accent);
        root.style.setProperty('--card', config.card);
        root.style.setProperty('--border', config.border);
    }, []);

    const setTheme = useCallback((t: Theme) => {
        setThemeState(t);
        applyTheme(t);
        try { localStorage.setItem('repo-viz-theme', t); } catch { }
    }, [applyTheme]);

    useEffect(() => {
        try {
            const saved = localStorage.getItem('repo-viz-theme') as Theme | null;
            if (saved && THEMES[saved]) {
                setThemeState(saved);
                applyTheme(saved);
            }
        } catch { }
    }, [applyTheme]);

    return (
        <ThemeContext.Provider value={{ theme, setTheme, config: THEMES[theme], themes: ['dark', 'neon', 'midnight'] }}>
            {children}
        </ThemeContext.Provider>
    );
}
