import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          'Google Sans',
          'Plus Jakarta Sans',
          'Inter',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'Segoe UI',
          'Roboto',
          'sans-serif',
        ],
      },
      colors: {
        canvas: '#F8F9FB',
        surface: '#FFFFFF',
        sidebar: {
          DEFAULT: '#0B0A1F',
          hover: 'rgba(255, 255, 255, 0.07)',
          border: 'rgba(255, 255, 255, 0.10)',
          muted: 'rgba(255, 255, 255, 0.55)',
        },
        accent: {
          DEFAULT: '#B45309',
          hover: '#92400E',
          soft: '#FEF3C7',
          foreground: '#FFFFFF',
          indigo: '#3B4FD8',
        },
        border: '#E5E5E5',
        input: '#E5E5E5',
        ring: '#A3A3A3',
        background: '#F8F9FB',
        foreground: '#030712',
        muted: {
          DEFAULT: '#F3F4F6',
          foreground: '#4A4D54',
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
        card: '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
      },
    },
  },
  plugins: [],
};

export default config;
