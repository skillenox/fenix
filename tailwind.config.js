/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        'fenix-purple': '#a78bfa',
        'fenix-pink': '#f472b6',
        'fenix-cyan': '#67e8f9',
        'fenix-gold': '#fbbf24',
        'fenix-green': '#86efac',
        'fenix-bg': '#0c0a12',
      },
      fontFamily: {
        'sans': ['Inter', 'system-ui', 'sans-serif'],
      },
      backdropBlur: {
        'glass': '28px',
      },
    },
  },
  plugins: [],
}
