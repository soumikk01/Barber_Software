import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      colors: {
        charcoal: '#171717',
        'soft-black': '#242424',
        canvas: '#FAFAF8',
        copper: {
          DEFAULT: '#B8734E',
          hover: '#9F603E',
          soft: '#F6EAE2',
        },
        line: '#E8E8E5',
        success: {
          DEFAULT: '#16A34A',
          soft: '#F0FDF4',
        },
        error: {
          DEFAULT: '#DC2626',
          soft: '#FEF2F2',
        },
      },
      boxShadow: {
        card: '0 1px 2px rgba(23, 23, 23, 0.05), 0 6px 16px -8px rgba(23, 23, 23, 0.06)',
        sheet: '0 -12px 36px -8px rgba(23, 23, 23, 0.22)',
      },
    },
  },
  plugins: [],
};

export default config;
