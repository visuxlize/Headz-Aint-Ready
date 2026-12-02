/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        background: 'var(--background)',
        foreground: 'var(--foreground)',
        headz: {
          black: 'var(--headz-black)',
          red: 'var(--headz-red)',
          redDark: 'var(--headz-red-dark)',
          cream: 'var(--headz-cream)',
          gray: 'var(--headz-gray)',
          accent: 'rgb(var(--headz-accent-rgb) / <alpha-value>)',
          ink: 'rgb(var(--headz-ink-rgb) / <alpha-value>)',
          concrete: 'rgb(var(--headz-concrete-rgb) / <alpha-value>)',
          paper: 'rgb(var(--headz-paper-rgb) / <alpha-value>)',
        },
      },
    },
  },
  plugins: [],
}
