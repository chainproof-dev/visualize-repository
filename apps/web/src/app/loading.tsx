'use client';

import { motion } from 'framer-motion';
import { Loader2 } from 'lucide-react';

export default function Loading() {
    return (
        <div className="min-h-screen flex items-center justify-center">
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="text-center"
            >
                <Loader2 className="w-10 h-10 text-neon-cyan animate-spin mx-auto mb-4" />
                <p className="text-sm text-muted-foreground">Loading...</p>
            </motion.div>
        </div>
    );
}
