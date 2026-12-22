import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      colors: {
        canvas: '#FAF9F7',
        surface: '#FFFFFF',
        sidebar: {
          DEFAULT: '#18181B',
          hover: '#27272A',
          border: '#27272A',
          muted: '#A1A1AA',
        },
        accent: {
          DEFAULT: '#B45309',
          hover: '#92400E',
          soft: '#FEF3C7',
          foreground: '#FFFFFF',
        },
        border: '#E7E5E4',
        input: '#D6D3D1',
        ring: '#B45309',
        background: '#FAF9F7',
        foreground: '#18181B',
        muted: {
          DEFAULT: '#F5F5F4',
          foreground: '#71717A',
        },
        destructive: {
          DEFAULT: '#B91C1C',
          soft: '#FEF2F2',
          foreground: '#FFFFFF',
        },
        success: {
          DEFAULT: '#15803D',
          soft: '#F0FDF4',
        },
        warning: {
          DEFAULT: '#B45309',
          soft: '#FFFBEB',
        },
      },
      borderRadius: {
        lg: '0.625rem',
        md: '0.5rem',
        sm: '0.375rem',
      },
      boxShadow: {
        card: '0 1px 2px 0 rgb(24 24 27 / 0.04)',
      },
    },
  },
  plugins: [],
};

export default config;
