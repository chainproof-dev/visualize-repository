'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { GitBranch, Github } from 'lucide-react';
import { ThemeSwitcher } from './ThemeSwitcher';

export function Navbar() {
    return (
        <motion.header
            initial={{ y: -20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.5 }}
            className="fixed top-0 left-0 right-0 z-50 glass border-b border-white/5"
        >
            <nav className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
                <Link href="/" className="flex items-center gap-2 group">
                    <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-neon-cyan to-neon-purple flex items-center justify-center">
                        <GitBranch className="w-4 h-4 text-background" />
                    </div>
                    <span className="font-bold text-lg tracking-tight">
                        Repo<span className="text-neon-cyan">Viz</span>
                    </span>
                </Link>

                <div className="flex items-center gap-4">
                    <Link
                        href="#features"
                        className="text-sm text-muted-foreground hover:text-foreground transition-colors"
                    >
                        Features
                    </Link>
                    <ThemeSwitcher />
                    <a
                        href="https://github.com"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2 text-sm px-4 py-2 rounded-lg glass-hover"
                    >
                        <Github className="w-4 h-4" />
                        GitHub
                    </a>
                </div>
            </nav>
        </motion.header>
    );
}
