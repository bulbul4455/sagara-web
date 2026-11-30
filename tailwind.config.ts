import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        // Aksen utama: Blue #17466F
        brand: {
          50: '#EEF3F8',
          100: '#D9E4EE',
          200: '#B5C9DC',
          300: '#8BAAC5',
          400: '#5A83A6',
          500: '#35608A',
          600: '#17466F',
          700: '#123A5C',
          800: '#0E2E49',
          900: '#0A2236',
        },
        // Aksen sekunder: Yellow #DDD12B
        accent: {
          50: '#FDFCEB',
          100: '#FBF8C8',
          200: '#F6F08E',
          300: '#EFE452',
          400: '#DDD12B',
          500: '#C9BC1E',
          600: '#A99E19',
          700: '#857C13',
          800: '#615A0E',
          900: '#443F0A',
        },
      },
      fontFamily: {
        display: ['var(--font-serif-display)', 'Georgia', 'serif'],
        serif: ['var(--font-serif-display)', 'Georgia', 'serif'],
        sans: ['var(--font-body)', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}

export default config
