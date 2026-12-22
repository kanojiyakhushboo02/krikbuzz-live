/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#090d12',
        panel: '#111820',
        line: '#202a34',
        lime: '#c4f36b',
        muted: '#87939f',
      },
      fontFamily: { sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'] },
      boxShadow: { glow: '0 0 32px rgba(196,243,107,.12)' },
    },
  },
  plugins: [],
};
