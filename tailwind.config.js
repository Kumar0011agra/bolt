/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          DEFAULT: '#142B4A',
          light: '#1D3A5F',
          dark: '#0E1F36',
          50: '#EDF2F8',
          100: '#DCE6F2',
          200: '#AFC3D9',
          300: '#7E9BBE',
        },
        brand: {
          DEFAULT: '#F28C28',
          dark: '#D97716',
          50: '#FFF3E6',
          100: '#FFE3C4',
        },
        surface: '#F4F6F9',
        line: '#E3E9F0',
        ink: '#263238',
        muted: '#66788A',
        success: '#16845B',
        danger: '#D93636',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        display: ['Plus Jakarta Sans', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 2px 10px rgba(20,43,74,.07), 0 10px 28px rgba(20,43,74,.05)',
        navy: '0 4px 18px rgba(20,43,74,.22)',
      },
      keyframes: {
        toastIn: {
          '0%': { opacity: '0', transform: 'translate(-50%, 12px)' },
          '100%': { opacity: '1', transform: 'translate(-50%, 0)' },
        },
        fadeUp: {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
    },
  },
  plugins: [],
};
