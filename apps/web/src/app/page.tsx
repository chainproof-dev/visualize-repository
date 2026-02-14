'use client';

export const dynamic = 'force-static';

import { motion } from 'framer-motion';
import {
    Zap,
    GitBranch,
    Play,
    BarChart3,
    Globe,
    Eye,
} from 'lucide-react';
import { RepoForm } from '@/components/RepoForm';

const features = [
    {
        icon: GitBranch,
        title: 'Repository Evolution',
        description: 'Watch your codebase grow from the first commit. See files, directories, and branches evolve in real-time 3D.',
        color: 'from-neon-cyan to-neon-blue',
    },
    {
        icon: Play,
        title: 'Cinematic Playback',
        description: 'GPU-accelerated WebGL rendering with smooth timeline controls. Speed up, slow down, or scrub through history.',
        color: 'from-neon-purple to-neon-pink',
    },
    {
        icon: BarChart3,
        title: 'Deep Analytics',
        description: 'Contributor heatmaps, file activity timelines, language breakdowns, and commit density graphs.',
        color: 'from-neon-green to-neon-cyan',
    },
    {
        icon: Globe,
        title: 'Edge-Powered',
        description: 'Processing runs on Cloudflare Workers at 300+ locations worldwide. Zero cold starts, instant responses.',
        color: 'from-neon-orange to-neon-pink',
    },
    {
        icon: Zap,
        title: '10K+ Commits',
        description: 'Handles massive repositories with chunked streaming and instanced rendering. No loading bottlenecks.',
        color: 'from-neon-cyan to-neon-purple',
    },
    {
        icon: Eye,
        title: 'Interactive Camera',
        description: 'Zoom, pan, rotate and track contributors. Switch between overview and focus modes seamlessly.',
        color: 'from-neon-blue to-neon-green',
    },
];

const stagger = {
    hidden: { opacity: 0 },
    visible: {
        opacity: 1,
        transition: { staggerChildren: 0.1 },
    },
};

const fadeUp = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.5 } },
};

export default function HomePage() {
    return (
        <div className="relative min-h-screen overflow-hidden">
            {/* Background effects */}
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
                <div className="absolute top-1/4 -left-1/4 w-[600px] h-[600px] bg-neon-cyan/5 rounded-full blur-[120px]" />
                <div className="absolute bottom-1/4 -right-1/4 w-[600px] h-[600px] bg-neon-purple/5 rounded-full blur-[120px]" />
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-neon-pink/3 rounded-full blur-[150px]" />

                {/* Grid overlay */}
                <div
                    className="absolute inset-0 opacity-[0.02]"
                    style={{
                        backgroundImage: `
              linear-gradient(rgba(255,255,255,0.1) 1px, transparent 1px),
              linear-gradient(90deg, rgba(255,255,255,0.1) 1px, transparent 1px)
            `,
                        backgroundSize: '60px 60px',
                    }}
                />
            </div>

            {/* Hero */}
            <section className="relative pt-32 pb-20 px-6">
                <div className="max-w-5xl mx-auto text-center">
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ duration: 0.7 }}
                    >
                        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full glass text-xs text-neon-cyan mb-8">
                            <span className="w-2 h-2 bg-neon-green rounded-full animate-pulse" />
                            Powered by Cloudflare Workers &amp; WebGL
                        </div>

                        <h1 className="text-5xl md:text-7xl font-black tracking-tight leading-[1.1] mb-6">
                            Visualize Your
                            <br />
                            <span className="gradient-text">Repository Evolution</span>
                        </h1>

                        <p className="text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto mb-12 leading-relaxed">
                            Transform your GitHub commit history into a stunning 3D cinematic
                            experience. Watch files bloom, contributors orbit, and your
                            codebase come alive.
                        </p>
                    </motion.div>

                    <RepoForm />

                    <div className="mt-6 flex justify-center">
                        <a
                            href="/visualize/local"
                            className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-neon-cyan transition-colors"
                        >
                            <span className="w-1.5 h-1.5 bg-neon-purple rounded-full" />
                            Visualize Local Git Log (Offline Mode)
                        </a>
                    </div>

                    {/* Social proof */}
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ delay: 0.8, duration: 0.6 }}
                        className="mt-12 flex items-center justify-center gap-8 text-xs text-muted-foreground"
                    >
                        <span>✦ No signup required</span>
                        <span>✦ Public repos free</span>
                        <span>✦ Instant processing</span>
                    </motion.div>
                </div>
            </section>

            {/* Features */}
            <section id="features" className="relative py-24 px-6">
                <div className="max-w-6xl mx-auto">
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.5 }}
                        className="text-center mb-16"
                    >
                        <h2 className="text-3xl md:text-4xl font-bold mb-4">
                            Enterprise-Grade Visualization
                        </h2>
                        <p className="text-muted-foreground max-w-xl mx-auto">
                            Built for scale, designed for beauty. Every commit tells a story.
                        </p>
                    </motion.div>

                    <motion.div
                        variants={stagger}
                        initial="hidden"
                        whileInView="visible"
                        viewport={{ once: true }}
                        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
                    >
                        {features.map((feature) => (
                            <motion.div
                                key={feature.title}
                                variants={fadeUp}
                                className="group relative p-6 rounded-2xl glass-hover cursor-default"
                            >
                                <div
                                    className={`w-10 h-10 rounded-xl bg-gradient-to-br ${feature.color} flex items-center justify-center mb-4 group-hover:scale-110 transition-transform duration-300`}
                                >
                                    <feature.icon className="w-5 h-5 text-background" />
                                </div>
                                <h3 className="font-semibold text-lg mb-2">{feature.title}</h3>
                                <p className="text-sm text-muted-foreground leading-relaxed">
                                    {feature.description}
                                </p>
                            </motion.div>
                        ))}
                    </motion.div>
                </div>
            </section>

            {/* CTA */}
            <section className="relative py-24 px-6">
                <div className="max-w-3xl mx-auto text-center">
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.5 }}
                    >
                        <h2 className="text-3xl md:text-4xl font-bold mb-4">
                            Ready to see your code&apos;s story?
                        </h2>
                        <p className="text-muted-foreground mb-8">
                            Paste any public GitHub repository URL and watch the magic happen.
                        </p>
                        <RepoForm />
                    </motion.div>
                </div>
            </section>

            {/* Footer */}
            <footer className="border-t border-border py-8 px-6">
                <div className="max-w-6xl mx-auto flex items-center justify-between text-sm text-muted-foreground">
                    <span>© 2026 RepoViz — Built on Cloudflare</span>
                    <div className="flex items-center gap-4">
                        <a href="#" className="hover:text-foreground transition-colors">Privacy</a>
                        <a href="#" className="hover:text-foreground transition-colors">Terms</a>
                    </div>
                </div>
            </footer>
        </div>
    );
}
