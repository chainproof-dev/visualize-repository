import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { Providers } from '@/components/Providers';
import { Navbar } from '@/components/Navbar';
import { PageTransition } from '@/components/PageTransition';

const inter = Inter({
    subsets: ['latin'],
    variable: '--font-inter',
});

export const metadata: Metadata = {
    title: 'RepoViz — GitHub Repository Evolution Visualizer',
    description: 'Stunning 3D visualization of your GitHub repository history. Watch your codebase evolve with cinematic commit animations powered by WebGL.',
    keywords: ['GitHub', 'visualization', 'repository', 'commits', 'WebGL', 'Three.js', '3D'],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
    return (
        <html lang="en" className="dark">
            <body className={`${inter.variable} font-sans antialiased`}>
                <Providers>
                    <div className="flex flex-col min-h-screen">
                        <Navbar />
                        <main className="flex-1">
                            <PageTransition>{children}</PageTransition>
                        </main>
                    </div>
                </Providers>
            </body>
        </html>
    );
}
