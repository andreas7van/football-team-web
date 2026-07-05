# Partouzan FC — Football Club Website

A responsive, multi-page website for Partouzan FC, an amateur football club from Kalamata, Greece, competing in the Propathlima League. Built with plain HTML, CSS and JavaScript — no frameworks, no build step.

![Homepage preview](docs/preview.png)

## Features

- **Match reports** presented as scoreboard-style cards with result chips (win/loss), fixture metadata, photos and embedded video highlights
- **Squad statistics** table with goals, assists, cards and appearances, including a captain badge
- **League standings** links to the official competition tables
- **Sponsorship page** showcasing club partners and official kits
- **Contact form** that composes an email via the visitor's mail client (the site is fully static, no backend required)
- **Responsive layout** with a mobile navigation menu
- **Accessibility**: semantic HTML, visible keyboard focus states, `prefers-reduced-motion` support, ARIA labels on icon links

## Tech stack

- HTML5 (semantic markup)
- CSS3 — custom properties for the design system, Grid and Flexbox layouts, one shared stylesheet
- Vanilla JavaScript (ES6+) — mobile navigation, scroll-to-top, scroll reveal via `IntersectionObserver`
- Google Fonts: [Anton](https://fonts.google.com/specimen/Anton), [Barlow](https://fonts.google.com/specimen/Barlow), [Barlow Condensed](https://fonts.google.com/specimen/Barlow+Condensed)

## Project structure

```
├── index.html            # Home — latest match reports
├── pages/
│   ├── players.html      # Squad statistics
│   ├── standings.html    # League standings
│   ├── sponsorship.html  # Sponsors & kits
│   ├── contact.html      # Contact form & details
│   ├── terms.html        # Terms & conditions
│   └── privacy.html      # Privacy policy
├── css/
│   └── style.css         # Single shared stylesheet (design tokens + components)
├── js/
│   └── main.js           # Site scripts
└── assets/img/           # Optimized images
```

## Running locally

No build step is needed. Open `index.html` directly in a browser, or serve the folder:

```bash
# Python
python3 -m http.server 8000

# or Node
npx serve .
```

Then visit `http://localhost:8000`.

## Design

The visual identity is built on the club's colors — purple and black — with a gold detail accent used for scores, the captain badge and section markers. Display typography (Anton) echoes jersey and scoreboard lettering, while Barlow keeps body text readable. The hero features a subtle diagonal "kit sash" motif.
