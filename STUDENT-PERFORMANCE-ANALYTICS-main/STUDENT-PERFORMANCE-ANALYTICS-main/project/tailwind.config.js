/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/**/*.{js,jsx,ts,tsx}",
    "./public/index.html"
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Premium color system
        brand: {
          50: '#f5f3ff',
          100: '#eedeff',
          200: '#ddd6fe',
          300: '#c7d2fe',
          400: '#818cf8',
          500: '#6366f1', // Indigo primary
          600: '#4f46e5',
          700: '#4338ca',
          800: '#3730a3',
          900: '#312e81',
        },
        darkbg: {
          DEFAULT: '#0f172a', // Slate 900
          card: '#1e293b',   // Slate 800
          border: '#334155', // Slate 700
          text: '#f8fafc',   // Slate 50
          subtext: '#94a3b8' // Slate 400
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      }
    },
  },
  plugins: [],
}
