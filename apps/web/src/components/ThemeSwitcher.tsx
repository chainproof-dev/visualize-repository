'use client';

import { useTheme } from './ThemeProvider';
import { Palette } from 'lucide-react';
import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

const themeLabels: Record<string, { label: string; desc: string; preview: string }> = {
    dark: { label: 'Dark', desc: 'Classic dark', preview: 'bg-[#0a0e1a]' },
    neon: { label: 'Neon', desc: 'Cyberpunk glow', preview: 'bg-[#050510]' },
    midnight: { label: 'Midnight', desc: 'Deep blue', preview: 'bg-[#0c1020]' },
};

export function ThemeSwitcher() {
    const { theme, setTheme, themes } = useTheme();
    const [open, setOpen] = useState(false);

    return (
        <div className="relative">
            <button
                onClick={() => setOpen(!open)}
                className="p-2 rounded-lg glass-hover transition-all"
                title="Switch theme"
            >
                <Palette className="w-4 h-4" />
            </button>

            <AnimatePresence>
                {open && (
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95, y: -4 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: -4 }}
                        transition={{ duration: 0.15 }}
                        className="absolute right-0 top-full mt-2 w-44 glass rounded-xl p-2 z-50"
                    >
                        {themes.map((t) => {
                            const info = themeLabels[t];
                            return (
                                <button
                                    key={t}
                                    onClick={() => { setTheme(t); setOpen(false); }}
                                    className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left transition-colors ${theme === t
                                            ? 'bg-primary/10 text-primary'
                                            : 'hover:bg-muted text-muted-foreground hover:text-foreground'
                                        }`}
                                >
                                    <div className={`w-4 h-4 rounded-full ${info.preview} border border-white/20`} />
                                    <div>
                                        <div className="text-sm font-medium">{info.label}</div>
                                        <div className="text-[10px] opacity-60">{info.desc}</div>
                                    </div>
                                </button>
                            );
                        })}
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
