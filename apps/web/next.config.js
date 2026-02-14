/** @type {import('next').NextConfig} */
const nextConfig = {
    output: 'export',
    reactStrictMode: true,
    transpilePackages: ['@repo-viz/core-types', '@repo-viz/visual-engine'],
    typescript: {
        ignoreBuildErrors: true,
    },
    images: {
        unoptimized: true,
        remotePatterns: [
            {
                protocol: 'https',
                hostname: 'avatars.githubusercontent.com',
            },
        ],
    },
    // API calls go direct to worker in static export
    env: {
        NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL || 'https://repo-visualizer-api.heictojpg-pics.workers.dev',
    },
};

module.exports = nextConfig;
