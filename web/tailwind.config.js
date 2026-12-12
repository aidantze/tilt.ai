import containerQueries from '@tailwindcss/container-queries';

/** @type {import('tailwindcss').Config} */
const token = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;

export default {
    darkMode: 'class',
    content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
    theme: {
        extend: {
            colors: {
                canvas: token('canvas'),
                surface: token('surface'),
                'surface-2': token('surface-2'),
                line: token('line'),
                fg: token('fg'),
                muted: token('muted'),
                brand: token('brand'),
                'brand-2': token('brand-2'),
                accent: token('accent'),
                'on-accent': token('on-accent'),
                'accent-fg': token('accent-fg'),
                positive: token('positive'),
                negative: token('negative'),
                // Errors and destructive actions: always red, even with the red/green swap on.
                danger: token('down'),
                // Healthy status (e.g. data is fresh): always green.
                ok: token('up'),
                neutral: token('neutral'),
                'neutral-fill': token('neutral-fill'),
                // Original names, now theme-aware, so existing pages follow light/dark
                'brand-blue': token('brand'),
                'accent-cyan': token('accent'),
                'background-grey': token('canvas'),
                'dark-text': token('fg'),
                'sentiment-positive': token('positive'),
                'sentiment-negative': token('negative'),
                'sentiment-neutral': token('neutral'),
            },
            borderColor: { DEFAULT: token('line') },
        },
    },
    plugins: [containerQueries],
};
