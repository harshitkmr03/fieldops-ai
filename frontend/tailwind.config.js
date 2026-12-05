/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        ops: {
          canvas: '#F4F7FB',
          surface: '#FFFFFF',
          elevated: '#EDF2F7',
          border: '#D9E2EC',
          cyan: '#087F9B',
          indigo: '#4F46E5',
          emerald: '#047857',
          amber: '#A16207',
          rose: '#BE123C',
        },
      },
      fontFamily: {
        sans: ['Plus Jakarta Sans', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        'ops-glow': '0 0 0 1px rgba(6, 182, 212, 0.25), 0 12px 32px -12px rgba(6, 182, 212, 0.22)',
      },
    },
  },
  plugins: [],
}
