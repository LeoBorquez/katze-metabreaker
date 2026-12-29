import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: { quiet: 'var(--quiet)', line: 'var(--line)' },
      fontFamily: {
        sans: ['var(--font-cabin)', 'Gill Sans', 'sans-serif'],
        display: ['var(--font-jersey)', 'var(--font-cabin)', 'sans-serif'],
      },
    },
  },
  plugins: [],
};

export default config;
