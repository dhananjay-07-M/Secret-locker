/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        vault: {
          obsidian: '#050814',
          navy: '#0B1120',
          slate: '#111827',
          indigo: '#4F46E5',
          purple: '#7C3AED',
          cyan: '#06B6D4',
        },
      },
      boxShadow: {
        glow: '0 0 30px -5px rgba(124, 58, 237, 0.35)',
        'glow-blue': '0 0 30px -5px rgba(59, 130, 246, 0.35)',
      },
    },
  },
  plugins: [],
}
